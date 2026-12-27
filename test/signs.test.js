// Road signs: where they stand, what cars read on them, and the speed limits.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, CAR_LENGTH, MPH } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { SIGNS, WARNINGS, postAt } from '../src/sim/signs.js';
import { run } from '../src/sim/interpreter.js';
import { convertProgram, limitIn } from '../src/sim/units.js';
import { CHALLENGES, faults, progress } from '../src/challenges.js';
import { mirrorText } from '../src/sim/sides.js';
import { drive, exit, follow, gap, n, speed, town, turn } from './helpers.js';
import { compileBlocks, compileExample } from './advanced-checks.js';

const { englishToolbox } = await import('../src/blocks.js');

const maps = MAP_LIST.map(({ id }) => mapFor(id));
const challenge = CHALLENGES.find((c) => c.id === 'signs');

test('every map has the signs it needs, standing clear of everything', () => {
  for (const map of maps) {
    const { id, signs, edges, onRoad, pushOut, places } = map;
    const roads = edges.filter((e) => e.kind === 'road');
    const has = new Set(signs.map((s) => s.kind));
    assert.equal(has.has('lights'), map.lights.length > 0, id);
    for (const kind of ['limit', 'giveWay', 'junction', 'school', 'left bend', 'right bend']) assert.ok(has.has(kind), `${id} has no ${kind}`);
    assert.equal(has.has('tunnel'), map.tunnels.length > 0, id);
    assert.equal(has.has('hill up') && has.has('hill down'), ['countryside', 'hills', 'coast', 'desert'].includes(id), id);
    for (const { edge, s, kind, until } of signs) {
      const { at: [x, z] } = postAt(edge, s);
      const where = `${id}: ${kind} at ${x.toFixed(2)}, ${z.toFixed(2)}`;
      assert.ok(Object.hasOwn(SIGNS, kind), where);
      assert.ok(!onRoad(x, z), where);
      assert.ok(Math.hypot(...pushOut(x, z, 0.05)) < 1e-6, where);
      for (const place of Object.values(places)) assert.ok(Math.hypot(place.road[0] - x, place.road[1] - z) > 0.5, where);
      assert.equal(until !== undefined, Object.hasOwn(WARNINGS, kind), where);
      if (until !== undefined) assert.ok(until > s, where);
    }
    const posts = signs.map(({ edge, s }) => postAt(edge, s).at);
    posts.forEach((a, i) => posts.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.17, `${id}: two signs at ${a}`)));
    for (const edge of roads) {
      if (edge.line > edge.length && !edge.light) assert.ok(edge.signs.some((s) => s.kind === 'giveWay'), `${id}: a side road has no give way sign at ${edge.path.at(edge.length)}`);
      edge.limits.forEach((zone, i) => {
        if (i) assert.ok(edge.signs.some((s) => s.limit === zone.limit && s.s === zone.s), `${id}: a limit has no sign`);
      });
    }
  }
});

test('a limit changes only as a car passes its sign', () => {
  for (const { id } of maps) {
    const sim = new Sim({ map: id });
    const car = sim.addCar({ name: 'a', program: gap(follow, 40) });
    let before = car.limit;
    let changes = 0;
    drive(sim, 100, () => {
      if (car.limit === before) return;
      if (before !== null) {
        changes++;
        const near = sim.map.signs.some((s) => s.edge === car.edge && s.limit === car.limit && Math.abs(s.s - car.s) < 0.2);
        assert.ok(near, `${id}: from ${before} to ${car.limit} at ${car.x}, ${car.z}`);
      }
      before = car.limit;
    });
    assert.ok(changes, id);
  }
});

test('a car reads the next sign on its way, and each warning lasts until it is past', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: town(20, turn('left'), exit(2)) });
  const read = new Set();
  const warned = new Set();
  let nearest = Infinity;
  drive(sim, 90, () => {
    const { signs, toSign } = car.sensors;
    assert.ok(toSign > 0 && toSign <= 12);
    assert.equal(signs.next === null, toSign === 12);
    if (signs.next) read.add(signs.next);
    for (const kind of signs.warned) warned.add(kind);
    if (signs.next) nearest = Math.min(nearest, toSign);
  });
  assert.ok(nearest < 0.5);
  for (const kind of ['giveWay', 'junction', 'roundabout', 'limit']) assert.ok(read.has(kind), kind);
  for (const kind of ['junction', 'roundabout', 'left bend']) assert.ok(warned.has(kind) || warned.has('right bend'), kind);
  assert.ok(![...warned].some((kind) => kind === 'limit' || kind === 'giveWay'));
  assert.ok(CAR_LENGTH * 12 < 4);
});

test('signs are swapped with the side of the road', () => {
  const see = (side) => {
    const sim = new Sim({ side });
    const car = sim.addCar({ name: 'a', program: { tick: [speed(15), follow] } });
    const seen = [];
    drive(sim, 40, () => seen.push([car.limit, ...car.sensors.signs.warned].join()));
    return seen;
  };
  const left = see('left');
  assert.ok(left.some((s) => s.includes('bend')));
  assert.deepEqual(see('right'), left.map((s) => mirrorText(s)));
});

test('the blocks read the signs in words and numbers', () => {
  const sensors = { limit: 30, signs: { next: 'left bend', lengths: 2, limit: 20, warned: ['left bend'] }, toSign: 2 };
  const ask = (e, more) => run([{ op: 'test', v: e }], { ...sensors, ...more }, {}).reasons[0];
  assert.match(ask({ op: 'warned', of: 'bend' }), /the signs warn of a bend/);
  assert.match(ask({ op: 'warned', of: 'left bend' }), /the signs warn of a bend to the left/);
  assert.match(ask({ op: 'nextSign', kind: 'bend' }), /the next sign is a bend/);
  assert.match(ask({ op: 'compare', fn: 'LT', a: { op: 'toSign' }, b: n(3) }), /next sign \(2\.0 lengths\) is less/);
  const over = { op: 'compare', fn: 'GT', a: { op: 'limit', where: 'here' }, b: { op: 'limit', where: 'next' } };
  assert.match(ask(over), /speed limit \(30 mph\) is more than limit on the next sign \(20 mph\)/);
  assert.match(ask(over, { metric: true }), /50 km\/h.*30 km\/h/);
  const none = { ...sensors, signs: { next: null, lengths: 12, limit: null, warned: [] } };
  for (const e of [{ op: 'warned', of: 'bend' }, { op: 'nextSign', kind: 'limit' }]) {
    assert.deepEqual(run([{ id: 'i', op: 'if', branches: [{ when: e, do: [speed(1)] }], else: [] }], none, {}).actions, []);
  }
  assert.throws(() => run([{ op: 'test', v: { op: 'warned', of: 'constructor' } }], sensors, {}));
});

test('"drive at the speed limit" follows the signs, in either unit', () => {
  for (const metric of [false, true]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: { start: [{ id: 'l', op: 'legal' }], tick: [], auto: true, metric,
      rules: compileExample('signs').rules } });
    const asked = new Set();
    drive(sim, 90, () => { if (car.command.legal) asked.add(Math.round(car.command.mph * (metric ? 1.609344 : 1))); });
    assert.equal(car.error, null);
    for (const mph of [20, 30]) assert.ok(asked.has(limitIn(mph, metric)), `${metric} ${[...asked]}`);
    assert.equal(faults(car).overLimit, 0);
  }
  // braking and other speeds take over from it, and it comes back afterwards
  const command = {};
  run([{ id: 'l', op: 'legal' }, { id: 'b', op: 'brake' }], { limit: 30 }, command);
  assert.deepEqual([command.mph, command.legal], [0, false]);
  run([{ id: 'l', op: 'legal' }, speed(10)], { limit: 30 }, command);
  assert.deepEqual([command.mph, command.legal], [10, false]);
});

// map-checks.js and challenges.test.js solve the challenge on every map
test('ignoring the signs is noticed on every map', () => {
  for (const { id } of maps) {
    const sim = new Sim({ map: id });
    sim.traffic.length = 0;
    const car = sim.addCar({ name: 'a', program: gap(follow, 45) });
    while (sim.time < 120 && !faults(car).overLimit) sim.tick();
    assert.ok(progress(challenge, car, sim.map).faults.overLimit > 0, id);
  }
});

test('there is time to slow down after a sign, and vehicles answering a call are let off', () => {
  const fast = (program) => {
    const sim = new Sim();
    sim.traffic.length = 0;
    const car = sim.addCar({ name: 'a', model: 'ambulance', program });
    drive(sim, 20);
    return [faults(car).overLimit, car.trip.fastest];
  };
  assert.equal(fast({ tick: [speed(30), follow] })[1] > 25, true);
  assert.ok(fast({ tick: [speed(40), follow] })[0] > 0);
  assert.equal(fast({ tick: [{ id: 'l', op: 'lights', on: true }, speed(40), follow] })[0], 0);
  assert.equal(MPH, 27);
});

test('each level offers sign blocks, and numbers compared with a limit stay round in km/h', () => {
  const types = (level) => englishToolbox(level).contents.find((c) => c.name === 'Signs').contents.map((b) => b.type);
  assert.deepEqual(types('simple'), ['car_legal', 'car_whenever', 'car_whenever', 'car_whenever']);
  assert.ok(types('starter').includes('car_limit') && !types('starter').includes('car_next_sign'));
  assert.ok(types('advanced').includes('car_next_sign') && types('advanced').includes('car_to_sign'));
  const state = { blocks: { blocks: [{ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: {
    A: { block: { type: 'car_limit', fields: { WHERE: 'here' } } }, B: { block: { type: 'math_number', fields: { NUM: 30 } } } } }] } };
  const kmh = convertProgram(state, true).state;
  assert.equal(kmh.blocks.blocks[0].inputs.B.block.fields.NUM, 50);
  assert.deepEqual(convertProgram(kmh, false).state, state);
  const { tick } = compileBlocks({ type: 'car_tick', inputs: { DO: { block: { type: 'car_legal' } } } });
  assert.equal(tick?.[0]?.op, 'legal');
});
