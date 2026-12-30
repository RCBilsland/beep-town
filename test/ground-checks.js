// What every map must be: its lanes, its places and its slopes. For the maps in maps.js and those made from codes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mapFor } from '../src/sim/maps.js';
import { PLACES } from '../src/sim/town.js';

const apart = ([ax0, az0, ax1, az1], [bx0, bz0, bx1, bz1]) => ax1 <= bx0 || bx1 <= ax0 || az1 <= bz0 || bz1 <= az0;
const EVERYWHERE = ['red', 'blue', 'yellow', 'school', 'shop', 'hospital'];

export function checkGround(id) {
  const map = mapFor(id);

  test(`${id}: lanes stay on the road, and every road leads to every other`, () => {
    for (const { path } of map.edges) for (let s = 0; s < path.length; s += 0.05) assert.ok(map.onRoad(...path.at(s)));
    const roads = map.edges.filter((e) => e.kind === 'road');
    for (const a of roads) for (const b of roads) assert.ok(map.findWay(a, 0.5, b, 0.6), 'no way there');
  });

  test(`${id}: nothing overlaps, and every model is there`, () => {
    const roads = map.tiles.filter((t) => t.model.startsWith('roads/')).map(({ x, z, model }) => {
      const r = model.includes('assembled') ? 1.5 : model.includes('corner-large') ? 1 : 0.5;
      return [x - r, z - r, x + r, z + r];
    });
    map.buildings.forEach((b, i) => {
      for (const o of map.buildings.slice(i + 1)) assert.ok(apart(b.box, o.box), `${b.model} at ${b.x}, ${b.z}`);
      for (const r of roads) assert.ok(apart(b.box, r), `${b.model} at ${b.x}, ${b.z} is on a road`);
    });
    for (const t of map.trees) assert.ok(map.rings.some(([x, z]) => x === t.x && z === t.z) || !map.onRoad(t.x, t.z));
    for (const { model } of [...map.tiles, ...map.trees, ...map.buildings, ...map.driveways]) {
      assert.ok(model.startsWith('made/') || existsSync(new URL(`../public/models/${model}.glb`, import.meta.url)), model);
    }
  });

  test(`${id}: has the usual places, each with a clear spot on both sides of the road`, () => {
    for (const place of map.circuit ? ['pits'] : EVERYWHERE) assert.ok(map.places[place], place);
    for (const place of Object.keys(map.places)) {
      assert.ok(PLACES[place]);
      assert.equal(map.spots[place].length, map.circuit ? 1 : 2, place);   // everyone goes the same way through the pits
      for (const { edge, s } of map.spots[place]) assert.ok(s > 0.8 && edge.length - s > 0.8, `${place} ${s} of ${edge.length}`);
    }
  });

  test(`${id}: wherever two paths cross, exactly one gives way`, () => {
    const turns = map.edges.filter((e) => e.kind === 'turn' && e.arm === undefined && e.exitArm === undefined);
    for (const a of turns) {
      for (const b of turns) {
        // compare each pair once, and only those from different roads
        if (a === b || turns.indexOf(a) > turns.indexOf(b) || Math.hypot(a.path.at(0)[0] - b.path.at(0)[0], a.path.at(0)[1] - b.path.at(0)[1]) < 0.01) continue;
        const near = b.path.points.some(([x, z]) => a.path.nearest(x, z, 0.1).d < 0.1);
        const first = a.yields.includes(b);
        const second = b.yields.includes(a);
        assert.ok(!(first && second), 'both give way');
        if (near) assert.ok(first || second, `${a.name} and ${b.name} at ${a.path.at(0)}`);
      }
    }
  });

  test(`${id}: roads are not too steep, and are level at junctions`, () => {
    for (const e of map.edges) {
      for (let s = 0; s + 0.1 < e.length; s += 0.1) {
        const climb = Math.abs(map.heightAt(...e.path.at(s)) - map.heightAt(...e.path.at(s + 0.1))) / 0.1;
        assert.ok(climb < (e.kind === 'road' ? 0.29 : 1e-6), `${climb} at ${e.path.at(s)}`);
      }
    }
  });
}
