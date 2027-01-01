// The shared world. It moves in fixed ticks, so the same programs always give the
// same result, however fast or slow the screen is. No drawing code here.

import { GEARBOXES, limitOf, nextGear, pull, revsAt, shiftGear, choosesGears } from './gearbox.js';
import { LANE } from './road.js';
import { along, nextEdge, route, signalFor } from './network.js';
import { mapFor } from './maps.js';
import { VEHICLES } from './vehicles.js';
import { KEEP, mirrorText, opposite } from './sides.js';
import { overlap, rayHit } from './outline.js';
import { isRed, lightAt } from './lights.js';
import { crossingAt, PACE, pushFromTrain, trainsAt } from './railways.js';
import { limitAt } from './signs.js';
import { limitIn, unitOf } from './units.js';
import { run, runRules, steerItself, usual, written } from './interpreter.js';
import { runEvents, lasting, freshEvents } from './events.js';

export const TICK = 1 / 60;             // seconds per movement tick
export const THINK_EVERY = 3;           // ticks between decisions: 20 a second
export const MPH = 27;                  // 1 unit is about 12 m, so 1 unit/s is about 27 mph
export const CAR_LENGTH = 0.306;
export const RADAR_LENGTHS = 8;         // how far the car sees ahead, in vehicle lengths
const LOOK_AHEAD = 0.329;               // where the lane is measured, ahead of the back axle

/** How sharply a vehicle turns for a little steering. */
const turnRate = ({ axles: [front, rear], circle }) => Math.atan((front + rear) / circle) / (front + rear);

const EASE_OFF = 1.6;
const STEER_TIME = 0.09;                // seconds from straight ahead to full steering
const OFF_ROAD_SPEED = 0.4;

const CRUISE = 0.75;                    // traffic speed, about 20 mph
const TOUCH = 0.0005;                   // overlap that counts as contact
const KNOCK = 0.12;                     // how fast a bump must be to make a sound, about 3 mph
const PAUSE = 1.5;                      // seconds a car waits after a bump
// Some traffic uses the side roads. Each car works through its own list of turns and exits.
const TOWN = {
  taxi: { turns: ['left', 'right', 'straight'], exits: [2, 1, 3] },
  van: { turns: ['right', 'left', 'left', 'straight'], exits: [3, 2, 1] },
  police: { turns: ['right', 'left', 'right', 'straight', 'left'], exits: [1, 3, 2] },
  'hatchback-sports': { turns: ['straight', 'right', 'right', 'left'], exits: [2, 3, 1] },
};
// On the larger maps every car does, and these are shared out among them.
const ROUTES = [
  ...Object.values(TOWN),
  { turns: ['left', 'straight', 'right'], exits: [1, 2] },
  { turns: ['straight', 'left', 'straight', 'right'], exits: [2, 1, 3] },
  { turns: ['right', 'straight', 'left'], exits: [3, 1, 2] },
];
const LOOK_OUT = 2;                     // seconds of approaching traffic to give way to
const STANDING = 0.1;                   // slower than this is standing still
const AT_LINE = 1.8;                    // this close to a junction counts as waiting there
const SETTING_OFF = 0.7;                // moving and this close to a junction: too late to ask it to wait
const SPACE_BEHIND = 0.5;               // what a careful car leaves in front of it in a queue
const QUEUE_COST = 5;                   // how much further a way seems for each vehicle in a queue on it
const WIDE = 0.093;                     // half width of vehicles that nearly fill their lane
const TUCK_IN = 0.006;                  // so they keep this much further from the middle of the road
const NARROW_SPEED = 0.7;               // how fast a vehicle is likely to be along a single track road
const LONG = 0.19;                      // half length of vehicles that swing wide
const UNCLEAR_LIMIT = 0.4;              // seconds of warning before driving on counts as pushing in
const HELD_UP = 0.4;                    // someone with priority this close behind has had to slow down
const HELD_UP_TIME = 2.5;               // seconds after pulling out in which that counts as pushing in
export const SEE_LENGTHS = 12;          // how far away approaching vehicles are seen, in vehicle lengths
export const NOBODY = 10;               // "seconds away" when nobody is coming
const SLOWING = 0.3;                    // losing speed faster than this counts as slowing down
const LOG_LENGTH = 40;
/** A car's settings before its program has done anything. */
const USUAL = { mph: 0, steer: 0, brake: false, throttle: null, force: 1, turn: 'straight', exit: 2, lights: false, signal: 'auto', gear: null, side: 0, place: null, legal: false };
const START_LANE = 1;                   // the lane with every side road on its left, and the one a race track uses
const ON_TRACK = 0.4;                   // how far from its lane a car can be on a race track, which is as wide as both lanes
const WHOLE_LAP = 0.85;                 // how much of the track a lap must have, as one through the pits misses a part of it
const FIRST_SPOT = 8.2;
const RUN_UP = 1.6;                     // from where a car starts to the next junction, if there is room
const HILL = 1.6;                       // how strongly a slope pulls: about twice as much as a real one, so that it matters

// ---- emergencies ----
const HURRY = 1.48;                     // speed when answering a call, about 40 mph
const ASIDE = 0.115;                      // how far left traffic pulls over
const OVER = 0.086;                     // far enough left to count as pulled over
const SHUFFLE = 0.25;                   // how quickly a vehicle that is standing still can edge sideways
const ENGINE_BRAKE = 1.6;               // how quickly a gear that is too low slows a car
const STRAIGHT = 0.05;                  // and no longer at an angle, so that its tail is not in the way
const PASSING_SPACE = 0.005;            // extra space needed beside a vehicle being passed
const WARNING = 2.4;                    // how far ahead of flashing lights traffic makes way
const STUCK = 6;                        // seconds an emergency vehicle can stand still before others carry on
const FIRST_CALL = 4;                   // seconds before the first call, and between calls
const NEXT_CALL = 8;
const AT_SCENE = 6;                     // seconds spent at the scene
const CATCH_UP = 1.7;                   // how far a car drives before one on a call catches up, for each unit between them
const GIVE_UP = 45;                     // seconds before a call is dropped, if something blocks the way
const GOOD_CALL = 25;                   // seconds to wait for a call that will go past a programmed car
const HELP = 3;                         // seconds a programmed vehicle must stop at the scene, with lights flashing
const NEAR_SCENE = 0.77;                // and how close, two and a half vehicle lengths
export const NO_EMERGENCY = 100;        // "vehicle lengths to the emergency" when there is none
const STOP = 2;                         // seconds to stand still outside a place before it counts as a stop
export const NOWHERE = 100;             // "vehicle lengths to my destination" when there is none
const READ = 4;                         // how close a sign is before a car takes in its warning, in vehicle lengths
const SETTLE = 1.5;                     // seconds to slow down after a sign with a lower limit
const TOO_LATE = 0.3;                   // traffic this close to a light that turns amber carries on
const GENTLE = 1.1;                     // how hard anyone has to brake for a level crossing whose lights have just started
const NOSE = 0.08;                      // a front bumper this far over the line is still waiting at it
const PATIENCE = 1;                     // seconds driving on past places to pull over before it counts as holding up

/** Circles that fill a vehicle's outline, for trees and walls: how far ahead, and radius. */
const body = ({ half: [w, l], offset }) => [[offset + l - 0.048, w - 0.015], [offset, w], [offset - l + 0.048, w - 0.015]];

const limit = (v) => Math.min(100, Math.max(-100, v));
const towards = (v, target, by) => (Math.abs(target - v) <= by ? target : v + Math.sign(target - v) * by);

/** Counts of what a programmed car has done since it was last restarted, for the challenges. */
export const newTrip = () => ({
  turnedOff: 0, rejoined: 0, giveWays: 0, rights: 0, exits: [], sides: [], fastest: 0, letPast: 0, answered: 0, greens: 0, rails: 0, oneWays: 0, narrows: 0, stops: [], byHand: false,
});

export class Sim {
  /** side is the side of the road to drive on. Everything here is worked out for the left: see sides.js. An `empty` world has no traffic. */
  constructor({ map = 'town', side = 'left', trafficShift = 0, empty = false } = {}) {
    this.map = mapFor(map);
    this.side = side;
    this.mirrored = side === 'right';
    this.trafficShift = trafficShift;
    this.empty = empty;
    this.emergencies = false;
    this.call = null;                   // { vehicle, scene, since } while someone is answering a call
    this.traffic = empty ? [] : this.map.traffic.flatMap((models, lane) => models.map((model, place) => ({ model, lane, place, part: (place + 0.5) / models.length })));
    this.traffic.forEach((c, i) => { c.plan = map === 'town' ? TOWN[c.model] : ROUTES[i % ROUTES.length]; });
    this.numbers = new WeakMap();       // so that programs can tell vehicles apart
    this.lastNumber = 0;
    this.lastCrash = 0;                 // never goes back, so that each crash is heard once
    this.cars = [];                     // cars driven by programs; any number can share the world
    this.reset();
  }

  addCar({ name, program = {}, lane = START_LANE, start = this.#firstSpot(), model = 'sedan-cockpit' }) {
    const car = { name, program, lane, start, model };
    this.cars.push(car);
    this.reset();
    return car;
  }

  /**
   * Puts a car on the road without disturbing anyone else, or starts it again if it is there already.
   * Returns false if there is no space just now.
   */
  enter(car) {
    this.leave(car);
    const spot = this.map.circuit ? this.#freeBox() : this.#freeSpot();
    if (spot === null) return false;
    Object.assign(car, { lane: START_LANE, ...(this.map.circuit ? { box: spot } : { start: spot }) });
    this.#resetCar(car);
    this.cars.push(car);
    Object.assign(car, { before: { x: car.x, z: car.z, heading: car.heading }, speedBefore: 0, slowing: false });
    this.#sense(car);
    return true;
  }

  /** Takes a car off the road. */
  leave(car) {
    this.cars = this.cars.filter((c) => c !== car);
    if (this.call?.vehicle !== car) return;
    this.call = null;
    this.nextCall = this.time + FIRST_CALL;
  }

  /** Where the first car starts: an ordinary piece of the main road, with some space before the next junction. */
  #firstSpot() {
    if (this.map.start !== undefined) return this.map.start;
    const lane = this.map.lanes[START_LANE];
    for (let d = 0; d < lane.length; d += 0.4) {
      const [x, z] = lane.at(FIRST_SPOT + d);
      const found = this.map.findEdge(x, z, ...lane.nearest(x, z).dir);
      if (found && this.map.roomToStop(found.edge, found.s, 1)) return FIRST_SPOT + d;
    }
    return FIRST_SPOT;
  }

  /** Where a car can start: on the main road, well away from everyone if possible. */
  #freeSpot() {
    const lane = this.map.lanes[START_LANE];
    let best = null;
    let space = 0.7;
    let second = null;
    let beside = 0.7;
    for (let d = 0; d < lane.length; d += 0.4) {
      const s = lane.wrap(FIRST_SPOT + d);
      const [x, z] = lane.at(s);
      const found = this.map.findEdge(x, z, ...lane.nearest(x, z).dir);
      if (found?.edge.name !== 'main road' || found.s < 0.4 || found.edge.length - found.s < 0.8) continue;
      const near = Math.min(...this.vehicles.map((v) => Math.hypot(v.x - x, v.z - z)));
      // away from any place that others will want to stop at, if there is room, and not just before a junction,
      // where others would not expect a car that is standing still to set off
      const busy = found.edge.length - found.s < RUN_UP || Object.values(this.map.spots).flat().some((t) => t.edge === found.edge && Math.abs(t.s - found.s) < NEAR_SCENE);
      if (near > 1.6 && !busy) return s;
      if (near > (busy ? beside : space)) busy ? [second, beside] = [s, near] : [best, space] = [s, near];
    }
    return best ?? second;
  }

  /** The first place in the pits with nobody near it, or null. */
  #freeBox() {
    const free = this.map.circuit.boxes.findIndex(([x, z]) => this.vehicles.every((v) => Math.hypot(v.x - x, v.z - z) > 0.7));
    return free < 0 ? null : free;
  }

  /** Where a car starts, and which way it faces: { x, z, dir }. On a race track that is in the pits. */
  #startOf(car) {
    const lane = this.map.lanes[car.lane];
    if (!this.map.circuit) {
      const [x, z] = lane.at(car.start);
      return { x, z, dir: lane.nearest(x, z).dir };
    }
    const { boxes } = this.map.circuit;
    const [x, z] = boxes[(car.box ?? this.cars.indexOf(car)) % boxes.length];
    return { x, z, dir: this.map.edges.find((e) => e.oneWay).path.nearest(x, z).dir };
  }

  get vehicles() {
    return [...this.cars, ...this.traffic];
  }

  reset() {
    this.ticks = 0;
    this.call = null;
    this.callCount = 0;
    this.nextCall = FIRST_CALL;
    for (const c of this.traffic) {
      Object.assign(c, { speed: CRUISE, gap: Infinity, passed: 0, unclear: 0, wait: 0, roll: 0, steer: 0, crash: null, signal: null, turned: 0, exited: 0, lights: false, attending: false, steps: null, side: 0, lean: 0, aim: 0, holding: false, movedAt: 0 });
      this.#startTraffic(c, this.map.lanes[c.lane].length * c.part + this.trafficShift);
    }
    for (const car of this.cars) this.#resetCar(car);
    for (const c of this.traffic) {      // keep the starting places free
      for (let i = 0; i < 20 && this.cars.some((car) => Math.hypot(car.x - c.x, car.z - c.z) < 0.9); i++) {
        this.#startTraffic(c, c.loopS + 0.3);
      }
    }
    for (const v of this.vehicles) {
      v.before = { x: v.x, z: v.z, heading: v.heading };
      Object.assign(v, { speedBefore: v.speed, slowing: false });
    }
    for (const car of this.cars) this.#sense(car);
  }

  get time() {
    return this.ticks * TICK;
  }

  /**
   * Starts or stops emergencies, which keep coming until stopped. This starts the world again.
   * With `answer`, a programmed car that is an emergency vehicle is sent to them instead of the traffic.
   */
  setEmergencies(on, { answer = true } = {}) {
    this.emergencies = on;
    this.answer = answer;
    this.reset();
  }

  /** One movement tick. */
  tick() {
    for (const v of this.vehicles) v.before = { x: v.x, z: v.z, heading: v.heading };
    this.trains = this.map.railways.lines.length ? trainsAt(this.map.railways, this.time) : [];
    // every car decides from the same moment, so the order of the cars does not matter
    if (this.ticks % THINK_EVERY === 0) {
      this.#runCalls();
      for (const v of this.vehicles) {
        if (v.speed > 0.1) v.movedAt = this.time;
        v.slowing = v.speedBefore - v.speed > SLOWING * THINK_EVERY * TICK;
        v.speedBefore = v.speed;
      }
      for (const car of this.cars) this.#sense(car);
      for (const car of this.cars) this.#think(car);
    }
    this.emergencyNear = this.ticks % THINK_EVERY === 0 ? this.#urgent().length > 0 : this.emergencyNear;
    for (const car of this.cars) this.#drive(car);
    for (const c of this.traffic) this.#driveTraffic(c);
    this.ticks++;
  }

  /** Changes left and right between this world and what a program is told, or asks for. */
  #swap(way) {
    return this.mirrored ? opposite(way) : way;
  }

  // ---- cars driven by programs ----

  #resetCar(car) {
    const { x, z, dir } = this.#startOf(car);
    Object.assign(car, {
      up: this.map.levelAt(x, z, Math.atan2(dir[0], dir[1])),
      x, z, heading: Math.atan2(dir[0], dir[1]), speed: 0, steer: 0, roll: 0, wait: 0, gear: 0, manual: false, changing: 0, checked: null,
      road: true, command: { ...USUAL }, base: null, active: new Set(), events: freshEvents(), lights: false, side: 0, lateral: 0, movedAt: this.time, since: this.time, chaser: null, chased: 0, way: null, helping: 0, trail: null, outside: undefined, waited: 0, lastStop: null,
      memory: new Map(), rivals: [], watch: null, metLight: null, onRails: null, watched: null,
      limit: null, limitSince: this.time, edge: null, previous: null, s: 0, going: { turn: 'straight', exit: 2, from: null }, passed: 0, signal: null, unclear: 0,
      sensors: {}, radar: null, laneView: null,
      started: false, ran: [], path: '', log: [], said: null, saidUntil: 0, error: null,
      trip: newTrip(),
      crash: null, touching: false, lapLane: null, lapS: 0,
      lap: { distance: 0, start: this.time, bumps: 0, offRoad: 0, pushedIn: 0, heldUp: 0, speeding: 0, jumped: 0 }, laps: [],
    });
  }

  #sense(car) {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    this.#locate(car, fx, fz);
    // radar: follows the lane the car plans to take, or looks straight ahead without one
    const range = RADAR_LENGTHS * CAR_LENGTH;
    const seen = car.edge ? this.#gapAhead(car, range) : { gap: this.#gapStraight(car, fx, fz, range), who: null };
    const barrier = this.#barrier(car, range);
    const shut = barrier < Infinity ? this.#barrier(car, range, true) : Infinity;
    // a closed level crossing is sensed by itself, but no room beyond an open one is because of the vehicles there
    const held = barrier < seen.gap && shut === Infinity;
    const { gap, who } = held ? { gap: barrier, who: null } : seen;
    this.#watchCrossing(car);
    car.radar = { distance: Math.min(gap, range), seen: gap < range };
    // lane camera: which way the lane centre lies, just ahead of the car
    const look = LOOK_AHEAD - VEHICLES[car.model].axles[1];
    const x = car.x + fx * look;
    const z = car.z + fz * look;
    car.laneView = null;
    let best = 0.45;
    if (car.edge) {
      for (const { edge, start } of route(car, 0.8)) {
        const n = edge.path.nearest(x, z, best);
        if (n.d < best) {
          best = n.d;
          car.laneView = { x: n.x, z: n.z, along: start + n.s, skew: Math.abs(n.dir[0] * fz - n.dir[1] * fx) };
        }
      }
    }
    let offset = 0;
    if (car.laneView) {
      offset = (-(car.laneView.x - x) * fz + (car.laneView.z - z) * fx) / LANE * 100;
      car.lateral = (offset / 100) * LANE;   // how far left of the lane centre it is
    }
    // big vehicles need more steering for the same bend, so "follow the lane" allows for it
    const steerTo = (side) => limit(offset - (side / LANE) * 100) * (turnRate(VEHICLES['sedan-cockpit']) / turnRate(VEHICLES[car.model]));
    // not where the kerb is close and nobody comes the other way: at a roundabout, or with one lane
    const tuckIn = VEHICLES[car.model].half[0] > WIDE && car.edge
      && !route(car, 0.8).some(({ edge }) => edge.kind === 'ring' || edge.ring || edge.exitArm !== undefined || edge.against || edge.oneWay) ? TUCK_IN : 0;
    const line = car.edge && this.#nextLine(car, range);
    car.rivals = line ? this.#rivals(car, line.turn) : [];
    car.noRoom = this.#noRoom(car, line);
    const light = line?.road.light ? lightAt(line.road.light, this.time) : null;
    if (light && line.distance > 0) car.metLight = light.state;
    const free = !car.rivals.length;
    // an emergency vehicle may pass a red light, once nobody is in the way
    const clear = free && !car.noRoom && (!light || light.state === 'green' || car.lights);
    this.#judge(car);
    this.#noteStop(car);
    this.#obeyLimit(car);
    if (this.emergencies) this.#watchChase(car);
    car.unclear = free || line.distance > CAR_LENGTH * 3 ? 0 : car.unclear + THINK_EVERY * TICK;
    car.signal = this.#signal(car);
    const around = this.#around(car, who, gap);
    const sign = this.mirrored ? -1 : 1;  // for anything that is less than 0 on the left
    car.sensors = {
      ahead: car.radar.distance / CAR_LENGTH,
      shut: Math.min(shut, range) / CAR_LENGTH,
      mirrored: this.mirrored,
      lane: sign * limit(offset),
      mph: car.speed * MPH,
      gear: car.gear + 1,
      revs: revsAt(GEARBOXES[car.model], car.gear, (car.speed * MPH) / VEHICLES[car.model].top),
      red: GEARBOXES[car.model].red,
      top: VEHICLES[car.model].top,
      follow: sign * steerTo(tuckIn),
      keep: { [this.#swap('left')]: sign * steerTo(KEEP.left), middle: sign * steerTo(0), [this.#swap('right')]: sign * steerTo(KEEP.right) },
      room: this.map.roomToStop(car.edge, car.s, car.lateral > OVER / 2 ? 0.4 : 1),
      pulledOver: Boolean(car.laneView) && car.lateral >= OVER && car.laneView.skew < STRAIGHT,
      junction: line ? line.distance / CAR_LENGTH : RADAR_LENGTHS,
      roundabout: Boolean(line) && line.turn.arm !== undefined,
      clear,
      free: free && !car.noRoom,         // as `clear`, whatever the traffic light shows
      brakes: VEHICLES[car.model].brake,
      toStop: (lengths) => (car.speed < 0.01 ? 0 : lengths <= 0 ? Infinity : car.speed ** 2 / (2 * lengths * CAR_LENGTH)),
      light,
      passed: car.passed,
      closing: held && gap < range ? car.speed * MPH : who && gap < range ? (car.speed - who.speed * Math.cos(who.heading - car.heading)) * MPH : 0,
      bend: sign * this.#bend(car),
      slope: this.#slope(car) * 100,
      time: this.time - car.since,
      ways: this.#ways(line),
      others: this.#others(car, line),
      emergency: this.#emergencyFor(car),
      wayTo: (place) => this.#wayTo(car, place),
      lastStop: car.lastStop,
      lastAddress: this.map.places[car.lastStop]?.address ?? car.lastStop,
      get road() { return around.road(); },
      limit: car.limit,
      get signs() { return around.signs(); },
      get toSign() { return around.signs().lengths; },
      get near() { return around.near(); },
      get flashing() { return around.flashing(); },
    };
  }

  /** What can be seen of another vehicle. */
  #describe(o, distance) {
    if (!this.numbers.has(o)) this.numbers.set(o, ++this.lastNumber);
    return {
      who: this.numbers.get(o),
      lengths: distance / CAR_LENGTH,
      mph: o.speed * MPH,
      signal: this.#swap(o.signal),
      slowing: o.slowing,
      stopped: o.speed < 0.05,
      flashing: o.lights,
      emergency: Boolean(VEHICLES[o.model].beacons),
      long: VEHICLES[o.model].half[1] >= LONG,
    };
  }

  /**
   * The vehicles near this car away from junctions, and how far off any flashing lights are.
   * They are worked out only when something asks, because most programs do not.
   */
  #around(car, who, gap) {
    const range = RADAR_LENGTHS * CAR_LENGTH;
    const once = (find) => { let found; return () => (found ??= find()); };
    const near = once(() => ({
      ahead: who && gap < range ? this.#describe(who, gap) : null,
      behind: this.#behind(car, range),
      oncoming: this.#oncoming(car, range),
    }));
    const flashing = once(() => Math.min(SEE_LENGTHS, ...this.vehicles.filter((o) => o !== car && o.lights)
      .map((o) => Math.hypot(o.x - car.x, o.z - car.z) / CAR_LENGTH)));
    const road = () => (this.map.ringAt(car.x, car.z) ? null
      : this.map.addressAt(car.x, car.z, this.map.onDeck(car.x, car.z) ? [Math.sin(car.heading), Math.cos(car.heading)] : null).street);
    return { near, flashing, road, signs: once(() => this.#signs(car)) };
  }

  /** What the road signs say: the next one, the next speed limit, and everything they warn of just now. */
  #signs(car) {
    const seen = { next: null, lengths: SEE_LENGTHS, limit: null, warned: [] };
    if (!car.edge) return seen;
    const nose = VEHICLES[car.model].half[1];
    for (const { edge, start } of route(car, SEE_LENGTHS * CAR_LENGTH + nose)) {
      for (const { s, kind, limit, until } of edge.signs ?? []) {
        const lengths = (start + s - nose) / CAR_LENGTH;
        if (lengths > SEE_LENGTHS) break;
        const says = this.mirrored ? mirrorText(kind) : kind;
        if (lengths > 0 && !seen.next) Object.assign(seen, { next: says, lengths });
        if (lengths > 0) seen.limit ??= limit ?? null;
        // a warning lasts until the car has passed what it is about
        if (until !== undefined && lengths < READ && start + until > 0) seen.warned.push(says);
      }
    }
    return seen;
  }

  /** Works out the speed limit where the car is, and notes any time spent over it. */
  #obeyLimit(car) {
    if (car.edge?.kind !== 'road' && car.limit !== null) { /* at a junction, the last limit still counts */ } else {
      const here = car.edge?.limits ? limitAt(car.edge, car.s) ?? car.limit ?? car.edge.limits[0].limit : car.limit ?? 30;
      if (here !== car.limit) Object.assign(car, { limit: here, limitSince: car.limit === null ? -Infinity : this.time });
    }
    const metric = car.program.metric === true;
    const most = limitIn(car.limit, metric) / unitOf(metric).per + 1;   // a little grace, as the dial is hard to read exactly
    if (car.speed * MPH > most && !car.lights && this.time - car.limitSince > SETTLE) car.lap.speeding += THINK_EVERY * TICK;
  }

  /** The closest vehicle that has this car as the next one in its way. */
  #behind(car, range) {
    let nearest = null;
    let space = range;
    for (const o of this.vehicles) {
      if (o === car || !o.edge || Math.hypot(o.x - car.x, o.z - car.z) > range + 0.5) continue;
      if (Math.cos(o.heading - car.heading) < -0.2) continue;
      const { gap, who } = this.#gapAhead(o, range, 0);
      if (who !== car || gap >= space) continue;
      nearest = o;
      space = gap;
    }
    return nearest && this.#describe(nearest, space);
  }

  /** The closest vehicle in front that is coming the other way, on this road. */
  #oncoming(car, range) {
    const [fx, fz] = [Math.sin(car.heading), Math.cos(car.heading)];
    let nearest = null;
    let space = range;
    for (const o of this.vehicles) {
      if (o === car || Math.cos(o.heading - car.heading) > -0.8 || this.#levelsApart(car, o)) continue;
      const [x, z] = [o.x - car.x, o.z - car.z];
      const right = x * -fz + z * fx;
      const gap = x * fx + z * fz - VEHICLES[car.model].half[1] - VEHICLES[o.model].half[1];
      if (gap < 0 || gap >= space || right < 0 || right > LANE * 3) continue;
      nearest = o;
      space = gap;
    }
    return nearest && this.#describe(nearest, space);
  }

  /** The sharpest bend just ahead: 0 is straight, -100 the tightest left turn, 100 the tightest right. */
  #bend(car) {
    const step = 0.15;
    let sharpest = 0;
    let before = null;
    let from = this.along(car, 0);
    for (let d = step; d < 1; d += step) {
      const to = this.along(car, d);
      const heading = Math.atan2(to[0] - from[0], to[1] - from[1]);
      if (before !== null) {
        const turn = -Math.atan2(Math.sin(heading - before), Math.cos(heading - before)) / step;
        if (Math.abs(turn) > Math.abs(sharpest)) sharpest = turn;
      }
      before = heading;
      from = to;
    }
    return Math.min(100, Math.max(-100, sharpest * 30));   // the tightest turns have a radius of 0.3
  }

  /** Which ways the next junction offers. */
  #ways(line) {
    const { junction, roundabout } = line?.road ?? {};
    const has = (way) => Boolean(roundabout || junction?.[way]);
    return { [this.#swap('left')]: has('left'), straight: has('straight'), [this.#swap('right')]: has('right') };
  }

  /** The vehicles approaching or crossing the next junction from each side, nearest first. */
  #others(car, line) {
    const seen = { left: [], ahead: [], right: [] };
    if (!line) return seen;
    for (const [from, places] of Object.entries(line.road.sides)) {
      const side = this.#swap(from);
      for (const o of this.vehicles) {
        const place = o !== car && places.find(([edge]) => edge === o.edge);
        if (!place) continue;
        const distance = Math.max(0, place[1] - o.s - VEHICLES[o.model].half[1]);
        if (distance > SEE_LENGTHS * CAR_LENGTH) continue;
        seen[side].push({
          ...this.#describe(o, distance),
          seconds: distance === 0 ? 0 : o.speed < 0.05 ? NOBODY : Math.min(NOBODY, distance / o.speed),
        });
      }
      seen[side].sort((a, b) => a.lengths - b.lengths);
    }
    return seen;
  }

  /** Counts pulling out as pushing in if someone with priority then has to slow down. */
  #judge(car) {
    if (!car.watch) return;
    if (this.time > car.watch.until) {
      car.watch = null;
    } else if (car.watch.who.some((o) => {
      const { gap, who } = this.#gapAhead(o, 1);
      return who === car && gap < HELD_UP;
    })) {
      car.lap.pushedIn++;
      car.watch = null;
    }
  }

  /** Works out which lane the car is in, and moves on to the next one at its end. */
  #locate(car, fx, fz) {
    car.going.turn = this.#swap(car.command.turn);
    car.going.exit = car.command.exit;
    if (car.edge) {
      let n = car.edge.path.nearest(car.x, car.z);
      while (n.s >= car.edge.length - 1e-6) {
        this.#moveOn(car);
        n = car.edge.path.nearest(car.x, car.z);
        if (n.s <= 0) break;
      }
      car.s = n.s;
      if (n.d > 0.16 || n.dir[0] * fx + n.dir[1] * fz < 0) car.edge = null;
    }
    if (!car.edge) {
      const found = this.map.findEdge(car.x, car.z, fx, fz);
      car.previous = null;
      car.going.from = null;
      if (found) Object.assign(car, found);
    }
  }

  /** Starts the next edge of a vehicle's route. */
  #moveOn(v) {
    const next = nextEdge(v.edge, v.going);
    if (next.arm !== undefined) v.going.from = next.arm;
    if (v.edge.kind === 'road') {
      if (!next.against) v.passed++;     // a single track road is not a junction
      if (v.trip && v.edge.light) {
        // stopping with its nose over the line is not passing the light
        if (!isRed(v.metLight) || !isRed(lightAt(v.edge.light, this.time).state)) v.trip.greens++;
        else if (!v.lights) v.lap.jumped++;
      }
      if (v.unclear > UNCLEAR_LIMIT) v.watch = { who: v.rivals, until: this.time + HELD_UP_TIME };
      v.unclear = 0;
    }
    if (v.trip) this.#record(v, v.edge, next);
    v.previous = v.edge;
    v.edge = next;
  }

  /** Notes what a programmed car has done, for the challenges. */
  #record({ trip, going }, from, to) {
    if (to.yields.length && !to.against) trip.giveWays++;
    if (to.name === 'right') trip.rights++;
    if (to.exitArm !== undefined && going.from !== null) trip.exits.push((to.exitArm - going.from + to.arms) % to.arms || to.arms);
    if (to.side !== undefined) {
      if (from.exitArm === undefined) trip.turnedOff++;
      if (!trip.sides.includes(to.side)) trip.sides.push(to.side);
    }
    if (from.oneWay) trip.oneWays++;     // all the way along it, as nobody starts on one
    if (from.against) trip.narrows++;
    if (to.name === 'main road' && (from.name === 'left' || from.name === 'right')) trip.rejoined++;
  }

  #gapStraight(car, fx, fz, range) {
    const o = VEHICLES[car.model];
    const nose = o.offset + o.half[1];
    let distance = range;
    for (const side of [-0.8, 0, 0.8]) {
      const x = car.x + fx * nose + fz * side * o.half[0];
      const z = car.z + fz * nose - fx * side * o.half[0];
      for (const v of this.vehicles) if (v !== car && !this.#levelsApart(car, v)) distance = Math.min(distance, rayHit(x, z, fx, fz, v));
    }
    return distance;
  }

  /**
   * Bumper to bumper distance to the first vehicle in the way along v's route, and which it is.
   * side is how far left of the lane centre v means to drive.
   */
  #gapAhead(v, range, side = v.side, extra = 0) {
    const mine = VEHICLES[v.model].half;
    let gap = Infinity;
    let who = null;
    let ahead = null;
    for (const o of this.vehicles) {
      if (o === v || Math.hypot(o.x - v.x, o.z - v.z) > range + 0.5) continue;
      ahead ??= route(v, range + 0.4);
      let best = { d: Infinity };
      for (const { edge, start } of ahead) {
        const n = edge.path.nearest(o.x, o.z, Math.min(best.d, 0.45));
        if (n.d < best.d && !this.#passes(n, o)) best = { d: n.d, along: start + n.s, dir: n.dir, x: n.x, z: n.z };
      }
      if (!(best.along > 0)) continue;
      if (side) {                        // measure from where v will be, not from the lane centre
        const left = (o.x - best.x) * best.dir[1] - (o.z - best.z) * best.dir[0];
        best.d = Math.hypot(Math.sqrt(Math.max(0, best.d ** 2 - left ** 2)), left - side);
      }
      const { half } = VEHICLES[o.model];
      const cos = Math.abs(best.dir[0] * Math.sin(o.heading) + best.dir[1] * Math.cos(o.heading));
      const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
      if (best.d < half[1] * sin + half[0] * cos + mine[0] + extra) {
        const space = Math.max(0, best.along - half[1] * cos - half[0] * sin - mine[1]);
        if (space < gap) {
          gap = space;
          who = o;
        }
      }
    }
    return { gap, who };
  }

  /**
   * How far the front bumper is from a level crossing where the vehicle must wait, or Infinity. A barrier also counts
   * as down where there is not enough road beyond to get clear of the track, so that nobody stops on it, unless `shutOnly`.
   * A program senses a closed crossing with `shut`, and that lack of room as a vehicle ahead.
   */
  #barrier(v, range, shutOnly = false) {
    if (!v.edge || !this.map.railways.crossings.length) return Infinity;
    const { half } = VEHICLES[v.model];
    for (const { edge, start } of route(v, range + half[1])) {
      for (const { line, clear, crossing } of edge.rails ?? []) {
        const distance = start + line - half[1];
        if (distance < -NOSE) continue;
        if (distance > range) return Infinity;
        const { state } = crossingAt(crossing, this.time);
        const canStop = distance > v.speed ** 2 / (2 * GENTLE) + 0.1;
        if (state === 'closed' || (state === 'flashing' && canStop)) return Math.max(0, distance);
        if (shutOnly) return Infinity;
        const beyond = clear - line + half[1] * 2 + 0.2;   // from the line to where its front has to get to
        const { gap, who } = this.#gapAhead(v, distance + beyond + 0.3);
        if (canStop && who && gap < distance + beyond && (who.speed < 0.35 || edge.length - clear < 2.5)) return Math.max(0, distance);
        return Infinity;
      }
    }
    return Infinity;
  }

  /** Counts going past the lights of a level crossing once the barriers are down, like a red light. */
  #watchCrossing(car) {
    const { half } = VEHICLES[car.model];
    const on = car.edge?.rails?.find(({ line, clear }) => car.s + half[1] > line + NOSE * 2 && car.s - half[1] < clear)?.crossing ?? null;
    if (on && on !== car.onRails) {
      if (crossingAt(on, this.time).state === 'closed' && car.edge === car.watched) car.lap.jumped++;
      else car.trip.rails++;
    }
    car.onRails = on;
    car.watched = car.edge;
  }

  /** Whether one of two vehicles is on a bridge that the other is below. */
  #levelsApart(a, b) {
    return a.up !== b.up && this.map.levelsApart(a.x, a.z, a.up, b.x, b.z, b.up);
  }

  /** Whether a bridge keeps a vehicle apart from this place on a lane. */
  #passes({ x, z, dir }, o) {
    if (!this.map.decks.length) return false;
    return this.map.levelsApart(x, z, this.map.levelAt(x, z, Math.atan2(dir[0], dir[1])), o.x, o.z, o.up);
  }

  /** The next stop line within range: how far the front bumper is from it, and the turn after it. */
  #nextLine(v, range) {
    const ahead = route(v, range + 0.6);
    for (let i = 0; i < ahead.length - 1; i++) {
      const { edge, start } = ahead[i];
      if (edge.kind !== 'road') continue;
      const distance = Math.max(0, start + edge.line - VEHICLES[v.model].half[1]);
      return distance < range ? { distance, turn: ahead[i + 1].edge, road: edge } : null;
    }
    return null;
  }

  /** Everyone with priority who is on, or about to reach, a path that crosses this turn. */
  #rivals(v, turn) {
    const urgent = this.#urgentAcross(v, turn);
    // at traffic lights, whoever is still crossing goes first, and then only traffic with the same green light matters
    // and nobody starts along a single track road while someone is coming the other way
    const inside = turn.light || turn.against ? this.vehicles.filter((o) => o !== v && (turn.against ? o.edge === turn.against : turn.across.includes(o.edge))) : [];
    const obeys = turn.light && !v.lights;
    const yields = obeys ? turn.facing : turn.yields;
    if (!yields.length) return [...new Set([...urgent, ...inside])];
    // others wait at the junction for an emergency vehicle, and also for whoever is in front of it
    const first = v.lights || this.#urgent().some((e) => e !== v && route(e, WARNING).some(({ edge }) => edge === v.edge));
    // slow starters need a longer look, because they take longer to get across
    const look = LOOK_OUT * Math.max(1, Math.sqrt(1.4 / VEHICLES[v.model].accelerate)) + (turn.against ? turn.length / NARROW_SPEED : 0);
    return this.vehicles.filter((o) => {
      if (urgent.includes(o) || inside.includes(o)) return true;
      if (o === v || !o.edge || (first && o.holding)) return false;
      if (o.noRoom && o.edge.kind === 'road' && o.speed < STANDING) return false;   // it is leaving the junction clear
      if (o.edge.kind === 'road' && o.edge.light && !o.lights && isRed(lightAt(o.edge.light, this.time).state)) return false;   // it has to wait
      // on the roundabout, only traffic already going round has priority
      if (turn.arm !== undefined && o.edge.kind === 'road') return false;
      const long = Math.max(VEHICLES[o.model].half[1], VEHICLES[v.model].half[1]) >= LONG;   // either may swing wide
      const reach = Math.max(0.35, o.speed * (v.command || turn.against ? look : LOOK_OUT) + 0.2);
      return route(o, reach).some(({ edge }) => yields.includes(edge) || (long && !obeys && edge === turn.swing));
    });
  }

  /**
   * Whether a vehicle would have to stop in the middle of the junction or roundabout ahead, because the road beyond is full.
   * It waits at the line instead, so that whoever wants to go another way can.
   */
  #noRoom(v, line) {
    if (!line || v.lights) return false;
    const { turn } = line;
    // once it has let others go, it waits until they are across
    const crosses = (edge) => edge?.yields.includes(turn) || edge?.swing === turn || (turn.against && edge === turn.against);
    const letGo = (o) => (o.edge?.kind === 'turn' ? crosses(o.edge)
      : o.edge?.kind === 'road' && o.speed >= STANDING && o.edge.length - o.s < SETTING_OFF && crosses(route(o, SETTING_OFF)[1]?.edge));
    if (v.noRoom && this.vehicles.some((o) => o !== v && letGo(o))) return true;
    const way = route(v, line.distance + (turn.ring?.around ?? turn.length) + 1.5);
    const from = way.findIndex(({ edge }) => edge === turn);
    const to = way.findIndex(({ edge }, i) => i > from && edge.kind === 'road');
    if (to < 0) return false;
    const { edge: beyond, start } = way[to];
    // it matters only if somebody would be in the way of it
    const blocked = turn.ring ? (o) => this.#goesRound(o, turn.ring) && !this.#leavesBy(o, beyond, turn.ring)
      : (o) => o.edge?.kind === 'road' && o.edge.length - o.s < AT_LINE && this.#wants(route(o, AT_LINE)[1]?.edge, turn);
    if (!this.vehicles.some((o) => o !== v && blocked(o))) return false;
    // everyone on the way there, by how far they are past the start of the road beyond
    const path = way.slice(from, to + 1);
    const queue = this.vehicles.filter((o) => o !== v).flatMap((o) => {
      const on = path.find(({ edge }) => edge === o.edge);
      return on ? [{ o, at: on.start + o.s - start }] : [];
    });
    const last = Math.min(...queue.filter(({ o }) => o.speed < STANDING).map(({ o, at }) => at - VEHICLES[o.model].half[1]));
    const space = (o) => VEHICLES[o.model].half[1] * 2 + SPACE_BEHIND;
    // whoever is on the way to join the queue needs room as well
    const joins = ({ o, at }) => at < last && (!turn.ring || o.edge === beyond || this.#leavesBy(o, beyond, turn.ring));
    return queue.reduce((room, q) => (joins(q) ? room - space(q.o) : room), last) < space(v);
  }

  /** Whether a turn has to wait for this one, or is the opposite way along the same single track road. */
  #wants(edge, turn) {
    return Boolean(edge) && (edge.yields.includes(turn) || edge === turn.against);
  }

  /** Whether a vehicle is on a roundabout, or waiting to join it. */
  #goesRound(o, ring) {
    if (!o.edge) return false;
    if (o.edge.kind !== 'road') return o.edge.ring === ring || ring.pass.includes(o.edge) || ring.gap.includes(o.edge);
    return o.edge.length - o.s < AT_LINE && route(o, AT_LINE)[1]?.edge.ring === ring;
  }

  /** Whether the next road a vehicle takes after the roundabout is this one. */
  #leavesBy(o, road, ring) {
    return route(o, ring.around + AT_LINE).slice(1).find(({ edge }) => edge.kind === 'road')?.edge === road;
  }

  // ---- emergencies ----

  /** Emergency vehicles on their way somewhere, with lights flashing. */
  #urgent() {
    return this.vehicles.filter((v) => v.lights && !v.attending && v.edge && this.time - v.movedAt < STUCK);
  }

  /** Emergency vehicles about to cross this turn. Everyone else waits for them. */
  #urgentAcross(v, turn) {
    if (v.lights) return [];
    return this.#urgent().filter((e) => {
      if (e === v) return false;
      const way = route(e, WARNING);
      if (way.some(({ edge }) => edge === v.edge)) return false;   // it is behind: do not stop in its way
      return way.some(({ edge }) => edge !== turn && (turn.yields.includes(edge) || edge.yields.includes(turn)));
    });
  }

  /** Whether flashing lights are coming up behind, coming towards, or beside this vehicle. */
  #mustMakeWay(v) {
    return this.#urgent().some((e) => {
      if (e === v || Math.hypot(e.x - v.x, e.z - v.z) > WARNING + 0.5) return false;
      let best = { d: 0.45 };
      for (const { edge, start } of route(e, WARNING)) {
        const n = edge.path.nearest(v.x, v.z, best.d);
        if (n.d < best.d && !this.#passes(n, v)) best = { d: n.d, along: start + n.s };
      }
      return best.along > -0.7 && best.along < WARNING;
    });
  }

  /** Whether anything is alongside, so that moving across to `side` would touch it. */
  #beside(v, side) {
    const [fx, fz] = [Math.sin(v.heading), Math.cos(v.heading)];
    const mine = VEHICLES[v.model].half;
    return this.vehicles.some((o) => {
      if (o === v || this.#levelsApart(v, o)) return false;
      const [x, z] = [o.x - v.x, o.z - v.z];
      const { half } = VEHICLES[o.model];
      return Math.abs(x * fx + z * fz) < half[1] + mine[1] + 0.05
        && Math.abs(x * fz - z * fx - (side - v.side)) < half[0] + mine[0] + PASSING_SPACE;
    });
  }

  /** Sends the nearest suitable vehicle to a scene, and brings the call to an end. */
  #runCalls() {
    if (!this.emergencies) return;
    if (!this.call) {
      if (this.time >= this.nextCall) this.#startCall();
      return;
    }
    const { vehicle: v, scene, since } = this.call;
    if (this.cars.includes(v)) {
      this.#checkHelp(v, scene);
      return;
    }
    if (v.attending ? this.time - v.attending > AT_SCENE : this.time - since > GIVE_UP) {
      this.#endCall();
    } else if (!v.attending && v.side > -0.02 && !v.steps.length) {
      if (v.edge === scene.edge && Math.abs(scene.s - v.s) < 0.06) v.attending = this.time;
      else if (this.call.missed) this.#moveScene();
    }
  }

  /** Sends a programmed emergency vehicle to a scene a fair drive away, a different one each time. */
  #callCar(car) {
    if (car.edge?.kind !== 'road') return;
    const far = this.map.scenes.map((scene) => ({ scene, ...this.map.findWay(car.edge, car.s, scene.edge, scene.s) }))
      .filter((w) => w.distance > 5).sort((a, b) => a.distance - b.distance);
    const { scene } = far[(this.callCount * 2 + 1) % far.length];
    Object.assign(car, { helping: 0, way: null });
    this.callCount++;
    this.call = { vehicle: car, scene, since: this.time };
  }

  #checkHelp(car, scene) {
    const there = car.edge === scene.edge && Math.abs(scene.s - car.s) < NEAR_SCENE;
    car.helping = there && car.lights && car.speed < 0.05 ? car.helping + THINK_EVERY * TICK : 0;
    if (car.helping < HELP) return;
    car.trip.answered++;
    Object.assign(car, { helping: 0, way: null });
    this.call = null;
    this.nextCall = this.time + FIRST_CALL;
  }

  /** The way to the emergency a car has been sent to: how far, and what to do at the next junction. */
  #emergencyFor(car) {
    if (this.call?.vehicle !== car) return null;
    const { scene } = this.call;
    return this.#guide(car, 'way', scene, [scene]) ?? { lengths: NO_EMERGENCY, turn: 'straight', exit: 2 };
  }

  /** The way to a place or an address, stopping on whichever side of the road is nearer, allowing for queues. */
  #wayTo(car, place) {
    const spots = this.map.spotsFor(place);
    if (!spots) return null;
    // from the pits of a race track, the way back to them is a whole lap
    return this.#guide(car, 'trail', place, spots, Boolean(this.map.circuit) && place === 'pits' && car.passed === 0) ?? { lengths: NOWHERE, turn: 'straight', exit: 2 };
  }

  /**
   * How far it is to the nearest of some `targets`, and what to do at the next junction.
   * The choice is made on the road before a junction, and kept in car[memo] until the next road.
   * With `round`, a target further along the same road is reached the long way round.
   */
  #guide(car, memo, purpose, targets, round = false) {
    const { edge, s } = car;
    if (edge?.kind === 'road') {
      const passed = !round && targets.find((t) => t.edge === edge && s > t.s);
      if (passed && s < passed.s + NEAR_SCENE) return { lengths: 0, turn: 'straight', exit: 2 };
      const known = car[memo];
      if (known?.edge !== edge || known.purpose !== purpose || s < known.s || (passed && !known.steps.length)) {
        const ways = targets.map((t) => ({ ...this.map.findWay(edge, s, t.edge, t.s, round), t }))
          .map((way) => ({ ...way, cost: way.distance + this.#queues(car, way) }));
        car[memo] = { edge, purpose, s, ...ways.reduce((a, b) => (b.cost < a.cost ? b : a)) };
      }
      car[memo].left = car[memo].distance - (s - car[memo].s);
    }
    if (car[memo]?.purpose !== purpose) return null;
    const { turn, exit } = car[memo].steps[0] ?? { turn: 'straight', exit: 2 };
    return { lengths: car[memo].left / CAR_LENGTH, turn: this.#swap(turn), exit };
  }

  /** How much longer a way seems because of the queues on it, not counting the road the car is on already. */
  #queues(car, { roads, t }) {
    return roads.slice(1).reduce((sum, road) => {
      const standing = this.vehicles.filter((o) => o !== car && o.edge === road && o.speed < STANDING && (road !== t.edge || o.s < t.s + 0.1)).length;
      return sum + Math.max(0, standing - 1) * QUEUE_COST;
    }, 0);
  }

  /** Notes each place where the car stands still for a moment. It counts once for each visit. */
  #noteStop(car) {
    const { spots, places } = this.map;
    const goal = car.command.place;
    const outside = (place) => this.map.spotsFor(place)?.some((t) => t.edge === car.edge && Math.abs(t.s - car.s) < NEAR_SCENE);
    const named = (test) => Object.keys(spots).find(test);
    // on the way to an address, only that counts, though it may be that of a place with a name; otherwise any such place does
    const toAddress = goal && !Object.hasOwn(spots, goal) && this.map.spotsFor(goal);
    const here = (!toAddress ? named(outside) : outside(goal) ? named((id) => places[id].address === goal) ?? goal : null) ?? null;
    // a car that starts outside a place has not driven there
    if (here !== car.outside) Object.assign(car, { waited: car.outside === undefined ? -Infinity : 0, outside: here });
    if (!here) return;
    // unless it is where the program wants to go first, or it would wait there for ever
    if (car.waited === -Infinity && car.lastStop === null && goal && (goal === here || places[here]?.address === goal)) car.waited = 0;
    car.waited = car.speed < 0.05 ? car.waited + THINK_EVERY * TICK : Math.min(car.waited, 0);
    if (car.waited < STOP) return;
    car.trip.stops.push(here);
    Object.assign(car, { lastStop: here, waited: -Infinity });
  }

  /** It was busy passing someone when it reached the scene, so it stops at the next place with room. */
  #moveScene() {
    const { vehicle: v } = this.call;
    if (v.edge.kind !== 'road' || v.edge.length - v.s < 1) return;
    const ways = this.map.scenes.map((scene) => ({ scene, ...this.map.findWay(v.edge, v.s, scene.edge, scene.s) })).filter((w) => w.distance > 1.2);
    const { scene, steps } = ways.reduce((a, b) => (b.distance < a.distance ? b : a));
    v.steps = [...steps];
    this.#chooseTurn(v);
    Object.assign(this.call, { scene, missed: false });
  }

  #endCall() {
    const { vehicle: v } = this.call;
    Object.assign(v, { lights: false, attending: false, steps: null });
    if (v.side < -0.02) this.#tow(v);
    if (v.edge.kind === 'road') this.#chooseTurn(v);
    this.call = null;
    this.nextCall = this.time + NEXT_CALL;
  }

  /** Moves a vehicle that is stuck on the wrong side of the road to a clear place on the main road. */
  #tow(v) {
    const lane = this.map.lanes[v.lane];
    Object.assign(v, { side: 0, lean: 0, aim: 0, speed: 0 });
    for (let s = 0; s < lane.length; s += 0.4) {
      const [x, z] = lane.at(s);
      if (this.vehicles.some((o) => o !== v && Math.hypot(o.x - x, o.z - z) < 1)) continue;
      this.#startTraffic(v, s);
      v.before = { x: v.x, z: v.z, heading: v.heading };
      return;
    }
  }

  /** Calls that would keep a vehicle behind a car until it catches up, if the car goes on turning the way it means to now. */
  #follows(v, car) {
    if (car.edge?.kind !== 'road') return [];
    const to = this.map.findWay(v.edge, v.s, car.edge, car.s);
    if (to.distance < 1.5 || to.distance > 14) return [];
    const caught = to.distance * CATCH_UP + 1;
    const { turn, exit } = car.going;
    const roads = route(car, caught + 7).filter(({ edge }) => edge.kind === 'road');
    return roads.flatMap(({ edge, start }, i) => this.map.scenes.filter((scene) => scene.edge === edge && start + scene.s > caught)
      .map((scene) => ({ score: 40 - to.distance - (start + scene.s) / 100, scene, way: { steps: [...to.steps, ...Array.from({ length: i }, () => ({ turn, exit }))] } })));
  }

  /** Prefers a call whose way there goes past a programmed car, so that there is something to do. */
  #startCall() {
    const mine = this.answer && this.cars.find((car) => VEHICLES[car.model].beacons);
    if (mine) {
      this.#callCar(mine);
      return;
    }
    const large = this.map.W > 12;       // more spread out, so a good call takes longer to come up
    let best = null;
    for (const v of this.traffic) {
      if (!VEHICLES[v.model].beacons || v.edge.kind !== 'road' || v.edge.length - v.s < 1) continue;
      for (const car of large ? this.cars : []) this.#follows(v, car).forEach(({ score, ...way }) => { if (!best || score > best.score) best = { score, v, ...way }; });
      const consider = (score, scene, way) => { if (!best || score > best.score) best = { score, v, scene, way }; };
      for (const scene of this.map.scenes) {
        const way = this.map.findWay(v.edge, v.s, scene.edge, scene.s);
        if (way.distance > 4) consider(-way.distance, scene, way);
        for (const car of this.cars) {     // or go to where the car is, then on in front of it
          if (car.edge?.kind !== 'road') continue;
          const to = this.map.findWay(v.edge, v.s, car.edge, car.s);
          const on = this.map.findWay(car.edge, car.s, scene.edge, scene.s);
          if (to.distance < 1.5 || to.distance > (large ? 14 : 7) || on.distance < to.distance * 1.6 - 1 || on.distance < 3.5) continue;
          consider(20 - to.distance - on.distance / 100, scene, { steps: [...to.steps, ...on.steps] });
        }
      }
    }
    if (!best || (best.score < 0 && this.cars.length && this.time < this.nextCall + GOOD_CALL * (large ? 3 : 1))) return;
    const { v, scene, way } = best;
    Object.assign(v, { lights: true, attending: false, steps: [...way.steps], movedAt: this.time });
    this.#chooseTurn(v);
    this.call = { vehicle: v, scene, since: this.time };
  }

  /** Decides how an emergency vehicle drives to its call: { gap, cap, aim }. */
  #hurry(v) {
    const { scene } = this.call;
    const left = v.edge.length - v.s;
    const toScene = v.edge === scene.edge && !v.steps.length ? scene.s - v.s : Infinity;
    const cap = v.edge.kind === 'road' && left > 0.3 ? HURRY : CRUISE;
    if (v.attending) return { gap: 0, cap, aim: this.#beside(v, ASIDE) ? v.aim : ASIDE };
    const inLane = this.#gapAhead(v, 1.6, 0).gap;
    const passing = this.#gapAhead(v, 3.2, KEEP.right, PASSING_SPACE).gap;   // oncoming traffic closes in quickly
    let aim = v.aim;
    if (aim !== KEEP.right) aim = 0;
    if (v.edge.kind !== 'road' || v.edge.oneWay || left < 0.7) aim = 0;
    else if (aim === 0 && inLane < 1.3 && passing > Math.min(3, Math.max(0, inLane) + 2.2)) aim = KEEP.right;
    else if (aim !== 0 && inLane > 1.3 && !this.#beside(v, 0)) aim = 0;
    if (aim === 0 && v.side < -0.02 && this.#beside(v, 0)) aim = KEEP.right;
    // hang back far enough to have room to pull out
    let gap = aim === 0 ? inLane - 0.35 : Math.min(passing, this.#gapAhead(v, 1.6, v.side, PASSING_SPACE).gap);
    if (toScene < 0.6 && aim === 0 && !this.#beside(v, ASIDE)) aim = ASIDE;
    if (aim === KEEP.right) {
      if (toScene < 0.3) this.call.missed = true;
    } else if (toScene < Infinity && !this.call.missed) gap = Math.min(gap, Math.max(0, toScene) + 0.1);
    return { gap, cap, aim };
  }

  /** Notes when a car lets an emergency vehicle past, or holds it up. */
  #watchChase(car) {
    const v = this.call?.vehicle;
    if (!v || v.attending || !car.edge || this.cars.includes(v)) {
      car.chaser = null;
      car.chased = 0;
      return;
    }
    const { gap, who } = this.#gapAhead(v, WARNING, 0);
    if (who === car) car.chaser = v;
    if (who !== car || car.sensors.pulledOver) car.chased = 0;
    else if (gap < 1.2 && car.sensors.room && car.speed > 0.45) car.chased += THINK_EVERY * TICK;
    if (car.chased >= PATIENCE) {
      car.lap.heldUp++;
      car.chased = -Infinity;            // once for each time it is caught up
    }
    if (car.chaser !== v) return;
    const [x, z] = [v.x - car.x, v.z - car.z];
    const away = Math.hypot(x, z);
    if (away > WARNING + 1) car.chaser = null;
    else if (away < 0.8 && Math.cos(v.heading - car.heading) > 0.5 && x * Math.sin(car.heading) + z * Math.cos(car.heading) > 0.25) {
      car.trip.letPast++;
      car.chaser = null;
    }
  }

  #signal(v) {
    const chosen = v.command?.signal ?? 'auto';   // a program may set its own, right or wrong
    if (chosen !== 'auto') return chosen === 'off' ? null : this.#swap(chosen);
    if (!v.edge) return null;
    for (const { edge, start } of route(v, 1)) {
      if (edge.name === 'left' || edge.name === 'right') return edge.name;
      if (edge.name === 'roundabout exit' && start < 0.7) return 'left';
      if (edge.arm !== undefined) return signalFor(edge, v.going.exit);
    }
    return null;
  }

  /** The place this far along a vehicle's route; it may be a little behind. */
  along(v, distance) {
    return along(v, distance);
  }

  /** One decision: what the program always does, then anything that has just happened, then its rules. */
  #decide(car) {
    const { start, tick, rules = [], events = [], functions, auto } = car.program;
    if (car.checked !== car.program) {    // gear blocks anywhere in a program mean manual gears
      car.checked = car.program;
      car.manual = choosesGears(car.program);
    }
    car.sensors.metric = car.program.metric === true;
    car.sensors.language = car.program.language;
    car.sensors.arrows = car.arrows?.read() ?? null;      // only the page gives a car arrows, in the child's own world
    if (car.arrows && car.program.arrows) car.trip.byHand = true;   // until it starts again, so that no challenge counts
    let first = null;
    // a car that follows its lane by itself has nothing to repeat, so changes to how it starts apply at once
    const { timers } = car.events;
    const starting = auto ? written(start, functions) : null;
    if (!car.base || (auto && starting !== car.starting)) {
      car.base = auto ? { ...USUAL } : { ...car.command };
      if (auto || !car.started) first = run(start, car.sensors, car.base, car.memory, { timers, functions });
      Object.assign(car, { started: true, starting });
    }
    if (auto) steerItself(car.base, car.sensors);
    const usually = run(tick, car.sensors, car.base, car.memory, { timers, functions });
    const count = { steps: 0 };
    const news = runEvents(events, car.sensors, car.base, car.events, car.memory, count, functions);
    const r = runRules(rules, car.sensors, car.base, car.active, car.command.place, car.memory, { extra: lasting(car.events, car.program.language), count, timers, functions });
    car.command = r.command;
    shiftGear(car, car.command.gear);     // asked for once, not a setting
    car.command.gear = car.base.gear = null;
    const did = [...usually.actions, ...r.actions];
    return { first, news, r: {
      ran: [...usually.ran, ...r.ran], reasons: [...usually.reasons, ...r.reasons], said: r.said ?? usually.said,
      actions: did.length ? did : usual(car.command, car.program),
    } };
  }

  #think(car) {
    if (car.error) return;
    try {
      const { first, news, r } = this.#decide(car);
      const said = news.said ?? r.said ?? first?.said;
      if (said) {
        car.said = said;
        car.saidUntil = this.time + 1;
      } else if (this.time > car.saidUntil) {
        car.said = null;
      }
      car.ran = [...(first?.ran ?? []), ...r.ran, ...car.events.glow.flatMap((g) => g.ids)];
      const path = `${r.ran.length ? r.ran.join() : r.actions.join()} ${car.program.metric === true}`;   // new units need explaining too
      if (news.because.length) car.log.push({ time: this.time - car.since, because: news.because, did: news.did, said: news.said });
      if (path !== car.path) {           // a different choice from last time: explain it
        car.path = path;
        car.log.push({ time: this.time - car.since, because: r.reasons, did: r.actions, said: r.said });
      }
      while (car.log.length > LOG_LENGTH) car.log.shift();
    } catch (e) {
      car.error = e.message;
      car.command = { mph: 0, steer: 0, brake: true, throttle: null, force: 1, turn: 'straight', exit: 2, lights: false, side: 0 };
      car.ran = [];
      car.base = null;
    }
    car.side = car.command.side;
    car.lights = car.command.lights && Boolean(VEHICLES[car.model].beacons);
  }

  /** How steep the road is under a car: 0.1 climbs 1 for every 10 along, and downhill is less than 0. */
  #slope({ x, z, heading, model, up }) {
    if (this.map.level) return 0;
    const { axles: [front, rear] } = VEHICLES[model];
    const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
    const under = (d) => {
      const [px, pz] = [x + fx * d, z + fz * d];
      return this.map.surfaceAt(px, pz, this.map.levelAt(px, pz, heading, up));
    };
    return (under(front) - under(-rear)) / (front + rear);
  }

  #drive(car) {
    const { command } = car;
    const { top, accelerate, brake, grip, circle, axles: [front, rear] } = VEHICLES[car.model];
    const wheelbase = front + rear;
    const dt = TICK;
    car.wait = Math.max(car.wait - dt, 0);
    const target = car.wait > 0 ? 0 : Math.min(command.mph, top) / MPH;
    const box = GEARBOXES[car.model];
    const share = (car.speed * MPH) / top;
    car.changing = Math.max(car.changing - dt, 0);
    if (!car.manual) car.gear = nextGear(box, car.gear, share);
    const force = !car.manual ? accelerate : car.changing > 0 ? 0 : accelerate * pull(box, car.gear, share);
    const most = car.manual ? (limitOf(box, car.gear) * top) / MPH : Infinity;
    const uphill = HILL * this.#slope(car);
    const push = force * (1 - (0.44 * car.speed * MPH) / top);
    if (command.throttle !== null && car.wait === 0) {
      // the accelerator pushes against air and road, which balance it at the top speed
      const part = (car.speed * MPH) / top;
      const drag = 0.56 * part + (command.throttle ? 0 : 0.1);
      car.speed = Math.max(0, car.speed - uphill * dt);
      car.speed = Math.max(0, car.speed + (car.manual
        ? force * command.throttle * (1 - 0.44 * part) - accelerate * drag
        : accelerate * (command.throttle * (1 - 0.44 * part) - 0.56 * part - (command.throttle ? 0 : 0.1))) * dt);
    } else if (car.speed < target || (car.speed === target && uphill > push)) {
      car.speed = Math.max(0, Math.min(target, car.speed + (push - uphill) * dt));
    } else {
      car.speed = towards(car.speed, target, Math.max(0.2, (command.brake ? brake * command.force : EASE_OFF) + uphill) * dt);
    }
    if (car.speed > most) car.speed = towards(car.speed, most, ENGINE_BRAKE * dt);
    if (!car.road && car.speed > OFF_ROAD_SPEED) car.speed = towards(car.speed, OFF_ROAD_SPEED, 2.4 * dt);

    car.trip.fastest = Math.max(car.trip.fastest, car.speed * MPH);

    let lock = Math.atan(wheelbase / circle);
    if (car.speed > 0.1) lock = Math.min(lock, Math.atan((grip * wheelbase) / (car.speed * car.speed)));
    const steer = this.mirrored ? -command.steer : command.steer;
    car.steer = towards(car.steer, (steer / 100) * lock, (Math.max(lock, Math.abs(car.steer)) / STEER_TIME) * dt);

    // turn about the rear axle
    const from = { x: car.x, z: car.z, heading: car.heading };
    const rx = car.x + Math.sin(car.heading) * (car.speed * dt - rear);
    const rz = car.z + Math.cos(car.heading) * (car.speed * dt - rear);
    car.heading -= (car.speed / wheelbase) * Math.tan(car.steer) * dt;
    car.x = rx + Math.sin(car.heading) * rear;
    car.z = rz + Math.cos(car.heading) * rear;
    car.roll += car.speed * dt;

    const solid = this.#pushFromSolids(car);
    const vehicle = this.#stopAtVehicles(car, from);
    if (solid || vehicle) {
      if (!car.touching) car.lap.bumps++;
      car.touching = true;
    } else if (car.wait === 0 && car.speed > 0.05) {
      car.touching = false;
    }
    car.up = this.map.levelAt(car.x, car.z, car.heading, car.up);
    car.road = this.map.onRoad(car.x, car.z);
    if (!car.road) car.lap.offRoad += dt;
    this.#countLap(car);
  }

  /** Notes a bump for others to hear: which one it is, and how fast it was. Pushing on at the same place is not another. */
  #crash(v, speed) {
    if (speed < KNOCK || (v.crash && Math.hypot(v.x - v.crash.x, v.z - v.crash.z) < CAR_LENGTH / 2)) return;
    v.crash = { id: ++this.lastCrash, speed, x: v.x, z: v.z };
  }

  /** How fast two vehicles come together, or slide past each other. */
  #impact(a, b) {
    return Math.hypot(a.speed * Math.sin(a.heading) - b.speed * Math.sin(b.heading), a.speed * Math.cos(a.heading) - b.speed * Math.cos(b.heading));
  }

  #pushFromSolids(car) {
    let px = 0;
    let pz = 0;
    let train = false;
    for (const [along, radius] of body(VEHICLES[car.model])) {
      const p = this.map.pushOut(car.x + Math.sin(car.heading) * along, car.z + Math.cos(car.heading) * along, radius, car.up);
      px += p[0];
      pz += p[1];
      for (const t of this.trains) {
        const q = Math.hypot(t.x - car.x, t.z - car.z) < 0.8 && pushFromTrain(t, car.x + Math.sin(car.heading) * along, car.z + Math.cos(car.heading) * along, radius);
        if (!q) continue;
        px += q[0];
        pz += q[1];
        train = true;
      }
    }
    const d = Math.hypot(px, pz);
    if (d < 1e-5) return false;
    const k = Math.min(d, 0.05) / d;
    car.x += px * k;
    car.z += pz * k;
    // lose the part of the speed that drives into the obstacle
    const into = -(px * Math.sin(car.heading) + pz * Math.cos(car.heading)) / d;
    if (!car.touching) this.#crash(car, train ? PACE : car.speed * into);
    if (into > 0) car.speed *= 1 - into;
    return true;
  }

  /** On contact both vehicles stop. Moving apart is always allowed. */
  #stopAtVehicles(car, from) {
    for (const v of this.vehicles) {
      if (v === car || Math.hypot(v.x - car.x, v.z - car.z) > 0.6 || this.#levelsApart(car, v)) continue;
      const after = overlap(car, v);
      if (after > TOUCH && after > overlap({ ...from, model: car.model }, v)) {
        if (!car.touching) this.#crash(car, this.#impact(car, v));
        Object.assign(car, from, { speed: 0, wait: PAUSE });
        v.speed = 0;
        v.wait = Math.max(v.wait, PAUSE / 2);   // the other car moves away first
        return true;
      }
    }
    return false;
  }

  /**
   * Laps of a race track are timed from the line to the line, to a part of a tick. The line goes across the pits as well,
   * so the first lap counts from a standing start. A lap that has not begun at the line, or misses out some of the track,
   * is not kept. `lap.timed` is whether this one began at the line.
   */
  #timeLap(car) {
    const { line: [lx, lz], wide } = this.map.circuit;
    const lane = this.map.lanes[START_LANE];
    const { s: at, dir: [dx, dz] } = lane.nearest(lx, lz);
    const [fx, fz] = [Math.sin(car.heading), Math.cos(car.heading)];
    const n = lane.nearest(car.x, car.z, ON_TRACK);
    if (n.d < ON_TRACK && n.dir[0] * fx + n.dir[1] * fz > 0) {
      const s = lane.wrap(n.s - at);
      const moved = s - car.lapS;
      if (car.lapLane !== null && moved > -0.3 && moved < 0.3) car.lap.distance += moved;
      Object.assign(car, { lapLane: START_LANE, lapS: s });
    } else car.lapLane = null;
    const past = ({ x, z }) => (x - lx) * dx + (z - lz) * dz;
    const [before, after] = [past(car.before), past(car)];
    const left = (car.x - lx) * dz - (car.z - lz) * dx;
    if (before >= 0 || after < 0 || left < -0.5 || left > wide) return;
    const now = this.time + TICK * (before / (before - after));
    const { distance, start, timed, ...wrong } = car.lap;
    if (timed && distance > lane.length * WHOLE_LAP) car.laps.push({ seconds: now - start, ...wrong });
    car.lap = { distance: 0, start: now, timed: true, bumps: 0, offRoad: 0, pushedIn: 0, heldUp: 0, speeding: 0, jumped: 0 };
  }

  #countLap(car) {
    if (this.map.circuit) {
      this.#timeLap(car);
      return;
    }
    // only the outer loop counts towards a lap
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    let index = null;
    let near = { d: 0.2 };
    this.map.lanes.forEach((l, i) => {
      const n = l.nearest(car.x, car.z);
      if (n.d < near.d && n.dir[0] * fx + n.dir[1] * fz > 0.5) {
        near = n;
        index = i;
      }
    });
    if (index === null) {
      car.lapLane = null;
      return;
    }
    const lane = this.map.lanes[index];
    const { s } = near;
    if (car.lapLane === index) {
      let moved = lane.wrap(s - car.lapS);
      if (moved > lane.length / 2) moved -= lane.length;
      if (Math.abs(moved) < 0.3) car.lap.distance += moved;
    }
    car.lapLane = index;
    car.lapS = s;
    if (car.lap.distance >= lane.length) {
      car.laps.push({ seconds: this.time - car.lap.start, bumps: car.lap.bumps, offRoad: car.lap.offRoad, pushedIn: car.lap.pushedIn, heldUp: car.lap.heldUp, speeding: car.lap.speeding, jumped: car.lap.jumped });
      car.lap = { distance: 0, start: this.time, bumps: 0, offRoad: 0, pushedIn: 0, heldUp: 0, speeding: 0, jumped: 0 };
    }
  }

  // ---- other traffic ----

  #startTraffic(c, s) {
    const lane = this.map.lanes[c.lane];
    c.loopS = lane.wrap(s);
    const [x, z] = lane.at(c.loopS);
    c.edge = null;
    c.previous = null;
    c.up = undefined;
    Object.assign(c, this.map.findEdge(x, z, ...lane.nearest(x, z).dir));
    c.going = { turn: 'straight', exit: 2, from: null };
    this.#chooseTurn(c);
    this.#placeTraffic(c);
  }

  /** Picks the turn or exit for the junction ahead. */
  #chooseTurn(c) {
    if (c.steps) {
      Object.assign(c.going, c.steps.shift() ?? {});
      return;
    }
    if (!c.plan) {
      Object.assign(c.going, { turn: 'straight', exit: 2 });
      return;
    }
    const { turns, exits } = c.plan;
    c.going.turn = turns[c.turned % turns.length];
    c.going.exit = exits[c.exited % exits.length];
    const roads = c.edge.roundabout?.ring.arms.length;
    if (c.going.exit === roads) c.going.exit = 1;    // traffic never goes back the way it came
  }

  #placeTraffic(c) {
    // follow the lane with both axles, so cars turn naturally through bends
    const front = this.along(c, 0.08);
    const back = this.along(c, -0.08);
    c.x = (front[0] + back[0]) / 2;
    c.z = (front[1] + back[1]) / 2;
    c.heading = Math.atan2(front[0] - back[0], front[1] - back[1]);
    if (c.side) {
      c.x += Math.cos(c.heading) * c.side;
      c.z -= Math.sin(c.heading) * c.side;
    }
    c.heading += c.lean;
    c.up = this.map.levelAt(c.x, c.z, c.heading, c.up);
  }

  #driveTraffic(c) {
    c.wait = Math.max(c.wait - TICK, 0);
    if (this.ticks % THINK_EVERY === 0) {
      c.cap = CRUISE;
      c.gap = Math.min(this.#gapAhead(c, 1).gap, this.#barrier(c, 1));
      const { steps } = c;
      if (steps) {
        const barrier = this.#barrier(c, 1.6);
        Object.assign(c, this.#hurry(c));
        c.gap = Math.min(c.gap, barrier);
      }
      const line = this.#nextLine(c, 1);
      const rivals = line ? this.#rivals(c, line.turn) : [];
      // too close to stop for flashing lights: carry on and clear the junction
      const others = rivals.filter((o) => !o.lights || line.distance > 0.2 || c.speed < 0.4);
      c.noRoom = this.#noRoom(c, line);
      if (others.length || c.noRoom) c.gap = Math.min(c.gap, line.distance);
      if (line?.road.light && !c.lights) {
        const { state } = lightAt(line.road.light, this.time);
        if (isRed(state) || (state === 'amber' && line.distance > TOO_LATE)) c.gap = Math.min(c.gap, line.distance);
      }
      c.holding = others.some((o) => o.lights);
      if (!steps) {
        const aside = c.aim > 0;
        const out = c.side < -0.01;        // its call has ended while it was passing someone
        const makeWay = this.emergencyNear && !out && this.#mustMakeWay(c) && (aside || this.map.roomToStop(c.edge, c.s, 1.4));
        c.aim = makeWay ? ASIDE : 0;
        if (makeWay) c.cap = c.side < ASIDE - 0.012 ? 0.4 : 0;
        else if (out && this.#beside(c, 0)) c.aim = KEEP.right;
        else if (aside && this.#beside(c, 0)) Object.assign(c, { aim: ASIDE, cap: 0 });
      }
      c.signal = this.#signal(c);
    }
    // stop about a tenth of a tile short; ease off from well before
    const want = c.cap * Math.min(1, Math.max(0, (c.gap - 0.1) / 0.6));
    c.speed = c.wait > 0 ? 0 : towards(c.speed, want, (want > c.speed ? 0.5 : 2) * TICK);
    if (c.speed === 0 && Math.abs(c.aim - c.side) < 0.001 && Math.abs(c.lean) < 0.01) return;
    const { x, z, heading, s, model, edge, previous, side, lean } = c;
    const from = { x, z, heading, s, model, edge, previous, side, lean };
    const going = { ...c.going };
    c.s += c.speed * TICK;
    if (c.aim || c.side || c.lean) {      // steer across, and shuffle over if there is no room to move forwards
      const wish = Math.max(-0.35, Math.min(0.35, (c.aim - c.side) * 5));
      const pace = Math.max(c.speed, SHUFFLE);
      c.lean = towards(c.lean, wish, pace * 4 * TICK);
      c.side += pace * Math.tan(c.lean) * TICK;
      if (!c.aim && Math.abs(c.side) < 0.0005 && Math.abs(c.lean) < 0.01) Object.assign(c, { side: 0, lean: 0 });
    }
    if (c.s >= c.edge.length) {
      c.s -= c.edge.length;
      this.#moveOn(c);
    }
    this.#placeTraffic(c);
    for (const car of this.cars) {
      if (this.#levelsApart(c, car)) continue;
      const after = overlap(c, car);
      if (after > TOUCH && after > overlap(from, car)) {
        this.#crash(c, this.#impact(c, car));
        Object.assign(c, from, { going, speed: 0, wait: PAUSE });
        return;
      }
    }
    // the choice is used up once the car is back on a road
    if (c.edge !== edge && c.edge.kind === 'road') {
      if (edge.name === 'roundabout exit') c.exited++;
      else if (!edge.against) c.turned++;
      this.#chooseTurn(c);
      c.going.from = null;
    }
    c.roll += c.speed * TICK;
  }
}
