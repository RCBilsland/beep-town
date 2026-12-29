// Downloads models, and knows how much of them has arrived.
// Whole files are no guide: they often all come side by side, and then none is finished until near the end.

const MAGIC = 0x46546c67;                // 'glTF', which starts every model

/** How long a model says it is, from its first bytes. A server that squeezes files does not say. Null if it is not a model. */
function lengthOf(start) {
  if (start.length < 12) return null;
  const header = new DataView(start.buffer, start.byteOffset, 12);
  return header.getUint32(0, true) === MAGIC ? header.getUint32(8, true) : null;
}

/**
 * How long each try puts up with silence, in milliseconds. The last leaves it to the browser.
 * A connection can go dead without a word, and browsers may take 20 seconds or more to notice.
 */
const PATIENCE = [6000, 12000, Infinity];
let heard = 0;                           // when anything last came, for any file. One may rightly wait while others come

/** Calls `quit` once nothing at all has come for a while. Returns what stops the watch. */
function watch(patience, quit) {
  if (patience === Infinity) return () => {};
  const began = performance.now();
  const timer = setInterval(() => {
    if (performance.now() - Math.max(began, heard) > patience) quit(new Error('Nothing is coming.'));
  }, Math.min(250, patience / 4));
  return () => clearInterval(timer);
}

/** The bytes of a file. `tell` hears what part of it has come, from 0 to 1, each time more does. */
async function once(url, tell, patience, options) {
  const control = new AbortController();
  const stop = watch(patience, (why) => control.abort(why));
  try {
    const answer = await fetch(url, { ...options, signal: control.signal });
    heard = performance.now();
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    const pieces = [];
    let size = 0;
    let length = null;
    const reader = answer.body.getReader();
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      heard = performance.now();
      pieces.push(next.value);
      size += next.value.length;
      length ??= lengthOf(pieces[0]);
      if (length) tell(Math.min(1, size / length));
    }
    const bytes = await new Blob(pieces).arrayBuffer();
    tell(1);
    return bytes;
  } finally {
    stop();
  }
}

/** Starts a download. It is asked for again if need be, as one lost file should not stop a whole map. */
export function download(url, { wait = 1000, patience = PATIENCE } = {}) {
  const file = { part: 0, data: null };
  const tell = (part) => { file.part = Math.max(file.part, part); };   // another try does not go backwards
  const get = async () => {
    for (let i = 0; ; i++) {
      try {
        // browsers keep requests without cookies on connections of their own, so the second try avoids one that is dead
        return await once(url, tell, patience[i], i === 1 ? { credentials: 'omit' } : {});
      } catch (e) {
        if (i === patience.length - 1) throw e;
        await new Promise((ready) => { setTimeout(ready, wait); });
      }
    }
  };
  file.data = get();
  return file;
}

/** The part of some downloads that has arrived, from 0 to 1. Each file counts the same, as their sizes are not known at first. */
export class Arriving {
  #files = new Set();

  add(file) { this.#files.add(file); }

  get part() {
    let sum = 0;
    for (const { part } of this.#files) sum += part;
    return this.#files.size && sum / this.#files.size;
  }
}
