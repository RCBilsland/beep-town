import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { overlap } from '../src/sim/outline.js';
import { speed, exit, drive } from './helpers.js';

test('traffic never overlaps or gets stuck, over ten minutes', () => {
  for (const shift of [0, 1.3, 2.9, 4.4]) {
    const sim = new Sim({ trafficShift: shift });
    const still = new Map();
    let longest = 0;
    let deepest = 0;
    let visits = 0;
    drive(sim, 600, () => {
      sim.traffic.forEach((c, i) => {
        still.set(c, c.speed < 0.02 ? (still.get(c) ?? 0) + TICK : 0);
        longest = Math.max(longest, still.get(c));
        if (c.edge.name === 'roundabout exit' && c.s < 0.013) visits++;
        for (const o of sim.traffic.slice(i + 1)) deepest = Math.max(deepest, overlap(c, o));
      });
    });
    console.log(`shift ${shift}: longest wait ${longest.toFixed(1)} s, deepest overlap ${deepest.toFixed(4)}, roundabout visits ${visits}`);
    assert.ok(deepest <= 0);
    assert.ok(longest < 20);
    assert.ok(visits > 40);
  }
});
