// What railways, boats and small scenery must be like on any map: those in maps.js and those made from codes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { boatAt, isShip } from '../src/sim/boats.js';
import { crossingAt, trainsAt } from '../src/sim/railways.js';

export function checkRailways(what, maps) {
  test(`${what}: trains loop, or go off the edge of the map`, () => {
    for (const map of maps) {
      for (const { path } of map.railways.lines) {
        if (path.closed) continue;
        for (const [x, z] of [path.at(0), path.at(path.length)]) {
          assert.ok(x < -map.margin || x > map.W + map.margin || z < -map.margin || z > map.H + map.margin, `${map.id} ${x}, ${z}`);
        }
      }
    }
  });

  test(`${what}: trains never touch each other, buildings or trees, and climb gently`, () => {
    for (const map of maps) {
      for (const { path } of map.railways.lines) {
        for (let s = 0; s < path.length; s += 0.1) {
          const [x, z] = path.at(s);
          if (x < -2 || x > map.W + 2 || z < -2 || z > map.H + 2) continue;
          for (const { box: [x0, z0, x1, z1], model } of map.buildings) assert.ok(x < x0 - 0.1 || x > x1 + 0.1 || z < z0 - 0.1 || z > z1 + 0.1, `${map.id}: ${model} at ${x}, ${z}`);
          for (const t of map.trees) assert.ok(Math.hypot(t.x - x, t.z - z) > 0.2, `${map.id}: ${t.model} at ${x}, ${z}`);
          const climb = Math.abs(map.heightAt(...path.at(s + 0.1)) - map.heightAt(x, z)) / 0.1;
          assert.ok(climb < 0.17, `${map.id}: ${climb} at ${x}, ${z}`);
        }
      }
      for (let time = 0; time < 400; time += 0.7) {
        const all = trainsAt(map.railways, time);
        all.forEach((a, i) => { for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.25, `${map.id} at ${time}`); });
        for (const { model } of all) assert.ok(existsSync(new URL(`../public/models/${model}.glb`, import.meta.url)), model);
      }
    }
  });

  test(`${what}: barriers are down whenever a train is near, and open for most of the time`, () => {
    for (const map of maps.filter((m) => m.railways.crossings.length)) {
      for (const crossing of map.railways.crossings) {
        let shut = 0;
        for (let time = 0; time < 600; time += 0.1) {
          const { state, arm } = crossingAt(crossing, time);
          if (state !== 'open') shut++;
          const near = trainsAt(map.railways, time).some((t) => Math.hypot(t.x - crossing.x, t.z - crossing.z) < 0.5);
          if (near) assert.ok(state === 'closed' && arm === 1, `${map.id} ${crossing.x}, ${crossing.z} at ${time}`);
        }
        assert.ok(shut / 6000 > 0.05 && shut / 6000 < 0.35, `${map.id} ${crossing.x}, ${crossing.z}: ${shut / 6000}`);
      }
    }
  });

  test(`${what}: boats keep to the water, and big ships to the open sea`, () => {
    for (const map of maps) {
      const wet = (x, z) => '~r'.includes(map.at(Math.round(x), Math.round(z)));
      for (const boat of map.boats) {
        assert.ok(existsSync(new URL(`../public/models/${boat.model}.glb`, import.meta.url)), boat.model);
        for (let time = 0; time < (boat.at ? 1 : boat.path.length / boat.pace); time++) {
          const { x, z, heading } = boatAt(boat, time);
          const [fx, fz] = [Math.sin(heading) * 0.2, Math.cos(heading) * 0.2];
          for (const d of [-1, 0, 1]) assert.ok(wet(x + fx * d, z + fz * d), `${map.id}: ${boat.model} at ${x}, ${z}`);
          if (!isShip(boat.model)) continue;
          assert.equal(map.around, '~');
          assert.ok(!boat.at, 'a ship at anchor');
          for (let a = 0; a < 6.3; a += 0.4) for (const r of [1, 2]) assert.ok(wet(x + Math.cos(a) * r, z + Math.sin(a) * r), `${map.id}: ${boat.model} is near land at ${x}, ${z}`);
        }
      }
      if (map.boats.some((b) => isShip(b.model))) assert.ok(map.boats.length > 4);
    }
  });

  test(`${what}: small plants and scenery have their models, and stay off the road and the track`, () => {
    for (const map of maps) {
      for (const { model, x, z } of map.plants) {
        assert.ok(model.startsWith('made/') || existsSync(new URL(`../public/models/${model}.glb`, import.meta.url)), model);
        if (model === 'made/gantry') continue;   // it stands over the road, with its legs beside it
        assert.ok(!map.onRoad(x, z), `${map.id}: ${model} at ${x}, ${z}`);
        assert.ok(!map.railways.squares.has(`${Math.round(x)},${Math.round(z)}`), `${map.id}: ${model} at ${x}, ${z}`);
        if (!/log_stack|tent|container|campfire|canoe/.test(model)) continue;
        const toLane = Math.min(...map.edges.map(({ path }) => {
          let least = Infinity;
          for (let s = 0; s <= path.length; s += 0.05) least = Math.min(least, Math.hypot(path.at(s)[0] - x, path.at(s)[1] - z));
          return least;
        }));
        assert.ok(toLane > 0.42, `${map.id}: ${model} at ${x}, ${z} is too near the road`);
      }
    }
  });
}
