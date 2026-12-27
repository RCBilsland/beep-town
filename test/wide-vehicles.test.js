// The widest vehicles nearly fill their lane, so these check that they pass others without touching.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { overlap } from '../src/sim/outline.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { follow, speed, turn } from './helpers.js';

const EAST = Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
const MODELS = Object.keys(VEHICLES);
const WIDEST = ['tractor-shovel', 'garbage-truck'];

/** Everywhere a vehicle is, near one place, when it drives alone at 25 mph. */
function track({ map, from: [x, z], heading, way = 'straight', near: [cx, cz] }, model) {
  const sim = new Sim({ map });
  const car = sim.addCar({ name: model, model, program: { tick: [speed(25), turn(way), follow] } });
  sim.traffic = [];
  Object.assign(car, { x, z, heading, ...sim.map.findEdge(x, z, Math.sin(heading), Math.cos(heading)) });
  const poses = [];
  for (let i = 0; i < 360; i++) {
    sim.tick();
    if (i % 2 === 0 && Math.hypot(car.x - cx, car.z - cz) < 1.2) poses.push({ x: car.x, z: car.z, heading: car.heading, model });
  }
  assert.ok(poses.length > 10, `${model} gets there`);
  return poses;
}
const apart = (a, b) => {
  for (const p of a) for (const q of b) assert.ok(overlap(p, q) <= 0.0005, `${p.model} and ${q.model} touch at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
};

test('any two vehicles can pass on a sharp bend at 25 mph, wherever they meet', () => {
  const inside = Object.fromEntries(MODELS.map((m) => [m, track({ map: 'town', from: [7.875, 2.4], heading: NORTH, near: [8, 0] }, m)]));
  const outside = Object.fromEntries(MODELS.map((m) => [m, track({ map: 'town', from: [6.4, -0.125], heading: EAST, near: [8, 0] }, m)]));
  for (const wide of WIDEST) for (const other of MODELS) {
    apart(inside[wide], outside[other]);
    apart(inside[other], outside[wide]);
  }
});

test('any vehicle can turn left at 25 mph beside a wide one waiting at the line', () => {
  for (const wide of WIDEST) {
    const sim = new Sim({ map: 'desert' });
    // drive up to the line and stop there
    const car = sim.addCar({ name: 'waits', model: wide, program: { tick: [speed(20), turn('right'), follow, { id: 'b', op: 'if', branches: [{ when: { op: 'compare', fn: 'LT', a: { op: 'junction' }, b: { op: 'num', v: 0.6 } }, do: [{ id: 'x', op: 'brake' }] }], else: [] }] } });
    sim.traffic = [];
    Object.assign(car, { x: 16.125, z: 9.5, heading: SOUTH, ...sim.map.findEdge(16.125, 9.5, 0, 1) });
    for (let i = 0; i < 360; i++) sim.tick();
    assert.ok(car.speed < 0.05 && car.z > 11.2, 'it waits at the line');
    const waiting = [{ x: car.x, z: car.z, heading: car.heading, model: wide }];
    for (const x of [13.6, 13.605, 13.61, 13.62, 13.63]) for (const model of MODELS) {
      apart(track({ map: 'desert', from: [x, 11.875], heading: EAST, way: 'left', near: [16, 11.6] }, model), waiting);
    }
  }
});

test('a car does not start just before a junction', () => {
  for (const map of ['town', 'countryside', 'hills', 'city', 'coast', 'desert']) for (const trafficShift of [0, 1.1, 2.2]) {
    const sim = new Sim({ map, trafficShift });
    for (let i = 0; i < 3; i++) {
      const car = { name: `c${i}`, model: 'tractor', program: { tick: [] } };
      if (!sim.enter(car)) continue;
      const { edge, s } = sim.map.findEdge(car.x, car.z, Math.sin(car.heading), Math.cos(car.heading));
      assert.ok(edge.length - s >= 1.6, `${map} ${trafficShift}: ${(edge.length - s).toFixed(2)}`);
    }
  }
});
