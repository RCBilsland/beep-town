// The child's own code: the set that is open, its name, and the page that lists all that are saved.
// A new visit starts with none open. This tab remembers what is open, so that loading the page again keeps it.
// Code is saved from the first change to it, so an example that was only looked at does not fill the list.

import { Codes, LARGEST_FILE, LONGEST_NAME, fileName, hasBlocks, newId, readFile, writeFile } from './codes.js';
import { sameBlocks } from './programs.js';
import { convertProgram } from './sim/units.js';
import { LANGUAGES, language, t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const OPEN = 'lab-open';                 // in this tab: { id } of saved code, or { draft } for code with no changes yet
const OLD = 'lab-program';               // the only program, from before there could be several
const tab = {
  get() { try { return JSON.parse(sessionStorage.getItem(OPEN)) ?? {}; } catch { return {}; } },
  set(what) { try { sessionStorage.setItem(OPEN, JSON.stringify(what)); } catch { /* storage is blocked */ } },
};
const button = (text, onclick, more = {}) => Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick, ...more });
const ICONS = {
  download: 'M12 4v11M7 10.5l5 5 5-5M4.5 20h15',
  delete: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13',
};
/** A button with a picture. `title` is shown when it is pointed at, and `label` is read out. */
function iconButton(icon, title, label, onclick) {
  const b = button('', onclick, { className: 'icon', title });
  b.setAttribute('aria-label', label);
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="line" d="${ICONS[icon]}"/></svg>`;
  return b;
}

/**
 * `now` gives { level, metric } in use, `read` and `write` get and set the blocks, and `canOpen` says if some are ones
 * we know. `opened` is called after other code is opened, with what to tell the child and the level it was made at.
 */
export function setUpCode({ now, read, write, canOpen, opened, notice }) {
  let storage = null;
  try { storage = localStorage; } catch { /* storage is blocked, and Codes copes without it */ }
  const codes = new Codes(storage);
  let id = null;                         // of the code that is open, once it is saved
  let name = '';
  let project = null;                    // the project it was begun in
  let base = {};                         // the blocks as they were opened
  let safe = null;                       // the blocks that were last saved or downloaded
  let warned = false;

  const showName = () => { $('code-name').value = $('code-name').title = name; };

  function keep() {
    if (!id) {
      id = newId();
      name = codes.freeName(name);
      showName();
    }
    const state = read();
    const done = codes.put(id, { name, project, ...now(), state, opened: Date.now() });
    if (done) {
      safe = JSON.stringify(state);
      warned = false;
      tab.set({ id });
    } else if (!warned) {
      warned = true;
      notice(t('This browser could not save your code. Choose Download in the Code menu to keep it.'), 'bad', 0);
    }
    return done;
  }

  const changed = () => (id || !sameBlocks(read(), base) ? keep() : true);
  /** Saves what is open before something takes its place. Returns false if that would lose it. */
  function leave() {
    if (JSON.stringify(read()) === safe || changed()) return true;
    notice(t('This browser could not save your code. Choose Download in the Code menu to keep it.'), 'bad', 0);
    return false;
  }

  /** Puts code on the page. Returns null if it cannot be opened, or { sure }: whether all its speeds could be changed to the units in use. */
  function put(code, savedAs = null) {
    const { metric } = now();
    let state = code.state ?? {};
    let sure = true;
    try {
      if (!canOpen(state)) throw new Error('It has blocks that are not known here.');
      if (Boolean(code.metric) !== metric) ({ state, sure } = convertProgram(state, metric));
      write(state);
    } catch (e) {
      console.warn('Some code could not be opened.', e);
      return null;
    }
    id = savedAs;
    project = code.project ?? null;
    name = id ? code.name : codes.freeName(code.name || t('Untitled'));
    base = read();
    safe = null;
    showName();
    if (id) tab.set({ id });
    else tab.set({ draft: { name, project, metric, state: base } });
    return { sure };
  }

  /** Opens code in place of what is there, which is saved first. */
  function open(code, savedAs = null) {
    if (!leave()) return false;
    const before = id;
    const done = put(code, savedAs);
    if (!done) {
      notice(t('That code could not be opened.'), 'bad', 0);
      return false;
    }
    opened([
      t('“{name}” is open.', { name }),
      ...(before && before !== id ? [t('Your other code is in Saved code, in the Code menu.')] : []),
      ...(done.sure ? [] : [t('Some of your blocks do sums with speeds, so check their numbers.')]),
    ].join(' '), code.level);
    return true;
  }
  /** Opens code that has not been changed yet, such as an example. */
  const start = (code = {}) => open({ metric: now().metric, ...code });

  /** Opens what this tab had open, or what was last done in this project. Returns whether to offer the project's own blocks instead. */
  function begin(wanted, starter) {
    try {
      const old = JSON.parse(storage.getItem(OLD));
      const oldId = newId();
      if (hasBlocks(old) && codes.put(oldId, { name: codes.freeName(t('Untitled')), project: null, ...now(), state: old, opened: Date.now() })) tab.set({ id: oldId });
      if (!hasBlocks(old) || codes.get(oldId)) storage.removeItem(OLD);
    } catch { /* it is not a program, or storage is blocked */ }

    const had = tab.get();
    let savedAs = had.id ?? null;
    let code = savedAs ? codes.get(savedAs) : had.draft;
    if (!hasBlocks(code?.state) && wanted) {
      code = codes.list().find((one) => one.project === wanted.id && hasBlocks(one.state));
      savedAs = code?.id ?? null;
    }
    const own = { name: wanted?.title, project: wanted?.id, metric: starter ? false : now().metric, state: starter };   // the projects are written for mph
    if (code && put(code, savedAs)) {
      if (savedAs) codes.put(savedAs, { ...code, id: undefined, opened: Date.now() });
      return Boolean(starter && !sameBlocks(starter, code.state));
    }
    put(own);
    return false;
  }

  // ---- the name ----

  Object.assign($('code-name'), {
    maxLength: LONGEST_NAME,
    onchange() {
      const wanted = codes.freeName($('code-name').value, id);
      if (wanted && wanted !== name) {
        name = wanted;
        keep();
      }
      showName();
    },
    onkeydown(e) {
      if (e.key === 'Escape') showName();
      if (e.key === 'Enter' || e.key === 'Escape') $('code-name').blur();
    },
  });

  // ---- files ----

  function download(code) {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([writeFile(code)], { type: 'application/json' })), download: fileName(code.name) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  $('code-download').onclick = () => {
    const state = read();
    download({ name, ...now(), state });
    safe = JSON.stringify(state);
  };
  $('code-upload').onclick = $('saved-upload').onclick = () => $('code-file').click();
  $('code-file').onchange = async () => {
    const [file] = $('code-file').files;
    $('code-file').value = '';           // so that the same file can be chosen again
    if (!file) return;
    const code = file.size <= LARGEST_FILE ? readFile(await file.text().catch(() => '')) : null;
    $('saved-dialog').close();
    if (!code) notice(t('That file is not code from Beep Town.'), 'bad', 0);
    else if (start(code)) keep();
  };

  // ---- the page of saved code ----

  const when = new Intl.DateTimeFormat(LANGUAGES[language].tag, { dateStyle: 'medium', timeStyle: 'short' });
  function row(code) {
    const line = document.createElement('tr');
    const title = Object.assign(document.createElement('th'), { scope: 'row' });
    const tools = document.createElement('td');
    const isOpen = code.id === id;
    title.append(button(code.name, () => {
      $('saved-dialog').close();
      if (!isOpen) open(code, code.id) && keep();
    }, { className: 'name' }));
    const remove = iconButton('delete', t('Delete'), t('Delete {name}', { name: code.name }), () => {
      const no = button(t('Keep'), () => {
        tools.replaceChildren(...usual);
        remove.focus();
      });
      const yes = button(t('Delete'), () => {
        codes.remove(code.id);
        list();
        $('saved-title').focus();
      }, { className: 'danger' });
      yes.setAttribute('aria-label', t('Delete {name}', { name: code.name }));
      tools.replaceChildren(t('Delete for good?'), ' ', no, ' ', yes);
      no.focus();
    });
    const get = iconButton('download', t('Download'), t('Download {name}', { name: code.name }), () => download(code));
    const usual = [get, ' ', isOpen ? Object.assign(document.createElement('span'), { className: 'now', textContent: t('Open now') }) : remove];
    tools.append(...usual);
    line.append(title, Object.assign(document.createElement('td'), { textContent: when.format(code.opened) }), tools);
    return line;
  }
  function list() {
    const all = codes.list();
    $('saved-list').replaceChildren(...all.map(row));
    $('saved-table').hidden = !all.length;
    $('saved-none').hidden = Boolean(all.length);
  }
  $('code-new').onclick = () => start();
  $('code-saved').onclick = () => {
    changed();
    list();
    $('saved-dialog').showModal();
  };

  return {
    begin, start, changed,
    /** After the units change. The blocks are the same, so this is not a change by the child. */
    converted() {
      if (id) return void keep();
      base = read();
      tab.set({ draft: { name, project, metric: now().metric, state: base } });
    },
    get empty() { return !hasBlocks(read()); },
  };
}
