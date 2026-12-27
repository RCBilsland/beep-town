// The Simple level: rules that apply while something is happening.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, MPH } from '../src/sim/sim.js';
import { CHALLENGES, progress } from '../src/challenges.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { runRules, SITUATIONS } from '../src/sim/interpreter.js';
import { speed, brake, turn, exit, follow, less, drive, bumps, offRoad, pushedIn, head } from './helpers.js';
import { compileExample, compileBlocks } from './advanced-checks.js';

const rule = (when, ...then) => ({ id: when, when, do: then });
const stopped = (place, ...then) => ({ id: place, when: 'stopped', place, do: then });
const pull = { id: 'p', op: 'pull' };
const simple = (start, ...rules) => ({ start, tick: [], rules, auto: true });
const careful = [rule('close', brake), rule('giveWay', brake)];

test('the simple examples drive cleanly', () => {
  for (const [name, seconds] of [['rules', 120], ['rulesTown', 120], ['rulesPlace', 60]]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: compileExample(name) });
    drive(sim, seconds);
    assert.equal(car.error, null, name);
    assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0], name);
    if (name === 'rules') assert.ok(car.laps.length >= 1);
    if (name === 'rulesTown') assert.ok(car.trip.exits.length >= 2);
    if (name === 'rulesPlace') assert.equal(car.lastStop, 'hospital');
  }
});

test('a careful simple program suits every vehicle', () => {
  for (const model of Object.keys(VEHICLES)) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', model, program: simple([speed(25), turn('left'), exit(2)], ...careful) });
    drive(sim, 60);
    assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0], model);
    assert.ok(car.trip.giveWays > 1, model);
  }
});

test('simple rules can solve challenges', () => {
  const plans = {
    lap: simple([speed(25)], rule('close', brake)),
    town: simple([speed(25), turn('left'), exit(2)], ...careful),
    manners: simple([speed(25), turn('left'), exit(2)], ...careful),
    way: simple([speed(25)], rule('flashing', pull), rule('close', brake)),
    school: simple([speed(25), head('red')], ...careful, rule('arriving', brake), stopped('red', head('school'))),
    'delivery-town': simple([speed(25), head('shop')], ...careful, rule('arriving', brake), stopped('shop', head('6 Elm Lane'))),
    'round-town': simple([speed(25), head('shop')], ...careful, rule('arriving', brake),
      stopped('shop', head('12 Maple Avenue')), stopped('12 Maple Avenue', head('2 Mill Lane')), stopped('2 Mill Lane', head('17 Tunnel Road'))),
    parcels: simple([speed(25), head('shop')], ...careful, rule('arriving', brake),
      stopped('shop', head('blue')), stopped('blue', head('yellow')), stopped('yellow', head('red'))),
  };
  for (const [id, program] of Object.entries(plans)) {
    const challenge = CHALLENGES.find((c) => c.id === id);
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program });
    if (challenge.emergencies) sim.setEmergencies(true, { answer: false });
    let result;
    drive(sim, 240, () => { if (!result?.done && sim.ticks % 6 === 0) result = progress(challenge, car, sim.map); });
    assert.equal(car.error, null, id);
    assert.ok(result.done && result.clean, `${id} ${JSON.stringify(result)}`);
  }
});

test('a rule lasts as long as its situation, then normal driving returns', () => {
  const active = new Set();
  const base = { mph: 25, brake: false, throttle: null, turn: 'left', exit: 2 };
  const at = (ahead) => runRules([rule('close', brake)], { ahead }, base, active, null, new Map()).command;
  assert.deepEqual([3, 1.9, 2.3, 2.6, 2.3].map((d) => at(d).mph), [25, 0, 0, 25, 25], 'it does not flicker near the limit');
  assert.equal(base.mph, 25);
});

test('the higher rule wins, and only the one in charge is shown', () => {
  const s = { ahead: 1, junction: 0.5, clear: false };
  const base = { mph: 25, brake: false, throttle: null };
  const slow = rule('junction', speed(10), turn('right'));
  const go = (...rules) => runRules(rules, s, base, new Set(), null, new Map());
  const one = go(rule('close', brake), slow);
  assert.deepEqual([one.command.mph, one.command.brake, one.command.turn], [0, true, 'right']);
  assert.deepEqual(one.ran, ['close', 'b', 'junction', 't']);
  const two = go(slow, rule('close', brake));
  assert.deepEqual([two.command.mph, two.command.brake], [10, false]);
  assert.deepEqual(two.ran, ['junction', 's', 't']);
  assert.deepEqual(two.reasons, ['a junction is near']);
});

test('the order on the page decides which rule is higher', () => {
  const block = (WHEN, y) => ({ type: 'car_whenever', x: 0, y, fields: { WHEN }, inputs: { DO: { block: { type: 'car_brake' } } } });
  const order = (a, b) => compileBlocks(block('close', a), block('junction', b)).rules.map((r) => r.when);
  assert.deepEqual(order(0, 200), ['close', 'junction']);
  assert.deepEqual(order(200, 0), ['junction', 'close']);
  for (const when of Object.keys(SITUATIONS)) assert.equal(compileBlocks(block(when, 0)).rules[0].when, when);
});

test('changing how the car starts applies while it drives', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', start: 21, program: simple([speed(10)]) });
  sim.traffic = [];
  drive(sim, 4);
  assert.ok(Math.abs(car.speed * MPH - 10) < 0.5);
  car.program = simple([speed(20)]);
  drive(sim, 4);
  assert.ok(Math.abs(car.speed * MPH - 20) < 0.5);
  assert.deepEqual(car.log.at(-1).did, ['drive at 20 mph']);
});

test('rules also work beside again and again, which keeps its own steering', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { start: [], tick: [speed(25), follow], rules: careful, auto: false } });
  drive(sim, 60);
  assert.deepEqual([bumps(car), offRoad(car)], [0, 0]);
  assert.ok(car.lap.distance > 10 || car.laps.length);
  const { auto } = compileBlocks({ type: 'car_tick' });
  assert.equal(auto, false);
  const straight = new Sim();
  const lost = straight.addCar({ name: 'a', program: { start: [], tick: [speed(25)], rules: careful, auto: false } });
  drive(straight, 20);
  assert.ok(offRoad(lost) > 0, 'without steering it still leaves the road');
});

test('nonsense rules stop only their own car', () => {
  for (const rules of [[null], [rule('constructor', brake)], [stopped('nowhere', brake)], Array(51).fill(rule('close', brake))]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: simple([speed(20)], ...rules) });
    drive(sim, 20);
    assert.ok(car.error, JSON.stringify(rules).slice(0, 60));
  }
  // all the rules together share one limit
  const long = ['close', 'junction'].map((when) => rule(when, ...Array(200).fill({ id: 'v', op: 'set', key: 'v', name: 'v', v: { op: 'num', v: 1 } })));
  const go = (list) => runRules(list, { ahead: 1, junction: 1 }, {}, new Set(), null, new Map());
  go(long.slice(0, 1));
  assert.throws(() => go(long), /too long/);
});
