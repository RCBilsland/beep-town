import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { run, STEP_LIMIT } from '../src/sim/interpreter.js';
import { mapFor } from '../src/sim/maps.js';
import { answerCalls } from './helpers.js';

const { lanes, onRoad } = mapFor('town');

const n = (v) => ({ op: 'num', v });
const speed = (v) => ({ id: 's', op: 'speed', v: n(v) });
const follow = { id: 'f', op: 'follow' };
const gap = (steer = follow, mph = 30) => ({ tick: [
  { id: 'i', op: 'if', branches: [{ when: { op: 'compare', fn: 'LT', a: { op: 'ahead' }, b: n(2) }, do: [{ id: 'b', op: 'brake' }] }], else: [speed(mph)] },
  steer,
] });
const drive = (sim, seconds) => { for (let i = 0; i < seconds / TICK; i++) sim.tick(); };
const quiet = (sim) => { sim.traffic = []; return sim; };

test('both lanes stay on the road', () => {
  for (const lane of lanes) for (let s = 0; s < lane.length; s += 0.05) assert.ok(onRoad(...lane.at(s)));
});

test('following the lane keeps the car on an empty road at 30 mph, both ways', () => {
  for (const lane of [0, 1]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', lane, program: { tick: [speed(30), follow] } });
    quiet(sim);
    let worst = 0;
    for (let i = 0; i < 70 / TICK; i++) { sim.tick(); worst = Math.max(worst, lanes[lane].nearest(car.x, car.z).d); }
    console.log('lane', lane, 'worst distance from lane centre', worst.toFixed(3), car.laps);
    assert.ok(car.laps.length >= 2);
    assert.ok(car.laps.every((l) => l.bumps === 0 && l.offRoad === 0));
    assert.ok(worst < 0.09);
  }
});

test('driving without looking bumps into traffic', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [speed(30), follow] } });
  drive(sim, 60);
  assert.ok(car.lap.bumps + car.laps.reduce((t, l) => t + l.bumps, 0) > 0);
});

test('too fast for the bends leaves the lane', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [speed(60), follow] } });
  quiet(sim);
  drive(sim, 30);
  assert.ok(car.lap.offRoad + car.laps.reduce((t, l) => t + l.offRoad, 0) > 0);
});

test('several programmed cars share one world', () => {
  const sim = new Sim();
  const cars = [2, 8.2, 15, 21].map((start, i) => sim.addCar({ name: `c${i}`, start, program: gap() }));
  drive(sim, 120);
  for (const c of cars) assert.ok(c.laps.length >= 2 && c.laps.every((l) => l.bumps === 0), JSON.stringify(c.laps));
});

test('a world can have no traffic, for checking a program on empty roads', () => {
  for (const map of ['town', 'city']) {
    for (const emergencies of [false, true]) {
      const sim = new Sim({ map, empty: true });
      const car = sim.addCar({ name: 'a', program: gap() });
      sim.setEmergencies(emergencies);
      drive(sim, 40);
      assert.deepEqual([sim.vehicles, car.error, sim.call], [[car], null, null], map);
      assert.ok(car.speed > 0.1 || car.lap.distance > 5, map);
      sim.reset();
      assert.deepEqual(sim.vehicles, [car]);
    }
  }
  assert.ok(new Sim().traffic.length > 0);
});

test('an emergency vehicle can answer calls on empty roads', () => {
  const sim = new Sim({ empty: true });
  const car = sim.addCar({ name: 'a', model: 'ambulance', program: answerCalls(30) });
  sim.setEmergencies(true);
  drive(sim, 90);
  assert.equal(car.error, null);
  assert.ok(car.trip.answered > 0);
});

test('the same program always gives the same result', () => {
  const go = () => { const s = new Sim(); const c = s.addCar({ name: 'a', program: gap() }); drive(s, 40); return [c.x, c.z, c.heading]; };
  assert.deepEqual(go(), go());
});

test('programs are limited and unknown instructions are refused', () => {
  assert.throws(() => run(Array(STEP_LIMIT + 1).fill(follow), {}, {}), /too long/);
  for (const op of ['constructor', '__proto__', 'eval']) assert.throws(() => run([{ id: 'x', op }], {}, {}), /Unknown/);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [{ id: 'x', op: 'nope' }] } });
  drive(sim, 1);
  assert.match(car.error, /Unknown/);
});

test('unusual values stay within limits', () => {
  const c = { mph: 0, steer: 0 };
  run([{ op: 'speed', v: n(1e9) }, { op: 'steer', v: n(-1e9) }], {}, c);
  assert.deepEqual([c.mph, c.steer], [120, -100]);
  run([{ op: 'speed', v: { op: 'math', fn: 'DIVIDE', a: n(1), b: n(0) } }, { op: 'steer', v: null }], {}, c);
  assert.deepEqual([c.mph, c.steer], [0, 0]);
});

test('the log explains a decision', () => {
  const r = run(gap().tick, { ahead: 1.4, lane: 0, mph: 20 }, {});
  assert.deepEqual(r.reasons, ['vehicle ahead (1.40 lengths) is less than 2']);
  assert.deepEqual(r.actions, ['brake', 'follow the lane']);
});
