// Runs a child's program. A program is plain data, never JavaScript, so it can
// only do what is listed here and is safe to run on a shared server:
//   { start: [statement...], tick: [statement...], rules: [{ id, when, do: [statement...] }...], events, functions, auto, metric, language }
// functions holds the lists of statements that a program has named, by id: { id: [statement...] }
// A block that uses one gives it its inputs: { op: 'call', fn, inputs: [{ key, name, v: value }...] }
// A function that gives back a value ends with { op: 'give', v: value }, and is used as a value: { op: 'ask', name, fn, inputs }
// { op: 'leave', when: value, v: value } stops a function early, and v is what it gives back.
// Rules apply while their situation lasts. Events are in events.js.
// With `auto` the car follows its lane by itself. With `metric` its speeds are in km/h.
// Its choices are explained in `language`.
// Every statement and value costs one step. Too many steps stops the program.

import { MOST_GEARS } from './gearbox.js';
import { KEEP as SIDE, opposite } from './sides.js';
import { PLACES as TOWN } from './town.js';
import { LIGHTS } from './lights.js';
import { SIGNS, WARNINGS, matches } from './signs.js';
import { limitIn, unitOf } from './units.js';
import { p, speaker } from './words.js';
import { isAddress } from './addresses.js';

export const STEP_LIMIT = 500;

// how each sense is described: its phrase, and how to write its number
const whole = (v) => Math.round(v);
const SENSORS = {
  ahead: [p('vehicle ahead ({n} lengths)'), (v) => v.toFixed(2)],
  shut: [p('closed level crossing ({n} lengths)'), (v) => v.toFixed(2)],
  lane: [p('lane centre ({n})'), whole],
  mph: [p('my speed ({n} {unit})'), whole],
  gear: [p('my gear ({n})'), String],
  revs: [p('my engine revs ({n})'), whole],
  red: [p('my highest revs ({n})'), String],
  top: [p('my top speed ({n} {unit})'), whole],
  junction: [p('junction ({n} lengths)'), (v) => v.toFixed(2)],
  closing: [p('closing speed ({n} {unit})'), whole],
  bend: [p('bend ahead ({n})'), whole],
  slope: [p('the slope ({n})'), whole],
  time: [p('time ({n} s)'), (v) => v.toFixed(1)],
  flashing: [p('nearest flashing lights ({n} lengths)'), (v) => v.toFixed(1)],
  passed: [p('junctions passed ({n})'), String],
  lightSeconds: [p('time until the light changes ({n} s)'), (v) => v.toFixed(1)],
  toSign: [p('next sign ({n} lengths)'), (v) => v.toFixed(1)],
};
/** "Seconds until the light changes" when there is none. */
const NO_LIGHT = 30;
const SPEEDS = ['mph', 'top', 'closing'];

// how to say that something is true, and that it is not
const FACTS = {
  clear: [p('the way is clear'), p('the way is not clear')],
  room: [p('there is room to pull over'), p('there is no room to pull over')],
  roundabout: [p('the roundabout is next'), p('the roundabout is not next')],
};
// the arrows a child can drive with. There are none in a shared world
const ARROWS = {
  ArrowUp: [p('the up arrow is pressed'), p('the up arrow is not pressed')],
  ArrowDown: [p('the down arrow is pressed'), p('the down arrow is not pressed')],
  ArrowLeft: [p('the left arrow is pressed'), p('the left arrow is not pressed')],
  ArrowRight: [p('the right arrow is pressed'), p('the right arrow is not pressed')],
};
const either = ([yes, no], v) => (v ? yes : no);

const TURNS = { left: p('turn left'), straight: p('go straight on'), right: p('turn right') };
const CAN = {
  left: [p('you can turn left at the next junction'), p('you cannot turn left at the next junction')],
  straight: [p('you can go straight on at the next junction'), p('you cannot go straight on at the next junction')],
  right: [p('you can turn right at the next junction'), p('you cannot turn right at the next junction')],
};

const SIDES = { left: p('{nth} vehicle from the left'), ahead: p('{nth} vehicle from ahead'), right: p('{nth} vehicle from the right') };
const PLACES = [p('1st|car_other'), p('2nd|car_other'), p('3rd|car_other')];
// what can be known about another vehicle: the value if there is none, and how to say it
const DETAILS = {
  seconds: [10, p('{n} s away'), (v) => v.toFixed(1)],
  lengths: [12, p('{n} lengths away'), (v) => v.toFixed(1)],
  mph: [0, '{n} {unit}', whole],
};
// what another vehicle can be seen to be doing, or to be, and how to say that it is or is not
export const STATES = {
  left: [(o) => o.signal === 'left', [p('{name} is indicating left'), p('{name} is not indicating left')]],
  right: [(o) => o.signal === 'right', [p('{name} is indicating right'), p('{name} is not indicating right')]],
  none: [(o) => !o.signal, [p('{name} is not indicating'), p('{name} is indicating')]],
  slowing: [(o) => o.slowing, [p('{name} is slowing down'), p('{name} is not slowing down')]],
  stopped: [(o) => o.stopped, [p('{name} is stopped'), p('{name} is not stopped')]],
  flashing: [(o) => o.flashing, [p('{name} is flashing its lights'), p('{name} is not flashing its lights')]],
  emergency: [(o) => o.emergency, [p('{name} is an emergency vehicle'), p('{name} is not an emergency vehicle')]],
  long: [(o) => o.long, [p('{name} is a long vehicle'), p('{name} is not a long vehicle')]],
  there: [() => true, [p('{name} is there'), p('{name} is not there')]],
};
const KEEP = { left: p('keep to the left'), middle: p('keep to the middle'), right: p('keep to the right') };
const PULLING = 8;                      // mph while moving across to the side, and while looking for room
const LOOKING = 20;
const ADVICE = {
  left: [(e) => e.turn === 'left', p('turning left')],
  straight: [(e) => e.turn === 'straight', p('going straight on')],
  right: [(e) => e.turn === 'right', p('turning right')],
  exit1: [(e) => e.exit === 1, p('the 1st exit')],
  exit2: [(e) => e.exit === 2, p('the 2nd exit')],
  exit3: [(e) => e.exit === 3, p('the 3rd exit')],
  exit4: [(e) => e.exit === 4, p('the 4th exit')],
};
const NO_EMERGENCY = 100;
const NOWHERE = 100;
/** A place's name in a language. An address is the same in all of them. */
const nameOf = (place, t) => (Object.hasOwn(TOWN, place) ? t(TOWN[place].name) : place);
const NEAR = { ahead: p('vehicle ahead'), behind: p('vehicle behind'), oncoming: p('oncoming vehicle') };
const NEAR_LIMIT = 8;                    // vehicle lengths away when there is no such vehicle
const VARIABLE_LIMIT = 50;

const COMPARE = {
  EQ: [(a, b) => a === b, [p('{a} is equal to {b}'), p('{a} is not equal to {b}')]],
  NEQ: [(a, b) => a !== b, [p('{a} is different from {b}'), p('{a} is not different from {b}')]],
  LT: [(a, b) => a < b, [p('{a} is less than {b}'), p('{a} is not less than {b}')]],
  LTE: [(a, b) => a <= b, [p('{a} is at most {b}'), p('{a} is not at most {b}')]],
  GT: [(a, b) => a > b, [p('{a} is more than {b}'), p('{a} is not more than {b}')]],
  GTE: [(a, b) => a >= b, [p('{a} is at least {b}'), p('{a} is not at least {b}')]],
};

const MATH = {
  ADD: [(a, b) => a + b, '{a} + {b}'],
  MINUS: [(a, b) => a - b, '{a} − {b}'],
  MULTIPLY: [(a, b) => a * b, '{a} × {b}'],
  MIN: [Math.min, p('the smaller of {a} or {b}')],
  MAX: [Math.max, p('the larger of {a} or {b}')],
  DIVIDE: [(a, b) => (b === 0 ? 0 : a / b), '{a} ÷ {b}'],
};

// What a rule can wait for. Each gets easier to stay in than to enter, so that a rule does not flicker on and off.
const NEAR_LINE = 1;
const SEEN = 7.9;                       // vehicle lengths: a line nearer than this is in view

// Rules for a line to stop at start in time for the vehicle's speed, and "brake" then presses just hard enough,
// so that every vehicle stops the same short way from the line. Giving way is left out on purpose: a learner project
// teaches slowing down before a junction, by showing what happens without it.
const STOP_SHORT = 0.65;                // vehicle lengths left between the front bumper and the line
const START_BRAKING = 0.6;              // start when it would take this much braking. Vehicles can do 2.4 to 5.5
const LINES = { shut: 'shut', light: 'junction' };   // the sensor for each situation's line
/** How hard to brake to stop just short of a line, given how many vehicle lengths away it is. */
const toStop = (s, lengths) => s.toStop?.(lengths - STOP_SHORT) ?? 0;
const stopFor = (s, on, lengths = 8) => lengths < (on ? SEEN : NEAR_LINE) || (lengths < SEEN && toStop(s, lengths) >= START_BRAKING);
/** Whether a light has turned amber too late to stop at the line, so that it is safer to carry on. */
const tooLate = (s, on) => !on && s.light?.state === 'amber' && toStop(s, s.junction ?? 8) > s.brakes * 0.95;
const warned = (s, of) => Boolean(s.signs?.warned.some((kind) => matches(kind, of)));
export const SITUATIONS = {
  close: [p('a vehicle ahead is close'), (s, on) => (s.ahead ?? 8) < (on ? 2.5 : 2)],
  giveWay: [p('I must give way'), (s, on) => !(tooLate(s, on) ? s.free : s.clear) && (s.junction ?? 8) < (on ? 1.3 : NEAR_LINE)],
  light: [p('the traffic light says stop'), (s, on) => Boolean(s.light && s.light.state !== 'green') && !tooLate(s, on) && stopFor(s, on, s.junction)],
  junction: [p('a junction is near'), (s, on) => (s.junction ?? 8) < (on ? 3.5 : 3)],
  roundabout: [p('the roundabout is next'), (s) => Boolean(s.roundabout)],
  arriving: [p('I am near my destination'), (s, on, place) => (place && s.wayTo?.(place)?.lengths) < (on ? 3 : 2)],
  flashing: [p('flashing lights are near'), (s, on) => (s.flashing ?? 12) < (on ? 8 : 7)],
  bend: [p('the signs warn of a bend'), (s) => warned(s, 'bend')],
  crossing: [p('the signs warn of a crossing or school'), (s) => warned(s, 'crossing') || warned(s, 'school')],
  shut: [p('a level crossing is closed'), (s, on) => stopFor(s, on, s.shut)],
};
/** What a program can do with its indicators. `auto` shows the turn it has chosen. */
export const INDICATE = { left: p('indicate left'), right: p('indicate right'), off: p('stop indicating'), auto: p('indicate automatically') };
const RULE_LIMIT = 50;
const TIMER_LIMIT = 50;
const CALL_LIMIT = 50;                  // functions inside functions
const LONGEST_TIMER = 600;
// the settings each action changes: where two rules want the same one, the higher rule has it
const CHANGES = {
  speed: ['speed'], legal: ['speed'], brake: ['speed'], pedal: ['speed'], pull: ['speed', 'steer'],
  steer: ['steer'], follow: ['steer'], keep: ['steer'],
  turn: ['turn'], exit: ['exit'], head: ['turn', 'exit'], headTo: ['turn', 'exit'], goTo: ['turn', 'exit'], lights: ['lights'], signal: ['signal'], say: ['say'],
};

export class ProgramError extends Error {}

const number = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const tidy = (v) => String(Math.abs(v) < 1 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10);
const inSeconds = (v, t) => t(tidy(v) === '1' ? '{n} second' : '{n} seconds', { n: tidy(v) });
const GEARS = { auto: p('use automatic gears'), up: p('change up a gear'), down: p('change down a gear') };

/**
 * Runs a list of statements once.
 * command is changed in place, so settings last until the program changes them.
 * memory holds the program's variables, by key, as { name, v }.
 * that: gives the vehicle an event is about. timers: where to put what should happen later.
 * functions: the program's own. inputs: those of the function that these statements are in, as in memory.
 * line: the sensor for the line that these statements stop at, if they are a rule about one.
 * taken: settings that these statements may not change. count: shared where several lists make one decision.
 * Returns the ids that ran, the reasons for each choice, the actions, and any speech.
 */
export function run(statements, sensors, command, memory = new Map(), { taken = new Set(), count = { steps: 0 }, that = () => null, timers = new Map(), key = null, place = command.place, functions = {}, inputs = new Map(), line = null } = {}) {
  const result = { ran: [], reasons: [], actions: [], said: null, changed: new Set(), notes: [], passed: false };

  const t = speaker(sensors.language);

  // how far to the side to drive, which is always measured as if driving on the left
  const across = (side) => SIDE[sensors.mirrored ? opposite(side) : side];

  const unit = unitOf(sensors.metric);
  /** What is known about another vehicle, in the program's units. */
  const detail = (seen, what) => number(seen[what]) * (what === 'mph' ? unit.per : 1);
  const inWords = (name, what, v) => `${name} (${t(DETAILS[what][1], { n: DETAILS[what][2](v), unit: unit.name })})`;

  const step = () => {
    if (++count.steps > STEP_LIMIT) throw new ProgramError(p('This program is too long to finish in one go.'));
  };

  let own = inputs;                      // the inputs of the function running now, which hide variables with the same name
  const kept = (v) => (typeof v === 'boolean' ? v : number(v));

  /** What a variable holds. */
  const inside = (v) => (typeof v === 'boolean' ? t(v ? 'true' : 'false') : tidy(number(v)));

  const state = (seen, name, key) => {
    const v = Boolean(seen && STATES[key][0](seen));
    return { v, t: seen ? t(either(STATES[key][1], v), { name }) : t('no {name}', { name }) };
  };

  const calls = [];                      // the blocks whose functions are running now, outermost first
  let answer = 0;                        // what the function running now gives back
  let left = false;                      // whether it has stopped early
  /** Runs the function that a block uses, and returns what it gives back. */
  const use = (block) => {
    if (!Object.hasOwn(functions, block.fn)) throw new ProgramError(`Unknown function: ${block.fn}`);
    if (calls.length >= CALL_LIMIT) throw new ProgramError(p('This program’s functions use each other too many times.'));
    const given = new Map();             // all worked out before any of them is used
    for (const i of block.inputs ?? []) given.set(i.key, { name: String(i.name).slice(0, 30), v: kept(value(i.v).v) });
    const outside = [own, answer];
    own = given;
    answer = 0;
    left = false;
    calls.push(block.id);
    list(functions[block.fn]);
    calls.pop();
    const back = answer;
    [own, answer] = outside;
    left = false;                        // only one that is still running can use another
    return back;
  };

  // Returns { v: value, t: how to describe it }.
  const value = (e) => {
    step();
    if (!e) return { v: 0, t: '0' };
    if (Object.hasOwn(SENSORS, e.op)) {
      const [text, write] = SENSORS[e.op];
      const v = number(e.op === 'lightSeconds' ? sensors.light?.seconds ?? NO_LIGHT : sensors[e.op]) * (SPEEDS.includes(e.op) ? unit.per : 1);
      return { v, t: t(text, { n: write(v), unit: unit.name }) };
    }
    if (Object.hasOwn(FACTS, e.op)) {
      const v = Boolean(sensors[e.op]);
      return { v, t: t(either(FACTS[e.op], v)) };
    }
    if (e.op === 'arrow' && Object.hasOwn(ARROWS, e.arrow)) {
      const v = Boolean(sensors.arrows?.has(e.arrow));
      return { v, t: sensors.arrows ? t(either(ARROWS[e.arrow], v)) : t('the arrows work only in your own world') };
    }
    if (e.op === 'light' && Object.hasOwn(LIGHTS, e.is)) {
      const v = sensors.light?.state === e.is;
      return { v, t: sensors.light ? t(v ? 'the traffic light is {colour}' : 'the traffic light is not {colour}', { colour: t(LIGHTS[e.is]) }) : t('no traffic light is near') };
    }
    if (e.op === 'limit') {
      const mph = number(e.where === 'next' ? sensors.signs?.limit ?? sensors.limit : sensors.limit);
      const v = limitIn(mph, sensors.metric);
      return { v, t: t(e.where === 'next' ? 'limit on the next sign ({n} {unit})' : 'speed limit ({n} {unit})', { n: v, unit: unit.name }) };
    }
    if (e.op === 'warned' && Object.hasOwn(WARNINGS, e.of)) {
      const v = warned(sensors, e.of);
      return { v, t: t(v ? 'the signs warn of {what}' : 'the signs do not warn of {what}', { what: t(WARNINGS[e.of]) }) };
    }
    if (e.op === 'nextSign' && Object.hasOwn(SIGNS, e.kind)) {
      const v = Boolean(sensors.signs?.next && matches(sensors.signs.next, e.kind));
      return { v, t: t(v ? 'the next sign is {what}' : 'the next sign is not {what}', { what: t(SIGNS[e.kind]) }) };
    }
    if (e.op === 'num') return { v: number(e.v), t: tidy(number(e.v)) };
    if (e.op === 'bool') return { v: Boolean(e.v), t: e.v ? t('true') : t('false') };
    if (e.op === 'math' && Object.hasOwn(MATH, e.fn)) {
      const a = value(e.a);
      const b = value(e.b);
      return { v: number(MATH[e.fn][0](number(a.v), number(b.v))), t: t(MATH[e.fn][1], { a: a.t, b: b.t }) };
    }
    if ((e.op === 'other' || e.op === 'signal') && Object.hasOwn(SIDES, e.from)) {
      const place = limit(Math.round(number(e.n)), 1, PLACES.length) - 1;
      const seen = sensors.others?.[e.from]?.[place];
      const name = t(SIDES[e.from], { nth: t(PLACES[place]) });
      if (e.op === 'signal' && Object.hasOwn(STATES, e.way)) return state(seen, name, e.way);
      if (e.op === 'other' && Object.hasOwn(DETAILS, e.what)) {
        const [none] = DETAILS[e.what];
        const v = seen ? detail(seen, e.what) : none;
        return { v, t: seen ? inWords(name, e.what, v) : `${t('no {name}', { name })} (${none})` };
      }
    }
    if ((e.op === 'near' || e.op === 'nearIs') && Object.hasOwn(NEAR, e.from)) {
      const seen = sensors.near?.[e.from];
      const name = t(NEAR[e.from]);
      if (e.op === 'nearIs' && Object.hasOwn(STATES, e.state)) return state(seen, name, e.state);
      if (e.op === 'near' && (e.what === 'lengths' || e.what === 'mph')) {
        const none = e.what === 'lengths' ? NEAR_LIMIT : 0;
        const v = seen ? detail(seen, e.what) : none;
        return { v, t: seen ? inWords(name, e.what, v) : `${t('no {name}', { name })} (${none})` };
      }
    }
    if (e.op === 'thatIs' && Object.hasOwn(STATES, e.state)) return state(that(), t('that vehicle'), e.state);
    if (e.op === 'that' && Object.hasOwn(DETAILS, e.what)) {
      const [none] = DETAILS[e.what];
      const v = that() ? detail(that(), e.what) : none;
      return { v, t: that() ? inWords(t('that vehicle'), e.what, v) : t('no vehicle ({n})', { n: none }) };
    }
    if (e.op === 'toEmergency') {
      const v = sensors.emergency ? number(sensors.emergency.lengths) : NO_EMERGENCY;
      return { v, t: sensors.emergency ? t('emergency ({n} lengths)', { n: v.toFixed(1) }) : `${t('no emergency')} (${NO_EMERGENCY})` };
    }
    if (e.op === 'toPlace') {
      const way = place && sensors.wayTo?.(place);
      const v = way ? number(way.lengths) : NOWHERE;
      return { v, t: way ? t('{place} ({n} lengths)', { place: nameOf(place, t), n: v.toFixed(1) }) : t('no destination ({n})', { n: NOWHERE }) };
    }
    if (e.op === 'lastStop' && isAddress(e.place)) {
      const v = sensors.lastAddress === e.place;
      return { v, t: t(v ? 'your last stop was {address}' : 'your last stop was not {address}', { address: e.place.slice(0, 45) }) };
    }
    if (e.op === 'lastStop' && Object.hasOwn(TOWN, e.place)) {
      const v = sensors.lastStop === e.place;
      return { v, t: t(v ? 'your last stop was the {place}' : 'your last stop was not the {place}', { place: t(TOWN[e.place].name) }) };
    }
    if (e.op === 'onRoad') {
      const road = String(e.road).slice(0, 40);
      const v = sensors.road === road;
      return { v, t: t(v ? 'you are on {road}' : 'you are not on {road}', { road }) };
    }
    if (e.op === 'called') {
      const v = Boolean(sensors.emergency);
      return { v, t: v ? t('you have been called to an emergency') : t('you have not been called to an emergency') };
    }
    if (e.op === 'advice' && Object.hasOwn(ADVICE, e.way)) {
      const [test, name] = ADVICE[e.way];
      const v = Boolean(sensors.emergency && test(sensors.emergency));
      return { v, t: sensors.emergency ? t(v ? 'the way to the emergency is {way}' : 'the way to the emergency is not {way}', { way: t(name) }) : t('no emergency') };
    }
    if (e.op === 'way' && Object.hasOwn(TURNS, e.way)) {
      const v = Boolean(sensors.ways?.[e.way]);
      return { v, t: t(either(CAN[e.way], v)) };
    }
    if (e.op === 'get') {
      const v = (own.get(e.key) ?? memory.get(e.key))?.v ?? 0;
      return { v, t: `${e.name} (${inside(v)})` };
    }
    if (e.op === 'ask') {
      result.ran.push(e.id, e.fn);
      const v = use(e);
      return { v, t: `${String(e.name).slice(0, 30)} (${inside(v)})` };
    }
    if (e.op === 'compare' && Object.hasOwn(COMPARE, e.fn)) {
      const a = value(e.a);
      const b = value(e.b);
      const v = COMPARE[e.fn][0](number(a.v), number(b.v));
      return { v, t: t(either(COMPARE[e.fn][1], v), { a: a.t, b: b.t }) };
    }
    if (e.op === 'and' || e.op === 'or') {
      const a = value(e.a);
      const b = value(e.b);
      const v = e.op === 'and' ? Boolean(a.v && b.v) : Boolean(a.v || b.v);
      return { v, t: t('{a} and {b}', { a: a.t, b: b.t }) };
    }
    if (e.op === 'not') {
      const a = value(e.a);
      return { v: !a.v, t: a.t };
    }
    throw new ProgramError(`Unknown block: ${e.op}`);
  };

  const list = (items) => {
    for (const s of items ?? []) {
      if (left) return;
      step();
      const changes = Object.hasOwn(CHANGES, s.op) ? CHANGES[s.op] : [];
      if (changes.some((c) => taken.has(c))) continue;
      changes.forEach((c) => result.changed.add(c));
      result.ran.push(s.id);
      switch (s.op) {
        case 'speed':
          command.mph = limit(number(value(s.v).v) / unit.per, 0, 120);
          command.brake = false;
          command.throttle = null;
          command.legal = false;
          result.actions.push(driveAt(command.mph, unit, t));
          break;
        case 'legal':
          command.legal = true;          // the limit changes as the car drives
          command.mph = legalSpeed(sensors);
          command.brake = false;
          command.throttle = null;
          result.actions.push(t('drive at the speed limit, {n} {unit}', { n: limitIn(number(sensors.limit), sensors.metric), unit: unit.name }));
          break;
        case 'brake':
          command.mph = 0;
          command.legal = false;
          command.brake = true;
          command.throttle = null;
          // at a line, only as hard as it takes, unless a vehicle is in the way
          command.force = line && sensors.brakes && (sensors.ahead ?? 8) > 2.5 ? limit(toStop(sensors, sensors[line] ?? 8) / sensors.brakes, 0.02, 1) : 1;
          result.actions.push(t('brake'));
          break;
        case 'pedal': {                  // only one pedal is pressed at a time
          const press = limit(number(value(s.v).v), 0, 100);
          const braking = s.pedal === 'brake' && press > 0;
          command.mph = 0;
          command.legal = false;
          command.brake = braking;
          command.force = braking ? press / 100 : 1;
          command.throttle = braking ? null : s.pedal === 'brake' ? 0 : press / 100;
          result.actions.push(t(s.pedal === 'brake' ? 'press the brake {n}%' : 'press the accelerator {n}%', { n: tidy(press) }));
          break;
        }
        case 'set': {
          const { v } = value(s.v);
          const where = own.has(s.key) ? own : memory;
          if (!where.has(s.key) && where.size >= VARIABLE_LIMIT) throw new ProgramError(p('This program has too many variables.'));
          where.set(s.key, { name: String(s.name).slice(0, 30), v: kept(v) });
          result.notes.push(t('set {name} to {v}', { name: String(s.name).slice(0, 30), v: inside(v) }));
          break;
        }
        case 'steer':
          command.steer = limit(number(value(s.v).v), -100, 100);
          command.side = 0;
          result.actions.push(t('steer'));
          break;
        case 'follow':
          command.steer = limit(number(sensors.follow ?? sensors.lane), -100, 100);
          command.side = 0;
          result.actions.push(t('follow the lane'));
          break;
        case 'turn':
          if (!Object.hasOwn(TURNS, s.way)) throw new ProgramError(`Unknown turn: ${s.way}`);
          command.turn = s.way;
          command.guided = false;
          result.actions.push(t(TURNS[s.way]));
          break;
        case 'exit':
          command.exit = limit(Math.round(number(s.n)), 1, 4);
          command.guided = false;
          result.actions.push(t('take exit {n}', { n: command.exit }));
          break;
        case 'goTo':
          if (sensors.emergency) {
            command.turn = sensors.emergency.turn;
            command.exit = sensors.emergency.exit;
            result.actions.push(t('head for the emergency'));
          }
          break;
        case 'head': {
          if (!Object.hasOwn(TOWN, s.place)) throw new ProgramError(`Unknown place: ${s.place}`);
          command.place = s.place;
          command.guided = true;         // the way there changes as the car drives
          const way = sensors.wayTo?.(s.place);
          if (way) Object.assign(command, { turn: way.turn, exit: way.exit });
          result.actions.push(t('head for the {place}', { place: t(TOWN[s.place].name) }));
          break;
        }
        case 'headTo': {
          const place = `${Math.max(0, Math.round(number(value(s.number).v)))} ${String(s.road).slice(0, 40)}`;
          if (!isAddress(place)) throw new ProgramError(`Unknown address: ${place}`);
          command.place = place;
          command.guided = true;
          const way = sensors.wayTo?.(place);
          if (way) Object.assign(command, { turn: way.turn, exit: way.exit });
          result.actions.push(t(way ? 'head for {address}' : 'look for {address}, which is not on this map', { address: place }));
          break;
        }
        case 'keep':
          if (!Object.hasOwn(KEEP, s.side)) throw new ProgramError(`Unknown side: ${s.side}`);
          command.steer = limit(number(sensors.keep?.[s.side]), -100, 100);
          command.side = across(s.side);
          result.actions.push(t(KEEP[s.side]));
          break;
        case 'pull': {                   // moves over only where there is room, and drives on until then
          const mph = number(sensors.mph);
          const room = sensors.room || sensors.pulledOver;
          const edge = sensors.mirrored ? 'right' : 'left';
          const side = room && mph < PULLING + 6 ? edge : 'middle';   // slow down first
          const giveWay = number(sensors.junction ?? 8) < 1 && !sensors.clear;
          const stop = sensors.pulledOver || giveWay || Math.min(number(sensors.ahead ?? 8), number(sensors.shut ?? 8)) < 1.5;
          command.steer = limit(number(sensors.keep?.[side]), side === 'left' ? -45 : -100, side === 'right' ? 45 : 100);
          command.side = across(side);
          command.mph = stop ? 0 : room ? PULLING : LOOKING;
          command.legal = false;
          command.brake = stop || mph > command.mph + 4;
          command.force = 1;
          command.throttle = null;
          result.actions.push(room ? t('pull over') : t('look for room to pull over'));
          break;
        }
        case 'lights':
          command.lights = Boolean(s.on);
          result.actions.push(s.on ? t('flashing lights on') : t('flashing lights off'));
          break;
        case 'signal':
          if (!Object.hasOwn(INDICATE, s.way)) throw new ProgramError(`Unknown signal: ${s.way}`);
          command.signal = s.way;
          result.actions.push(t(INDICATE[s.way]));
          break;
        case 'shift': {
          const known = Object.hasOwn(GEARS, s.to);
          if (!known && !(Number.isInteger(s.to) && s.to >= 1 && s.to <= MOST_GEARS)) throw new ProgramError(`Unknown gear: ${s.to}`);
          command.gear = s.to;
          result.actions.push(known ? t(GEARS[s.to]) : t('select gear {n}', { n: s.to }));
          break;
        }
        case 'after':
        case 'for': {
          const seconds = limit(number(value(s.seconds).v), 0, LONGEST_TIMER);
          const timer = [...calls, s.id].join(' ');        // each use of a function has its own timers
          const waiting = timers.has(timer);
          if (s.op === 'after' && waiting) break;          // one at a time, so it can be used in a loop
          if (!waiting && timers.size >= TIMER_LIMIT) throw new ProgramError(p('This program has too many timers.'));
          timers.delete(timer);          // the newest goes last
          timers.set(timer, { id: s.id, kind: s.op, at: number(sensors.time) + seconds, seconds: inSeconds(seconds, t), do: s.do, key, inputs: own });
          if (s.op === 'after') result.notes.push(t('wait {seconds}', { seconds: inSeconds(seconds, t) }));
          break;
        }
        case 'test': {
          const { v, t } = value(s.v);
          result.passed = Boolean(v);
          result.reasons.push(t);
          break;
        }
        case 'say':
          result.said = String(s.text ?? '').slice(0, 40);
          result.notes.push(t('say “{text}”', { text: result.said }));
          break;
        case 'call': {
          const before = result.ran.push(s.fn);
          use(s);
          if (result.ran.length === before) result.ran.length -= 2;   // it did nothing, so it has not run
          break;
        }
        case 'give':
          answer = kept(value(s.v).v);
          break;
        case 'leave': {                  // in "after" or "for the next", it stops only the blocks in there
          const c = value(s.when);
          result.reasons.push(c.t);
          if (!c.v) break;
          if (s.v !== undefined) answer = kept(value(s.v).v);
          left = true;
          break;
        }
        case 'if': {
          let done = false;
          for (const branch of s.branches ?? []) {
            const c = value(branch.when);
            result.reasons.push(c.t);
            if (c.v) {
              list(branch.do);
              done = true;
              break;
            }
          }
          if (!done) list(s.else);
          break;
        }
        default:
          throw new ProgramError(`Unknown block: ${s.op}`);
      }
    }
  };

  list(statements);
  return result;
}

/** The functions used directly by a part of a program. */
export const called = (part) => (part === null || typeof part !== 'object' ? []
  : [...new Set([...(part.op === 'call' || part.op === 'ask' ? [part.fn] : []), ...Object.values(part).flatMap(called)])]);

/** A list of statements as text, with the functions it uses, to tell whether what it does has changed. */
export function written(statements, functions = {}) {
  const used = new Set(called(statements));
  for (const id of used) for (const more of called(functions[id] ?? null)) used.add(more);
  return JSON.stringify(used.size ? [statements, [...used].map((id) => functions[id])] : statements);
}

/** The speed limit, in mph. A sign in km/h is not quite the same speed. */
const legalSpeed = ({ limit: mph, metric }) => limitIn(number(mph), metric) / unitOf(metric).per;

/** Keeps the settings of a car that follows its lane by itself up to date. */
export function steerItself(base, sensors) {
  base.steer = limit(number(sensors.follow ?? sensors.lane), -100, 100);
  base.side = 0;
  if (base.legal) base.mph = legalSpeed(sensors);
  const way = base.guided && base.place && sensors.wayTo?.(base.place);
  if (way) Object.assign(base, { turn: way.turn, exit: way.exit });
}

/**
 * Applies the rules whose situation is happening now to a copy of the car's usual settings,
 * so that everything goes back to normal when the situation ends.
 * extra: rules that apply now whatever the situation, below the rest.
 * active holds the situations that are happening, and is changed in place. place is where the car is heading.
 */
export function runRules(rules, sensors, base, active, place, memory, { extra = [], count = { steps: 0 }, timers, functions } = {}) {
  const command = { ...base };
  const t = speaker(sensors.language);
  const result = { command, ran: [], reasons: [], actions: [], said: null };
  const taken = new Set();
  if (rules.length > RULE_LIMIT) throw new ProgramError(p('This program has too many rules.'));
  const happening = new Map();
  for (const { when } of rules) {
    if (when === 'stopped' || happening.has(when)) continue;
    if (!Object.hasOwn(SITUATIONS, when)) throw new ProgramError(`Unknown situation: ${when}`);
    happening.set(when, Boolean(SITUATIONS[when][1](sensors, active.has(when), place)));
  }
  active.clear();
  for (const [when, on] of happening) if (on) active.add(when);
  const apply = (rule, reason, more = {}) => {
    const r = run(rule.do, sensors, command, memory, { taken, count, timers, place, functions, ...more });
    if (!r.ran.length) return;           // higher rules have already decided everything it wanted
    r.changed.forEach((c) => taken.add(c));
    result.ran.push(rule.id, ...r.ran);
    result.reasons.push(reason, ...r.reasons);
    result.actions.push(...r.actions);
    result.said ??= r.said;
  };
  for (const rule of rules) {
    const stop = rule.when === 'stopped';
    const address = stop && isAddress(rule.place);
    if (stop && !address && !Object.hasOwn(TOWN, rule.place)) throw new ProgramError(`Unknown place: ${rule.place}`);
    if (stop ? (address ? sensors.lastAddress : sensors.lastStop) !== rule.place : !active.has(rule.when)) continue;
    apply(rule, address ? t('I last stopped at {address}', { address: rule.place.slice(0, 45) }) : stop ? t('I last stopped at the {place}', { place: t(TOWN[rule.place].name) }) : t(SITUATIONS[rule.when][0]), { line: LINES[rule.when] });
  }
  for (const e of extra) apply(e, e.reason, { that: e.that, key: e.key, inputs: e.inputs });
  return result;
}

const driveAt = (mph, unit, t) => t('drive at {n} {unit}', { n: tidy(mph * unit.per), unit: unit.name });

/** What a car does when no rule applies. */
export function usual({ mph, brake, throttle }, { metric, language }) {
  const t = speaker(language);
  if (throttle !== null) return [t('use the pedals')];
  if (mph > 0) return [driveAt(mph, unitOf(metric), t)];
  return brake ? [t('brake')] : [];
}
