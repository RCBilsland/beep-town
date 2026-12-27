import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { nextEdge } from '../src/sim/network.js';
import { mapFor } from '../src/sim/maps.js';
import { n, speed, follow, turn, exit, town, careless, drive, bumps, offRoad, pushedIn } from './helpers.js';

const { edges, onRoad } = mapFor('town');

test('every lane is on the road and joins the next', () => {
  for (const e of edges) {
    for (let s = 0; s <= e.length; s += 0.02) assert.ok(onRoad(...e.path.at(s)), `${e.name} at ${s}`);
    for (const way of ['left', 'straight', 'right']) for (const from of [null, 0, 1, 2, 3]) for (const out of [1, 2, 3, 4]) {
      const next = nextEdge(e, { turn: way, exit: out, from });
      const [a, b] = [e.path.at(e.length), next.path.at(0)];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, `${e.name} to ${next.name}`);
    }
  }
});

test('an empty town: each exit leads to the right arm, at 20 and 30 mph', () => {
  // from the bottom straight, turn left into the south arm (1)
  for (const mph of [20, 30]) for (const [k, arm] of [[1, 2], [2, 3], [3, 0], [4, 1]]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', start: 21, program: town(mph, turn('left'), exit(k)) });
    sim.traffic = [];
    let left = null;
    let worst = 0;
    drive(sim, 90, () => {
      if (car.edge) worst = Math.max(worst, car.edge.path.nearest(car.x, car.z).d);
      if (!left && car.edge?.name === 'roundabout exit') left = { from: car.going.from, at: [car.x, car.z] };
    });
    assert.ok(left, 'reached the roundabout');
    const angle = Math.atan2(left.at[1] - 3, left.at[0] - 4);
    const near = Math.round(((angle + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2) + 0.3) % 4;
    assert.equal(near, (left.from + k) % 4, `exit ${k}`);
    assert.equal(bumps(car) + offRoad(car), 0);
    assert.ok(worst < 0.08, `strayed ${worst} at ${mph}`);
  }
});

test('not giving way is noticed', () => {
  let count = 0;
  for (const shift of [0, 0.8, 1.7, 2.6, 3.5]) {
    const sim = new Sim({ trafficShift: shift });
    const car = sim.addCar({ name: 'a', program: careless(turn('left'), exit(2)) });
    drive(sim, 180);
    count += pushedIn(car);
  }
  console.log('pushed in', count);
  assert.ok(count > 0);
});

test('a route can be planned by counting junctions', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [
    speed(25), follow, exit(1),
    { id: 'i', op: 'if', branches: [{ when: { op: 'compare', fn: 'EQ', a: { op: 'passed' }, b: n(1) }, do: [turn('left')] }], else: [turn('straight')] },
  ] } });
  sim.traffic = [];
  const seen = [];
  drive(sim, 40, () => { if (car.edge && car.edge.name !== seen.at(-1)) seen.push(car.edge.name); });
  console.log(seen.join(' > '));
  assert.ok(seen.includes('main road'));
  assert.ok(car.passed >= 3);
});

test('four programmed cars share the junctions', () => {
  const sim = new Sim();
  const plans = [[turn('right'), exit(1)], [turn('left'), exit(2)], [turn('right'), exit(3)], [turn('left'), exit(1)]];
  const cars = plans.map((p, i) => sim.addCar({ name: `c${i}`, lane: i % 2, start: 1.8 + i * 6.3, program: town(25, ...p) }));
  drive(sim, 240);
  console.log(cars.map((c) => [c.passed, bumps(c)]));
  for (const c of cars) assert.ok(c.passed > 10 && bumps(c) === 0);
});
