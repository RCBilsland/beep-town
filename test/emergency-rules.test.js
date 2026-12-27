import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { nextEdge } from '../src/sim/network.js';
import { mapFor } from '../src/sim/maps.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { gap, follow, drive, bumps, offRoad } from './helpers.js';

const { edges, findWay, roomToStop, scenes } = mapFor('town');

test('the way to every scene can be driven, and is as long as it says', () => {
  const roads = edges.filter((e) => e.kind === 'road');
  assert.ok(scenes.length >= 4);
  for (const from of roads) for (const scene of scenes) {
    const { distance, steps } = findWay(from, 0.1, scene.edge, scene.s);
    let e = from;
    let driven = -0.1;
    const left = [...steps];
    const going = { turn: 'straight', exit: 2, from: null };
    for (let i = 0; i < 60 && (e !== scene.edge || left.length); i++) {
      if (e.kind === 'road') Object.assign(going, left.shift(), { from: null });
      driven += e.length;
      e = nextEdge(e, going);
      if (e.arm !== undefined) going.from = e.arm;
    }
    assert.equal(e, scene.edge);
    assert.ok(Math.abs(driven + scene.s - distance) < 0.01, `${driven + scene.s} and ${distance}`);
  }
});

test('there is no room to pull over in the tunnel, on bends or near junctions', () => {
  for (const e of edges) for (let s = 0; s < e.length; s += 0.1) {
    if (!roomToStop(e, s, 1)) continue;
    const [x, z] = e.path.at(s);
    assert.equal(e.kind, 'road');
    assert.ok(s >= 1 && e.length - s >= 1);
    assert.ok(!(x > 4.3 && x < 6.7 && z < 0.5), 'tunnel');
  }
});

test('every vehicle can pull over far enough, and straight, without leaving the road', () => {
  for (const model of Object.keys(VEHICLES)) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', model, start: 21, program: { tick: [{ id: 'p', op: 'pull' }] } });
    sim.traffic = [];
    drive(sim, 30);
    assert.ok(car.sensors.pulledOver && car.speed === 0, `${model} ${car.lateral} ${car.speed}`);
    assert.equal(bumps(car) + offRoad(car), 0, model);
  }
});

test('traffic makes way for a programmed ambulance with its lights on, and not without', () => {
  const aside = (on) => {
    const sim = new Sim();
    sim.addCar({ name: 'a', model: 'ambulance', program: { tick: [{ id: 'l', op: 'lights', on }, ...gap(follow, 30).tick] } });
    let most = 0;
    drive(sim, 60, () => { most = Math.max(most, ...sim.traffic.map((v) => v.side)); });
    return most;
  };
  assert.ok(aside(true) > 0.1);
  assert.equal(aside(false), 0);
});

test('a programmed ambulance can pass traffic that has pulled over', () => {
  const when = (value, yes, no) => ({ id: 'w', op: 'if', branches: [{ when: value, do: yes }], else: no });
  const near = { op: 'compare', fn: 'LT', a: { op: 'ahead' }, b: { op: 'num', v: 2 } };
  const program = { tick: [
    { id: 'l', op: 'lights', on: true },
    when({ op: 'room' }, [{ id: 'k', op: 'keep', side: 'right' }], [follow]),
    when(near, [{ id: 'b', op: 'brake' }], [{ id: 's', op: 'speed', v: { op: 'num', v: 25 } }]),
  ] };
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', model: 'ambulance', program });
  let passed = 0;
  const before = new Map();
  drive(sim, 120, () => {
    for (const c of sim.traffic) {
      const [x, z] = [car.x - c.x, car.z - c.z];
      const ahead = x * Math.sin(c.heading) + z * Math.cos(c.heading);
      if (Math.cos(c.heading - car.heading) > 0.9 && before.get(c) < 0 && ahead >= 0 && Math.hypot(x, z) < 0.5) passed++;
      before.set(c, ahead);
    }
  });
  console.log('passed', passed, 'bumps', bumps(car));
  assert.ok(passed > 0);
});

test('emergencies stop when switched off, and leave ordinary driving unchanged', () => {
  const end = (toggle) => {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: gap(follow, 25) });
    if (toggle) {
      sim.setEmergencies(true);
      drive(sim, 12);
      assert.ok(sim.call);
      sim.setEmergencies(false);
      assert.equal(sim.call, null);
    }
    drive(sim, 60);
    return sim.vehicles.map((v) => [v.x, v.z, v.heading]).concat([[car.laps.length]]);
  };
  assert.deepEqual(end(true), end(false));
});
