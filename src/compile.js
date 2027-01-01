// Turns Blockly blocks into the plain data that sim/interpreter.js runs.

import * as Blockly from 'blockly/core';
import { called } from './sim/interpreter.js';

/** The block that makes the function a block uses. */
const madeBy = (block) => Blockly.Procedures.getDefinition(block.getProcedureCall(), block.workspace);
/** Whether a block uses a function that is not there, or is switched off. */
const isLost = (block) => USERS.includes(block.type) && !madeBy(block)?.isEnabled();
const USERS = ['procedures_callnoreturn', 'procedures_callreturn'];
/** What a block that uses a function gives it. */
const given = (block) => {
  const inputs = madeBy(block).getVarModels().map((v, i) => ({ key: v.getId(), name: v.getName(), v: expr(block, `ARG${i}`) }));
  return { fn: madeBy(block).id, ...(inputs.length && { inputs }) };
};
/** The blocks in a function. One that gives back a value does that last. */
const inside = (block) => [
  ...stack(block.getInputTargetBlock('STACK')),
  ...(block.type === 'procedures_defreturn' ? [{ id: block.id, op: 'give', v: expr(block, 'RETURN') }] : []),
];

const stack = (block) => {
  const out = [];
  for (let b = block; b; b = b.getNextBlock()) if (b.isEnabled() && !isLost(b)) out.push(STATEMENTS[b.type](b));
  return out;
};
const expr = (block, input) => {
  const b = block.getInputTargetBlock(input);
  return b && !isLost(b) ? { id: b.id, ...VALUES[b.type](b) } : null;
};

const addressOf = (block) => `${block.getFieldValue('NUMBER')} ${block.getFieldValue('ROAD')}`;
const variable = (block) => ({ key: block.getFieldValue('VAR'), name: block.getField('VAR').getText() });

const STATEMENTS = {
  car_speed: (b) => ({ id: b.id, op: 'speed', v: expr(b, 'MPH') }),
  car_legal: (b) => ({ id: b.id, op: 'legal' }),
  car_brake: (b) => ({ id: b.id, op: 'brake' }),
  car_steer: (b) => ({ id: b.id, op: 'steer', v: expr(b, 'VALUE') }),
  car_follow: (b) => ({ id: b.id, op: 'follow' }),
  car_turn: (b) => ({ id: b.id, op: 'turn', way: b.getFieldValue('WAY') }),
  car_exit: (b) => ({ id: b.id, op: 'exit', n: Number(b.getFieldValue('EXIT')) }),
  car_accelerator: (b) => ({ id: b.id, op: 'pedal', pedal: 'accelerator', v: expr(b, 'PRESS') }),
  car_brake_pedal: (b) => ({ id: b.id, op: 'pedal', pedal: 'brake', v: expr(b, 'PRESS') }),
  car_head: (b) => ({ id: b.id, op: 'head', place: b.getFieldValue('PLACE') }),
  car_head_address: (b) => ({ id: b.id, op: 'headTo', number: expr(b, 'NUMBER'), road: b.getFieldValue('ROAD') }),
  car_go_to: (b) => ({ id: b.id, op: 'goTo' }),
  car_pull_over: (b) => ({ id: b.id, op: 'pull' }),
  car_keep: (b) => ({ id: b.id, op: 'keep', side: b.getFieldValue('SIDE') }),
  car_lights: (b) => ({ id: b.id, op: 'lights', on: b.getFieldValue('ON') === 'on' }),
  variables_set: (b) => ({ id: b.id, op: 'set', ...variable(b), v: expr(b, 'VALUE') }),
  math_change: (b) => ({ id: b.id, op: 'set', ...variable(b), v: { op: 'math', fn: 'ADD', a: { op: 'get', ...variable(b) }, b: expr(b, 'DELTA') } }),
  car_indicate: (b) => ({ id: b.id, op: 'signal', way: b.getFieldValue('WAY') }),
  car_gear: (b) => ({ id: b.id, op: 'shift', to: b.getFieldValue('GEAR') === 'auto' ? 'auto' : Number(b.getFieldValue('GEAR')) }),
  car_shift: (b) => ({ id: b.id, op: 'shift', to: b.getFieldValue('WAY') }),
  car_after: (b) => ({ id: b.id, op: 'after', seconds: expr(b, 'SECONDS'), do: stack(b.getInputTargetBlock('DO')) }),
  car_for: (b) => ({ id: b.id, op: 'for', seconds: expr(b, 'SECONDS'), do: stack(b.getInputTargetBlock('DO')) }),
  car_say: (b) => ({ id: b.id, op: 'say', text: b.getFieldValue('TEXT') }),
  procedures_callnoreturn: (b) => ({ id: b.id, op: 'call', ...given(b) }),
  // in a function that gives nothing back, it has nowhere to put a value
  procedures_ifreturn: (b) => ({ id: b.id, op: 'leave', when: expr(b, 'CONDITION'), ...(b.getInput('VALUE').connection && { v: expr(b, 'VALUE') }) }),
  controls_if: (b) => {
    const branches = [];
    for (let i = 0; b.getInput(`IF${i}`); i++) {
      branches.push({ when: expr(b, `IF${i}`), do: stack(b.getInputTargetBlock(`DO${i}`)) });
    }
    return { id: b.id, op: 'if', branches, else: stack(b.getInputTargetBlock('ELSE')) };
  },
};
STATEMENTS.controls_ifelse = STATEMENTS.controls_if;

const VALUES = {
  car_arrow: (b) => ({ op: 'arrow', arrow: b.getFieldValue('ARROW') }),
  car_ahead: () => ({ op: 'ahead' }),
  car_to_crossing: () => ({ op: 'shut' }),
  car_lane: () => ({ op: 'lane' }),
  car_mph: () => ({ op: 'mph' }),
  car_my_gear: () => ({ op: 'gear' }),
  car_revs: () => ({ op: 'revs' }),
  car_red: () => ({ op: 'red' }),
  car_top: () => ({ op: 'top' }),
  car_junction: () => ({ op: 'junction' }),
  car_clear: () => ({ op: 'clear' }),
  car_roundabout: () => ({ op: 'roundabout' }),
  car_passed: () => ({ op: 'passed' }),
  car_closing: () => ({ op: 'closing' }),
  car_bend: () => ({ op: 'bend' }),
  car_slope: () => ({ op: 'slope' }),
  car_time: () => ({ op: 'time' }),
  car_other: (b) => ({ op: 'other', n: Number(b.getFieldValue('N')), from: b.getFieldValue('FROM'), what: b.getFieldValue('WHAT') }),
  car_other_signal: (b) => ({ op: 'signal', n: Number(b.getFieldValue('N')), from: b.getFieldValue('FROM'), way: b.getFieldValue('WAY') }),
  car_near: (b) => ({ op: 'near', from: b.getFieldValue('FROM'), what: b.getFieldValue('WHAT') }),
  car_near_is: (b) => ({ op: 'nearIs', from: b.getFieldValue('FROM'), state: b.getFieldValue('STATE') }),
  car_that: (b) => ({ op: 'that', what: b.getFieldValue('WHAT') }),
  car_that_is: (b) => ({ op: 'thatIs', state: b.getFieldValue('STATE') }),
  car_to_place: () => ({ op: 'toPlace' }),
  car_last_stop: (b) => ({ op: 'lastStop', place: b.getFieldValue('PLACE') }),
  car_last_address: (b) => ({ op: 'lastStop', place: addressOf(b) }),
  car_on_road: (b) => ({ op: 'onRoad', road: b.getFieldValue('ROAD') }),
  car_called: () => ({ op: 'called' }),
  car_to_emergency: () => ({ op: 'toEmergency' }),
  car_advice: (b) => ({ op: 'advice', way: b.getFieldValue('WAY') }),
  car_light: (b) => ({ op: 'light', is: b.getFieldValue('IS') }),
  car_light_seconds: () => ({ op: 'lightSeconds' }),
  car_limit: (b) => ({ op: 'limit', where: b.getFieldValue('WHERE') }),
  car_warned: (b) => ({ op: 'warned', of: b.getFieldValue('OF') }),
  car_next_sign: (b) => ({ op: 'nextSign', kind: b.getFieldValue('KIND') }),
  car_to_sign: () => ({ op: 'toSign' }),
  car_room: () => ({ op: 'room' }),
  car_flashing: () => ({ op: 'flashing' }),
  car_way: (b) => ({ op: 'way', way: b.getFieldValue('WAY') }),
  procedures_callreturn: (b) => ({ op: 'ask', name: b.getProcedureCall(), ...given(b) }),
  variables_get: (b) => ({ op: 'get', ...variable(b) }),
  math_choose: (b) => ({ op: 'math', fn: b.getFieldValue('OP'), a: expr(b, 'A'), b: expr(b, 'B') }),
  math_number: (b) => ({ op: 'num', v: Number(b.getFieldValue('NUM')) }),
  math_arithmetic: (b) => ({ op: 'math', fn: b.getFieldValue('OP'), a: expr(b, 'A'), b: expr(b, 'B') }),
  logic_compare: (b) => ({ op: 'compare', fn: b.getFieldValue('OP'), a: expr(b, 'A'), b: expr(b, 'B') }),
  logic_operation: (b) => ({ op: b.getFieldValue('OP') === 'AND' ? 'and' : 'or', a: expr(b, 'A'), b: expr(b, 'B') }),
  logic_negate: (b) => ({ op: 'not', a: expr(b, 'BOOL') }),
  logic_boolean: (b) => ({ op: 'bool', v: b.getFieldValue('BOOL') === 'TRUE' }),
};

/** The arrows that a part of a program uses. */
const arrowsIn = (part) => (part === null || typeof part !== 'object' ? []
  : [...(part.op === 'arrow' ? [part.arrow] : []), ...Object.values(part).flatMap(arrowsIn)]);

/** metric: whether the speeds in the blocks are in km/h. language: for explaining what the program does. */
export function compile(workspace, metric = false, language = 'en') {
  const program = { start: [], tick: [], rules: [], events: [], auto: true, metric, language };
  for (const b of workspace.getTopBlocks(true)) {   // from the top of the page down: higher rules come first
    if (b.type === 'car_start') program.start.push(...stack(b.getInputTargetBlock('DO')));
    if (b.type === 'car_tick') {
      program.tick.push(...stack(b.getInputTargetBlock('DO')));
      program.auto = false;              // this program does its own steering
    }
    if (b.type === 'car_when_vehicle') {
      program.events.push({ id: b.id, from: b.getFieldValue('FROM'), what: b.getFieldValue('WHAT'), do: stack(b.getInputTargetBlock('DO')) });
    }
    if (b.type === 'car_when_true') program.events.push({ id: b.id, when: expr(b, 'TEST'), do: stack(b.getInputTargetBlock('DO')) });
    if (b.type === 'car_whenever') program.rules.push({ id: b.id, when: b.getFieldValue('WHEN'), do: stack(b.getInputTargetBlock('DO')) });
    if (b.type === 'car_whenever_stopped') {
      program.rules.push({ id: b.id, when: 'stopped', place: b.getFieldValue('PLACE'), do: stack(b.getInputTargetBlock('DO')) });
    }
    if (b.type === 'car_whenever_address') program.rules.push({ id: b.id, when: 'stopped', place: addressOf(b), do: stack(b.getInputTargetBlock('DO')) });
  }
  const functions = {};                  // only those in use, so that the others change nothing
  for (let fresh = called(program); fresh.length; fresh = fresh.flatMap((id) => called(functions[id])).filter((id) => !functions[id])) {
    for (const id of fresh) functions[id] = inside(workspace.getBlockById(id));
  }
  if (Object.keys(functions).length) program.functions = functions;
  const arrows = [...new Set(arrowsIn(program))];
  if (arrows.length) program.arrows = arrows;    // it is driven by hand
  return program;
}
