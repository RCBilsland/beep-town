// Programs in kilometres an hour.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MILE, convertProgram, convertSpeed, speedText } from '../src/sim/units.js';
import { run } from '../src/sim/interpreter.js';
import { EXAMPLES } from '../src/programs.js';
import { compileExample } from './advanced-checks.js';
import { bumps, drive, n, offRoad, pushedIn, speed } from './helpers.js';

const number = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const block = (type, inputs, fields) => ({ block: { type, ...(fields && { fields }), ...(inputs && { inputs }) } });
const sum = (OP, A, B) => block('math_arithmetic', { A, B }, { OP });
const less = (A, B) => block('logic_compare', { A, B }, { OP: 'LT' });
const at = (MPH) => ({ blocks: { blocks: [{ type: 'car_speed', inputs: { MPH } }] } });
const when = (IF0) => ({ blocks: { blocks: [{ type: 'controls_if', inputs: { IF0 } }] } });
const numbers = (state) => [...JSON.stringify(state).matchAll(/"NUM":([\d.]+)/g)].map((m) => Number(m[1]));

test('speeds change unit, and come back to what they were', () => {
  assert.deepEqual([25, 30, 20, 0, 5].map((v) => convertSpeed(v, true)), [40, 48, 32, 0, 8]);
  for (let v = 0; v <= 120; v++) assert.equal(convertSpeed(convertSpeed(v, true), false), v);
  assert.deepEqual([speedText(30, false), speedText(30, true), speedText(-0.1, true)], ['30 mph', '48 km/h', '0 km/h']);
});

test('only the numbers that are speeds are converted', () => {
  const mph = block('car_mph');
  const top = block('car_top');
  for (const [state, expected, sure] of [
    [at(number(25)), [40], true],
    [at(sum('ADD', sum('DIVIDE', top, number(4)), number(10))), [4, 16], true],
    [at(sum('MULTIPLY', number(2), number(10))), [3.2, 10], true],
    [at(sum('MULTIPLY', number(5), block('car_ahead'))), [8], true],
    [at(sum('MULTIPLY', block('car_ahead'), number(5))), [8], true],
    [at(block('variables_get')), [], false],
    [when(less(mph, number(10))), [16], true],
    [when(less(block('car_near', null, { WHAT: 'mph' }), number(20))), [32], true],
    [when(less(block('car_near', null, { WHAT: 'lengths' }), number(2))), [2], true],
    [when(less(block('car_ahead'), number(2))), [2], true],
    [when(less(block('car_ahead'), sum('ADD', number(2), sum('DIVIDE', block('car_closing'), number(8))))), [2, 8], false],
  ]) {
    const before = JSON.stringify(state);
    const result = convertProgram(state, true);
    assert.deepEqual([numbers(result.state), result.sure], [expected, sure], before);
    assert.equal(JSON.stringify(state), before, 'the original is left alone');
  }
});

test('a program in km/h senses, sets and explains its speeds in km/h', () => {
  const sensors = { metric: true, mph: 25, top: 50, closing: -10, near: { ahead: { mph: 20, lengths: 3 } }, time: 0 };
  const ask = (e) => run([{ op: 'test', v: { op: 'compare', fn: 'GT', a: e, b: n(1) } }], sensors, {}).reasons[0];
  assert.match(ask({ op: 'mph' }), /my speed \(40 km\/h\) is more/);
  assert.match(ask({ op: 'top' }), /80 km\/h/);
  assert.match(ask({ op: 'closing' }), /-16 km\/h/);
  assert.match(ask({ op: 'near', from: 'ahead', what: 'mph' }), /32 km\/h/);
  assert.match(ask({ op: 'near', from: 'ahead', what: 'lengths' }), /3\.0 lengths/);
  const command = {};
  assert.deepEqual(run([speed(40)], sensors, command).actions, ['drive at 40 km/h']);
  assert.ok(Math.abs(command.mph - 40 / MILE) < 1e-9);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { start: [speed(40)], tick: [], auto: true, metric: true } });
  drive(sim, 1);
  assert.deepEqual(car.log[0].did, ['drive at 40 km/h']);
  car.program = { ...car.program, start: [speed(25)], metric: false };
  drive(sim, 1);
  assert.match(car.log.at(-1).did.join(), / mph$/, 'the explanation changes with the units');
});

test('every example drives as well in km/h as in mph', () => {
  for (const name of Object.keys(EXAMPLES)) {
    const [mph, kmh] = [false, true].map((metric) => {
      const sim = new Sim();
      const car = sim.addCar({ name: 'a', program: compileExample(name, undefined, metric) });
      drive(sim, 40);
      assert.equal(car.error, null, name);
      return car;
    });
    assert.ok(Math.abs(mph.trip.fastest - kmh.trip.fastest) < 1.5, `${name}: ${mph.trip.fastest} and ${kmh.trip.fastest}`);
    if (!bumps(mph)) assert.equal(bumps(kmh), 0, name);
    if (!pushedIn(mph)) assert.equal(pushedIn(kmh), 0, name);
    if (!offRoad(mph)) assert.equal(offRoad(kmh), 0, name);
  }
});
