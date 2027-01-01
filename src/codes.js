// The sets of code saved on this device, and the files they are downloaded as. Each is kept under a key of its own,
// so that two tabs with different code open do not undo each other's work.
// No page code here, so the tests can use it. `storage` is the browser's localStorage, which may be full or blocked.

const KEY = 'lab-code-';
const APP = 'beep-town';
const VERSION = 1;
export const LONGEST_NAME = 60;
export const LARGEST_FILE = 2_000_000;   // characters. The longest programs are far smaller

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const tidyName = (name) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME).trim() : '');
export const hasBlocks = (state) => Boolean(state?.blocks?.blocks?.length);

export class Codes {
  #storage;

  constructor(storage) { this.#storage = storage; }

  /** Every set of code, the latest opened first. */
  list() {
    const found = [];
    try {
      for (let i = 0; i < this.#storage.length; i++) {
        const key = this.#storage.key(i);
        if (!key.startsWith(KEY)) continue;
        const id = key.slice(KEY.length);
        const code = this.get(id);
        if (code) found.push({ ...code, id });
      }
    } catch { /* storage is blocked */ }
    return found.sort((a, b) => b.opened - a.opened);
  }

  /** { name, state, metric, level, project, opened }, or null. */
  get(id) {
    let code = null;
    try { code = parse(this.#storage.getItem(KEY + id)); } catch { /* storage is blocked */ }
    return isObject(code) && isObject(code.state) ? { ...code, name: tidyName(code.name) || '?', opened: Number(code.opened) || 0 } : null;
  }

  /** Returns whether it was saved. */
  put(id, code) {
    try {
      this.#storage.setItem(KEY + id, JSON.stringify(code));
      return true;
    } catch {
      return false;
    }
  }

  remove(id) { try { this.#storage.removeItem(KEY + id); } catch { /* storage is blocked */ } }

  /** A name that no other code has, such as "Taxi 2". `own` is the code being named, which may keep its name. */
  freeName(wanted, own = null) {
    const name = tidyName(wanted);
    const taken = new Set(this.list().filter(({ id }) => id !== own).map((code) => code.name.toLowerCase()));
    let free = name;
    for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name.slice(0, LONGEST_NAME - ` ${n}`.length).trim()} ${n}`;
    return free;
  }
}

/** randomUUID is only for secure addresses, and a school may use this page from a computer on its own network. */
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// ---- files ----

export const writeFile = ({ name, level, metric, state }) => `${JSON.stringify({ app: APP, version: VERSION, name, level, metric: Boolean(metric), state }, null, 2)}\n`;

/** The code in a file, or null if it is not one of ours. Whether its blocks are ones we know is for Blockly to say. */
export function readFile(text) {
  const file = text.length <= LARGEST_FILE ? parse(text) : null;
  if (!isObject(file) || file.app !== APP || !(file.version <= VERSION) || !isObject(file.state)) return null;
  return { name: tidyName(file.name), level: file.level, metric: file.metric === true, state: file.state };
}

/** A file name that every kind of computer allows. */
export const fileName = (name) => `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-').replace(/^\.+|\.+$/g, '') || 'code'}.beeptown.json`;
