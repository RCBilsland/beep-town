// Shared by the four tests of the "Suit any vehicle" example, one for each lane and half of the vehicles.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { n, gap, drive, bumps, offRoad } from './helpers.js';

const math = (fn, a, b) => ({ op: 'math', fn, a, b });

export function checkAnyVehicle(lane, half) {
  test(`one program using "my top speed" gives every vehicle a clean lap, lane ${lane}, half ${half}`, () => {
    const program = gap();
    program.tick[0].else[0].v = math('ADD', math('DIVIDE', { op: 'top' }, n(4)), n(10));
    for (const [model, { top }] of Object.entries(VEHICLES).filter((_, i) => i % 2 === half)) {
      for (const trafficShift of [0, 2.2]) {
        const sim = new Sim({ trafficShift });
        const car = sim.addCar({ name: 'a', model, lane, program });
        drive(sim, 70);
        assert.equal(car.sensors.top, top);
        assert.equal(car.command.brake ? top / 4 + 10 : car.command.mph, top / 4 + 10);
        assert.ok(car.laps.length > 0 && !bumps(car) && !offRoad(car), `${model}, shift ${trafficShift}`);
      }
    }
  });
}
