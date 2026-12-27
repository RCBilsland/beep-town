// The buildings, and driving to them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js';
import { mapFor } from '../src/sim/maps.js';
import { visit, head, rounds, follow, speed, drive, bumps, offRoad, pushedIn } from './helpers.js';
import { compileExample } from './advanced-checks.js';

const { buildings, driveways, places: PLACES, tiles, trees, onRoad, edges, spots } = mapFor('town');
const places = Object.keys(PLACES);
const apart = ([ax0, az0, ax1, az1], [bx0, bz0, bx1, bz1]) => ax1 <= bx0 || bx1 <= ax0 || az1 <= bz0 || bz1 <= az0;

test('no building overlaps another, a road or a tree, and every model is there', () => {
  const roads = tiles.filter((t) => t.model.startsWith('roads/')).map(({ x, z, model }) => {
    const r = model.includes('roundabout') ? 1.5 : 0.5;
    return [x - r, z - r, x + r, z + r];
  });
  buildings.forEach((b, i) => {
    const name = `${b.model} at ${b.x}, ${b.z}`;
    for (const o of buildings.slice(i + 1)) assert.ok(apart(b.box, o.box), `${name} and ${o.model} at ${o.x}, ${o.z}`);
    for (const r of roads) assert.ok(apart(b.box, r), `${name} and the road at ${r}`);
    for (const t of trees) assert.ok(apart(b.box, [t.x - 0.1, t.z - 0.1, t.x + 0.1, t.z + 0.1]), `${name} and a tree`);
  });
  for (const { model } of [...buildings, ...driveways]) assert.ok(existsSync(new URL(`../public/models/${model}.glb`, import.meta.url)), model);
  for (const d of driveways) assert.ok(!onRoad(d.x, d.z));
});

test('every place has a building and a spot on each side of the road, clear of the next junction', () => {
  for (const id of places) {
    assert.ok(buildings.some((b) => b.x === PLACES[id].at[0] && b.z === PLACES[id].at[1]), id);
    assert.equal(spots[id].length, 2, id);
    for (const { edge, s } of spots[id]) assert.ok(edges.includes(edge) && s > 0.8 && edge.length - s > 0.8, `${id} ${s}`);
  }
});

for (const id of places) {
  test(`a car can drive to the ${PLACES[id].name} and stop there cleanly, wherever the traffic starts`, () => {
    for (const trafficShift of [0, 0.9, 1.8, 2.7, 3.6]) {
      const sim = new Sim({ trafficShift });
      const car = sim.addCar({ name: 'a', program: visit(25, head(id)) });
      drive(sim, 60);
      assert.equal(car.error, null);
      assert.deepEqual(car.trip.stops, [id], `shift ${trafficShift}`);
      assert.ok(Math.hypot(car.x - PLACES[id].road[0], car.z - PLACES[id].road[1]) < 0.8);
      assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0], `shift ${trafficShift}`);
    }
  });
}

test('a program can go round several places again and again', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: visit(25, ...rounds('shop', { shop: 'yellow', yellow: 'hospital', hospital: 'shop' })) });
  drive(sim, 150);
  assert.ok(car.trip.stops.length >= 4, car.trip.stops.join());
  car.trip.stops.forEach((s, i) => assert.equal(s, ['shop', 'yellow', 'hospital'][i % 3]));
  assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
});

test('driving past, or starting outside a place, is not a stop', () => {
  for (const [start, tick] of [[8.2, [speed(30), follow]], [6.5, []]]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', start, program: { tick } });
    sim.traffic = [];
    drive(sim, 40);
    assert.deepEqual(car.trip.stops, []);
    if (!tick.length) assert.equal(car.outside, 'shop');
  }
});

test('a building stops a car that leaves the road', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [speed(20)] } });
  sim.traffic = [];
  const [x0, z0, x1, z1] = buildings.find((b) => b.roof === 'blue').box;
  Object.assign(car, { x: 8.2, z: 4.5, heading: Math.PI / 2 });
  let most = 0;
  drive(sim, 5, () => { most = Math.max(most, car.x); assert.ok(!(car.x > x0 && car.x < x1 && car.z > z0 && car.z < z1)); });
  assert.ok(most > 8.3 && most < x0, `${most}`);
  assert.ok(bumps(car) > 0);
});

test('the "Drive to a place" example stops at the hospital', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: compileExample('places') });
  drive(sim, 60);
  assert.deepEqual(car.trip.stops, ['hospital']);
  assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
});
