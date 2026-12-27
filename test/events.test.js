// Advanced events: things that happen once, and timers.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { runEvents, freshEvents, WATCHED, HAPPENINGS } from '../src/sim/events.js';
import { n, speed, brake, turn, exit, drive, bumps, offRoad, pushedIn } from './helpers.js';
import { compileExample, compileBlocks } from './advanced-checks.js';

const add = (key, v = n(1)) => ({ id: `set ${key}`, op: 'set', key, name: key, v: { op: 'math', fn: 'ADD', a: { op: 'get', key, name: key }, b: v } });
const on = (from, what, ...then) => ({ id: `${from} ${what}`, from, what, do: then });
const timer = (op, seconds, ...then) => ({ id: op, op, seconds: n(seconds), do: then });
const car = { who: 1, lengths: 3, mph: 20, signal: null, slowing: false, stopped: false, flashing: false };

/** Shows an event list a series of [time, what is ahead] and returns what each one did. */
function show(events, ...steps) {
  const state = freshEvents();
  const memory = new Map();
  return steps.map(([time, ahead, more]) => runEvents(events, { time, near: { ahead }, ...more }, {}, state, memory, { steps: 0 }).because.length);
}

test('each happening is noticed once', () => {
  const left = { ...car, signal: 'left' };
  assert.deepEqual(show([on('ahead', 'left', brake)], [0, car], [0.05, left], [0.1, left], [1, left], [2, car], [3, left]), [0, 1, 0, 0, 0, 1]);
  assert.deepEqual(show([on('ahead', 'quiet', brake)], [0, left], [1, left], [2, car], [3, car]), [0, 0, 1, 0]);
  const stopped = { ...car, stopped: true };
  assert.deepEqual(show([on('ahead', 'stopped', brake)], [0, car], [1, stopped], [2, stopped]), [0, 1, 0]);
  assert.deepEqual(show([on('ahead', 'moves', brake)], [0, stopped], [1, car], [2, car]), [0, 1, 0]);
  assert.deepEqual(show([on('ahead', 'appears', brake)], [0, null], [1, car], [2, car], [2.1, { ...car, who: 2 }]), [0, 1, 0, 1]);
  assert.deepEqual(show([on('ahead', 'leaves', brake)], [0, car], [0.2, null], [0.3, car], [0.6, null], [0.9, null], [1.5, null]), [0, 0, 0, 0, 1, 0]);
});

test('a vehicle already doing it when first seen counts, and a flicker does not', () => {
  const slow = { ...car, slowing: true };
  assert.deepEqual(show([on('ahead', 'slowing', brake)], [0, slow], [0.1, car], [0.2, slow], [0.3, car], [1, slow]), [1, 0, 0, 0, 1]);
});

test('any vehicle on that side can cause an event, and "that vehicle" is the one that did', () => {
  const state = freshEvents();
  const memory = new Map();
  const events = [{ ...on('right', 'left', { id: 'x', op: 'set', key: 'x', name: 'x', v: { op: 'that', what: 'seconds' } }) }];
  const at = (time, ...right) => runEvents(events, { time, others: { right } }, {}, state, memory, { steps: 0 });
  const [a, b] = [{ ...car, who: 1, seconds: 1 }, { ...car, who: 2, seconds: 4 }];
  at(0, a, b);
  const r = at(0.1, a, { ...b, signal: 'left', seconds: 3.5 });
  assert.equal(memory.get('x').v, 3.5);
  assert.deepEqual([r.because, r.did], [['a vehicle from the right started indicating left'], ['set x to 3.5']]);
  at(0.2, { ...b, signal: 'left', seconds: 3 }, a);   // now the nearer of the two: still the same moment
  assert.equal(memory.get('x').v, 3.5);
});

test('a condition runs its blocks each time it becomes true', () => {
  const events = [{ id: 'w', when: { op: 'compare', fn: 'LT', a: { op: 'ahead' }, b: n(3) }, do: [add('times')] }];
  const go = (time, ahead) => [time, null, { ahead }];
  assert.deepEqual(show(events, go(0, 5), go(0.05, 2), go(0.1, 2), go(1, 5), go(2, 2)), [0, 1, 0, 0, 1]);
  assert.deepEqual(show([{ id: 'w', when: null, do: [brake] }], go(0, 5)), [0], 'an empty block never happens');
});

/** A car on a straight road by itself. */
const alone = (program) => {
  const sim = new Sim();
  const c = sim.addCar({ name: 'a', start: 21, program: { start: [], tick: [], rules: [], events: [], auto: true, ...program } });
  sim.traffic = [];
  return [sim, c];
};

test('timers wait, last and end', () => {
  const [sim, c] = alone({ start: [speed(20), timer('after', 1, add('done'), timer('for', 1, speed(8)))] });
  const at = (seconds) => { drive(sim, seconds); return [c.command.mph, c.memory.get('done')?.v ?? 0]; };
  assert.deepEqual(at(0.9), [20, 0]);
  assert.deepEqual(at(0.3), [8, 1]);
  assert.deepEqual(at(1.2), [20, 1]);
  assert.equal(c.error, null);
  assert.ok(c.log.some((e) => e.because[0] === '1 second passed'));
  // in a loop, only one is ever waiting
  const [again, d] = alone({ tick: [timer('after', 0.5, add('done'))], auto: false });
  drive(again, 3.2);
  assert.ok(Math.abs(d.memory.get('done').v - 6) <= 1);
  sim.reset();
  assert.equal(c.events.timers.size, 0);
});

test('"whenever" rules come before "for the next seconds"', () => {
  const [sim, c] = alone({ start: [speed(20), timer('for', 5, speed(30))], rules: [{ id: 'r', when: 'close', do: [brake] }] });
  drive(sim, 0.5);
  assert.equal(c.command.mph, 30);
  sim.addCar({ name: 'b', start: 21.5, program: { tick: [] } });
  c.program.start = [speed(20), timer('for', 5, speed(30))];
  drive(sim, 0.5);
  assert.equal(c.command.brake, true);
});

test('events are noticed in real traffic', () => {
  const sim = new Sim();
  const counts = Object.keys(WATCHED).flatMap((from) => Object.keys(HAPPENINGS).filter((w) => w !== 'flashing').map((what) => [from, what]));
  const c = sim.addCar({ name: 'a', program: {
    start: [speed(25), turn('left'), exit(2)], tick: [], auto: true,
    rules: [{ id: 'c', when: 'close', do: [brake] }, { id: 'g', when: 'giveWay', do: [brake] }],
    events: counts.slice(0, 48).map(([from, what]) => on(from, what, add(`${from} ${what}`))),
  } });
  drive(sim, 240);
  assert.equal(c.error, null);
  assert.deepEqual([bumps(c), offRoad(c), pushedIn(c)], [0, 0, 0]);
  const times = (key) => c.memory.get(key)?.v ?? 0;
  for (const key of ['ahead appears', 'ahead slowing', 'ahead left', 'behind appears', 'oncoming appears', 'right appears', 'left appears', 'ahead leaves']) {
    assert.ok(times(key) > 0 && times(key) < 150, `${key}: ${times(key)}`);
  }
});

test('the example drives cleanly and reacts', () => {
  const sim = new Sim();
  const c = sim.addCar({ name: 'a', program: compileExample('events') });
  const said = new Set();
  drive(sim, 180, () => c.said && said.add(c.said));
  assert.equal(c.error, null);
  assert.deepEqual([bumps(c), offRoad(c), pushedIn(c)], [0, 0, 0]);
  assert.ok(said.size >= 2, [...said].join());
});

test('every choice in the event blocks compiles, and nonsense stops only its own car', () => {
  for (const FROM of Object.keys(WATCHED)) for (const WHAT of Object.keys(HAPPENINGS)) {
    const [e] = compileBlocks({ type: 'car_when_vehicle', fields: { FROM, WHAT } }).events;
    assert.deepEqual([e.from, e.what], [FROM, WHAT]);
  }
  for (const events of [[null], [on('constructor', 'left')], [on('ahead', 'constructor')], Array(51).fill(on('ahead', 'left')), [{ id: 'w', when: { op: 'x' }, do: [] }]]) {
    const [sim, c] = alone({ events });
    drive(sim, 1);
    assert.ok(c.error);
  }
});
