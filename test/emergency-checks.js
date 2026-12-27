// Shared by the emergency tests, one for each starting position of the traffic.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { overlap } from '../src/sim/outline.js';
import { gap, follow, town, turn, exit, drive, bumps, offRoad, pushedIn, makeWay } from './helpers.js';

const heldUp = (car) => car.lap.heldUp + car.laps.reduce((t, l) => t + l.heldUp, 0);
const PROGRAMS = {
  'no programmed car': null,
  'a car that ignores the lights': gap(follow, 25),
  'a car that makes way': makeWay(gap(follow, 25)),
  'a car that makes way in town': makeWay(town(25, turn('left'), exit(2))),
};

export function checkEmergencies(trafficShift) {
  for (const [name, program] of Object.entries(PROGRAMS)) {
    test(`emergencies with ${name}, traffic starting at ${trafficShift}`, () => {
      const sim = new Sim({ trafficShift });
      const car = program && sim.addCar({ name: 'a', program });
      sim.setEmergencies(true);
      const still = new Map();
      let longest = 0;
      let deepest = 0;
      let calls = 0;
      let attended = 0;
      let call = null;
      let passed = 0;
      const before = new Map();
      drive(sim, 300, () => {
        if (sim.call !== call) {
          call = sim.call;
          if (call) calls++;
        }
        if (call?.vehicle.attending && !call.done) {
          call.done = true;
          attended++;
        }
        const lit = sim.traffic.filter((v) => v.lights);
        assert.deepEqual(lit, call ? [call.vehicle] : [], 'lights flash only during a call');
        sim.traffic.forEach((c, i) => {
          still.set(c, c.speed < 0.02 ? (still.get(c) ?? 0) + TICK : 0);
          longest = Math.max(longest, still.get(c));
          for (const o of sim.traffic.slice(i + 1)) deepest = Math.max(deepest, overlap(c, o));
          if (!call || c === call.vehicle || c.side < 0.08) { before.delete(c); return; }
          const [x, z] = [call.vehicle.x - c.x, call.vehicle.z - c.z];
          const ahead = x * Math.sin(c.heading) + z * Math.cos(c.heading);
          if (before.get(c) < 0 && ahead >= 0 && Math.hypot(x, z) < 0.5) passed++;
          before.set(c, ahead);
        });
      });
      console.log(`${trafficShift}, ${name}: ${attended} of ${calls} calls attended, ${passed} vehicles overtaken, longest wait ${longest.toFixed(1)} s${car ? `, let past ${car.trip.letPast}, held up ${heldUp(car)}` : ''}`);
      assert.ok(deepest <= 0, `overlap ${deepest}`);
      assert.ok(longest < 30);
      assert.ok(calls >= 6 && attended >= calls - 1, `${attended} of ${calls}`);
      if (!car) return;
      assert.equal(car.error, null);
      assert.deepEqual([bumps(car), offRoad(car)], [0, 0]);
      // ignoring the lights can mean driving across in front of them, which is pushing in
      if (name.includes('makes way')) assert.deepEqual([pushedIn(car), heldUp(car)], [0, 0]);
      if (name.includes('ignores') && trafficShift === 0) assert.ok(heldUp(car) > 0);
    });
  }
}
