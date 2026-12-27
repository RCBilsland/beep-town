// Programs that set their own indicators.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { INDICATE } from '../src/sim/interpreter.js';
import { n, speed, brake, turn, exit, follow, town, drive, bumps, offRoad, pushedIn } from './helpers.js';
import { compileBlocks } from './advanced-checks.js';

const signal = (way) => ({ id: way, op: 'signal', way });
const signals = (program, seconds = 40) => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program });
  const seen = new Set();
  drive(sim, seconds, () => seen.add(car.signal));
  assert.equal(car.error, null);
  return { car, seen: [...seen] };
};

test('a car indicates automatically unless its program says otherwise', () => {
  const route = [turn('left'), exit(2)];
  assert.deepEqual(new Set(signals(town(25, ...route)).seen), new Set([null, 'left']));
  assert.deepEqual(new Set(signals(town(25, ...route, signal('auto'))).seen), new Set([null, 'left']));
  assert.deepEqual(signals(town(25, ...route, signal('off'))).seen, [null]);
  const { car, seen } = signals(town(25, ...route, signal('right')));
  assert.ok(seen.includes('right') && !seen.includes('left'));
  // a wrong signal does not change where the car goes
  assert.ok(car.trip.turnedOff > 0);
  assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
});

test('a rule can indicate for as long as it applies, and a timer for a while', () => {
  const careful = [{ id: 'c', when: 'close', do: [brake] }, { id: 'g', when: 'giveWay', do: [brake] }];
  const { seen } = signals({ start: [speed(25), signal('off'), turn('left')], tick: [], events: [], auto: true,
    rules: [...careful, { id: 'j', when: 'junction', do: [signal('left')] }] });
  assert.deepEqual(new Set(seen), new Set([null, 'left']));
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', start: 21, program: { start: [{ id: 'f', op: 'for', seconds: n(1), do: [signal('right')] }], tick: [], rules: [], events: [], auto: true } });
  drive(sim, 0.5);
  assert.equal(car.signal, 'right');
  drive(sim, 1);
  assert.equal(car.signal, null);
});

test('other programs see the signal and can react to it', () => {
  const sim = new Sim();
  sim.addCar({ name: 'front', start: 22, program: { tick: [speed(15), signal('left'), follow] } });
  const back = sim.addCar({ name: 'back', start: 21, program: { start: [speed(15)], tick: [], rules: [], auto: true,
    events: [{ id: 'e', from: 'ahead', what: 'left', do: [{ id: 's', op: 'say', text: 'Turning?' }] }] } });
  sim.traffic = [];
  let said = false;
  drive(sim, 2, () => { said ||= back.said === 'Turning?'; });
  assert.equal(back.sensors.near.ahead.signal, 'left');
  assert.ok(said);
});

test('every choice in the block compiles, and nonsense is refused', () => {
  for (const WAY of Object.keys(INDICATE)) {
    const { tick } = compileBlocks({ type: 'car_tick', inputs: { DO: { block: { type: 'car_indicate', fields: { WAY } } } } });
    assert.equal(tick[0].way, WAY);
  }
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [signal('constructor')] } });
  drive(sim, 0.2);
  assert.match(car.error, /Unknown signal/);
});
