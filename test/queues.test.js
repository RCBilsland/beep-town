// Finding a way round the queues, so that not everyone joins the same one.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { CHALLENGES, progress } from '../src/challenges.js';
import { brake, bumps, deliverTo, drive, head } from './helpers.js';

const EAST = Math.PI / 2;

/** Which exit of the roundabout a car on Elm Lane takes to get to the shop, with cars standing at these places on High Street. */
function exitWith(...queue) {
  const sim = new Sim({ map: 'town' });
  const places = [[2.5, 2.875], ...queue.map((x) => [x, 5.875])];
  const cars = places.map((_, i) => sim.addCar({ name: `c${i}`, program: { tick: [head('shop'), brake] } }));
  sim.traffic = [];
  cars.forEach((car, i) => {
    const [x, z] = places[i];
    Object.assign(car, { x, z, heading: EAST, ...sim.map.findEdge(x, z, 1, 0) });
  });
  drive(sim, 0.5);
  return cars[0].sensors.wayTo('shop').exit;
}

test('a car takes the shortest way, or the other way round if there is a queue on it', () => {
  assert.equal(exitWith(), 3);
  assert.equal(exitWith(5.8), 3, 'one car outside the shop is not a queue');
  assert.equal(exitWith(5.8, 5.4, 5), 2);
});

test('a queue beyond the place it is going to does not matter', () => {
  assert.equal(exitWith(7.3, 6.9, 6.5), 3);
});

test('a full Town keeps delivering', () => {
  const challenge = CHALLENGES.find((c) => c.id === 'round-town');
  const sim = new Sim({ map: 'town' });
  const cars = Array.from({ length: sim.map.most }, (_, i) => ({ name: `c${i}`, model: 'sedan-cockpit', program: deliverTo(...challenge.addresses) }));
  const waiting = [...cars];
  const done = new Set();
  drive(sim, 240, () => {
    if (waiting.length && sim.enter(waiting[0])) waiting.shift();
    if (sim.ticks % 6) return;
    for (const car of [...sim.cars]) {
      if (progress(challenge, car, sim.map).done) done.add(car.name);
      if (sim.time - car.movedAt > 30) sim.leave(car);      // as the server does
    }
  });
  for (const car of cars) assert.equal(bumps(car), 0, car.name);
  const stops = cars.reduce((sum, car) => sum + car.trip.stops.length, 0);
  assert.ok(done.size >= 9, `${done.size} finished`);
  assert.ok(stops >= 105, `${stops} stops`);
});
