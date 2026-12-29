// Runs a shared world for the page that made it, and for everyone connected to that page.
// Everything arrives and leaves as text, with who it is from or for, so it does not matter
// how they are connected. The page that made the world is ''.
//
//   in   { n, name, body }        a request, as src/towns.js describes, with a number of the sender's choosing
//   out  { n, ok } or { n, refused: { text, gaps } }
//        { n, live }              a picture, for a request to live
//        { n, over, gone? }       no more pictures; gone if there is no longer a place there

import { p } from './sim/words.js';
import { Refused, Towns } from './towns.js';
import { MOST_BYTES, OWNER } from './wire.js';

export class Hub {
  /** send(to, text, picture) passes on an answer. Pictures can be left out when someone's connection is slow. */
  constructor(send) {
    this.send = send;
    this.towns = new Towns();
    this.left = new Map();               // who is being sent pictures: what to call when they go
  }

  hear(from, text) {
    let n = null;
    const answer = (what) => this.send(from, JSON.stringify({ n, ...what }), false);
    try {
      const { name, body, ...rest } = this.#read(text);
      n = Number.isSafeInteger(rest.n) ? rest.n : null;   // first, so that a refusal is matched to its question
      if (text.length > MOST_BYTES) throw new Refused(413, p('That program is too big to share.'));
      if (!body || typeof body !== 'object') throw new Refused(400, p('That request could not be read.'));
      if (name === 'live') this.#live(from, n, body);
      else {
        // visitors cannot make worlds on someone else's computer
        if (from !== OWNER && body.code === undefined) throw new Refused(404, p('There is no world with that number.'));
        answer({ ok: this.towns.ask(name, body) });
      }
    } catch (e) {
      const known = e instanceof Refused;
      if (!known) console.error(e);
      answer({ refused: known ? { text: e.text, gaps: e.gaps } : { text: p('Something went wrong in the world.'), gaps: {} } });
    }
  }

  #read(text) {
    try {
      const said = JSON.parse(text);
      if (said && typeof said === 'object') return said;
    } catch { /* handled below */ }
    throw new Refused(400, p('That request could not be read.'));
  }

  #live(from, n, body) {
    let open = true;
    const end = (last) => {
      if (!open) return;
      open = false;
      if (last) this.send(from, `{"n":${n},"live":${last}}`, false);
      this.send(from, JSON.stringify({ n, over: true }), false);
      queueMicrotask(left);              // after whatever is ending it has finished
    };
    const stream = { write: (line) => { if (open) this.send(from, `{"n":${n},"live":${line}}`, true); }, end };
    let away;
    try {
      away = this.towns.watch(body, stream);
    } catch (e) {
      if (e.status !== 404) throw e;
      this.send(from, JSON.stringify({ n, over: true, gone: true }), false);
      return;
    }
    const left = () => {
      open = false;
      away();
      if (this.left.get(from) === left) this.left.delete(from);
    };
    this.left.get(from)?.();             // one set of pictures for each connection
    this.left.set(from, left);
  }

  /** Someone's connection has closed. */
  gone(from) {
    this.left.get(from)?.();
  }

  close() {
    this.towns.close();
  }
}
