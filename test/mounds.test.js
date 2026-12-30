// The hills that tunnels go through.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';

const maps = MAP_LIST.map(({ id }) => [id, mapFor(id)]);

test('every tunnel goes through a hill, and there are no others', () => {
  assert.deepEqual(maps.filter(([, m]) => m.mounds.length).map(([id, m]) => [id, m.mounds.length]), [['town', 1], ['hills', 2], ['circuit', 1]]);
  for (const [id, map] of maps) {
    for (const [x0, z0, x1, z1] of map.tunnels) {
      for (let x = x0 + 0.01; x < x1; x += 0.07) for (let z = z0 + 0.01; z < z1; z += 0.07) assert.ok(map.raisedAt(x, z) > 0.56, `${id}: the roof shows at ${x}, ${z}`);
    }
  }
});

test('the hills keep off other roads, railways and buildings', () => {
  for (const [id, map] of maps) {
    if (!map.mounds.length) continue;
    const under = ([x, z]) => map.tunnels.some(([x0, z0, x1, z1]) => x > x0 - 0.01 && x < x1 + 0.01 && z > z0 - 0.3 && z < z1 + 0.3);
    for (const { path } of map.edges) {
      for (let s = 0; s < path.length; s += 0.05) if (!under(path.at(s))) assert.equal(map.raisedAt(...path.at(s)), 0, `${id}: road at ${path.at(s)}`);
    }
    for (const { x, z } of map.railways.squares.values()) assert.equal(map.raisedAt(x, z), 0, `${id}: railway at ${x}, ${z}`);
    for (const b of map.buildings) assert.ok(map.raisedAt(b.x, b.z) < 0.01, `${id}: ${b.model} at ${b.x}, ${b.z}`);
  }
});

test('a car can drive through the tunnels, but not into the hills', () => {
  for (const [, map] of maps) {
    for (const { path } of map.edges) for (let s = 0; s < path.length; s += 0.05) if (map.raisedAt(...path.at(s)) > 0) assert.ok(Math.hypot(...map.pushOut(...path.at(s), 0.08)) < 1e-6);
  }
  assert.ok(Math.hypot(...mapFor('town').pushOut(5.5, 0.8, 0.08)) > 0.05);
});
