import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { turn, exit, town, drive, bumps, offRoad, pushedIn } from './helpers.js';

test('giving way is safe in traffic, turning right', () => {
  let total = 0;
  const bad = [];
  for (const k of [1, 2, 3]) for (const shift of [0, 0.8, 1.7, 2.6, 3.5]) {
    const sim = new Sim({ trafficShift: shift });
    const car = sim.addCar({ name: 'a', lane: 0, program: town(25, turn('right'), exit(k)) });
    drive(sim, 180);
    total += car.passed;
    if (bumps(car) || pushedIn(car) || offRoad(car) || car.passed < 12) bad.push([k, shift, bumps(car), offRoad(car), pushedIn(car), car.passed]);
  }
  console.log(`${total} junctions, problems:`, bad);
  assert.equal(bad.length, 0);
});
