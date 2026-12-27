// Shared by the four tests that drive every delivery with every vehicle, one for each quarter of them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { CHALLENGES, progress } from '../src/challenges.js';
import { deliverTo, quickly } from './helpers.js';

export function checkDeliveries(quarter) {
  for (const model of Object.keys(VEHICLES).filter((_, i) => i % 4 === quarter)) {
    test(`every delivery can be made cleanly with this vehicle: ${VEHICLES[model].name}`, () => {
      for (const c of CHALLENGES.filter((x) => x.addresses)) {
        const sim = new Sim({ map: c.maps[0] });
        const program = c.seconds ? quickly('17 Tunnel Road', '3 Tunnel Road', '22 Maple Avenue') : deliverTo(...c.addresses);
        const car = sim.addCar({ name: 'a', model, program });
        while (sim.time < (c.seconds ?? 300) && !(sim.ticks % 6 === 0 && progress(c, car, sim.map).done)) sim.tick();
        const p = progress(c, car, sim.map);
        assert.ok(p.done && p.clean && !car.error, `${c.id}: ${JSON.stringify(p)} ${car.error} ${car.trip.stops}`);
      }
    });
  }
}
