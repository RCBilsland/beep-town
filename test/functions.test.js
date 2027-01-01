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
  const variables = blocks.flatMap((b) => (b.type.startsWith('procedures_def') && b.extraState?.params) || []);   // as in a saved program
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

test('the menu offers the blocks that make a function, then those made', () => {
  const types = (workspace) => functionMenu(workspace).map(({ type }) => type);
  assert.deepEqual(types(open()), ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_ifreturn']);
  const workspace = open(make('slow'), make('wave'));
  assert.deepEqual(types(workspace), ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_ifreturn', 'procedures_callnoreturn', 'procedures_callnoreturn']);
  assert.deepEqual(functionMenu(workspace).slice(3).map((b) => b.extraState.name), ['slow', 'wave']);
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
  assert.deepEqual(menu.map((b) => b.fields?.VAR?.id ?? b.extraState?.name ?? b.type), ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_ifreturn', 'go', 'speed', 'time', 'stop']);
});

test('a program with inputs is the same after saving, and its speeds are left for the child when the units change', () => {
  const at = { type: 'car_speed', id: 'at', inputs: { MPH: { block: variable('speed') } } };
  const saved = JSON.parse(JSON.stringify(save(open(start(useWith('go', { speed: number(17) })), withInputs('go', ['speed'], at)))));
  const again = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(saved, again);
  assert.deepEqual(JSON.parse(JSON.stringify(save(again))), saved);
  assert.equal(convertProgram(saved, true).sure, false);
});

// ---- values given back ----

const back = (v, id = 'back') => ({ id, op: 'give', v });
const ask = (fn, inputs = {}, id = `ask ${fn}`) => ({ ...give(fn, inputs, id), op: 'ask', name: fn });
const sum = (fn, a, b) => ({ op: 'math', fn, a, b });

const block = (type, more) => ({ block: { type, ...more } });
const returns = (fn, names, value, ...blocks) => {
  const made = withInputs(fn, names, ...blocks);
  return { ...made, type: 'procedures_defreturn', inputs: { ...made.inputs, ...(value && { RETURN: value }) } };
};
const asks = (fn, inputs = {}) => ({ block: { ...useWith(fn, inputs), type: 'procedures_callreturn', id: `ask ${fn}` } });
const speedOf = (value) => ({ type: 'car_speed', id: 'at', inputs: { MPH: value } });

test('a function gives back a value worked out from its inputs', () => {
  const twice = block('math_arithmetic', { fields: { OP: 'MULTIPLY' }, inputs: { A: { block: variable('x') }, B: number(2) } });
  const program = compile(open(start(speedOf(asks('twice', { x: number(8) }))), returns('twice', ['x'], twice)));
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program });
  drive(sim, 0.1);
  assert.equal(car.error, null);
  assert.equal(car.command.mph, 16);
  const { ran } = run(program.start, {}, {}, new Map(), { functions: program.functions });
  assert.deepEqual(ran, ['at', 'ask twice', 'twice', 'twice']);
});

test('its blocks run before it gives back the value, which can be true or false', () => {
  const functions = { f: [put('x', n(7)), back(get('x'))], yes: [back({ op: 'bool', v: true })] };
  assert.equal(runWith(functions, [goAt(ask('f'))]).command.mph, 7);
  const choose = { id: 'if', op: 'if', branches: [{ when: ask('yes'), do: [goAt(n(3))] }] };
  const { command, reasons } = runWith(functions, [choose]);
  assert.equal(command.mph, 3);
  assert.deepEqual(reasons, ['yes (true)']);
});

test('a function with no value to give back gives 0, and not the last value of another', () => {
  const functions = { none: [], empty: [back(null)], five: [back(n(5))], outer: [call('five'), goAt(ask('five'))] };
  for (const fn of ['none', 'empty', 'outer']) assert.equal(runWith(functions, [goAt(ask('five'), 'a'), goAt(ask(fn), 'b')]).command.mph, 0, fn);
  assert.equal(runWith({ ...functions, both: [back(sum('ADD', ask('five'), ask('none')))] }, [goAt(ask('both'))]).command.mph, 5);
});

test('a function can use its own value, but not for ever', () => {
  const less = sum('MINUS', get('n'), n(1));
  const total = { f: [put('t', n(0)), { id: 'if', op: 'if', branches: [{ when: { op: 'compare', fn: 'GT', a: get('n'), b: n(0) }, do: [put('t', sum('ADD', get('n'), ask('f', { n: less, t: n(0) })))] }] }, back(get('t'))] };
  assert.equal(runWith(total, [goAt(ask('f', { n: n(4), t: n(0) }))]).command.mph, 10);
  assert.throws(() => runWith({ f: [back(ask('f'))] }, [goAt(ask('f'))]), /too many times/);
  for (const fn of ['nothing', 'constructor', '__proto__']) assert.throws(() => runWith({}, [goAt(ask(fn))]), /Unknown function/);
});

test('a function that is missing, switched off or has nothing to return gives 0', () => {
  const off = { ...returns('off', [], number(9)), disabledReasons: ['MANUALLY_DISABLED'] };
  for (const [fn, ...made] of [['gone'], ['off', off], ['empty', returns('empty', [])]]) {
    const { start: list, functions } = compile(open(start(speedOf(asks(fn))), ...made));
    assert.equal(runWith(functions, list).command.mph, 0, fn);
  }
});

test('functions found only through a value are in the program, and changing one applies at once', () => {
  const program = (v) => compile(open(start(speedOf(asks('outer'))), returns('outer', [], asks('inner')), returns('inner', [], number(v)), returns('spare', [], number(1))));
  assert.deepEqual(Object.keys(program(1).functions).sort(), ['inner', 'outer']);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: program(10) });
  drive(sim, 0.1);
  car.program = program(20);
  drive(sim, 0.1);
  assert.equal(car.command.mph, 20);
});

test('"when … becomes true" can use a function, which only works out its value there', () => {
  const functions = { late: [goAt(n(50), 'no'), back({ op: 'compare', fn: 'GT', a: { op: 'time' }, b: n(1) })] };
  const events = [{ id: 'e', when: ask('late'), do: [say('now')] }];
  const state = freshEvents();
  const base = { mph: 5 };
  const at = (time) => runEvents(events, { time }, base, state, new Map(), { steps: 0 }, functions).said;
  assert.deepEqual([at(0), at(2)], [null, 'now']);
  assert.equal(base.mph, 5);
});

test('inputs of a function that gives back a value keep their numbers, and the menu has both', () => {
  const workspace = open(start(speedOf(asks('f', { a: number(1), b: number(2) }))), returns('f', ['a', 'b']));
  setInputs(workspace, 'f', 'b');
  assert.deepEqual(numbers(workspace, 'ask f'), [['b', 2]]);
  assert.deepEqual(functionMenu(workspace).slice(3).map(({ type }) => type), ['procedures_callreturn', 'variables_get']);
});

test('a program with values given back is the same after saving, and the child is asked about speeds when the units change', () => {
  const saved = JSON.parse(JSON.stringify(save(open(start(speedOf(asks('f'))), returns('f', [], number(20))))));
  const again = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(saved, again);
  assert.deepEqual(JSON.parse(JSON.stringify(save(again))), saved);
  assert.equal(convertProgram(saved, true).sure, false);
  const sensed = save(open(returns('f', [], block('car_mph'))));
  assert.equal(convertProgram(sensed, true).sure, false);
});

// ---- stopping early ----

const truth = (v) => ({ op: 'bool', v });
const leave = (when, v, id = 'leave') => ({ id, op: 'leave', when, ...(v !== undefined && { v }) });
const less = (key, than) => ({ op: 'compare', fn: 'LT', a: get(key), b: n(than) });

test('"if … return" stops the function and gives back its value, only when true', () => {
  const functions = { f: [leave(less('x', 2), n(1), 'first'), leave(less('x', 4), n(3), 'second'), put('late', n(9)), back(get('x'))] };
  for (const [x, speed, late] of [[0, 1, false], [3, 3, false], [8, 8, true]]) {
    const { command, memory } = runWith(functions, [goAt(ask('f', { x: n(x) }))]);
    assert.equal(command.mph, speed);
    assert.equal(memory.has('late'), late);
  }
  assert.equal(runWith({ f: [leave(truth(true), null), back(n(5))] }, [goAt(ask('f'))]).command.mph, 0, 'nothing put in it');
});

test('it stops the function from inside an "if", but not what used the function', () => {
  const inIf = { id: 'if', op: 'if', branches: [{ when: truth(true), do: [leave(truth(true)), goAt(n(40), 'no')] }] };
  const functions = { inner: [inIf, goAt(n(50), 'never')], outer: [call('inner'), say('after inner')] };
  const { command, said, ran } = runWith(functions, [goAt(n(5), 'yes'), call('outer'), put('end', n(1))]);
  assert.equal(command.mph, 5);
  assert.equal(said, 'after inner');
  assert.ok(ran.includes('set end') && ran.includes('leave') && !ran.includes('no') && !ran.includes('never'));
});

test('a value worked out by a function that stops early leaves the one using it running', () => {
  const functions = { quick: [leave(truth(true), n(2)), back(n(9))], f: [leave({ op: 'compare', fn: 'GT', a: ask('quick'), b: n(5) }, n(1)), back(sum('ADD', ask('quick'), n(10)))] };
  assert.equal(runWith(functions, [goAt(ask('f'))]).command.mph, 12);
});

test('inside "after" it stops only the blocks in there', () => {
  const functions = { f: [{ id: 'wait', op: 'after', seconds: n(1), do: [say('one'), leave(truth(true)), goAt(n(50), 'no')] }, goAt(n(7), 'now')] };
  const state = freshEvents();
  const base = {};
  const at = (time) => runEvents([{ id: 'e', when: truth(true), do: [call('f')] }], { time }, base, state, new Map(), { steps: 0 }, functions).said;
  assert.equal(at(0), null);
  assert.equal(at(1.1), 'one');
  assert.equal(base.mph, 7);
});

test('the block has a place for a value only in a function that gives one back, and is left out elsewhere', async () => {
  const early = (id, value) => ({ type: 'procedures_ifreturn', id, inputs: { CONDITION: block('logic_boolean', { fields: { BOOL: 'TRUE' } }), ...(value && { VALUE: value }) } });
  const workspace = open(
    start(use('stop'), speedOf(asks('f')), early('outside')),
    make('stop', early('plain'), speed(30)),
    returns('f', [], number(9), early('valued', number(4))),
  );
  await new Promise((ready) => { setTimeout(ready, 50); });   // Blockly looks at where the block is when told that it is there
  const { start: list, functions } = compile(workspace);
  assert.deepEqual(list.map(({ op }) => op), ['call', 'speed']);
  assert.equal('v' in functions.stop[0], false);
  assert.equal(functions.f[0].v.v, 4);
  const { command, ran } = runWith(functions, list);
  assert.equal(command.mph, 4);
  assert.ok(!ran.includes('speed30'));
  const saved = JSON.parse(JSON.stringify(save(workspace)));
  const again = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(saved, again);
  assert.deepEqual(compile(again), compile(workspace));
  assert.equal(convertProgram(save(open(returns('g', [], number(1), early('fast', block('car_mph'))))), true).sure, false);
});
