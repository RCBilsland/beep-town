// Gears: automatic changes nothing, and manual rewards choosing well.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { GEARBOXES, limitOf, pull, CHANGE } from '../src/sim/gearbox.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { n, speed, drive, bumps, offRoad, pushedIn, town } from './helpers.js';
import { compileExample, compileBlocks } from './advanced-checks.js';

const MPH = 27;
const shift = (to) => ({ id: `g${to}`, op: 'shift', to });
const free = (start, more) => ({ start, tick: [], rules: [], events: [], auto: true, ...more });
const when = (fn, part, to) => ({ id: `w${to}`, op: 'if', else: [], branches: [{
  when: { op: 'compare', fn, a: { op: 'revs' }, b: { op: 'math', fn: 'MULTIPLY', a: { op: 'red' }, b: n(part) } }, do: [shift(to)] }] });

/** Drives alone on the straight road, and returns the car. */
function run(program, seconds, model = 'sedan-cockpit', each) {
  const sim = new Sim();
  sim.traffic = [];
  const car = sim.addCar({ name: 'a', model, program });
  drive(sim, seconds, () => each?.(car, sim));
  assert.equal(car.error, null);
  return car;
}

test('every vehicle has a gearbox', () => {
  assert.deepEqual(Object.keys(GEARBOXES).sort(), Object.keys(VEHICLES).sort());
  for (const b of Object.values(GEARBOXES)) assert.equal(limitOf(b, b.gears - 1), 1, 'the top gear reaches the top speed');
});

test('a car left in automatic drives exactly as one told to be automatic', () => {
  const route = (more) => run({ tick: [...town(30).tick, ...more] }, 20);
  const a = route([]);
  const b = route([shift('auto')]);
  assert.deepEqual([a.x, a.z, a.speed], [b.x, b.z, b.speed]);
  assert.equal(a.manual, false);
  assert.ok(a.gear > 0, 'it changed gear by itself');
});

test('a low gear pulls away harder, but cannot go fast', () => {
  const at = (gear, seconds) => run(free([speed(40), shift(gear)]), seconds).speed * MPH;
  assert.ok(at(1, 0.2) > at('auto', 0.2), 'first gear is quickest at the start');
  assert.ok(at(4, 0.5) < at('auto', 0.5) / 2, 'a high gear hardly pulls');
  const { top } = VEHICLES['sedan-cockpit'];
  const first = at(1, 4);
  assert.ok(first > top * 0.18 && first <= top * limitOf(GEARBOXES['sedan-cockpit'], 0) + 0.01, `first gear reaches ${first}`);
});

test('a gear that is too low slows the car', () => {
  const car = run(free([speed(40), shift('auto'), { id: 'l', op: 'after', seconds: n(1.8), do: [shift(1)] }]), 1.8);
  const before = car.speed;
  const later = run(free([speed(40), shift('auto'), { id: 'l', op: 'after', seconds: n(1.8), do: [shift(1)] }]), 2.6);
  assert.ok(later.speed < before - 0.2, `${before} to ${later.speed}`);
});

test('each change takes a moment, and asking again and again does not skip gears', () => {
  const seen = [];
  run({ tick: [speed(40), { id: 'f', op: 'follow' }, shift('up')] }, 1, 'sedan-cockpit', (car, sim) => {
    if (car.gear !== seen.at(-1)?.gear) seen.push({ gear: car.gear, time: sim.time });
  });
  assert.deepEqual(seen.map((s) => s.gear), seen.map((_, i) => i + seen[0].gear));
  for (let i = 2; i < seen.length; i++) assert.ok(seen[i].time - seen[i - 1].time >= CHANGE - 0.02);
});

test('taking the gear blocks away goes back to automatic', () => {
  const sim = new Sim();
  sim.traffic = [];
  const car = sim.addCar({ name: 'a', program: { tick: [speed(30), { id: 'f', op: 'follow' }, shift(1)] } });
  drive(sim, 1);
  assert.equal(car.manual, true);
  car.program = { tick: [speed(30), { id: 'f', op: 'follow' }, { id: 'v', op: 'set', key: 'g', name: 'g', v: { op: 'gear' } }] };
  drive(sim, 2);
  assert.equal(car.manual, false);
  assert.ok(car.gear > 0);
});

test('changing at the right revs is a little quicker than automatic', () => {
  const timeTo = (program) => {
    let when = null;
    run(program, 6, 'sedan-cockpit', (car, sim) => { if (car.speed * MPH >= 35) when ??= sim.time; });
    return when;
  };
  const auto = timeTo({ tick: [speed(38), { id: 'f', op: 'follow' }] });
  const good = timeTo({ tick: [speed(38), { id: 'f', op: 'follow' }, when('GT', 0.9, 'up')] });
  const poor = timeTo({ tick: [speed(38), { id: 'f', op: 'follow' }, shift(4)] });
  assert.ok(good < auto, `${good} against ${auto}`);
  assert.ok(poor > auto * 1.3, `${poor} against ${auto}`);
});

test('the example changes gear in every kind of vehicle, and drives cleanly', () => {
  const program = compileExample('gears');
  for (const model of ['sedan-cockpit', 'firetruck', 'tractor', 'race', 'race-future']) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', model, program });
    const used = new Set();
    drive(sim, 60, () => used.add(car.gear));
    assert.equal(car.error, null);
    assert.equal(car.manual, true, model);
    assert.ok(GEARBOXES[model].gears === 1 || used.size > 1, `${model} used ${[...used]}`);
    assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0], model);
    assert.ok(car.lap.distance > 0 || car.laps.length > 0, model);
  }
});

test('the blocks compile, and nonsense gears are refused', () => {
  const one = (block) => compileBlocks({ type: 'car_tick', inputs: { DO: { block } } }).tick[0];
  assert.equal(one({ type: 'car_gear', fields: { GEAR: '3' } }).to, 3);
  assert.equal(one({ type: 'car_gear', fields: { GEAR: 'auto' } }).to, 'auto');
  assert.equal(one({ type: 'car_shift', fields: { WAY: 'down' } }).to, 'down');
  for (const to of [0, 7, 1.5, 'constructor', '2']) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: { tick: [shift(to)] } });
    drive(sim, 0.2);
    assert.match(car.error, /Unknown gear/);
  }
  assert.ok(pull(GEARBOXES.race, 5, 0.05) < 0.3);
});
