// Functions: blocks that a child names and uses again.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compileBlocks } from './advanced-checks.js';
import { Sim } from '../src/sim/sim.js';
import { run, runRules } from '../src/sim/interpreter.js';
import { freshEvents, runEvents } from '../src/sim/events.js';
import { convertProgram } from '../src/sim/units.js';
import { drive, n } from './helpers.js';

const Blockly = await import('blockly/core');
const { functionMenu, save } = await import('../src/blocks.js');

const stack = (...blocks) => blocks.reduceRight((next, block) => ({ ...block, ...(next && { next: { block: next } }) }), null);
const speed = (mph, id = `speed${mph}`) => ({ type: 'car_speed', id, inputs: { MPH: { block: { type: 'math_number', fields: { NUM: mph } } } } });
const make = (name, ...blocks) => ({ type: 'procedures_defnoreturn', id: name, fields: { NAME: name }, ...(blocks.length && { inputs: { STACK: { block: stack(...blocks) } } }) });
const use = (name, id = `use ${name}`) => ({ type: 'procedures_callnoreturn', id, extraState: { name } });
const start = (...blocks) => ({ type: 'car_start', id: 'start', inputs: { DO: { block: stack(...blocks) } } });
const open = (...blocks) => {
  const workspace = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks } }, workspace);
  return workspace;
};

const say = (text, id = text) => ({ id, op: 'say', text });
const call = (fn, id = `use ${fn}`) => ({ id, op: 'call', fn });
const go = (mph) => ({ id: `go${mph}`, op: 'speed', v: n(mph) });

test('a function runs wherever it is used, and its blocks light up', () => {
  const program = compileBlocks(start(use('slow')), make('slow', speed(12)));
  assert.deepEqual(Object.keys(program.functions), ['slow']);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program });
  drive(sim, 0.1);
  assert.equal(car.error, null);
  assert.equal(car.command.mph, 12);
  const { ran } = run(program.start, {}, {}, new Map(), { functions: program.functions });
  assert.deepEqual(ran, ['use slow', 'slow', 'speed12']);
});

test('only functions in use are in the program, found through other functions, and the order of the blocks does not matter', () => {
  const { functions } = compileBlocks(make('inner', speed(5)), make('spare', { type: 'car_gear', fields: { GEAR: '2' } }), make('outer', use('inner')), start(use('outer')));
  assert.deepEqual(Object.keys(functions).sort(), ['inner', 'outer']);
  assert.equal(compileBlocks(start(speed(5))).functions, undefined);
});

test('a function that is missing or switched off is left out', () => {
  assert.deepEqual(compileBlocks(start(use('gone'), speed(5))).start.map(({ op }) => op), ['speed']);
  const off = { ...make('off', speed(9)), disabledReasons: ['MANUALLY_DISABLED'] };
  assert.deepEqual(compileBlocks(start(use('off'), speed(5)), off).start.map(({ op }) => op), ['speed']);
});

test('functions can use themselves, but not for ever', () => {
  const program = compileBlocks(start(use('round')), make('round', use('round', 'again')));
  const car = new Sim().addCar({ name: 'a', program });
  const sim = new Sim();
  const mine = sim.addCar({ name: 'b', program });
  drive(sim, 0.1);
  assert.equal(car.error, null);
  assert.match(mine.error, /use each other too many times/);
  const both = { a: [call('b'), call('b', 'x')], b: [call('a')] };
  assert.throws(() => run([call('a')], {}, {}, new Map(), { functions: both }), /too many times/);
  // many, but not deep
  const wide = { a: Array.from({ length: 30 }, () => call('b')), b: Array.from({ length: 30 }, () => say('hi')) };
  assert.throws(() => run([call('a')], {}, {}, new Map(), { functions: wide }), /too long/);
});

test('a program from someone else cannot use a function that is not its own', () => {
  for (const fn of ['nothing', 'constructor', '__proto__']) assert.throws(() => run([call(fn)], {}, {}, new Map(), { functions: {} }), /Unknown function/);
});

test('functions work in rules, and one that is overruled has not run', () => {
  const sensors = { ahead: 1, lane: 0, limit: 30, lastStop: 'school' };
  const functions = { slow: [go(5)], fast: [go(50)] };
  const rules = [{ id: 'r1', when: 'stopped', place: 'school', do: [call('slow')] }, { id: 'r2', when: 'stopped', place: 'school', do: [call('fast')] }];
  const r = runRules(rules, sensors, { mph: 30 }, new Set(), null, new Map(), { functions });
  assert.equal(r.command.mph, 5);
  assert.deepEqual(r.ran, ['r1', 'use slow', 'slow', 'go5']);
});

test('functions work in events, and each use has its own timers', () => {
  const functions = { later: [{ id: 'wait', op: 'after', seconds: n(1), do: [call('hello')] }], hello: [say('hello')] };
  const yes = { op: 'bool', v: true };
  const events = [{ id: 'e1', when: yes, do: [call('later', 'one')] }, { id: 'e2', when: yes, do: [call('later', 'two')] }];
  const state = freshEvents();
  const at = (time) => runEvents(events, { time }, {}, state, new Map(), { steps: 0 }, functions);
  at(0);
  assert.equal(state.timers.size, 2);
  const { said, because } = at(1.1);
  assert.equal(said, 'hello');
  assert.equal(because.length, 2);
  assert.ok(state.glow.at(-1).ids.includes('wait'));
  assert.equal(state.timers.size, 0);
});

test('changing a function used at the start applies at once, and changing another does not start again', () => {
  const sim = new Sim();
  const program = (mph, other) => ({ start: [call('a')], tick: [], rules: [], events: [], auto: true, functions: { a: [call('b')], b: [go(mph)], other: [go(other)] } });
  const car = sim.addCar({ name: 'a', program: program(10, 1) });
  drive(sim, 0.1);
  const { base } = car;
  car.program = program(10, 2);
  drive(sim, 0.1);
  assert.equal(car.base, base);
  car.program = program(20, 2);
  drive(sim, 0.1);
  assert.equal(car.command.mph, 20);
});

test('gear blocks in a function that is used mean manual gears', () => {
  const gear = { type: 'car_gear', fields: { GEAR: '2' } };
  for (const used of [true, false]) {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: compileBlocks(start(used ? use('g') : speed(5)), make('g', gear)) });
    drive(sim, 0.1);
    assert.equal(car.manual, used);
  }
});

test('the menu offers one block that makes a function, then those made', () => {
  const types = (workspace) => functionMenu(workspace).map(({ type }) => type);
  assert.deepEqual(types(open()), ['procedures_defnoreturn']);
  const workspace = open(make('slow'), make('wave'));
  assert.deepEqual(types(workspace), ['procedures_defnoreturn', 'procedures_callnoreturn', 'procedures_callnoreturn']);
  assert.deepEqual(functionMenu(workspace).slice(1).map((b) => b.extraState.name), ['slow', 'wave']);
});

test('renaming a function renames its uses, and no two have the same name', () => {
  const workspace = open(start(use('slow')), make('slow'), make('wave'));
  workspace.getBlockById('slow').setFieldValue('crawl', 'NAME');
  assert.equal(workspace.getBlockById('use slow').getProcedureCall(), 'crawl');
  workspace.getBlockById('wave').setFieldValue('crawl', 'NAME');
  assert.equal(workspace.getBlockById('wave').getFieldValue('NAME'), 'crawl2');
});

test('a program with functions is the same after saving, and its speeds change with the units', () => {
  const workspace = open(start(use('slow')), make('slow', speed(20)));
  const saved = JSON.parse(JSON.stringify(save(workspace)));
  assert.deepEqual(JSON.parse(JSON.stringify(save(open(...saved.blocks.blocks)))), saved);
  assert.doesNotMatch(JSON.stringify(saved), /comment/);
  const { state, sure } = convertProgram(saved, true);
  assert.ok(sure);
  const made = state.blocks.blocks.find(({ type }) => type === 'procedures_defnoreturn');
  assert.equal(made.inputs.STACK.block.inputs.MPH.block.fields.NUM, 32);
});
