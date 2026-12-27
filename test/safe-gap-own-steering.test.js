import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { n, drive, bumps, offRoad, gap } from './helpers.js';

test('keeping a safe gap gives clean laps, wherever the traffic starts, own steering', () => {
  const own = { id: 'st', op: 'steer', v: { op: 'math', fn: 'MULTIPLY', a: { op: 'lane' }, b: n(1.5) } };
  for (let shift = 0; shift < 6; shift += 0.5) {
    const sim = new Sim({ trafficShift: shift });
    const car = sim.addCar({ name: 'a', program: gap(own) });
    drive(sim, 120);
    assert.ok(car.laps.length >= 2, `laps ${car.laps.length} at shift ${shift}`);
    assert.ok(car.laps.every((l) => l.bumps === 0 && l.offRoad === 0), JSON.stringify([shift, car.laps]));
  }
});
