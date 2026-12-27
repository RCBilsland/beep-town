// Shared by the vehicle tests, which are split so they can run side by side.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { town, turn, exit, bumps, offRoad, pushedIn, drive, speed, follow } from './helpers.js';

export function checkVehicles(part, parts) {
  Object.entries(VEHICLES).filter((_, i) => i % parts === part).forEach(([model, v]) => {
    test(`${v.name} drives cleanly on every road, and reaches its top speed`, () => {
      const mph = Math.min(25, v.top);
      const report = [];
      for (const [lane, way, out] of [[1, 'straight', 2], [1, 'left', 1], [1, 'left', 2], [1, 'left', 3], [0, 'right', 1], [0, 'right', 3]]) {
        for (const trafficShift of [0, 2.2]) {
          const sim = new Sim({ trafficShift });
          const car = sim.addCar({ name: 'a', model, lane, program: town(mph, turn(way), exit(out)) });
          drive(sim, 90);
          report.push([lane, way, out, trafficShift, bumps(car), pushedIn(car), +offRoad(car).toFixed(2), car.passed]);
        }
      }
      const bad = report.filter((r) => r[4] || r[5] || r[6] || r[7] < 6);
      let strayed = 0;
      for (const way of ['left', 'straight']) {
        const sim = new Sim();
        const car = sim.addCar({ name: 'a', model, program: town(mph, turn(way), exit(3)) });
        sim.traffic = [];
        drive(sim, 60, () => { if (car.edge) strayed = Math.max(strayed, car.edge.path.nearest(car.x, car.z).d); });
      }
      // flat out along a straight
      const sim = new Sim();
      const car = sim.addCar({ name: 'a', model, start: 21, program: { tick: [speed(120), follow] } });
      sim.traffic = [];
      let fastest = 0;
      let seconds = 0;
      while (car.road && seconds < 12) { sim.tick(); seconds += TICK; fastest = Math.max(fastest, car.speed * 27); }
      console.log(`${v.name}: strayed ${strayed.toFixed(3)}, fastest ${fastest.toFixed(0)} of ${v.top}`, bad.length ? JSON.stringify(bad) : '');
      assert.equal(bad.length, 0);
      assert.ok(strayed < 0.09);
      assert.ok(fastest <= v.top + 0.01);
    });
  });
}
