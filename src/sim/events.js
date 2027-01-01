// Events: moments when something changes, each noticed once, and timers.
// A program's events are plain data:
//   { id, from, what, do: [statement...] }   another vehicle does something
//   { id, when: value, do: [statement...] }  a condition becomes true

import { run, STATES } from './interpreter.js';
import { p, speaker } from './words.js';

const SETTLE = 0.5;                      // seconds something must stop for before it can happen again
const GLOW = 0.5;                        // seconds for which the blocks that ran stay lit
const EVENT_LIMIT = 50;

/** Which vehicles an event is about, and where the senses describe them. */
export const WATCHED = {
  ahead: [p('the vehicle ahead'), (s) => [s.near?.ahead]],
  behind: [p('the vehicle behind'), (s) => [s.near?.behind]],
  oncoming: [p('an oncoming vehicle'), (s) => [s.near?.oncoming]],
  left: [p('a vehicle from the left'), (s) => s.others?.left ?? []],
  right: [p('a vehicle from the right'), (s) => s.others?.right ?? []],
  across: [p('a vehicle across the junction'), (s) => s.others?.ahead ?? []],
};
/** What it can do: how the block says it, and how the log does. */
export const HAPPENINGS = {
  left: [p('starts indicating left'), p('{who} started indicating left')],
  right: [p('starts indicating right'), p('{who} started indicating right')],
  quiet: [p('stops indicating'), p('{who} stopped indicating')],
  slowing: [p('slows down'), p('{who} slowed down')],
  stopped: [p('stops'), p('{who} stopped')],
  moves: [p('moves off'), p('{who} moved off')],
  appears: [p('appears'), p('{who} appeared')],
  leaves: [p('goes out of sight'), p('{who} went out of sight')],
  flashing: [p('turns on flashing lights'), p('{who} turned on flashing lights')],
};
const LASTING = ['left', 'right', 'slowing', 'stopped', 'flashing'];

export const freshEvents = () => ({ watched: new Map(), true: new Map(), timers: new Map(), glow: [] });

/**
 * Compares every vehicle in view with how it was. Something it is already doing when it comes
 * into view counts as happening then, so that a program does not miss it.
 */
function look(places, sensors, watched) {
  const { time } = sensors;
  const news = [];
  for (const from of places) {
    for (const o of WATCHED[from][1](sensors)) {
      if (!o) continue;
      const key = `${from} ${o.who}`;
      const tell = (what) => news.push({ from, what, key });
      let w = watched.get(key);
      if (!w) {
        watched.set(key, w = { on: {} });
        tell('appears');
      }
      for (const what of LASTING) {
        if (!STATES[what][0](o)) continue;
        const already = w.now && STATES[what][0](w.now);
        if (!already && !(time - w.on[what] < SETTLE)) tell(what);
        w.on[what] = time;
      }
      if (w.now?.stopped && !o.stopped) tell('moves');
      if (w.now?.signal && !o.signal) tell('quiet');
      Object.assign(w, { from, now: o, seen: time });
    }
  }
  for (const [key, w] of watched) {
    if (time - w.seen <= SETTLE) continue;
    news.push({ from: w.from, what: 'leaves', key });
    watched.delete(key);
  }
  return news;
}

/**
 * Runs everything that has just happened, once each, changing base in place.
 * Then does what "for the next … seconds" blocks want for now. Those are left to the caller to apply,
 * as rules that come after the program's own.
 */
export function runEvents(events, sensors, base, state, memory, count, functions) {
  if (events.length > EVENT_LIMIT) throw new Error(p('This program has too many events.'));
  const { watched, timers } = state;
  const { time } = sensors;
  const t = speaker(sensors.language);
  const result = { because: [], did: [], said: null };
  const taken = new Set();
  const seen = (key) => () => watched.get(key)?.now ?? null;
  const go = (id, because, list, key, inputs) => {
    const r = run(list, sensors, base, memory, { taken, count, timers, that: seen(key), key, functions, inputs });
    r.changed.forEach((c) => taken.add(c));
    state.glow.push({ ids: [id, ...r.ran], until: time + GLOW });
    result.because.push(because);
    result.did.push(...r.actions, ...r.notes);
    result.said ??= r.said;
  };

  const about = events.filter((e) => e.what);
  for (const { from, what } of about) {
    if (!Object.hasOwn(WATCHED, from) || !Object.hasOwn(HAPPENINGS, what)) throw new Error('Unknown event.');
  }
  const news = look(new Set(about.map((e) => e.from)), sensors, watched);
  for (const e of events) {
    if (e.what) {
      const n = news.find(({ from, what }) => from === e.from && what === e.what);
      if (n) go(e.id, t(HAPPENINGS[e.what][1], { who: t(WATCHED[e.from][0]) }), e.do, n.key);
      continue;
    }
    const { passed, reasons } = run([{ op: 'test', v: e.when }], sensors, {}, memory, { count, place: base.place, functions });
    const before = state.true.get(e.id);
    state.true.set(e.id, { passed, at: passed ? time : before?.at });
    if (passed && !before?.passed && !(time - before?.at < SETTLE)) go(e.id, reasons[0], e.do);
  }

  for (const [name, timer] of [...timers]) {
    if (timer.kind === 'after' && time >= timer.at) {
      timers.delete(name);
      go(timer.id, t('{seconds} passed', { seconds: timer.seconds }), timer.do, timer.key, timer.inputs);
    } else if (timer.kind === 'for' && time >= timer.at) {
      timers.delete(name);
    }
  }
  state.glow = state.glow.filter((g) => g.until > time);
  return result;
}

/** The "for the next … seconds" blocks at work, newest first. */
export const lasting = ({ timers, watched }, language) => [...timers].filter(([, { kind }]) => kind === 'for').reverse()
  .map(([, { id, seconds, do: list, key, inputs }]) => ({
    id, reason: speaker(language)('for {seconds}', { seconds }), do: list, that: () => watched.get(key)?.now ?? null, key, inputs,
  }));
