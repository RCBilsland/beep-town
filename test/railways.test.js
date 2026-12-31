// Trains, level crossings and boats.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { crossingAt } from '../src/sim/railways.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { checkRailways } from './railway-checks.js';
import { drive, follow, gap, jumped, speed, bumps } from './helpers.js';

const maps = MAP_LIST.map(({ id }) => mapFor(id));
const having = maps.filter((m) => m.railways.crossings.length);

checkRailways('maps by hand', maps);

test('there are both railways that loop, and railways that leave the map', () => {
  assert.ok(maps.some((m) => m.railways.lines.some((l) => l.path.closed)) && maps.some((m) => m.railways.lines.some((l) => !l.path.closed)));
});

/** A car alone on the way to the first crossing of a map, that gets there `early` seconds before the barriers fall. */
function approach(id, program, model, early, side) {
  const sim = new Sim({ map: id, side });
  sim.traffic = [];
  const edge = sim.map.edges.find((e) => e.rails?.length && e.rails[0].s > 3.2);
  const [rail] = edge.rails;
  const car = sim.addCar({ name: 'a', model, program: { tick: [speed(0)] } });
  while (crossingAt(rail.crossing, sim.time).state !== 'closed') sim.tick();
  while (crossingAt(rail.crossing, sim.time).state !== 'open') sim.tick();
  while (crossingAt(rail.crossing, sim.time + early).state === 'open') sim.tick();
  const s = rail.s - 3;
  const [x, z] = edge.path.at(s);
  const { dir } = edge.path.nearest(x, z);
  Object.assign(car, { x, z, heading: Math.atan2(dir[0], dir[1]), program });
  return { sim, car, rail, edge };
}

test('a car that keeps a safe gap stops at the barrier, whatever it is and whenever it arrives', () => {
  for (const id of ['railway', 'desert']) {
    for (const model of Object.keys(VEHICLES)) {
      for (const early of [0, 1.5, 3, 4.5]) {
        const { sim, car, edge, rail } = approach(id, gap(follow, 25), model, early, early > 2 ? 'right' : 'left');
        let waited = false;
        drive(sim, 16, () => {
          const on = car.edge === edge && Math.abs(car.s - rail.s) < 0.3 + VEHICLES[model].half[1];
          if (car.edge === edge && car.speed < 0.05 && car.s < rail.s) waited = true;
          if (on) for (const t of sim.trains) assert.ok(Math.hypot(t.x - car.x, t.z - car.z) > 0.3, `${model} was hit`);
        });
        assert.deepEqual([bumps(car), jumped(car), car.error], [0, 0, null], `${id} ${model} ${early}`);
        assert.ok(car.edge !== edge || car.s > rail.s, `${model} never got across`);
        if (early === 0) assert.ok(waited, `${model} did not wait`);
      }
    }
  }
});

test('a rule for closed level crossings stops there, says why, and sets off again', () => {
  const program = { start: [speed(25)], tick: [], auto: true, rules: [{ id: 'r', when: 'shut', do: [{ id: 'b', op: 'brake' }] }] };
  for (const id of ['railway', 'desert']) {
    for (const model of Object.keys(VEHICLES)) {
      for (const early of [0, 1.5, 3, 4.5]) {
        const { sim, car, edge, rail } = approach(id, program, model, early, early > 2 ? 'right' : 'left');
        const what = `${id} ${model} ${early}`;
        let waited = false;
        drive(sim, 16, () => {
          if (car.edge !== edge || car.s > rail.s || !car.active.has('shut')) return;
          // the car looks a few times a second, so it can be a moment behind the lights
          assert.ok([0, 0.1].some((ago) => crossingAt(rail.crossing, sim.time - ago).state !== 'open'), `${what} waited at an open crossing`);
          if (car.speed < 0.05) waited = true;
        });
        assert.deepEqual([bumps(car), jumped(car), car.error], [0, 0, null], what);
        assert.ok(car.edge !== edge || car.s > rail.s, `${what} never got across`);
        if (early === 0) {
          assert.ok(waited, `${what} did not wait`);
          assert.ok(car.log.some(({ because }) => because.includes('a level crossing is closed')), `${what} did not say why`);
        }
      }
    }
  }
});

test('a car ahead does not count as a closed level crossing', () => {
  const { sim, car, rail, edge } = approach('railway', { tick: [speed(0)] }, 'taxi', 0, 'left');
  while (crossingAt(rail.crossing, sim.time).state !== 'open') sim.tick();
  const blocker = sim.addCar({ name: 'b', program: { tick: [speed(0)] } });
  const put = (c, s) => { const [x, z] = edge.path.at(s); const { dir } = edge.path.nearest(x, z); Object.assign(c, { x, z, heading: Math.atan2(dir[0], dir[1]) }); };
  put(car, rail.line - 0.5);
  put(blocker, rail.clear + 0.3);
  drive(sim, 0.5);
  assert.equal(crossingAt(rail.crossing, sim.time).state, 'open');
  assert.ok(car.sensors.ahead < 2, 'the radar keeps the track clear');
  assert.equal(car.sensors.shut, 8);
});

test('ignoring the barrier is counted, and the train pushes the car aside', () => {
  const { sim, car } = approach('railway', { tick: [speed(25), follow] }, 'taxi', 0, 'left');
  drive(sim, 12);
  assert.equal(jumped(car), 1);
  const [other, still] = (() => { const a = approach('railway', { tick: [speed(0)] }, 'taxi', 1, 'left'); return [a, a.car]; })();
  Object.assign(still, { x: other.rail.crossing.x, z: other.rail.crossing.z });
  drive(other.sim, 14);
  assert.ok(bumps(still) > 0 && Math.hypot(still.x - other.rail.crossing.x, still.z - other.rail.crossing.z) > 0.05);
});

test('traffic is never on the track when a train comes', () => {
  for (const map of having) {
    for (const trafficShift of [0, 1.3]) {
      const sim = new Sim({ map: map.id, trafficShift });
      drive(sim, 200, () => {
        for (const v of sim.vehicles) for (const t of sim.trains) assert.ok(Math.hypot(t.x - v.x, t.z - v.z) > 0.22, `${map.id}: ${v.model} at ${v.x}, ${v.z}, ${sim.time}`);
        for (const v of sim.vehicles) assert.ok(sim.time - v.movedAt < 45, `${map.id}: ${v.model} is stuck at ${v.x}, ${v.z}`);
      });
    }
  }
});

