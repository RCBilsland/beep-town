// Traffic lights: their timing, where they stand, and who stops at them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, MPH } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { CYCLE, LIGHTS, isRed, lightAt } from '../src/sim/lights.js';
import { run } from '../src/sim/interpreter.js';
import { faults } from '../src/challenges.js';
import { brake, bumps, careless, drive, exit, less, n, pushedIn, speed, town, turn } from './helpers.js';
import { compileBlocks, compileExample } from './advanced-checks.js';

const lit = MAP_LIST.map(({ id }) => mapFor(id)).filter((m) => m.lights.length);

test('lights change in the UK order, and never let both roads go', () => {
  for (const offset of [0, 5, 13]) {
    const order = [];
    for (let time = 0; time < CYCLE * 2; time += 0.05) {
      const [a, b] = [0, 1].map((phase) => lightAt({ phase, offset }, time));
      assert.ok(isRed(a.state) || isRed(b.state));
      assert.ok(a.seconds > 0 && a.seconds <= CYCLE);
      if (order.at(-1) !== a.state) order.push(a.state);
      // the countdown is right
      const later = lightAt({ phase: 0, offset }, time + a.seconds + 0.001).state;
      assert.equal(later, a.state === 'green' ? 'amber' : 'green');
    }
    const next = { red: 'redAmber', redAmber: 'green', green: 'amber', amber: 'red' };
    order.slice(1).forEach((state, i) => assert.equal(state, next[order[i]]));
  }
});

test('the larger maps have lights away from the main road, standing clear of everything', () => {
  assert.deepEqual(lit.map((m) => m.id), ['countryside', 'city', 'coast', 'desert', 'industrial']);
  for (const map of lit) {
    for (const { posts, light } of map.lights) {
      assert.equal(posts.length, 2, map.id);
      assert.ok([0, 1].includes(light.phase));
      for (const [x, z] of posts) {
        assert.ok(!map.onRoad(x, z));
        for (const { edge, s } of map.signs) {
          const [sx, sz] = edge.path.at(s);
          assert.ok(Math.hypot(sx - x, sz - z) > 0.2, `${map.id}: a sign is in front of a light`);
        }
      }
    }
    // turns that cross with different lights know about each other, and those that share a light do not
    for (const e of map.edges.filter((x) => x.kind === 'turn' && x.light)) {
      for (const o of e.across) assert.ok(o.light.phase !== e.light.phase && o.across.includes(e));
      for (const o of e.facing) assert.equal(o.light.phase, e.light.phase);
    }
  }
});

for (const { id } of lit) {
  test(`${id}: traffic never passes a red light, and nobody waits for long`, () => {
    const sim = new Sim({ map: id });
    const before = new Map();
    const met = new Map();
    let passed = 0;
    let greens = 0;
    drive(sim, 240, () => {
      for (const v of sim.traffic) {
        const was = before.get(v);
        if (was !== v.edge && was?.kind === 'road' && was.light) {
          if (isRed(met.get(v)) && isRed(lightAt(was.light, sim.time - 0.05).state)) passed++; else greens++;
        }
        before.set(v, v.edge);
        // the light as its front crosses the line
        if (v.edge.light && v.edge.kind === 'road' && v.s + VEHICLES[v.model].half[1] < v.edge.line) met.set(v, lightAt(v.edge.light, sim.time - 0.05).state);
        assert.ok(sim.time - v.movedAt < 40, `${v.model} is stuck at ${v.x}, ${v.z}`);
      }
    });
    assert.equal(passed, 0);
    assert.ok(greens > 3, `only ${greens} went through`);
  });
}

test('a careful program stops at red lights without being changed, and a careless one is noticed', () => {
  const go = (program, model) => {
    const sim = new Sim({ map: 'city' });
    const car = sim.addCar({ name: 'a', program, model });
    let waited = false;
    drive(sim, 150, () => { waited ||= car.sensors.light?.state === 'red' && car.speed === 0 && car.sensors.junction < 1; });
    assert.equal(car.error, null);
    return { car, waited };
  };
  for (const program of [town(25, turn('left'), exit(1)), compileExample('lights')]) {
    const { car, waited } = go(program);
    assert.ok(waited && car.trip.greens >= 3, `${car.trip.greens}`);
    assert.deepEqual([faults(car).jumped, bumps(car), pushedIn(car)], [0, 0, 0]);
  }
  assert.ok(faults(go(careless(turn('left'), exit(1))).car).jumped > 0);
  const flashing = careless(turn('left'), exit(1));
  flashing.tick.unshift({ id: 'l', op: 'lights', on: true });
  assert.equal(faults(go(flashing, 'ambulance').car).jumped, 0, 'emergency vehicles on a call may pass a red light');
});

test('the blocks read the lights', () => {
  const at = (state, seconds = 4) => ({ clear: true, junction: 0.5, light: state && { state, seconds } });
  const ask = (e, sensors) => run([{ op: 'test', v: e }], sensors, {}).reasons[0];
  for (const is of Object.keys(LIGHTS)) {
    assert.equal(ask({ op: 'light', is }, at(is)), `the traffic light is ${LIGHTS[is]}`);
  }
  const branch = (when, sensors) => run([{ id: 'i', op: 'if', branches: [{ when, do: [brake] }], else: [speed(20)] }], sensors, {});
  assert.deepEqual(branch({ op: 'light', is: 'red' }, at('green')).actions, ['drive at 20 mph']);
  assert.deepEqual(branch({ op: 'light', is: 'red' }, at(null)).reasons, ['no traffic light is near']);
  assert.deepEqual(branch(less('lightSeconds', 5), at('red')).actions, ['brake']);
  assert.deepEqual(branch({ op: 'compare', fn: 'EQ', a: { op: 'lightSeconds' }, b: n(30) }, at(null)).actions, ['brake']);
  assert.throws(() => branch({ op: 'light', is: 'constructor' }, at('red')));
  const { tick } = compileBlocks({ type: 'car_tick', inputs: { DO: { block: { type: 'controls_if', inputs: { IF0: { block: { type: 'car_light' } }, DO0: { block: { type: 'car_brake' } } } } } } });
  const { op, is } = tick[0].branches[0].when;
  assert.deepEqual([op, is], ['light', 'red']);
});

test('both sides of the road have the same lights', () => {
  const see = (side) => {
    const sim = new Sim({ map: 'city', side });
    const car = sim.addCar({ name: 'a', program: town(25, turn(side), exit(1)) });
    const seen = [];
    drive(sim, 60, () => seen.push(`${car.sensors.light?.state} ${(car.speed * MPH).toFixed(3)}`));
    return seen;
  };
  const left = see('left');
  assert.ok(left.some((s) => s.startsWith('red ')));
  assert.deepEqual(see('right'), left);
});
