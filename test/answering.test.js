// A programmed emergency vehicle that is sent to emergencies.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { answerCalls, readRoute, drive, bumps, offRoad, pushedIn } from './helpers.js';

const models = Object.keys(VEHICLES).filter((id) => VEHICLES[id].beacons);
const run = (model, program, { trafficShift = 0, seconds = 60, answer, empty = false } = {}) => {
  const sim = new Sim({ trafficShift });
  const car = sim.addCar({ name: 'a', model, program });
  sim.setEmergencies(true, { answer });
  if (empty) sim.traffic = [];          // nobody to queue behind
  drive(sim, seconds);
  assert.equal(car.error, null);
  return { sim, car };
};
const without = (op, program = answerCalls(25)) => ({ tick: program.tick.filter((s) => s.op !== op) });

for (const model of models) {
  test(`${VEHICLES[model].name} can answer calls cleanly, wherever the traffic starts`, () => {
    for (const trafficShift of [0, 0.9, 1.8, 2.7, 3.6]) {
      const { car } = run(model, answerCalls(25), { trafficShift, seconds: 110 });
      assert.ok(car.trip.answered >= 3, `shift ${trafficShift}: ${car.trip.answered}`);
      assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0], `shift ${trafficShift}`);
    }
  });
}

test('a program can read the way for itself', () => {
  const a = run('ambulance', answerCalls(25)).car;
  const b = run('ambulance', answerCalls(25, readRoute)).car;
  assert.ok(a.trip.answered >= 2);
  assert.deepEqual([b.x, b.z, b.trip.answered], [a.x, a.z, a.trip.answered]);
});

test('a call is not answered without flashing lights, or without stopping', () => {
  assert.equal(run('ambulance', without('lights'), { empty: true }).car.trip.answered, 0);
  const passing = { tick: answerCalls(25).tick.map((s) => (s.op === 'if'
    ? { ...s, branches: [{ ...s.branches[0], when: { op: 'compare', fn: 'LT', a: { op: 'ahead' }, b: { op: 'num', v: 2 } } }] } : s)) };
  assert.equal(run('ambulance', passing, { empty: true }).car.trip.answered, 0);
  assert.ok(run('ambulance', answerCalls(25), { empty: true }).car.trip.answered >= 2);
});

test('calls go to the traffic when the car is not an emergency vehicle, or is not meant to answer', () => {
  for (const [model, answer] of [['sedan-cockpit', true], ['ambulance', false]]) {
    const { sim, car } = run(model, without('lights'), { seconds: 6, answer });
    assert.ok(sim.traffic.includes(sim.call.vehicle), model);
    assert.equal(car.sensors.emergency, null);
  }
});

test('the distance to the emergency only falls while the way is followed', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', model: 'ambulance', program: answerCalls(25) });
  sim.setEmergencies(true);
  let last = null;
  let call = null;
  let calls = 0;
  drive(sim, 60, () => {
    const now = car.sensors.emergency;
    if (!now || sim.call !== call) { call = sim.call; last = null; calls += call ? 1 : 0; return; }
    if (last !== null) assert.ok(now.lengths <= last + 0.6, `${last} then ${now.lengths}`);
    last = now.lengths;
  });
  assert.ok(calls >= 2);
});
