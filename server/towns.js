// Shared towns. This computer runs each world; browsers send only programs, which
// are plain data, and get back where everything is. It needs no other packages.
//
//   POST api/join  { title, map?, side?, watch? }  a new world with that name. The map is one of ours, or a tidy code
//                  { code, watch? }              or the one with that number
//                                                  the maker gets a host key, and sends { host } to come back as host
//                                                  { id, secret } takes up a place again after closing the page
//   POST api/live  { code, id, secret }           a line of JSON for each picture, until closed
//   POST api/do    { code, id, secret, program?, model?, drive? }
//   POST api/host  { code, id, secret, driver, action }   stop, restart or remove someone's car; only for the host
//                  { code, id, secret, action }           lock or unlock the world
//
// A world has a name and a 4 digit number. Drivers do not type a name, and speech is sent only to the child whose car it is.

import { randomInt, randomUUID } from 'node:crypto';
import { Sim, TICK } from '../src/sim/sim.js';
import { isCode, isMap } from '../src/sim/maps.js';
import { isRoadSide } from '../src/sim/sides.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { p, speaker } from '../src/sim/words.js';
import '../src/lang/all.js';

const MOST_WATCHING = 6;               // people in one town without a car
const MOST_TOWNS = 30;
const SEND_EVERY = 6;                   // ticks between pictures: 10 a second
const STILL_FOR = 30;                   // seconds before a car that is not moving is taken off the road
const EMPTY_FOR = 8 * 60 * 60_000;       // how long an empty world stays, so it can be made before a lesson
const LONGEST_TITLE = 30;
const KEEP_FOR = 60_000;                // how long a place is kept for someone whose connection drops
const MOST_BYTES = 64 * 1024;           // for one request
const MOODS = ['Brave', 'Bright', 'Calm', 'Clever', 'Happy', 'Jolly', 'Kind', 'Lucky', 'Quick', 'Sunny'];
const ANIMALS = ['Badger', 'Fox', 'Otter', 'Owl', 'Panda', 'Rabbit', 'Robin', 'Seal', 'Tiger', 'Zebra'];

class Refused extends Error {
  /** The browser translates the message, so it is sent with its gaps still to fill. */
  constructor(status, text, gaps = {}) {
    super(speaker('en')(text, gaps));
    Object.assign(this, { status, text, gaps });
  }
}

const pick = (list) => list[randomInt(list.length)];
const round = (v) => Math.round(v * 1000) / 1000;

class Town {
  constructor(code, title, map, side) {
    Object.assign(this, { code, title, hostKey: randomUUID() });
    this.locked = false;                 // nobody new can join, except the host
    this.sim = new Sim({ map, side });
    this.members = new Map();
    this.nextId = 1;
    this.behind = 0;
    this.emptySince = Date.now();
    this.sim.traffic.forEach((v, i) => { v.id = `t${i}`; });
  }

  get drivers() {
    return [...this.members.values()].filter((m) => m.car);
  }

  /** Someone new, with a car unless they only want to watch. */
  add(watch = false, key = null) {
    const host = key === this.hostKey;
    if (this.locked && !host) throw new Refused(403, p('This world is locked. Ask the host to unlock it.'));
    const drivers = this.drivers.length;
    if (watch) {
      if (!host && this.members.size - drivers >= MOST_WATCHING) throw new Refused(409, p('Enough people are watching this world already.'));
      return this.#admit({ id: `w${this.nextId++}`, name: null, car: null, host });
    }
    const { most } = this.sim.map;
    if (drivers >= most) throw new Refused(409, p('This world is full. It has room for {n} cars.'), { n: most });
    const names = new Set([...this.members.values()].map((m) => m.name));
    let name;
    do name = `${pick(MOODS)} ${pick(ANIMALS)}`; while (names.has(name));
    const id = `c${this.nextId++}`;
    const car = { id, name, program: {}, model: 'sedan-cockpit' };
    return this.#admit({ id, name, car, host });
  }

  #admit(who) {
    const member = { ...who, secret: randomUUID(), stream: null, lostAt: Date.now(), driving: false, wants: false, note: null };
    this.members.set(member.id, member);
    return member;
  }

  /** The place someone had until a moment ago, if it is still kept and not in use. */
  returning({ id, secret, watch }) {
    const m = this.members.get(id);
    return m && m.secret === secret && !m.stream && Boolean(m.car) !== (watch === true) ? m : null;
  }

  member({ id, secret }) {
    const m = this.members.get(id);
    if (!m || m.secret !== secret) throw new Refused(404, p('You are no longer in this world.'));
    return m;
  }

  /** Takes a car off the road, with the reason if the child did not choose it. */
  stop(m, note = null) {
    this.sim.leave(m.car);
    Object.assign(m, { driving: false, wants: false, note });
  }

  act(m, { program, model, drive }) {
    if (!m.car) throw new Refused(400, p('You are only watching this world.'));
    if (program !== undefined) {
      const list = (v) => v === undefined || Array.isArray(v);
      if (!program || typeof program !== 'object' || !list(program.start) || !list(program.tick) || !list(program.rules) || !list(program.events)) throw new Refused(400, p('That is not a program.'));
      m.car.program = { start: program.start ?? [], tick: program.tick ?? [], rules: program.rules ?? [], events: program.events ?? [], auto: program.auto === true, metric: program.metric === true, language: typeof program.language === 'string' ? program.language : 'en' };
      m.car.error = null;
    }
    if (model !== undefined && model !== m.car.model) {
      if (!Object.hasOwn(VEHICLES, model)) throw new Refused(400, p('There is no such vehicle.'));
      this.stop(m);                      // a vehicle never changes size on the road
      m.car.model = model;
    }
    if (drive === false) this.stop(m);
    if (drive === true) {
      this.stop(m);
      m.wants = true;                    // it sets off as soon as there is space
    }
  }

  /** What the host can do to someone's car. */
  manage(host, { driver, action }) {
    if (!host.host) throw new Refused(403, p('Only the host can do that.'));
    if (action === 'lock' || action === 'unlock') {
      this.locked = action === 'lock';
      return;
    }
    const m = this.members.get(driver);
    if (!m?.car) throw new Refused(404, p('That car is no longer here.'));
    if (action === 'stop') {
      this.stop(m, 'host');
    } else if (action === 'restart') {
      if (!m.stream) throw new Refused(409, p('That driver is not connected just now.'));
      this.act(m, { drive: true });
    } else if (action === 'remove') {
      this.stop(m);
      this.members.delete(m.id);
      m.stream?.end('{"removed":true}\n');
    } else {
      throw new Refused(400, p('There is no such action.'));
    }
  }

  /** Every driver, on the road or not, for the host's list. */
  #list() {
    return this.drivers.map((m) => ({
      id: m.id, name: m.name, state: !m.stream ? 'away' : m.driving ? 'driving' : m.wants ? 'waiting' : 'stopped',
    }));
  }

  /** Runs the world for some seconds, and sends a picture when one is due. */
  advance(seconds) {
    this.behind = Math.min(this.behind + seconds, 0.25);
    while (this.behind >= TICK) {
      this.behind -= TICK;
      for (const m of this.members.values()) {
        if (m.wants && this.sim.enter(m.car)) Object.assign(m, { wants: false, driving: true, note: null });
        else if (m.driving && this.sim.time - m.car.movedAt > STILL_FOR) this.stop(m, 'still');
      }
      this.sim.tick();
      if (this.sim.ticks % SEND_EVERY === 0) this.send();
    }
  }

  send() {
    const { sim } = this;
    const all = {
      time: round(sim.time),
      locked: this.locked,
      here: this.drivers.filter((m) => m.stream).length,
      vehicles: sim.vehicles.map((v) => ({
        id: v.id, name: v.name, model: v.model, x: round(v.x), z: round(v.z), heading: round(v.heading), speed: round(v.speed),
        steer: round(v.steer), roll: round(v.roll), road: v.road, signal: v.signal, slowing: v.slowing, lights: v.lights, gear: v.gear, manual: v.manual,
      })),
    };
    const shared = JSON.stringify(all).slice(0, -1);
    const drivers = `,"drivers":${JSON.stringify(this.#list())}`;
    for (const m of this.members.values()) {
      if (!m.stream || m.stream.writableNeedDrain) continue;   // a slow connection misses some pictures
      m.stream.write(`${shared}${m.host ? drivers : ''},"me":${JSON.stringify(this.#own(m))}}\n`);
    }
  }

  /** What only the car's own programmer is sent. */
  #own({ driving, wants, note, car }) {
    if (!driving) return { driving, wants, note };
    const { edges } = this.sim.map;
    const place = (edge) => (edge ? edges.indexOf(edge) : -1);
    const { ahead, lane, mph, junction, clear, roundabout, others, near, bend, slope, closing, flashing, room, wayTo, limit, signs, light } = car.sensors;
    return {
      driving, wants, note,
      edge: place(car.edge), previous: place(car.previous), s: round(car.s), going: car.going,
      radar: car.radar, laneView: car.laneView, error: car.error, said: car.said, ran: car.ran,
      sensors: { ahead, lane, mph, junction, clear, roundabout, others, near, bend, slope: round(slope), closing, flashing, room, limit, signs, light },
      place: car.command.place, away: (car.command.place && wayTo(car.command.place)?.lengths) ?? null,
      memory: [...car.memory], log: car.log.slice(-6),
      since: car.since, trip: car.trip, lap: car.lap, laps: car.laps, lapLane: car.lapLane, lastStop: car.lastStop,
    };
  }

  /** Forgets anyone who has been away too long. Returns true once nobody has been here for a long time. */
  tidy(now = Date.now()) {
    for (const m of [...this.members.values()]) {
      if (m.stream || now - m.lostAt < KEEP_FOR) continue;
      this.stop(m);
      this.members.delete(m.id);
    }
    if (this.members.size) this.emptySince = now;
    return now - this.emptySince > EMPTY_FOR;
  }
}

/** Reads a small JSON request. */
async function read(request) {
  // other web sites cannot send this type without permission, so they cannot act for a child
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Refused(415, p('Send JSON.'));
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MOST_BYTES) throw new Refused(413, p('That program is too big to share.'));
    parts.push(part);
  }
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (body && typeof body === 'object') return body;
  } catch { /* handled below */ }
  throw new Refused(400, p('That request could not be read.'));
}

export class Towns {
  constructor() {
    this.towns = new Map();
    this.timer = null;
  }

  open(wanted, map = 'town', side = 'left') {
    if (!isRoadSide(side)) throw new Refused(400, p('Choose the left or the right side of the road.'));
    if (!isMap(map) && !isCode(map)) throw new Refused(400, p('There is no such map.'));
    const title = typeof wanted === 'string' ? wanted.replace(/[\p{C}\s]+/gu, ' ').trim() : '';
    if (!title) throw new Refused(400, p('Please give the world a name.'));
    if ([...title].length > LONGEST_TITLE) throw new Refused(400, p('Please use {n} characters or fewer for the name.'), { n: LONGEST_TITLE });
    if (this.towns.size >= MOST_TOWNS) {   // make room by forgetting the one that has been empty longest
      const [oldest] = [...this.towns.values()].filter((t) => !t.members.size).sort((a, b) => a.emptySince - b.emptySince);
      if (!oldest) throw new Refused(409, p('There are too many worlds open.'));
      this.towns.delete(oldest.code);
    }
    let code;
    do code = String(randomInt(1000, 10000)); while (this.towns.has(code));
    const town = new Town(code, title, map, side);
    this.towns.set(code, town);
    this.#run();
    return town;
  }

  find(code) {
    const town = this.towns.get(String(code).trim());
    if (!town) throw new Refused(404, p('There is no world with that number.'));
    return town;
  }

  #run() {
    if (this.timer) return;
    let last = performance.now();
    let tidied = last;
    this.timer = setInterval(() => {
      const now = performance.now();
      for (const town of this.towns.values()) {
        if ([...town.members.values()].some((m) => m.stream)) town.advance((now - last) / 1000);
      }
      last = now;
      if (now - tidied < 5000) return;
      tidied = now;
      for (const town of [...this.towns.values()]) if (town.tidy()) this.towns.delete(town.code);
      if (!this.towns.size) this.close();
    }, 25);
    this.timer.unref?.();
  }

  close() {
    clearInterval(this.timer);
    this.timer = null;
    for (const town of this.towns.values()) for (const m of town.members.values()) m.stream?.end();
    this.towns.clear();
  }

  /** Answers a web request if it is for a town. Works as middleware: anything else goes to `next`. */
  handle = async (request, response, next) => {
    const name = /^\/api\/(join|live|do|host)$/.exec(request.url.split('?')[0])?.[1];
    if (!name) return next();
    const reply = (status, body) => {
      if (response.headersSent || response.destroyed) return;
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(body));
    };
    try {
      if (request.method !== 'POST') throw new Refused(405, p('Use POST.'));
      const body = await read(request);
      if (name === 'join') {
        const town = body.code === undefined ? this.open(body.title, body.map, body.side) : this.find(body.code);
        const made = body.code === undefined;
        const { id, name: called, secret, host } = town.returning(body) ?? town.add(body.watch === true, made ? town.hostKey : body.host);
        return reply(200, { code: town.code, title: town.title, map: town.sim.map.id, side: town.sim.side, most: town.sim.map.most, host, hostKey: made ? town.hostKey : undefined, id, name: called, secret });
      }
      const town = this.find(body.code);
      const member = town.member(body);
      if (name === 'do') {
        town.act(member, body);
        return reply(200, {});
      }
      if (name === 'host') {
        town.manage(member, body);
        return reply(200, {});
      }
      member.stream?.end();
      member.stream = response;
      response.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
      response.flushHeaders();
      response.on('close', () => {
        if (member.stream !== response) return;
        Object.assign(member, { stream: null, lostAt: Date.now() });
        town.stop(member);
      });
    } catch (e) {
      if (!(e instanceof Refused)) console.error(e);
      const known = e instanceof Refused;
      reply(e.status ?? 500, { error: known ? e.message : 'Something went wrong in the world.', text: known ? e.text : p('Something went wrong in the world.'), gaps: e.gaps });
    }
    return undefined;
  };
}
