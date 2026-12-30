// Wide bends, and roundabouts of other shapes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readPlan } from '../src/sim/road.js';
import { nextEdge, signalFor } from '../src/sim/network.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { Sim } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { bumps, drive, exit, offRoad, pushedIn, town } from './helpers.js';

const maps = MAP_LIST.map(({ id }) => mapFor(id));
const arms = (map) => map.rings.map(([, , ring]) => ring.arms.length);

test('every map but the first has wide bends, and three have a roundabout with 3 or 5 exits', () => {
  assert.deepEqual(maps.filter((m) => !m.bends.size).map((m) => m.id), ['town']);
  assert.deepEqual(maps.filter((m) => arms(m).some((n) => n !== 4)).map((m) => [m.id, ...arms(m)]), [['desert', 5], ['industrial', 3], ['park', 3]]);
  assert.deepEqual(maps.filter((m) => m.rings.some(([, , ring]) => !ring.small)).map((m) => m.id), ['desert', 'railway']);
});

test('the middle of a wide bend is on the road, and the square of its corner is mostly land', () => {
  for (const map of maps) {
    for (const { x, z, centre: [cx, cz] } of new Set(map.bends.values())) {
      const [dx, dz] = [Math.sign(x - cx), Math.sign(z - cz)];
      const middle = [cx + dx * 1.5 * Math.SQRT1_2, cz + dz * 1.5 * Math.SQRT1_2];
      assert.ok(map.onRoad(...middle), `${map.id}: ${middle}`);
      assert.ok(!map.onRoad(x + dx * 0.3, z + dz * 0.3), `${map.id}: ${x}, ${z}`);
      assert.ok(map.edges.some((e) => e.path.nearest(...middle).d < 0.2), `${map.id}: a lane goes round it`);
    }
  }
});

test('each exit of a roundabout is a different road, and the last goes back', () => {
  for (const map of maps) {
    for (const way of map.edges.filter((e) => e.kind === 'road' && e.roundabout)) {
      const entry = way.roundabout;
      const { arms: all } = entry.ring;
      const taken = all.map((_, i) => {
        const going = { turn: 'straight', exit: i + 1, from: null };
        let e = way;
        for (let steps = 0; steps < 40; steps++) {
          e = nextEdge(e, going);
          if (e.arm !== undefined) going.from = e.arm;
          if (e.kind === 'road') return e;
        }
        return assert.fail(`${map.id}: exit ${i + 1} goes round for ever`);
      });
      assert.equal(new Set(taken).size, all.length, map.id);
      const [x, z] = way.path.at(way.length);
      const back = taken.at(-1).path.at(0);
      assert.ok(Math.hypot(back[0] - x, back[1] - z) < 0.5, `${map.id}: the last exit is where it came in`);
    }
  }
});

test('the signal on the way in shows which side the exit is on', () => {
  const ring = (...ways) => ({ arms: ways.map((way) => ({ way })) });
  // from the south, clockwise: west, north, east, and back
  assert.deepEqual([1, 2, 3, 4].map((n) => signalFor({ arm: 1, ring: ring(0, 1, 2, 3) }, n)), ['left', null, 'right', 'right']);
  // with no road to the north
  assert.deepEqual([1, 2, 3].map((n) => signalFor({ arm: 1, ring: ring(0, 1, 2) }, n)), ['left', 'right', 'right']);
});

test('drawings that cannot be built are refused, with the reason', () => {
  const refuse = (rows, why) => assert.throws(() => readPlan({ rows }), why, rows.join('\n'));
  const fine = ['@####@', '#....#', '#....#', '#....#', '@####@'];
  assert.equal(readPlan({ rows: fine }).bends.size, 16);
  refuse(['######', '#....#', '#....#', '##@###', '#....#', '######'], /not on a corner/);
  refuse(['@@###', '#...#', '#...#', '#####'], /straight road on each side|not on a corner/);
  refuse(['@####', '#~..#', '#...#', '#####'], /open land inside/);
  refuse(['@##@', '#..#', '#..#', '####'].map((r, z) => (z === 0 ? '@#@' : z === 3 ? '###' : '#.#')), /straight road|too close/);
  const ringed = (...ring) => ['#########', '#.......#', ...ring, '#.......#', '#########'];
  refuse(ringed('#..ooo..#', '###oOo###', '#..o.o..#', '#..ooo..#'), /at least 4 squares each way/);
  refuse(ringed('#..oooo.#', '###o..o##', '#..oO.o.#', '#..ooo..#'), /not a rectangle|not closed/);
  refuse(ringed('#..ooo..#', '#..oOo###', '#..ooo..#'), /at least two roads/);
});

for (const side of ['left', 'right']) {
  for (const map of maps.filter((m) => m.rings.some(([, , ring]) => !ring.small || ring.arms.length !== 4))) {
    test(`every vehicle takes every exit of the roundabout cleanly: ${map.name}, driving on the ${side}`, () => {
      const world = new Sim({ map: map.id, side }).map;
      const ways = world.edges.filter((e) => e.kind === 'road' && e.roundabout);
      for (const model of Object.keys(VEHICLES)) {
        for (const way of ways) {
          for (let n = 1; n <= Math.min(4, ways.length); n++) {
            const sim = new Sim({ map: map.id, side });
            sim.traffic = [];
            const car = sim.addCar({ name: 'a', model, program: town(22, exit(n)) });
            const s = Math.max(0.6, way.length - 1.6);
            const [x, z] = way.path.at(s);
            const { dir } = way.path.nearest(x, z);
            const heading = Math.atan2(dir[0], dir[1]);
            Object.assign(car, { x, z, heading, up: undefined, edge: null, before: { x, z, heading } });
            while (sim.time < 40 && !car.trip.exits.length) sim.tick();
            drive(sim, 1.5);
            assert.equal(car.trip.exits[0], n, `${model} from ${way.arm ?? way.path.at(way.length)} took ${car.trip.exits}`);
            assert.deepEqual([car.error, bumps(car), offRoad(car), pushedIn(car)], [null, 0, 0, 0], `${model}, exit ${n}, from ${x}, ${z}`);
          }
        }
      }
    });
  }
}
