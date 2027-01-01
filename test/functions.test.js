// Functions: blocks that a child names and uses again.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compileBlocks } from './advanced-checks.js';
import { Sim } from '../src/sim/sim.js';
import { run, runRules } from '../src/sim/interpreter.js';
import { freshEvents, lasting, runEvents } from '../src/sim/events.js';
import { convertProgram } from '../src/sim/units.js';
import { drive, n } from './helpers.js';

const Blockly = await import('blockly/core');
const { functionMenu, save } = await import('../src/blocks.js');
const { compile } = await import('../src/compile.js');
// inputs hold numbers in placeholder ("shadow") blocks, which need a web page. Blockly comes with one to use outside a browser
const { JSDOM } = await import('jsdom');
const { document, DOMParser, XMLSerializer } = new JSDOM().window;
Blockly.utils.xml.injectDependencies({ document, DOMParser, XMLSerializer });

const stack = (...blocks) => blocks.reduceRight((next, block) => ({ ...block, ...(next && { next: { block: next } }) }), null);
const speed = (mph, id = `speed${mph}`) => ({ type: 'car_speed', id, inputs: { MPH: { block: { type: 'math_number', fields: { NUM: mph } } } } });
const make = (name, ...blocks) => ({ type: 'procedures_defnoreturn', id: name, fields: { NAME: name }, ...(blocks.length && { inputs: { STACK: { block: stack(...blocks) } } }) });
const use = (name, id = `use ${name}`) => ({ type: 'procedures_callnoreturn', id, extraState: { name } });
const start = (...blocks) => ({ type: 'car_start', id: 'start', inputs: { DO: { block: stack(...blocks) } } });
const open = (...blocks) => {
  const workspace = new Blockly.Workspace();
  const variables = blocks.flatMap((b) => (b.type === 'procedures_defnoreturn' && b.extraState?.params) || []);   // as in a saved program
  Blockly.serialization.workspaces.load({ variables, blocks: { languageVersion: 0, blocks } }, workspace);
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

// ---- inputs ----

const get = (key) => ({ op: 'get', key, name: key });
const give = (fn, inputs, id = `use ${fn}`) => ({ id, op: 'call', fn, inputs: Object.entries(inputs).map(([key, v]) => ({ key, name: key, v })) });
const goAt = (v, id = 'go') => ({ id, op: 'speed', v });
const put = (key, v) => ({ id: `set ${key}`, op: 'set', key, name: key, v });
const runWith = (functions, statements, memory = new Map()) => {
  const command = {};
  const result = run(statements, {}, command, memory, { functions });
  return { ...result, command, memory };
};

const number = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const variable = (name) => ({ type: 'variables_get', fields: { VAR: { id: name } } });
const withInputs = (fn, names, ...blocks) => ({ ...make(fn, ...blocks), extraState: { params: names.map((name) => ({ name, id: name })) } });
const useWith = (fn, inputs) => ({
  ...use(fn), extraState: { name: fn, params: Object.keys(inputs) }, inputs: Object.fromEntries(Object.values(inputs).map((v, i) => [`ARG${i}`, v])),
});
const numbers = (workspace, id) => workspace.getBlockById(id).inputList.slice(1).map((input) => [input.fieldRow[0].getText(), input.connection.targetBlock()?.getFieldValue('NUM')]);
const setInputs = (workspace, fn, ...names) => workspace.getBlockById(fn).loadExtraState({ params: names.map((name) => ({ name, id: name })) });

test('a function is given its inputs by the block that uses it', () => {
  const at = { type: 'car_speed', id: 'at', inputs: { MPH: { block: variable('speed') } } };
  const program = compile(open(start(useWith('go', { speed: number(17), time: number(3) })), withInputs('go', ['speed', 'time'], at)));
  assert.deepEqual(program.start[0].inputs.map(({ key, name, v }) => [key, name, v.v]), [['speed', 'speed', 17], ['time', 'time', 3]]);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program });
  drive(sim, 0.1);
  assert.equal(car.error, null);
  assert.equal(car.command.mph, 17);
  assert.equal(car.memory.size, 0);
});

test('an input hides a variable with the same name, and leaves it alone', () => {
  const memory = new Map([['x', { name: 'x', v: 40 }]]);
  const functions = { f: [put('x', { op: 'math', fn: 'ADD', a: get('x'), b: n(1) }), goAt(get('x'))] };
  assert.equal(runWith(functions, [give('f', { x: n(5) })], memory).command.mph, 6);
  assert.equal(memory.get('x').v, 40);
  assert.equal(runWith(functions, [give('f', { x: n(5) }), goAt(get('x'))], memory).command.mph, 40);
});

test('a function does not see the inputs of the one that uses it', () => {
  const functions = { outer: [call('inner')], inner: [goAt(get('x'))] };
  assert.equal(runWith(functions, [give('outer', { x: n(9) })]).command.mph, 0);
});

test('inputs are worked out before any is used, and a function that uses itself has new ones each time', () => {
  const swap = { f: [{ id: 'if', op: 'if', branches: [{ when: get('again'), do: [give('f', { a: get('b'), b: get('a'), again: { op: 'bool', v: false } }, 'in')] }], else: [goAt(get('a'))] }] };
  assert.equal(runWith(swap, [give('f', { a: n(1), b: n(2), again: { op: 'bool', v: true } })]).command.mph, 2);
  const count = { f: [{ id: 'if', op: 'if', branches: [{ when: { op: 'compare', fn: 'GT', a: get('n'), b: n(0) }, do: [give('f', { n: { op: 'math', fn: 'MINUS', a: get('n'), b: n(1) } }, 'in')] }] }, goAt(get('n'))] };
  assert.equal(runWith(count, [give('f', { n: n(4) })]).command.mph, 4);
});

test('an input with nothing in it is 0, and inputs from a stranger are made safe', () => {
  assert.equal(runWith({ f: [goAt(get('x'))] }, [give('f', { x: null })]).command.mph, 0);
  const inputs = [{ key: '__proto__', name: 'y'.repeat(500), v: n('many') }];
  const { command, reasons } = runWith({ f: [goAt(get('__proto__'))] }, [{ id: 'c', op: 'call', fn: 'f', inputs }]);
  assert.equal(command.mph, 0);
  assert.deepEqual(reasons, []);
  const lots = { f: [say('hi')] };
  assert.throws(() => runWith(lots, [{ id: 'c', op: 'call', fn: 'f', inputs: Array.from({ length: 600 }, (_, i) => ({ key: i, v: n(1) })) }]), /too long/);
});

test('"after" and "for the next" remember the inputs they started with', () => {
  const yes = { op: 'bool', v: true };
  for (const op of ['after', 'for']) {
    const functions = { later: [{ id: 'wait', op, seconds: n(1), do: [goAt(get('x'))] }] };
    const events = [{ id: 'e1', when: yes, do: [give('later', { x: n(11) }, 'one')] }, { id: 'e2', when: yes, do: [give('later', { x: n(22) }, 'two')] }];
    const state = freshEvents();
    const base = {};
    const at = (time) => runEvents(events, { time }, base, state, new Map(), { steps: 0 }, functions);
    at(0);
    if (op === 'after') {
      at(1.1);
      assert.equal(base.mph, 11);        // where two want the same thing, the first has it
    } else {
      const speeds = lasting(state, 'en').map((one) => runRules([], {}, {}, new Set(), null, new Map(), { extra: [one], timers: state.timers, functions }).command.mph);
      assert.deepEqual(speeds, [22, 11]);
    }
  }
});

test('changing what the start gives a function starts again', () => {
  const sim = new Sim();
  const program = (mph) => ({ start: [give('a', { x: n(mph) })], tick: [], rules: [], events: [], auto: true, functions: { a: [goAt(get('x'))] } });
  const car = sim.addCar({ name: 'a', program: program(10) });
  drive(sim, 0.1);
  car.program = program(20);
  drive(sim, 0.1);
  assert.equal(car.command.mph, 20);
});

test('each input keeps its number when others are added, moved, renamed or taken away', () => {
  const workspace = open(start(useWith('go', { a: number(1), b: number(2) })), withInputs('go', ['a', 'b']));
  const now = () => numbers(workspace, 'use go');
  assert.deepEqual(now(), [['a', 1], ['b', 2]]);
  setInputs(workspace, 'go', 'b', 'a', 'c');
  assert.deepEqual(now(), [['b', 2], ['a', 1], ['c', 0]]);
  setInputs(workspace, 'go', 'a', 'c');
  assert.deepEqual(now(), [['a', 1], ['c', 0]]);
  workspace.getVariableMap().renameVariable(workspace.getVariableMap().getVariableById('a'), 'first');
  assert.deepEqual(now(), [['first', 1], ['c', 0]]);
  setInputs(workspace, 'go', 'b');
  assert.deepEqual(now(), [['b', 2]], 'as when something is undone');
  setInputs(workspace, 'go');
  assert.deepEqual(now(), []);
});

test('the menu has the inputs of each function after it', () => {
  const menu = functionMenu(open(withInputs('go', ['speed', 'time']), make('stop')));
  assert.deepEqual(menu.map((b) => b.fields?.VAR?.id ?? b.extraState?.name ?? b.type), ['procedures_defnoreturn', 'go', 'speed', 'time', 'stop']);
});

test('a program with inputs is the same after saving, and its speeds are left for the child when the units change', () => {
  const at = { type: 'car_speed', id: 'at', inputs: { MPH: { block: variable('speed') } } };
  const saved = JSON.parse(JSON.stringify(save(open(start(useWith('go', { speed: number(17) })), withInputs('go', ['speed'], at)))));
  const again = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(saved, again);
  assert.deepEqual(JSON.parse(JSON.stringify(save(again))), saved);
  assert.equal(convertProgram(saved, true).sure, false);
});
