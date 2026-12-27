import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, CAR_LENGTH, MPH } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { run } from '../src/sim/interpreter.js';
import { gap, speed, follow, turn, drive } from './helpers.js';

const lights = (on) => ({ id: 'l', op: 'lights', on });
const nearIs = (from, state) => ({ op: 'nearIs', from, state });
const near = (from, what) => ({ op: 'near', from, what });
const read = (value, sensors) => {
  const memory = new Map();
  run([{ id: 'v', op: 'set', key: 'x', name: 'x', v: value }], sensors, {}, memory);
  return memory.get('x').v;
};
const STATES = ['left', 'right', 'none', 'slowing', 'stopped', 'flashing', 'emergency', 'long', 'there'];

/** An empty town with two programmed cars on one straight, A behind B. */
function trio(models = {}, programs = {}) {
  const sim = new Sim();
  const add = (name, lane, start) => sim.addCar({ name, lane, start, model: models[name] ?? 'sedan-cockpit', program: programs[name] ?? { tick: [] } });
  const cars = { a: add('a', 1, 22), b: add('b', 1, 23) };
  sim.traffic = [];
  return { sim, ...cars };
}

test('the vehicles ahead and behind are seen, with the gap between bumpers', () => {
  const { sim, a, b } = trio({ a: 'ambulance' });
  drive(sim, 0.1);
  const space = (Math.hypot(a.x - b.x, a.z - b.z) - VEHICLES.ambulance.half[1] - VEHICLES['sedan-cockpit'].half[1]) / CAR_LENGTH;
  assert.ok(Math.abs(a.sensors.near.ahead.lengths - space) < 0.1);
  assert.ok(Math.abs(b.sensors.near.behind.lengths - space) < 0.1);
  assert.equal(a.sensors.near.behind, null);
  assert.equal(b.sensors.near.ahead, null);
  assert.equal(read(nearIs('behind', 'emergency'), b.sensors), true);
  assert.equal(read(nearIs('behind', 'long'), b.sensors), true);
  assert.equal(read(nearIs('ahead', 'emergency'), a.sensors), false);
  assert.equal(read(nearIs('ahead', 'stopped'), a.sensors), true);
});

test('an indicating or slowing vehicle ahead is noticed', () => {
  const { sim, a, b } = trio({}, { a: { tick: [speed(20), follow] }, b: { tick: [speed(20), follow, turn('left')] } });
  let indicating = 0;
  drive(sim, 6, () => { if (read(nearIs('ahead', 'left'), a.sensors)) { indicating++; assert.equal(b.edge && a.sensors.near.ahead.signal, 'left'); } });
  assert.ok(indicating > 10);
  const other = trio({}, { a: { tick: [] }, b: { tick: [] } });
  other.b.speed = 1;                     // rolling, with no program driving it on
  drive(other.sim, 0.2);
  assert.equal(read(nearIs('ahead', 'slowing'), other.a.sensors), true);
  drive(other.sim, 2);
  assert.equal(read(nearIs('ahead', 'slowing'), other.a.sensors), false);
});

test('oncoming traffic is seen on the other side of the road only', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: gap() });
  let seen = 0;
  drive(sim, 60, () => {
    const o = car.sensors.near.oncoming;
    if (!o) return;
    seen++;
    const match = sim.traffic.filter((v) => Math.cos(v.heading - car.heading) < -0.5 && Math.abs(v.speed * MPH - o.mph) < 3);
    assert.ok(match.length > 0 && o.lengths >= 0 && o.lengths <= 8);
  });
  assert.ok(seen > 100);
});

test('only emergency vehicles can flash, and others can tell', () => {
  for (const model of Object.keys(VEHICLES)) {
    const { sim, a, b } = trio({ b: model }, { b: { tick: [lights(true)] } });
    drive(sim, 0.2);
    const has = ['police', 'tractor-police', 'ambulance', 'firetruck'].includes(model);
    assert.equal(b.lights, has, model);
    assert.equal(read(nearIs('ahead', 'flashing'), a.sensors), has, model);
    assert.equal(read({ op: 'flashing' }, a.sensors) < 12, has, model);
    b.program = { tick: [lights(false)] };
    drive(sim, 0.2);
    assert.equal(b.lights, false);
    b.program = { tick: [lights(true)] };
    drive(sim, 0.2);
    sim.reset();
    assert.equal(b.lights, false, 'off after a restart');
  }
});

test('with nobody near, every sense gives a safe answer', () => {
  for (const sensors of [{}, { near: { ahead: null, behind: null, oncoming: null }, flashing: 12 }]) {
    for (const from of ['ahead', 'behind', 'oncoming']) {
      for (const state of STATES) assert.equal(read(nearIs(from, state), sensors), false);
      assert.equal(read(near(from, 'lengths'), sensors), 8);
      assert.equal(read(near(from, 'mph'), sensors), 0);
    }
  }
  assert.throws(() => read(nearIs('ahead', 'constructor'), {}), /Unknown block/);
});
