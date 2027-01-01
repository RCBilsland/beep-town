// Where the Simple rules stop each vehicle at traffic lights and level crossings.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_LENGTH, MPH, Sim, TICK } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { lightAt } from '../src/sim/lights.js';
import { brake, bumps, drive, jumped, speed } from './helpers.js';

const rules = ['close', 'shut', 'light', 'giveWay'].map((when) => ({ id: when, when, do: [{ ...brake, id: `b${when}` }] }));
const RUN_UP = 3.2;

/** Sends a car towards a line on a road, again and again, and returns how far from it the car stopped each time, in vehicle lengths. */
function approaches(map, model, mph, lineOn, times, apart) {
  const sim = new Sim({ map, side: 'left' });
  sim.traffic = [];
  const car = sim.addCar({ name: 'a', model, program: { start: [speed(mph)], tick: [], auto: true, rules } });
  const edge = sim.map.edges.find((e) => e.kind === 'road' && lineOn(e) > RUN_UP);
  const line = lineOn(edge);
  const stops = [];
  for (let k = 0; k < times; k++) {
    car.wait = Infinity;
    drive(sim, apart);
    const [x, z] = edge.path.at(line - RUN_UP);
    const { dir } = edge.path.nearest(x, z);
    Object.assign(car, { x, z, heading: Math.atan2(...dir), speed: Math.min(mph, VEHICLES[model].top) / MPH, wait: 0 });
    for (let i = 0; i < 8 / TICK; i++) {
      sim.tick();
      const left = line - car.s - VEHICLES[model].half[1];
      if (i > 20 && (car.edge !== edge || left < -0.5)) break;
      if (i > 20 && car.speed < 0.01) {
        stops.push(left / CAR_LENGTH);
        break;
      }
    }
  }
  assert.deepEqual([jumped(car), bumps(car), car.error], [0, 0, null], `${model} at ${mph} mph on ${map}`);
  return stops;
}

for (const mph of [25, 40]) {
  test(`every vehicle stops just short of a traffic light at ${mph} mph`, () => {
    for (const model of Object.keys(VEHICLES)) {
      const stops = approaches('city', model, mph, (e) => (e.light ? e.line : 0), 10, 2.1);
      assert.ok(stops.length >= 3, `${model} stopped ${stops.length} times`);
      for (const left of stops) assert.ok(left > 0.55 && left < 0.75, `${model} at ${mph} mph stopped ${left.toFixed(2)} lengths from the line`);
    }
  });

  test(`every vehicle stops just short of a closed level crossing at ${mph} mph`, () => {
    for (const model of Object.keys(VEHICLES)) {
      const stops = approaches('railway', model, mph, (e) => e.rails?.[0]?.line ?? 0, 16, 1.3);
      assert.ok(stops.length >= 1, `${model} did not stop`);
      // nearer only where the lights start at the last moment that it could still stop
      for (const left of stops) assert.ok(left > 0.25 && left < 0.75, `${model} at ${mph} mph stopped ${left.toFixed(2)} lengths from the barrier`);
    }
  });
}

test('a light that turns amber too late to stop is passed, and not on red', () => {
  const sim = new Sim({ map: 'city', side: 'left' });
  sim.traffic = [];
  const car = sim.addCar({ name: 'a', model: 'garbage-truck', program: { start: [speed(40)], tick: [], auto: true, rules } });
  const edge = sim.map.edges.find((e) => e.kind === 'road' && e.light && e.line > 2);
  car.wait = Infinity;
  while (lightAt(edge.light, sim.time).state !== 'green' || lightAt(edge.light, sim.time).seconds > 0.1) sim.tick();
  const [x, z] = edge.path.at(edge.line - VEHICLES['garbage-truck'].half[1] - 0.4);
  const { dir } = edge.path.nearest(x, z);
  Object.assign(car, { x, z, heading: Math.atan2(...dir), speed: 40 / MPH, wait: 0 });
  let slowest = Infinity;
  drive(sim, 0.6, () => { slowest = Math.min(slowest, car.speed * MPH); });
  assert.ok(car.edge !== edge && slowest > 35, `slowed to ${slowest.toFixed(0)} mph`);
  assert.equal(jumped(car), 0);
});
