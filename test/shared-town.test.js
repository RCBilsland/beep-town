// Shared towns: a real server and several clients.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Towns } from '../server/towns.js';
import { isCode, mapFor } from '../src/sim/maps.js';
import { Notice } from '../src/notice.js';
import { SharedTown } from '../src/shared.js';
import { VERSION } from '../src/sim/generate.js';
import { writeCode } from '../src/sim/mapcode.js';
import { Sim } from '../src/sim/sim.js';
import { CHALLENGES, challengesOn, progress } from '../src/challenges.js';
import { compileBlocks, compileExample } from './advanced-checks.js';
import { gap, follow, town as inTown, turn, exit, visit, head, drive, bumps, pushedIn } from './helpers.js';

const MOST_CARS = mapFor('town').most;

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (check, what, seconds = 8) => {
  for (let i = 0; i < seconds * 20; i++) {
    if (check()) return;
    await wait(50);
  }
  assert.fail(`never happened: ${what}`);
};

/** A server, and the page's own client pointed at it. */
async function open(t) {
  const towns = new Towns();
  const server = createServer((q, r) => towns.handle(q, r, () => { r.writeHead(404); r.end(); })).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const real = globalThis.fetch;
  globalThis.fetch = (path, options) => real(new URL(path, `${base}/`), options);
  const clients = [];
  t.after(() => {
    clients.forEach((c) => c.close());
    towns.close();
    server.closeAllConnections();
    server.close();
    globalThis.fetch = real;
  });
  const join = async (code, watch = false, host = undefined, map = undefined, side = undefined, traffic = undefined) => {
    const said = [];
    const note = (name) => (v) => said.push([name, v]);
    const like = new Sim().addCar({ name: 'me' });
    const client = await SharedTown.join({ ...(code ? { code } : { title: 'Class 5', map, side, traffic }), watch, host }, like, { prepare: async () => {}, problem: note('problem'), started: note('started'), waiting: note('waiting'), stopped: note('stopped'), removed: note('removed'), lost: note('lost') });
    clients.push(client);
    return Object.assign(client, { heard: said });
  };
  const post = (name, body, headers = { 'content-type': 'application/json' }) => real(`${base}/api/${name}`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { towns, join, post };
}

test('two children see each other drive in one town', async (t) => {
  const { towns, join } = await open(t);
  const a = await join();
  const b = await join(` ${a.code} `);
  assert.match(a.code, /^[1-9]\d{3}$/);
  assert.deepEqual([a.code, a.title], [b.code, b.title]);
  assert.notEqual(a.name, b.name);
  a.car.program = gap(follow, 25);
  b.car.program = visit(25, head('school'));
  b.car.model = 'van';
  b.car.paint = 'pink';
  a.drive();
  b.drive();
  const other = (me, them) => [...me.others.values()].find((v) => v.name === them.name);
  await until(() => other(a, b) && other(b, a) && a.here === 2 && a.driving && b.driving, 'each sees the other');
  assert.deepEqual([other(a, b).model, other(a, b).paint], ['van', 'pink']);
  b.car.paint = null;                    // a new colour does not stop the car
  b.program(b.car.program);
  await until(() => other(a, b).paint === null, 'the other car has its own colours again');
  assert.ok(b.driving);
  const { x, z } = other(a, b);
  await until(() => Math.hypot(other(a, b).to.x - x, other(a, b).to.z - z) > 0.5, 'the other car moves');
  // each gets its own readings, and the place it is heading for
  assert.equal(b.car.command.place, 'school');
  assert.ok(b.car.sensors.wayTo('school').lengths > 0 && b.car.log.length > 0);
  assert.ok(b.car.sensors.limit >= 20 && Array.isArray(b.car.sensors.signs.warned), 'the road signs are read in a shared world too');
  assert.equal(b.car.sensors.light, null);
  assert.equal(a.car.command.place, null);
  assert.equal(other(a, b).sensors, undefined);
  for (const v of a.others.values()) assert.ok(!('said' in v || 'program' in v || 'secret' in v), 'speech and programs are private');
  assert.ok(progress(CHALLENGES[0], a.car, a.map).goals.length);

  const { sim } = towns.find(a.code);
  a.stop();
  await until(() => a.car.off && !other(b, a), 'it leaves the road');
  assert.equal(sim.cars.length, 1);
  b.close();
  await until(() => !sim.cars.length && a.here === 1, 'closing the page takes the car away');
});

test('someone can watch without taking a place, and 12 others can drive', async (t) => {
  const { towns, join, post } = await open(t);
  const host = await join(undefined, true);
  await until(() => host.time > 0.5, 'the world runs for someone watching alone');
  assert.equal(host.name, null);
  const drivers = await Promise.all(Array.from({ length: MOST_CARS }, () => join(host.code)));
  assert.equal(new Set(drivers.map((d) => d.name)).size, MOST_CARS);
  assert.equal((await post('join', { code: host.code })).status, 409);
  for (const d of drivers) {
    d.car.program = gap(follow, 25);
    d.drive();
  }
  const named = () => [...host.others.values()].filter((v) => v.name);
  await until(() => named().length === MOST_CARS && host.here === MOST_CARS, 'all 12 cars are seen', 20);
  assert.ok(host.car.off && !host.driving);
  for (const v of named()) assert.ok(!('radar' in v || 'said' in v || 'program' in v), 'readings stay private');
  // watching cannot turn into driving, and there is a limit
  host.drive();
  assert.equal((await post('do', { ...host.key, drive: true })).status, 400);
  for (let i = 1; i < 6; i++) assert.equal((await post('join', { code: host.code, watch: true })).status, 200);
  assert.equal((await post('join', { code: host.code, watch: true })).status, 409);
  assert.equal(towns.find(host.code).sim.cars.length, MOST_CARS);
  host.close();
  await wait(300);
  const { time } = drivers[0];
  await until(() => drivers[0].time > time, 'the world carries on without the host');
});

test('the host can stop, restart and remove a car, and nobody else can', async (t) => {
  const { towns, join, post } = await open(t);
  const host = await join(undefined, true);
  const a = await join(host.code);
  const b = await join(host.code);
  assert.deepEqual([host.host, a.host, a.hostKey], [true, false, undefined]);
  const state = (d) => host.drivers.find((x) => x.id === d.car.id)?.state;
  const heard = (d, name) => d.heard.filter(([k]) => k === name).map(([, v]) => v);
  a.program(gap(follow, 25));
  a.car.model = 'taxi';
  b.car.program = gap(follow, 25);
  b.drive();
  await until(() => state(a) === 'stopped' && state(b) === 'driving', 'the host sees every driver');
  assert.deepEqual(a.drivers, [], 'only the host is sent the list');
  await wait(300);
  // it can start a car that has never driven, with its own program and vehicle
  host.manage('restart', a.car.id);
  await until(() => a.driving && a.car.speed > 0.2 && heard(a, 'started').length === 1, 'started by the host');
  assert.equal([...b.others.values()].find((v) => v.name === a.name).model, 'taxi');
  const { since } = a.car;
  host.manage('restart', a.car.id);
  await until(() => a.driving && a.car.since > since, 'started again');
  host.manage('stop', a.car.id);
  await until(() => a.car.off && state(a) === 'stopped', 'stopped by the host');
  assert.equal(heard(a, 'stopped').at(-1), 'host');
  assert.ok(b.driving, 'the other car carries on');
  a.drive();
  await until(() => a.driving, 'the driver can go again');

  // nobody else can, with or without a guess at the key
  const other = await join(host.code, true, 'guess');
  assert.equal(other.host, false);
  for (const who of [a, other]) assert.equal((await post('host', { ...who.key, driver: b.car.id, action: 'remove' })).status, 403);
  assert.equal((await post('host', { ...host.key, driver: b.car.id, action: 'constructor' })).status, 400);
  assert.equal((await post('host', { ...host.key, driver: other.key.id, action: 'stop' })).status, 404);

  host.manage('remove', b.car.id);
  await until(() => b.closed && heard(b, 'removed').length === 1, 'told that it was removed');
  assert.equal(heard(b, 'lost').length, 0);
  assert.equal((await post('do', { ...b.key, drive: true })).status, 404);
  assert.equal(towns.find(host.code).sim.cars.length, 1);

  // the host can close the page and come back, even when others have filled the places to watch
  host.close();
  for (let i = 0; i < 6; i++) await post('join', { code: host.code, watch: true });
  const back = await join(host.code, true, host.hostKey);
  assert.equal(back.host, true);
  await until(() => back.drivers.length === 1, 'the list is back');
});

test('a locked world lets nobody new in, but keeps those already there', async (t) => {
  const { join, post } = await open(t);
  const host = await join(undefined, true);
  const a = await join(host.code);
  await until(() => a.time > 0, 'first picture');
  assert.equal((await post('host', { ...a.key, action: 'lock' })).status, 403);
  host.manage('lock');
  await until(() => a.locked && host.locked, 'locked');
  const enter = (more = {}) => post('join', { code: host.code, ...more });
  assert.equal((await enter()).status, 403);
  assert.equal((await enter({ watch: true })).status, 403);
  a.drive();
  await until(() => a.driving, 'those already there can drive');

  // someone who reloads the page takes up their place again, but nobody can share a place in use
  const again = { id: a.key.id, secret: a.key.secret };
  assert.equal((await enter(again)).status, 403);
  a.close();
  await until(() => host.drivers[0].state === 'away', 'the page is closed');
  assert.equal((await enter({ ...again, secret: 'guess' })).status, 403);
  assert.equal((await enter({ ...again, watch: true })).status, 403);
  const back = await (await enter(again)).json();
  assert.deepEqual([back.id, back.name, back.hostKey], [a.key.id, a.name, undefined]);

  // someone who was removed cannot return, and the host can
  host.manage('remove', a.car.id);
  await until(() => !host.drivers.length, 'removed');
  assert.equal((await enter(again)).status, 403);
  assert.equal((await enter({ watch: true, host: host.hostKey })).status, 200);
  host.manage('unlock');
  await until(() => !host.locked, 'unlocked');
  assert.equal((await enter()).status, 200);
});

test('a changed program takes effect without starting again', async (t) => {
  const { join } = await open(t);
  const a = await join();
  a.car.program = { tick: [] };
  a.drive();
  await until(() => a.driving, 'driving');
  const { since } = a.car;
  assert.equal(a.car.speed, 0);
  a.program(gap(follow, 25));
  await until(() => a.car.speed > 0.3, 'moving');
  assert.equal(a.car.since, since);
});

test('the message about code opened while driving is still there when the world has started the car again', async (t) => {
  const { join } = await open(t);
  const a = await join();
  const element = {};
  const message = new Notice(element);
  t.after(() => message.show(''));       // stops its clock
  let starts = 0;
  Object.assign(a.events, { started() { starts++; message.started(); }, stopped: () => message.stopped() });
  a.car.program = gap(follow, 25);
  message.show('Press Drive', '', 0);
  a.drive();
  await until(() => starts === 1 && a.driving, 'it drives');
  assert.equal(element.hidden, true, 'older messages go');
  a.program(gap(follow, 20));            // as the page does when code is opened
  a.drive();
  message.opened('Taxi is open.', true);
  await until(() => starts === 2, 'the world starts it again');
  assert.deepEqual([element.textContent, element.hidden], ['Taxi is open.', false]);
});

test('rules and events work in a shared world', async (t) => {
  const { join, post } = await open(t);
  const a = await join();
  a.car.program = { start: [{ id: 's', op: 'speed', v: { op: 'num', v: 25 } }], tick: [], rules: [{ id: 'r', when: 'close', do: [{ id: 'b', op: 'brake' }] }],
    events: [{ id: 'e', when: { op: 'bool', v: true }, do: [{ id: 'v', op: 'set', key: 'v', name: 'noticed', v: { op: 'num', v: 7 } }] }], auto: true };
  a.drive();
  await until(() => a.driving && a.car.speed > 0.5, 'moving');
  assert.equal(a.car.error, null);
  assert.ok(a.car.log.some((entry) => entry.did.includes('drive at 25 mph')));
  assert.equal(a.car.memory.get('v').v, 7);
  for (const bad of [{ rules: 'x' }, { events: 'x' }]) assert.equal((await post('do', { ...a.key, program: bad })).status, 400);
});

test('nobody can drive by hand in a shared world', async (t) => {
  const { join } = await open(t);
  const a = await join();
  a.car.program = compileExample('arrows');
  a.drive();
  await until(() => a.driving && a.car.log.length, 'its first decision');
  assert.deepEqual([a.car.error, a.car.speed, a.car.arrows], [null, 0, undefined]);
  assert.match(a.car.log[0].because.join(), /only in your own world/);
});

test('functions work in a shared world', async (t) => {
  const { towns, join } = await open(t);
  const a = await join();
  const carOf = (one) => towns.find(a.code).member(one.key).car;
  const number = (NUM) => ({ block: { type: 'math_number', fields: { NUM } } });
  // one function uses another, which gives back a value
  const made = compileBlocks(
    { type: 'car_start', inputs: { DO: { block: { type: 'procedures_callnoreturn', extraState: { name: 'go' } } } } },
    { type: 'procedures_defnoreturn', id: 'go', fields: { NAME: 'go' }, inputs: { STACK: { block: { type: 'car_speed', inputs: { MPH: { block: { type: 'procedures_callreturn', extraState: { name: 'gentle' } } } } } } } },
    { type: 'procedures_defreturn', id: 'gentle', fields: { NAME: 'gentle' }, inputs: { RETURN: number(12) } },
  );
  a.car.program = made;
  a.drive();
  await until(() => a.driving && a.car.speed > 0.2, 'moving');
  assert.deepEqual([a.car.error, carOf(a).command.mph], [null, 12]);
  assert.ok(a.car.log.some((entry) => entry.did.includes('drive at 12 mph')), 'the log explains it');
  a.program({ ...made, functions: { ...made.functions, gentle: [{ id: 'gentle', op: 'give', v: { op: 'num', v: 20 } }] } });
  await until(() => carOf(a).command.mph === 20, 'a changed function applies at once');
  const b = await join(a.code);
  b.car.program = compileExample('functions');
  b.drive();
  await until(() => b.driving && b.car.speed > 0.2, 'the example moves too');
  assert.equal(b.car.error, null);
});

test('functions that someone made up do no harm', async (t) => {
  const { towns, join, post } = await open(t);
  const a = await join();
  const call = (fn, id = 'c') => ({ id, op: 'call', fn });
  const long = 'x'.repeat(101);
  for (const bad of [
    ...['x', 5, null, [], { f: 'x' }, { f: null }, { f: {} }, { f: [{ id: long, op: 'follow' }] }].map((functions) => ({ functions })),
    { tick: [call(long)] }, { tick: [call('f', long)] }, { tick: [call('f', ['x'])] }, { rules: [{ id: 'r', when: 'close', do: [call('f', long)] }] },
  ]) assert.equal((await post('do', { ...a.key, program: bad })).status, 400, JSON.stringify(bad));
  const { car } = towns.find(a.code).member(a.key);
  for (const [fn, functions, error] of [['constructor', {}, /Unknown function/], ['__proto__', {}, /Unknown function/], ['f', { f: [call('f')] }, /too many times/], ['f', { f: [null] }, /./]]) {
    assert.equal((await post('do', { ...a.key, program: { tick: [call(fn)], functions }, drive: true })).status, 200);
    await until(() => car.error, fn);
    assert.match(car.error, error);
  }
});

test('a dropped connection is picked up again', async (t) => {
  const { towns, join } = await open(t);
  const a = await join();
  await until(() => a.time > 0, 'first picture');
  const [m] = towns.find(a.code).members.values();
  const drop = async () => {
    a.heard.length = 0;
    m.stream.destroy();
    await until(() => a.heard.some(([k]) => k === 'problem') && m.stream && !m.stream.destroyed, 'reconnected');
    const { time } = a;
    await until(() => a.time > time, 'pictures again');
    return a.heard.filter(([k]) => k === 'stopped');
  };
  assert.deepEqual(await drop(), []);    // there was no car to take off the road
  a.drive();
  await until(() => a.driving, 'driving');
  assert.deepEqual(await drop(), [['stopped', 'lost']]);
  a.drive();
  await until(() => a.driving, 'driving again');
  a.stop();
  await until(() => !a.driving && a.heard.at(-1)[0] === 'stopped', 'stopped');
  assert.equal(a.heard.at(-1)[1], null); // the child chose this, so there is nothing to explain
});

test('a world made without traffic has only the cars people drive', async (t) => {
  const { towns, join } = await open(t);
  const a = await join(undefined, false, undefined, 'countryside', undefined, false);
  const b = await join(a.code);
  assert.deepEqual([a.empty, b.empty], [true, true]);
  for (const one of [a, b]) {
    one.car.program = gap(follow, 25);
    one.drive();
  }
  await until(() => a.driving && b.driving && a.others.size === 1 && b.others.size === 1, 'each sees only the other');
  assert.deepEqual([[...a.others.values()][0].name, [...b.others.values()][0].name], [b.name, a.name]);
  assert.equal(towns.towns.get(a.code).sim.vehicles.length, 2);
  const usual = await join();
  assert.equal(usual.empty, false);
  await until(() => usual.others.size === mapFor('town').traffic.flat().length, 'the usual traffic');
});

test('a car that stands still is taken off the road, and says so', () => {
  const towns = new Towns();
  const town = towns.open('Class 5');
  const m = town.add();
  const lines = [];
  m.stream = { write: (line) => lines.push(JSON.parse(line)), end() {} };
  town.act(m, { program: { tick: [] }, drive: true });
  for (let i = 0; i < 29 * 5; i++) town.advance(0.2);
  assert.equal(town.sim.cars.length, 1);
  for (let i = 0; i < 2 * 5; i++) town.advance(0.2);
  assert.equal(town.sim.cars.length, 0);
  assert.deepEqual(lines.at(-1).me, { driving: false, wants: false, note: 'still' });
  towns.close();
});

test('bad requests are refused and do no harm', async (t) => {
  const { towns, join, post } = await open(t);
  const a = await join();
  await until(() => a.time > 0, 'first picture');
  const say = async (r) => { assert.ok((await r.json()).error); return r.status; };
  assert.equal(await say(await post('join', { code: 'AAAA' })), 404);
  assert.equal(await say(await post('join', { code: '' })), 404);
  for (const title of [undefined, '', ' \n ', 5, 'x'.repeat(31)]) assert.equal(await say(await post('join', { title })), 400);
  assert.equal(await say(await post('do', { ...a.key, secret: 'guess', drive: true })), 404);
  assert.equal(await say(await post('do', { ...a.key, model: '__proto__' })), 400);
  assert.equal(await say(await post('do', { ...a.key, model: 'kart-oobi' })), 400);
  for (const paint of ['plaid', '__proto__', 5, {}]) assert.equal(await say(await post('do', { ...a.key, paint })), 400);
  assert.equal(await say(await post('do', { ...a.key, model: 'taxi', paint: 'red' })), 400);
  assert.equal(await say(await post('do', { ...a.key, program: { tick: 'x' } })), 400);
  assert.equal(await say(await post('do', 'not json')), 400);
  assert.equal(await say(await post('do', { ...a.key, program: { tick: ['x'.repeat(70000)] } })), 413);
  assert.equal(await say(await post('join', '{}', { 'content-type': 'text/plain' })), 415);
  // a program made of nonsense stops only its own car
  const b = await join(a.code);
  for (const tick of [[null], [{ op: 'constructor' }], [{ op: 'speed', v: { op: 'math', fn: 'constructor' } }], [{ op: 'if', branches: 5 }]]) {
    a.car.program = { tick };
    a.drive();
    await until(() => a.car.error, JSON.stringify(tick));
  }
  b.car.program = gap(follow, 25);
  b.drive();
  await until(() => b.car.speed > 0.3, 'the other car still drives');
  for (let i = 2; i < MOST_CARS; i++) assert.equal((await post('join', { code: a.code })).status, 200);
  assert.equal(await say(await post('join', { code: a.code })), 409);
  assert.equal(towns.towns.size, 1);
});

test('a full server makes room by forgetting the world empty longest', () => {
  const towns = new Towns();
  const all = Array.from({ length: 30 }, (_, i) => towns.open(`World ${i}`));
  assert.equal(new Set(all.map((w) => w.code)).size, 30, 'every number is different');
  all[0].add();
  all[7].emptySince -= 1000;
  towns.open('  One\u0000  more ');
  assert.equal(towns.towns.size, 30);
  assert.ok(!towns.towns.has(all[7].code) && towns.towns.has(all[0].code));
  assert.equal([...towns.towns.values()].at(-1).title, 'One more');
  for (const w of towns.towns.values()) if (!w.members.size) w.add();
  assert.throws(() => towns.open('Another'), /too many/);
  towns.close();
});

test('a world stays for a school day after everyone leaves', () => {
  const towns = new Towns();
  const town = towns.open('Class 5');
  town.add();
  assert.equal(town.tidy(Date.now() + 50_000), false);
  assert.equal(town.members.size, 1);
  town.tidy(Date.now() + 61_000);
  assert.equal(town.members.size, 0);
  assert.equal(town.tidy(Date.now() + 7 * 3600_000), false);
  assert.equal(town.tidy(Date.now() + 9 * 3600_000), true);
  towns.close();
});

test('entering a town disturbs nobody, and careful cars share it cleanly', () => {
  const sim = new Sim();
  const programs = [gap(follow, 25), inTown(25, turn('left'), exit(2)), visit(25, head('shop')), inTown(30, turn('right'), exit(3))];
  const cars = Array.from({ length: 8 }, (_, i) => ({ name: `c${i}`, model: 'sedan-cockpit', program: programs[i % 4] }));
  const waiting = [...cars];
  drive(sim, 90, () => {
    if (!waiting.length || sim.ticks % 30) return;
    const before = sim.vehicles.map((v) => [v.x, v.z, v.speed]);
    if (!sim.enter(waiting[0])) return;
    assert.deepEqual(sim.vehicles.filter((v) => v !== waiting[0]).map((v) => [v.x, v.z, v.speed]).sort(), before.sort());
    const me = waiting.shift();
    assert.ok(sim.vehicles.every((v) => v === me || Math.hypot(v.x - me.x, v.z - me.z) > 0.6));
  });
  assert.equal(waiting.length, 0);
  assert.equal(cars.reduce((t, c) => t + bumps(c) + pushedIn(c), 0), 0);
  sim.leave(cars[0]);
  assert.ok(!sim.cars.includes(cars[0]) && sim.cars.length === 7);
});

test('a world can use a larger map, which everyone in it sees, with room for more cars', async (t) => {
  const { towns, join, post } = await open(t);
  const a = await join(undefined, false, undefined, 'coast');
  const b = await join(a.code);
  assert.deepEqual([a.map.id, b.map.id, a.most], ['coast', 'coast', 20]);
  b.car.program = visit(25, head('lighthouse'));
  b.drive();
  await until(() => b.driving && b.car.edge && b.car.sensors.wayTo?.('lighthouse')?.lengths > 0, 'it is on its way to the lighthouse');
  assert.ok(b.map.edges.includes(b.car.edge));
  // a place this map does not have
  b.car.program = visit(25, head('farm'));
  b.program(b.car.program);
  await until(() => b.car.command.place === 'farm' && b.car.sensors.wayTo('farm') === null, 'there is no way to the farm');
  assert.equal(towns.find(a.code).sim.cars[0].error, null);
  for (const map of ['moon', '__proto__', 7]) assert.equal((await post('join', { title: 'x', map })).status, 400);
});

test('a world can use a map from a code, on either side of the road', async (t) => {
  const { towns, join, post } = await open(t);
  const code = writeCode({ version: VERSION, land: 'forest', size: 'medium', roads: 'many', traffic: 'normal', seed: 11, railway: 'line', rings: 'some' });
  assert.ok(isCode(code));
  for (const side of ['left', 'right']) {
    const a = await join(undefined, false, undefined, code, side);
    const b = await join(a.code);
    assert.deepEqual([a.map.id, b.map.id, b.side, b.map.name, a.most], [code, code, side, mapFor(code).name, mapFor(code).most]);
    const [{ addresses: [address] }] = challengesOn(b.map, side).filter((c) => c.addresses);
    b.car.program = visit(25, head(address));
    b.drive();
    a.car.program = gap(follow, 25);
    a.drive();
    await until(() => a.driving && b.driving && b.car.edge && b.car.sensors.wayTo?.(address)?.lengths > 0, 'it is on its way to an address');
    const [mine, theirs] = [b.map.edges.indexOf(b.car.edge), towns.find(a.code).sim.cars.length];
    assert.ok(mine >= 0 && theirs === 2);
    // counted from the start, before any picture of the car has come
    for (const c of challengesOn(a.map, side)) assert.ok(!progress(c, a.car, a.map).goals.some((g) => /NaN/.test(g.value)), c.id);
    for (const client of [a, b]) client.close();
  }
  const later = writeCode({ version: VERSION + 1, land: 'town', size: 'small', roads: 'few', traffic: 'quiet', seed: 1 });
  const wrong = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
  for (const map of [later, wrong, `${code}0`, code.toLowerCase(), [code]]) assert.equal((await post('join', { title: 'x', map })).status, 400, String(map));
});

test('until it drives, a car waits on a road of the shared map, not where it was on the other one', async (t) => {
  const { join } = await open(t);
  const code = writeCode({ version: VERSION, land: 'city', size: 'large', roads: 'many', traffic: 'busy', seed: 12, rings: 'large' });
  for (const map of ['countryside', 'harbour', code]) {
    for (const side of ['left', 'right']) {
      const host = await join(undefined, false, undefined, map, side);
      const { x, z, heading } = new Sim({ map, side, empty: true }).addCar({ name: 'first' });
      for (const { car, map: here } of [host, await join(host.code)]) {
        assert.deepEqual([car.x, car.z, car.heading, car.off], [x, z, heading, true], `${map}, ${side}`);
        assert.ok(here.edges.includes(car.edge), 'it is on one of the roads of this map');
      }
    }
  }
});

test('a car that has not driven yet has every count a challenge needs', async (t) => {
  const { join } = await open(t);
  const a = await join(undefined, false, undefined, 'railway');
  a.forget();
  for (const c of challengesOn(a.map)) assert.ok(!progress(c, a.car, a.map).goals.some((g) => /NaN/.test(g.value)), c.id);
});

test('a world drives on the side its maker chose, for everyone in it', async (t) => {
  const { towns, join, post } = await open(t);
  const a = await join(undefined, false, undefined, 'town', 'right');
  const b = await join(a.code);
  assert.deepEqual([a.side, b.side, (await join()).side], ['right', 'right', 'left']);
  b.car.program = inTown(25, turn('right'));
  b.drive();
  await until(() => b.car.trip.turnedOff > 0, 'it turns right, into the first side road', 20);
  assert.equal(towns.find(a.code).sim.cars[0].error, null);
  assert.equal(b.car.lap.offRoad, 0);
  for (const side of ['middle', '', 1]) assert.equal((await post('join', { title: 'x', side })).status, 400);
});

test('children in one world can each use their own units', async (t) => {
  const { join } = await open(t);
  const a = await join();
  const b = await join(a.code);
  const at = (v, metric) => ({ start: [{ id: 's', op: 'speed', v: { op: 'num', v } }], tick: [], auto: true, metric });
  a.car.program = at(20, false);
  b.car.program = at(32, true);
  a.drive();
  b.drive();
  await until(() => a.car.log.length && b.car.log.length, 'both explain themselves');
  assert.deepEqual([a.car.log[0].did, b.car.log[0].did], [['drive at 20 mph'], ['drive at 32 km/h']]);
});

test('children in one world can each use their own language', async (t) => {
  const { join } = await open(t);
  const a = await join();
  const b = await join(a.code);
  const at = (language) => ({ start: [{ id: 's', op: 'speed', v: { op: 'num', v: 20 } }], tick: [], auto: true, metric: false, language });
  a.car.program = at('cy');
  b.car.program = at('fr');
  a.drive();
  b.drive();
  await until(() => a.car.log.length && b.car.log.length, 'both explain themselves');
  assert.deepEqual([a.car.log[0].did, b.car.log[0].did], [['gyrru ar 20 mph'], ['rouler à 20 mph']]);
});
