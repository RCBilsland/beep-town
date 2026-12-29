// Shared worlds without a server. The browser that makes a world runs it, and the others
// connect straight to that browser with WebRTC, on the same network.
//
// Browsers cannot find each other by themselves, so PeerJS's public service introduces them:
// https://peerjs.com. Programs and pictures of the world never go through it. See src/peers.js.

import { t } from './i18n.js';
import { p } from './sim/words.js';
import { refusal } from './shared.js';
import { joinText, MOST_BYTES, OWNER, randomInt, randomKey, sendText } from './wire.js';

const NAME = 'self-driving-lab-';        // before the world's number, as other people use the service too
const PATIENCE = 15_000;                 // to be introduced, and to connect
const SILENCE = 10_000;                  // with no pictures, before trying to connect again
const SLOW = 256 * 1024;                 // bytes waiting to be sent, before pictures are left out
const MOST_CONNECTED = 40;
const LONGEST = 4 * 1024 * 1024;         // characters in one picture of the world

const NO_SERVICE = p('The service that connects devices could not be reached. Check the internet connection.');
const NO_WORLD = p('There is no world with that number.');
const NO_WAY = p('This device could not connect to the world. Both must be on the same network, and some networks do not let devices reach each other.');

const refuse = (text) => refusal({ text, gaps: {} });

/** Asks a Hub for things, and matches its answers to the questions. */
class Talk {
  constructor(send) {
    this.send = send;
    this.next = 1;
    this.asked = new Map();
  }

  /** With `show`, this lasts until there are no more pictures. */
  ask(name, body, show) {
    return new Promise((resolve, reject) => {
      const n = this.next++;
      this.asked.set(n, { resolve, reject, show });
      this.send(JSON.stringify({ n, name, body }));
    });
  }

  hear(text) {
    const { n, ok, refused, live, over, gone } = JSON.parse(text);
    const waiting = this.asked.get(n);
    if (!waiting) return;
    if (live) {
      waiting.show?.(live);
      return;
    }
    this.asked.delete(n);
    if (refused) waiting.reject(refusal(refused));
    else waiting.resolve(over ? !gone : ok);
  }

  /** The world has closed for good. */
  end() {
    for (const { resolve, reject, show } of this.asked.values()) {
      if (show) resolve(false);
      else reject(refuse(NO_WORLD));
    }
    this.asked.clear();
  }

  fail(error) {
    for (const { reject } of this.asked.values()) reject(error);
    this.asked.clear();
  }
}

/** The way to a world that this page runs. */
export class Hosting {
  hosting = true;

  constructor({ makePeer, makeWorker }) {
    Object.assign(this, { makePeer, makeWorker });
    this.connected = new Map();          // a name for each connection: the connection
    this.count = 0;
    this.closed = false;
  }

  async post(name, body) {
    if (name !== 'join') return this.talk.ask(name, body);
    const number = await this.#claim();
    this.#start();
    return this.talk.ask('join', { ...body, number });
  }

  live(key, signal, show) {
    return this.talk.ask('live', key, show);
  }

  /** Finds a number that nobody is using, and holds it. */
  async #claim() {
    for (let tries = 0; tries < 5; tries++) {
      const number = String(randomInt(100_000, 1_000_000));
      const peer = this.peer = this.makePeer(NAME + number);
      const problem = await new Promise((done) => {
        const timer = setTimeout(done, PATIENCE, 'slow');
        peer.on('open', () => { clearTimeout(timer); done(null); });
        peer.on('error', (e) => { clearTimeout(timer); done(e.type); });
      });
      if (!problem && !this.closed) return number;
      peer.destroy();
      if (problem !== 'unavailable-id') break;
    }
    throw refuse(NO_SERVICE);
  }

  #start() {
    const { peer } = this;
    this.worker = this.makeWorker();
    this.talk = new Talk((text) => this.worker.postMessage({ from: OWNER, text }));
    this.worker.onmessage = ({ data }) => this.#pass(data);
    this.worker.onerror = (e) => {
      console.error('The world stopped.', e);
      this.#endAll();
      this.talk.end();
    };
    peer.on('connection', (conn) => this.#welcome(conn));
    // those already here do not need the service, but nobody new can join without it
    peer.on('disconnected', () => {
      setTimeout(() => { if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000);
    });
    peer.on('error', (e) => console.warn('A problem with connections to this world.', e));
    this.leaving = () => this.close();
    globalThis.addEventListener?.('pagehide', this.leaving);
  }

  #welcome(conn) {
    if (this.closed || this.connected.size >= MOST_CONNECTED || conn.serialization !== 'raw') {
      conn.on('open', () => conn.close());
      return;
    }
    const from = `p${++this.count}`;
    this.connected.set(from, conn);
    const left = () => {
      if (!this.connected.delete(from)) return;
      this.worker.postMessage({ from, gone: true });
    };
    const drop = () => { left(); conn.close(); };
    const timer = setTimeout(() => { if (!conn.open) drop(); }, PATIENCE);
    conn.on('open', () => clearTimeout(timer));
    conn.on('data', joinText(MOST_BYTES * 2, (text) => {
      if (this.connected.has(from)) this.worker.postMessage({ from, text });
    }, drop));
    conn.on('close', () => { clearTimeout(timer); left(); });
    conn.on('error', drop);
  }

  #pass({ to, text, picture }) {
    if (to === OWNER) {
      this.talk.hear(text);
      return;
    }
    const conn = this.connected.get(to);
    if (!conn?.open || (picture && conn.dataChannel?.bufferedAmount > SLOW)) return;
    sendText(conn, text);
  }

  /** Tells everyone that the world has closed. */
  #endAll() {
    for (const conn of this.connected.values()) if (conn.open) sendText(conn, '{"closed":true}');
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    globalThis.removeEventListener?.('pagehide', this.leaving);
    this.#endAll();
    this.worker?.terminate();
    this.talk?.end();
    const { peer } = this;
    if (peer) setTimeout(() => peer.destroy(), 500);   // once that news has gone
  }
}

/** The way to a world that another browser runs. */
export class Visiting {
  constructor(code, { makePeer }) {
    Object.assign(this, { code, makePeer });
    this.closed = false;
    this.opening = null;                 // the connection, which is made again if it is lost
    this.drop = null;
    this.leaving = () => this.drop?.(refuse(NO_WAY));
    globalThis.addEventListener?.('pagehide', this.leaving);   // so that the car leaves the road at once
  }

  async post(name, body) {
    return (await this.#open()).ask(name, body);
  }

  async live(key, signal, show) {
    const talk = await this.#open();
    talk.listen();
    try {
      return await talk.ask('live', key, show);
    } finally {
      talk.rest();
    }
  }

  #open() {
    if (this.closed) return Promise.reject(refuse(NO_WORLD));
    this.opening ??= this.#connect();
    return this.opening;
  }

  #connect() {
    return new Promise((resolve, reject) => {
      const peer = this.makePeer(`${NAME}visitor-${randomKey()}`);   // without one, PeerJS first asks the service for a name
      let conn = null;
      let timer = 0;
      const talk = new Talk((text) => sendText(conn, text));
      const stop = (error) => {
        if (this.drop !== stop) return;
        this.drop = this.opening = null;
        clearTimeout(timer);
        reject(error);
        talk.fail(error);
        peer.destroy();
      };
      const wait = (time, text) => {
        clearTimeout(timer);
        timer = setTimeout(() => stop(refuse(text)), time);
      };
      this.drop = stop;
      wait(PATIENCE, NO_SERVICE);
      // the pictures come ten times a second, so silence means that the world cannot be reached
      talk.listen = () => wait(SILENCE, NO_WAY);
      talk.rest = () => clearTimeout(timer);
      peer.on('error', (e) => {
        if (conn?.open) return;          // the service is not needed any more
        stop(refuse(e.type === 'peer-unavailable' ? NO_WORLD : conn ? NO_WAY : NO_SERVICE));
      });
      peer.on('open', () => {
        if (conn || this.drop !== stop) return;
        conn = peer.connect(NAME + this.code, { serialization: 'raw', reliable: true });
        wait(PATIENCE, NO_WAY);
        conn.on('open', () => {
          clearTimeout(timer);
          setTimeout(() => peer.disconnect(), 3000);   // from the service, once both ends have settled
          resolve(talk);
        });
        conn.on('data', joinText(LONGEST, (text) => {
          if (text === '{"closed":true}') {
            talk.end();
            stop(refuse(NO_WORLD));
            return;
          }
          if (text.includes('"live"')) talk.listen();
          talk.hear(text);
        }, () => stop(refuse(NO_WAY))));
        conn.on('close', () => stop(refuse(NO_WAY)));
        conn.on('error', () => stop(refuse(NO_WAY)));
      });
    });
  }

  close() {
    this.closed = true;
    globalThis.removeEventListener?.('pagehide', this.leaving);
    this.drop?.(refuse(NO_WORLD));
  }
}
