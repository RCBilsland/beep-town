// Turns the text of a project into a web page. The projects are written in the Code Club layout, so that the same
// files can be used there. This understands the parts of that layout which the projects use, and nothing else.
// The text is our own, so any HTML in it is kept. No page code here, so the tests can read every project.

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The `key="value"` pairs and classes after a link, a picture or some code: {:target="_blank"} */
const extras = (text) => (text ? ` ${text.slice(2, -1).trim()}` : '');

/** Words within a line: code, pictures, links, bold and italics. `picture` gives the address of a picture. */
function inline(text, picture) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  return text
    .replace(/`([^`]+)`(\{:[^}]*\})?/g, (_, code, more) => keep(`<code${extras(more)}>${escape(code)}</code>`))
    .replace(/!\[([^\]]*)\]\(([^)]+)\)(\{:[^}]*\})?/g, (_, alt, from, more) => keep(`<img src="${escape(picture(from))}" alt="${escape(alt)}"${extras(more)}>`))
    .replace(/\[([^\]]+)\]\(([^)]+)\)(\{:[^}]*\})?/g, (_, words, to, more) => `${keep(`<a href="${escape(to)}"${extras(more)}>`)}${words}${keep('</a>')}`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<![\w*])\*([^*\s][^*]*)\*(?![\w*])/g, '<em>$1</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}

/** A little YAML: names with a value, a list or more names below them. */
export function readYaml(text) {
  const lines = text.split('\n').filter((line) => line.trim() && !/^\s*(#|---\s*$)/.test(line))
    .map((line) => ({ deep: line.search(/\S/), text: line.trim() }));
  const plain = (value) => (/^(['"]).*\1$/.test(value) ? value.slice(1, -1) : value === 'true' ? true : value === 'false' ? false : /^\d+$/.test(value) ? Number(value) : value);
  let at = 0;
  function read(deep) {
    if (lines[at].text.startsWith('- ')) {
      const list = [];
      while (lines[at]?.deep === deep && lines[at].text.startsWith('- ')) {
        const rest = lines[at].text.slice(2);
        if (/^\w+:/.test(rest)) {
          lines[at] = { deep: deep + 2, text: rest };
          list.push(read(deep + 2));
        } else {
          list.push(plain(rest));
          at++;
        }
      }
      return list;
    }
    if (!/^\w+:/.test(lines[at].text)) {      // a value on the lines below its name
      const words = [];
      while (lines[at]?.deep >= deep) words.push(lines[at++].text);
      return words.join(' ');
    }
    const found = {};
    while (lines[at]?.deep === deep && /^\w+:/.test(lines[at].text)) {
      const [, key, value] = lines[at++].text.match(/^(\w+):\s*(.*)$/);
      found[key] = value ? plain(value) : lines[at]?.deep > deep ? read(lines[at].deep) : null;
    }
    return found;
  }
  const all = lines.length ? read(lines[0].deep) : {};
  if (at < lines.length) throw new Error(`This line of YAML was not understood: ${lines[at].text}`);
  return all;
}

const KINDS = ['task', 'collapse', 'challenge', 'save', 'print-only', 'no-print', 'question', 'choices', 'feedback'];
const FENCE = /^\s*--- (\/?)([\w-]+) ---\s*$/;

/** HTML for some Markdown. Tasks are numbered from 1 within it. */
export function toHtml(markdown, { picture = (from) => from, name = 'step' } = {}) {
  const lines = markdown.split('\n');
  let at = 0;
  let tasks = 0;
  const words = (text) => inline(text, picture);

  /** The YAML between two lines of dashes, if it comes next. */
  function heading() {
    let i = at;
    while (lines[i]?.trim() === '') i++;
    if (lines[i]?.trim() !== '---') return {};
    const end = lines.findIndex((line, n) => n > i && line.trim() === '---');
    at = end + 1;
    return readYaml(lines.slice(i + 1, end).join('\n'));
  }

  function choices() {
    const found = [];
    while (!FENCE.test(lines[at] ?? '') || FENCE.exec(lines[at])[2] === 'feedback') {
      if (at >= lines.length) throw new Error('Choices are not closed');
      const choice = lines[at].match(/^\s*- \(([ x])\) (.*)$/);
      if (choice) {
        found.push({ right: choice[1] === 'x', text: choice[2], why: '' });
        at++;
      } else if (FENCE.test(lines[at])) {
        at++;
        found.at(-1).why = blocks('feedback');
      } else if (lines[at].trim()) throw new Error(`This choice was not understood: ${lines[at]}`);
      else at++;
    }
    at++;
    return found.map(({ right, text, why }, i) => `<div class="choice"><label><input type="radio" name="${name}" value="${i}"${right ? ' data-right' : ''}> <span>${words(text)}</span></label><div class="feedback" hidden>${why}</div></div>`).join('');
  }

  function fenced(kind) {
    if (!KINDS.includes(kind)) throw new Error(`Unknown part of a project: ${kind}`);
    if (kind === 'save') return '<p class="save">Your blocks are saved on this device as you go.</p>';
    if (kind === 'choices') return choices();
    if (kind === 'task') {
      const n = ++tasks;
      return `<div class="task"><input type="checkbox" id="${name}-${n}" data-task="${n}" aria-label="Task ${n} done"><div>${blocks(kind)}</div></div>`;
    }
    if (kind === 'question') {
      const { legend } = heading();
      return `<fieldset class="question"><legend>${escape(legend)}</legend>${blocks(kind)}<button type="button" class="check">Check my answer</button><p class="result" role="status"></p></fieldset>`;
    }
    if (kind === 'collapse') {
      const { title } = heading();
      return `<details><summary>${escape(title)}</summary>${blocks(kind)}</details>`;
    }
    return `<div class="${kind}">${blocks(kind)}</div>`;
  }

  /** Everything up to the end of a part, or of the text. */
  function blocks(until = null) {
    const out = [];
    let text = [];
    const finish = () => {
      if (text.length) out.push(`<p>${words(text.join(' '))}</p>`);
      text = [];
    };
    while (at < lines.length) {
      const line = lines[at];
      const fence = line.match(FENCE);
      const list = line.match(/^\s*(-|\d+\.) (.*)$/);
      const title = line.match(/^(#{1,4}) (.*)$/);
      if (fence) {
        finish();
        at++;
        if (fence[1]) {
          if (fence[2] !== until) throw new Error(`"${fence[2]}" ends where "${until}" should`);
          return out.join('\n');
        }
        out.push(fenced(fence[2]));
      } else if (list) {
        finish();
        const tag = list[1] === '-' ? 'ul' : 'ol';
        const items = [];
        for (let item; (item = lines[at]?.match(/^\s*(-|\d+\.) (.*)$/)); at++) items.push(`<li>${words(item[2])}</li>`);
        out.push(`<${tag}>${items.join('')}</${tag}>`);
      } else {
        at++;
        if (title) {
          finish();
          out.push(`<h${title[1].length}>${words(title[2])}</h${title[1].length}>`);
        } else if (/^\s*<\/?\w/.test(line)) {
          finish();
          out.push(words(line));
        } else if (line.trim()) text.push(line.trim());
        else finish();
      }
    }
    finish();
    if (until) throw new Error(`"${until}" is not closed`);
    return out.join('\n');
  }
  return blocks();
}

/**
 * A whole project from its files, given as a function that returns the text of one, such as "step_1.md".
 * Each step has a title, its HTML and how many tasks and questions it has.
 */
export function readProject(file, picture) {
  const meta = readYaml(file('meta.yml'));
  const steps = meta.steps.map(({ title, challenge = false, knowledge_quiz: quiz }, i) => {
    const parts = [toHtml(file(`step_${i + 1}.md`), { picture, name: `step-${i + 1}` })];
    for (let q = 1; q <= (quiz?.questions ?? 0); q++) parts.push(toHtml(file(`${quiz.path}/question_${q}.md`), { picture, name: `question-${q}` }));
    const html = parts.join('\n');
    return { title, challenge, html, tasks: (html.match(/data-task=/g) ?? []).length, questions: quiz?.questions ?? 0 };
  });
  return { title: meta.title, description: meta.description, banner: picture(meta.hero_image), steps };
}
