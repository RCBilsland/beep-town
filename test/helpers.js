// Programs and measurements shared by the tests.

import { TICK } from '../src/sim/sim.js';

export const n = (v) => ({ op: 'num', v });
export const less = (a, v) => ({ op: 'compare', fn: 'LT', a: { op: a }, b: n(v) });
/** A vehicle or a closed level crossing is close. */
export const blocked = () => ({ op: 'or', a: less('ahead', 2), b: less('shut', 2) });
export const speed = (v) => ({ id: 's', op: 'speed', v: n(v) });
export const follow = { id: 'f', op: 'follow' };
export const brake = { id: 'b', op: 'brake' };
export const turn = (way) => ({ id: 't', op: 'turn', way });
export const exit = (k) => ({ id: 'e', op: 'exit', n: k });
export const giveWay = { op: 'and', a: less('junction', 1), b: { op: 'not', a: { op: 'clear' } } };
export const town = (mph, ...choices) => ({ tick: [
  { id: 'i', op: 'if', branches: [{ when: { op: 'or', a: blocked(), b: giveWay }, do: [brake] }], else: [speed(mph)] },
  ...choices, follow,
] });
export const careless = (...choices) => ({ tick: [
  { id: 'i', op: 'if', branches: [{ when: blocked(), do: [brake] }], else: [speed(30)] }, ...choices, follow,
] });
export const drive = (sim, seconds, each) => { for (let i = 0; i < seconds / TICK; i++) { sim.tick(); each?.(); } };
export const bumps = (car) => car.lap.bumps + car.laps.reduce((t, l) => t + l.bumps, 0);
export const offRoad = (car) => car.lap.offRoad + car.laps.reduce((t, l) => t + l.offRoad, 0);
export const jumped = (car) => car.lap.jumped + car.laps.reduce((t, l) => t + l.jumped, 0);
export const pushedIn = (car) => car.lap.pushedIn + car.laps.reduce((t, l) => t + l.pushedIn, 0);
export const gap = (steer = follow, mph = 30) => ({ tick: [
  { id: 'i', op: 'if', branches: [{ when: blocked(), do: [brake] }], else: [speed(mph)] },
  steer,
] });

const and = (a, b) => ({ op: 'and', a, b });
const or = (a, b) => ({ op: 'or', a, b });
const variable = (name) => ({ op: 'get', key: name, name });
const setTo = (name, v) => ({ id: name, op: 'set', key: name, name, v: { op: 'bool', v } });
const choose = (when, yes, no = []) => ({ id: 'c', op: 'if', branches: [{ when, do: yes }], else: no });
/** A turn that `judging` also knows about. */
export const plan = (way) => [turn(way), setTo('turning right', way === 'right')];
/** Gives way at any junction using only what it sees of the first two vehicles from each side. */
export const judging = (mph, seconds, ...choices) => {
  const either = (test) => or(test(1), test(2));
  const near = (k, from) => ({ op: 'compare', fn: 'LT', a: { op: 'other', n: k, from, what: 'seconds' }, b: n(seconds) });
  const signal = (k, from, way) => ({ op: 'signal', n: k, from, way });
  const any = (from) => either((k) => near(k, from));
  const staying = either((k) => and(near(k, 'right'), { op: 'not', a: signal(k, 'right', 'left') }));
  const turningIn = either((k) => and(near(k, 'left'), signal(k, 'left', 'right')));
  const wait = setTo('must wait', true);
  const right = variable('turning right');
  return { tick: [
    setTo('must wait', false),
    choose({ op: 'roundabout' }, [choose(staying, [wait])], [
      choose({ op: 'way', way: 'straight' },
        [choose(and(right, and({ op: 'way', way: 'right' }, any('ahead'))), [wait])],
        [choose(right, [choose(or(any('left'), any('right')), [wait])], [choose(or(staying, turningIn), [wait])])]),
    ]),
    choose(or(blocked(), and(less('junction', 1), variable('must wait'))), [brake], [speed(mph)]),
    ...choices, follow,
  ] };
};
/** Pulls over while flashing lights are near, and otherwise runs the program given. */
export const makeWay = (program, lengths = 7) => ({ tick: [
  choose(less('flashing', lengths), [{ id: 'p', op: 'pull' }], program.tick),
] });
/** Drives to each emergency in turn, with lights flashing. */
export const answerCalls = (mph, route = [{ id: 'g', op: 'goTo' }]) => ({ tick: [
  { id: 'l', op: 'lights', on: true },
  ...route,
  choose(or(blocked(), or(less('toEmergency', 2), giveWay)), [brake], [speed(mph)]),
  follow,
] });
/** The same way, chosen by the program itself. */
export const readRoute = [
  ...['left', 'straight', 'right'].map((way) => choose({ op: 'advice', way }, [turn(way)])),
  ...[1, 2, 3, 4].map((k) => choose({ op: 'advice', way: `exit${k}` }, [exit(k)])),
];
/** Drives to a place and stops there. `route` chooses which. */
export const visit = (mph, ...route) => ({ tick: [
  ...route,
  choose(or(blocked(), or(less('toPlace', 2), giveWay)), [brake], [speed(mph)]),
  follow,
] });
export const head = (place) => (/^\d/.test(place) ? { id: 'h', op: 'headTo', number: n(parseInt(place, 10)), road: place.replace(/^\d+ /, '') }
  : { id: 'h', op: 'head', place });
/** Deliveries at 30 mph, in this order. */
export const quickly = (...addresses) => {
  const { tick } = deliverTo(...addresses);
  return { tick: tick.map((s) => (s.op === 'if' && s.else?.[0]?.op === 'speed' ? { ...s, else: [speed(30)] } : s)) };
};
/** Collects from the shop, then goes to each address in turn. */
export const deliverTo = (...addresses) => visit(25, ...rounds('shop', Object.fromEntries(addresses.map((address, i) => [addresses[i - 1] ?? 'shop', address]))));
/** Each stop decides the next: { from: to, ... }, and where to go first. */
export const rounds = (first, next) => Object.entries(next).reduce((otherwise, [from, to]) =>
  [choose({ op: 'lastStop', place: from }, [head(to)], otherwise)], [head(first)]);
