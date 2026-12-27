import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK, MPH } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { run } from '../src/sim/interpreter.js';
import { n, follow, turn, exit, town, drive } from './helpers.js';

const pedal = (which, v) => ({ id: 'p', op: 'pedal', pedal: which, v: n(v) });
const set = (key, v) => ({ id: 'v', op: 'set', key, name: key, v });
const get = (key) => ({ op: 'get', key, name: key });
const add = (a, b) => ({ op: 'math', fn: 'ADD', a, b });

test('full power reaches the top speed, half power less, and no power rolls to a stop', () => {
  for (const [model, { top }] of Object.entries(VEHICLES)) {
    // a car off the road network's bends: keep putting it back at the start of a straight
    const after = (press, seconds, speed) => {
      const sim = new Sim();
      const car = sim.addCar({ name: 'a', model, start: 21, program: { tick: [pedal('accelerator', press), follow] } });
      sim.traffic = [];
      const { x, z, heading } = car;
      car.speed = speed / MPH;
      drive(sim, seconds, () => Object.assign(car, { x, z, heading, road: true }));
      return car.speed * MPH;
    };
    const full = after(100, 20, 0);
    const half = after(50, 20, 0);
    assert.ok(full > top * 0.97 && full <= top, `${model} ${full} of ${top}`);
    assert.ok(half > top * 0.4 && half < top * 0.8, `${model} half ${half}`);
    assert.equal(after(0, 25, top), 0, model);
  }
});

test('pressing the brake harder stops the car sooner', () => {
  const stop = (press) => {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', start: 21, program: { tick: [pedal('brake', press), follow] } });
    sim.traffic = [];
    car.speed = 1;
    let t = 0;
    while (car.speed > 0 && t < 10) { sim.tick(); t += TICK; }
    return t;
  };
  assert.ok(stop(100) < stop(50) && stop(50) < stop(20));
});

test('the last pedal or speed chosen wins', () => {
  const c = {};
  run([pedal('accelerator', 60), pedal('brake', 30)], {}, c);
  assert.deepEqual([c.throttle, c.brake, c.force], [null, true, 0.3]);
  run([pedal('brake', 30), pedal('accelerator', 60)], {}, c);
  assert.deepEqual([c.throttle, c.brake], [0.6, false]);
  run([{ id: 's', op: 'speed', v: n(20) }], {}, c);
  assert.deepEqual([c.throttle, c.mph], [null, 20]);
});

test('memory lasts between decisions, is cleared by a restart, and is limited', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [set('count', add(get('count'), n(1)))] } });
  drive(sim, 1);
  assert.equal(car.memory.get('count').v, 20);
  sim.reset();
  assert.equal(car.memory.size, 0);
  assert.throws(() => run(Array.from({ length: 60 }, (_, i) => set(`v${i}`, n(1))), {}, {}, new Map()), /too many variables/);
});

test('with nobody there, the junction senses give safe answers', () => {
  const memory = new Map();
  const other = (what) => ({ op: 'other', n: 1, from: 'right', what });
  run([set('s', other('seconds')), set('l', other('lengths')), set('m', other('mph')), set('i', { op: 'signal', n: 1, from: 'right', way: 'none' })], {}, {}, memory);
  assert.deepEqual([...memory.values()].map((m) => m.v), [10, 12, 0, false]);
});

test('approaching vehicles are seen on the correct side, nearest first', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: town(25, turn('left'), exit(2)) });
  const seen = { left: 0, ahead: 0, right: 0 };
  drive(sim, 240, () => {
    const f = [Math.sin(car.heading), Math.cos(car.heading)];
    for (const [side, list] of Object.entries(car.sensors.others)) {
      list.forEach((o, i) => { if (i) assert.ok(o.lengths >= list[i - 1].lengths); });
      const [first] = list;
      // only judge the ones still well away, once this car is waiting square to the line
      if (!first || first.lengths < 3 || car.sensors.roundabout || car.sensors.junction > 0.6) continue;
      const v = sim.traffic.filter((o) => Math.abs(o.speed * MPH - first.mph) < 0.01 && o.signal === first.signal);
      const at = v.map((o) => { const d = [o.x - car.x, o.z - car.z]; return d[0] * -f[1] + d[1] * f[0]; });   // to the right
      seen[side]++;
      if (side === 'right') assert.ok(Math.max(...at) > 0.5);
      if (side === 'left') assert.ok(Math.min(...at) < -0.5);
    }
  });
  assert.ok(seen.right > 0 && seen.left > 0, JSON.stringify(seen));
});
