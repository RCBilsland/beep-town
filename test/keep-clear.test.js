// Keeping junctions clear, so that busy streets do not lock up.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { CHALLENGES, progress } from '../src/challenges.js';
import { brake, bumps, deliverTo, drive, exit, follow, turn } from './helpers.js';

const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;

/** A map with nobody there but these standing cars. */
function standing(map, cars) {
  const sim = new Sim({ map });
  // placed once all are there, as adding a car starts the world again
  const placed = cars.map(([name, , , , way, model = 'sedan-cockpit']) => sim.addCar({ name, model, program: { tick: [typeof way === 'number' ? exit(way) : turn(way), brake, follow] } }));
  sim.traffic = [];
  cars.forEach(([, x, z, heading], i) => Object.assign(placed[i], { x, z, heading, ...sim.map.findEdge(x, z, Math.sin(heading), Math.cos(heading)) }));
  drive(sim, 1);
  return placed;
}
/** The crossroads of the big city at 16, 5. */
const crossroads = (...cars) => standing('city', cars);
const queue = ['queue', 15.1, 5.1, WEST, 'straight'];
const straight = ['straight', 16.8, 5.1, WEST, 'straight'];
const across = ['across', 15.2, 4.9, EAST, 'right'];

test('the way is not clear while the road beyond is full and someone waits to cross', () => {
  const [, car, other] = crossroads(queue, straight, across);
  assert.equal(car.sensors.clear, false);
  assert.equal(other.sensors.clear, true, 'the one who waits may go');
});

test('the way is clear if nobody waits to cross, or there is room beyond', () => {
  assert.equal(crossroads(queue, straight)[1].sensors.clear, true);
  assert.equal(crossroads(straight, across)[0].sensors.clear, true);
});

// the roundabout of the town is at 4, 3: a car from the west takes its 2nd exit to go east
const roundabout = (...cars) => standing('town', cars);
const eastQueue = ['queue', 5.7, 2.875, EAST, 'straight'];
const fromWest = ['west', 2.25, 2.875, EAST, 2];
const fromSouth = (way) => ['south', 3.875, 4.75, Math.PI, way];

test('nobody joins a roundabout to leave by a full road, if someone is going another way', () => {
  const [, car, other] = roundabout(eastQueue, fromWest, fromSouth(1));
  assert.equal(car.edge.name, 'side road');
  assert.equal(car.sensors.clear, false);
  assert.equal(other.sensors.clear, true, 'the one going another way may go');
});

test('a car joins the roundabout if nobody would be blocked, or the road out has room', () => {
  assert.equal(roundabout(eastQueue, fromWest)[1].sensors.clear, true);
  assert.equal(roundabout(eastQueue, fromWest, fromSouth(3))[1].sensors.clear, true, 'both are going the same way');
  assert.equal(roundabout(fromWest, fromSouth(1))[0].sensors.clear, true);
});

test('a long vehicle that swings wide waits for a short one turning beside it', () => {
  const short = ['short', 20.87, 5.72, Math.PI, 'left'];
  const from = (model) => standing('city', [['turning', 20.35, 4.88, EAST, 'left', model], short])[0];
  assert.equal(from('firetruck').sensors.clear, false);
  assert.equal(from('sedan-cockpit').sensors.clear, true, 'two short ones fit beside each other');
});

test('a big city full of delivery rounds does not lock up', () => {
  const challenge = CHALLENGES.find((c) => c.id === 'round-city');
  const sim = new Sim({ map: 'city' });
  const waiting = Array.from({ length: sim.map.most }, (_, i) => ({ name: `c${i}`, model: 'sedan-cockpit', program: deliverTo(...challenge.addresses) }));
  const cars = [...waiting];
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
  assert.ok(done.size >= 4, `${done.size} finished`);
});
