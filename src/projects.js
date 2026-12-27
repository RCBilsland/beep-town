// The projects page: the learning path, or one project a step at a time. It never loads the lab itself.
// What a child has ticked is kept on this device only. The lab, on the same device, says which challenges are solved.

import { PATH, isSolved, projectCalled, readSolved } from './path.js';
import { readProject } from './markup.js';

const FILES = import.meta.glob('../projects/*/en/**/*.{md,yml}', { eager: true, query: '?raw', import: 'default' });
const PICTURES = import.meta.glob('../projects/*/en/images/*.png', { eager: true, query: '?url', import: 'default' });

const $ = (id) => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(`lab-${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`lab-${key}`, value); } catch { /* storage is blocked */ } },
};
const make = (tag, more = {}, ...inside) => {
  const el = Object.assign(document.createElement(tag), more);
  el.append(...inside);
  return el;
};

const written = ({ id }) => `../projects/${id}/en/meta.yml` in FILES;
const open = ({ id }) => readProject(
  (name) => FILES[`../projects/${id}/en/${name}`] ?? (() => { throw new Error(`${id} has no ${name}`); })(),
  (name) => PICTURES[`../projects/${id}/en/${name}`] ?? '',
);

/** The challenges of a project, ticked once the lab has seen them solved on this device. */
function showChallenges(list, project) {
  const solved = readSolved(store.get('solved'));
  list.replaceChildren(...Object.entries(project.challenges).map(([id, name]) => {
    const done = isSolved(solved, project.map, id);
    return make('li', { className: done ? 'done' : '' }, name, make('span', { className: 'unseen', textContent: done ? ' (solved)' : ' (not solved yet)' }));
  }));
}

// ---- the path ----

const KINDS = { Explore: 'Every step is explained.', Design: 'You make more of the choices.', Invent: 'You start from a brief.' };

function showPath() {
  document.title = 'Self-driving lab projects';
  const cards = PATH.map((project, i) => {
    const ready = written(project);
    const title = make('h3', {}, `${i + 1}. `, ready ? make('a', { href: `?project=${project.id}`, textContent: project.title }) : project.title);
    const card = make('li', { className: `card ${project.kind.toLowerCase()}${ready ? '' : ' later'}` });
    if (ready) card.append(make('img', { src: open(project).banner, alt: '' }));
    card.append(title, make('p', { textContent: project.about }), make('p', { className: 'small' }, make('strong', { textContent: 'Map: ' }), project.place),
      make('p', { className: 'small' }, make('strong', { textContent: 'You will learn: ' }), project.learn.join(', ').toLowerCase()));
    if (ready) {
      const goals = make('ul', { className: 'goals' });
      showChallenges(goals, project);
      if (goals.children.length) card.append(make('p', { className: 'small' }, make('strong', { textContent: 'Challenges:' })), goals);
      addEventListener('storage', () => showChallenges(goals, project));
    } else card.append(make('p', { className: 'soon', textContent: 'Coming soon' }));
    return [project.kind, card];
  });
  $('main').replaceChildren(
    make('h1', { textContent: 'Teach a car to drive itself' }),
    make('p', { className: 'lead', textContent: 'Start with project 1 and work your way up to bigger maps. Each project opens the lab in its own tab, so you can keep the instructions beside it.' }),
    ...Object.entries(KINDS).map(([kind, about]) => make('section', {}, make('h2', { textContent: kind }), make('p', { textContent: about }),
      make('ol', { className: 'cards' }, ...cards.filter(([k]) => k === kind).map(([, card]) => card)))),
  );
}

// ---- one project ----

function showProject(project) {
  const { title, steps } = open(project);
  document.title = `${title} | Self-driving lab projects`;
  $('open-lab').href = `./?project=${project.id}`;
  const key = `steps-${project.id}`;
  const ticks = new Set((store.get(key) ?? '').split(',').filter(Boolean));   // "2.1" is the first task of step 2, and "7.q3" a question
  const sections = steps.map((step, i) => {
    const section = make('section', { className: 'step', id: `step-${i + 1}` });
    section.innerHTML = step.html;
    return section;
  });
  const links = steps.map((step, i) => make('a', { href: `#${i + 1}`, textContent: step.title }));
  const goals = make('ul', { className: 'goals' });
  const back = make('button', { type: 'button', textContent: 'Back' });
  const next = make('button', { type: 'button', className: 'button' });
  const print = make('button', { type: 'button', textContent: 'Print' });
  const clear = make('button', { type: 'button', textContent: 'Clear my ticks' });
  let now = 0;

  const showTicks = () => links.forEach((link, i) => {
    const wanted = steps[i].tasks + steps[i].questions;
    const got = [...ticks].filter((tick) => tick.startsWith(`${i + 1}.`)).length;
    link.classList.toggle('done', wanted > 0 && got >= wanted);
  });
  const tick = (name, on = true) => {
    ticks[on ? 'add' : 'delete'](name);
    store.set(key, [...ticks].join());
    showTicks();
  };

  sections.forEach((section, i) => {
    for (const box of section.querySelectorAll('[data-task]')) {
      box.checked = ticks.has(`${i + 1}.${box.dataset.task}`);
      box.onchange = () => tick(`${i + 1}.${box.dataset.task}`, box.checked);
    }
    [...section.querySelectorAll('.question')].forEach((question, q) => {
      const result = question.querySelector('.result');
      const choices = [...question.querySelectorAll('.choice')];
      question.querySelector('.check').onclick = () => {
        const chosen = choices.find((choice) => choice.querySelector('input').checked);
        for (const choice of choices) choice.querySelector('.feedback').hidden = choice !== chosen;
        const right = Boolean(chosen?.querySelector('[data-right]'));
        result.textContent = !chosen ? 'Choose an answer first.' : right ? 'Correct!' : 'Not quite. Have another go.';
        result.className = `result ${right ? 'right' : ''}`;
        if (right) tick(`${i + 1}.q${q + 1}`);
      };
    });
  });

  /** Which step the address asks for, or the one that was open last time. */
  const asked = () => {
    const wanted = Number(location.hash.slice(1) || store.get(`at-${project.id}`)) || 1;
    return Math.min(steps.length, Math.max(1, Math.round(wanted))) - 1;
  };
  function go(move = true) {
    now = asked();
    store.set(`at-${project.id}`, now + 1);
    sections.forEach((section, i) => { section.hidden = i !== now; });
    links.forEach((link, i) => { if (i === now) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current'); });
    back.hidden = now === 0;
    next.hidden = now === steps.length - 1;
    if (!next.hidden) next.textContent = `Next: ${steps[now + 1].title}`;
    if (!move) return;
    scrollTo(0, 0);
    const heading = sections[now].querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  back.onclick = () => { location.hash = now; };
  next.onclick = () => { location.hash = now + 2; };
  print.onclick = () => window.print();
  let folded = [];                       // help that is closed on the screen is no use closed on paper
  addEventListener('beforeprint', () => {
    folded = [...$('main').querySelectorAll('details:not([open])')];
    for (const help of folded) help.open = true;
  });
  addEventListener('afterprint', () => { for (const help of folded) help.open = false; });
  clear.onclick = () => {
    ticks.clear();
    store.set(key, '');
    for (const box of $('main').querySelectorAll('[data-task]')) box.checked = false;
    showTicks();
  };
  addEventListener('hashchange', () => go());

  showChallenges(goals, project);
  addEventListener('storage', () => showChallenges(goals, project));
  $('main').replaceChildren(make('h1', { textContent: title }), make('div', { className: 'project' },
    make('nav', { ariaLabel: 'Steps' }, make('ol', {}, ...links.map((link) => make('li', {}, link))),
      ...(goals.children.length ? [make('div', { className: 'solved' }, make('h2', { textContent: 'Solved in the lab' }), goals)] : []), make('div', { className: 'tools' }, print, clear)),
    make('article', {}, ...sections, make('div', { className: 'move' }, back, next))));
  showTicks();
  go(false);
}

window.name = 'lab-projects';            // so that the lab comes back to this tab
const project = projectCalled(new URLSearchParams(location.search).get('project'));
if (project && written(project)) showProject(project);
else showPath();
