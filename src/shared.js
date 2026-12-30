// A town on another computer. It stands in for the simulation: it has the same
// vehicles, cars, time and along() for the view to draw, but only shows what it is sent.

import { along } from './sim/network.js';
import { mapFor } from './sim/maps.js';
import { newTrip, Sim } from './sim/sim.js';
import { t } from './i18n.js';

const GAP = 0.1;                        // seconds between pictures
const SMOOTH = GAP * 1.25;              // a little longer, so that small delays do not show
const JUMP = 1;                         // further than this and it was moved, not driven
const TRIES = 8;

/** What the computer running the world refused, in this page's language. */
export const refusal = ({ text, gaps }) => Object.assign(new Error(t(text, gaps)), { refused: true });

/** The way to a world run by server/share.js. src/direct.js has the ones to a world in someone's browser. */
export const server = {
  async post(name, body) {
    const response = await fetch(`./api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok && response.headers.get('content-type')?.includes('json')) return response.json();
    let error = Object.assign(new Error(t('This page is not connected to a world server.')), { refused: true });
    try {
      error = refusal(await response.json());
    } catch { /* it was not our server that answered */ }
    throw error;
  },

  /** Shows each picture until the connection ends. The answer is false if there is no longer a place there. */
  async live(key, signal, show) {
    const response = await fetch('./api/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(key), signal });
    if (response.status === 404) return false;
    if (!response.ok) throw new Error(`The town answered ${response.status}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return true;
      const lines = (text + value).split('\n');
      text = lines.pop();
      if (lines.length) show(JSON.parse(lines.at(-1)));   // only the newest matters
    }
  },

  close() { /* each request is its own connection */ },
};

const mix = (a, b, t) => a + (b - a) * t;
const mixAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const blank = () => ({
  trip: newTrip(),
  lap: { distance: 0, start: 0, bumps: 0, offRoad: 0, pushedIn: 0, heldUp: 0, speeding: 0, jumped: 0 },
  laps: [], log: [], lapLane: null, lastStop: null, ran: [], said: null, error: null, memory: new Map(),
});

export class SharedTown {
  /**
   * Makes a new world from { title, map, side, traffic }, or joins the one with { code }.
   * With { watch: true } there is no car to drive, only the world to look at. `like` is the car to look like until the first picture.
   * `link` is the way to the computer that runs the world.
   */
  static async join(which, like, events, link = server) {
    try {
      const place = await link.post('join', which);
      return new SharedTown({ ...place, watching: which.watch === true }, like, events, link);
    } catch (e) {
      link.close();
      throw e;
    }
  }

  constructor({ code, title, map, side, empty = false, most, watching, host, hostKey, network, id, name, secret }, like, events, link = server) {
    this.map = mapFor(map);
    this.side = side;                    // of the road
    Object.assign(this, { code, title, empty, most, watching, host, hostKey, network, name, events, link });
    this.key = { code, id, secret };
    this.time = 0;
    this.here = 0;
    this.locked = false;
    this.drivers = [];                   // everyone with a car, sent only to the host
    this.call = null;
    // until it drives, it waits where a car starts on this map, not where it was on the child's own
    const parked = new Sim({ map, side, empty: true }).addCar({ name, program: like.program, model: like.model });
    this.car = { ...like, ...parked, ...blank(), id, name, off: true, since: -1 };
    this.cars = [this.car];
    this.others = new Map();
    this.old = null;                     // the start time of a drive that is over, whose news is ignored
    this.driving = false;
    this.waiting = false;
    this.active = false;                 // driving, or waiting to
    this.closed = false;
    this.sending = Promise.resolve();
    this.#listen();
  }

  get vehicles() {
    return [...this.cars, ...this.others.values()].filter((v) => v.ready !== false);
  }

  /** Measured from where the vehicle is drawn, which is a little behind the news. */
  along(v, distance) {
    return along(v, distance - (v.lag ?? 0));
  }

  // ---- what this child asks for ----

  /** Requests go one at a time, so that they arrive in order. */
  #ask(what, name = 'do') {
    if (this.watching && name === 'do') return;
    this.sending = this.sending.then(() => !this.closed && this.link.post(name, { ...this.key, ...what })).catch((e) => {
      if (!this.closed) this.events.problem(e.refused ? e.message : t('The world did not answer. Please try again.'));
    });
  }

  #looks() {
    return { model: this.car.model, paint: this.car.paint ?? null };
  }

  /** For the host: stop, restart or remove someone's car, or lock or unlock the world. */
  manage(action, driver) {
    this.#ask({ driver, action }, 'host');
  }

  /** Changes take effect on the road straight away, once the child pauses for a moment. */
  program(program) {
    this.car.program = program;
    clearTimeout(this.later);
    this.later = setTimeout(() => this.#ask({ program, ...this.#looks() }), 250);
  }

  drive() {
    clearTimeout(this.later);
    this.forget();
    this.#ask({ program: this.car.program, ...this.#looks(), drive: true });
  }

  stop() {
    this.#ask({ drive: false });
  }

  /** Clears the results of the last drive. */
  forget() {
    this.old = this.car.since;
    Object.assign(this.car, blank());
  }

  close() {
    this.closed = true;
    clearTimeout(this.later);
    this.reading?.abort();
    this.link.close();
  }

  // ---- what comes back ----

  async #listen() {
    let failed = 0;
    while (!this.closed) {
      try {
        this.reading = new AbortController();
        const still = await this.link.live(this.key, this.reading.signal, (news) => {
          failed = 0;
          if (!this.closed) this.#show(news);
        });
        if (!still) break;
      } catch (e) {
        if (this.closed) return;
        console.warn('The connection to the town was lost.', e);
      }
      if (this.closed) return;
      if (++failed > TRIES) break;
      this.events.problem(t('Trying to reach the world again…'));
      await new Promise((r) => { setTimeout(r, 1500); });
    }
    if (this.closed) return;
    this.close();
    this.events.lost();
  }

  #show({ removed, time, locked, here, vehicles, drivers = [], me }) {
    if (removed) {
      this.close();
      this.events.removed();
      return;
    }
    this.drivers = drivers;
    this.time = time;
    this.here = here;
    this.locked = locked;
    const seen = new Set();
    for (const news of vehicles) {
      const mine = news.id === this.car.id;
      seen.add(news.id);
      let v = mine ? this.car : this.others.get(news.id);
      if (v && !mine && v.model !== news.model) v = null;
      if (!v) {
        v = { ready: false };
        this.others.set(news.id, v);
        const model = v;
        this.events.prepare(news.model).then(() => { model.ready = true; }, () => { /* it stays out of sight */ });
      }
      const { x, z, heading, ...rest } = news;
      if (mine) {                        // this page knows best what the child has chosen
        delete rest.model;
        delete rest.paint;
      }
      Object.assign(v, rest);
      const far = v.x === undefined || (mine && v.off) || Math.hypot(v.x - x, v.z - z) > JUMP;
      v.from = far ? { x, z, heading } : { x: v.x, z: v.z, heading: v.heading };
      v.to = { x, z, heading };
      v.age = 0;
      if (mine) v.off = false;
    }
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
    if (!seen.has(this.car.id)) Object.assign(this.car, { off: true, lag: 0, to: null, ran: [], said: null });
    this.#mine(me);
    this.frame(0);
  }

  #mine({ driving, wants, note, ...news }) {
    const { car, map: { edges } } = this;
    if (driving && news.since !== this.old) {
      const started = !this.driving || news.since !== car.since;
      const { edge, previous, memory, log, place, away, sensors, ...rest } = news;
      if (started) car.log = [];
      const last = car.log.at(-1)?.time ?? -1;
      const fresh = log.filter((entry) => entry.time > last);
      Object.assign(car, rest, {
        edge: edges[edge] ?? null, previous: edges[previous] ?? null, memory: new Map(memory),
        log: fresh.length ? [...car.log, ...fresh].slice(-40) : car.log,
        sensors: { ...car.sensors, emergency: null, ...sensors, wayTo: () => (away === null ? null : { lengths: away }) },
        command: { ...car.command, place },
      });
      this.driving = true;
      if (started) this.events.started();
    } else if (!driving) {
      this.driving = false;
    }
    if (wants !== this.waiting) {
      this.waiting = wants;
      this.events.waiting(wants);
    }
    const active = this.driving || wants;
    if (this.active && !active) this.events.stopped(note);
    this.active = active;
  }

  /** Moves everything smoothly on towards where it was last seen. */
  frame(dt) {
    for (const v of [...this.cars, ...this.others.values()]) {
      if (v.to) {
        v.age += dt;
        const t = Math.min(1, v.age / SMOOTH);
        Object.assign(v, { x: mix(v.from.x, v.to.x, t), z: mix(v.from.z, v.to.z, t), heading: mixAngle(v.from.heading, v.to.heading, t) });
        v.lag = Math.hypot(v.to.x - v.x, v.to.z - v.z);
      }
      v.before = v;                      // already between two pictures, so the view need not be
    }
  }
}
