// Shared worlds that run in a browser: the page's own code at both ends, with stand-ins for PeerJS and the worker.

import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Hosting, Visiting } from '../src/direct.js';
import { Hub } from '../src/hub.js';
import { SharedTown } from '../src/shared.js';
import { Sim } from '../src/sim/sim.js';
import { joinText, sendText } from '../src/wire.js';
import { gap, follow } from './helpers.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (check, what, seconds = 8) => {
  for (let i = 0; i < seconds * 50; i++) {
    if (check()) return;
    await wait(20);
  }
  assert.fail(`never happened: ${what}`);
};

/** One end of a connection. Like the real one, news arrives a little later and in order. */
class Conn extends EventEmitter {
  open = false;
  dataChannel = { bufferedAmount: 0 };
  constructor(serialization) { super(); this.serialization = serialization; }
  send(data) {
    assert.ok(this.open && data.length <= 16_000, 'open, and a short message');
    setImmediate(() => { if (this.other.open) this.other.emit('data', data); });
  }
  close() {
    for (const end of [this, this.other]) {
      if (!end.open) continue;
      end.open = false;
      setImmediate(() => end.emit('close'));
    }
  }
}

function network() {
  const known = new Map();
  const problem = (peer, type) => setImmediate(() => peer.emit('error', Object.assign(new Error(type), { type })));
  class Peer extends EventEmitter {
    conns = [];
    disconnected = false;
    destroyed = false;
    constructor(id) {
      super();
      this.id = id;
      if (network.down) problem(this, 'network');
      else if (known.has(id)) problem(this, 'unavailable-id');
      else setImmediate(() => { if (id) known.set(id, this); this.emit('open', id); });
    }
    connect(id, { serialization }) {
      const conn = new Conn(serialization);
      const host = known.get(id);
      if (!host) problem(this, 'peer-unavailable');
      else {
        conn.other = Object.assign(new Conn(serialization), { other: conn });
        this.conns.push(conn);
        host.conns.push(conn.other);
        host.emit('connection', conn.other);
        setImmediate(() => { for (const end of [conn.other, conn]) { end.open = true; end.emit('open'); } });
      }
      return conn;
    }
    disconnect() { this.disconnected = true; if (known.get(this.id) === this) known.delete(this.id); }
    destroy() { this.disconnect(); this.destroyed = true; this.conns.forEach((c) => c.other && c.close()); }
  }
  return { known, Peer };
}

/** The worker, but in this thread. */
function worker(hubs) {
  const it = { onmessage: null };
  const hub = new Hub((to, text, picture) => setImmediate(() => it.onmessage?.({ data: { to, text, picture } })));
  hubs.push(hub);
  it.postMessage = ({ from, text, gone }) => setImmediate(() => (gone ? hub.gone(from) : hub.hear(from, text)));
  it.terminate = () => { it.onmessage = null; hub.close(); };
  return it;
}

function open(t) {
  const { known, Peer } = network();
  const hubs = [];
  const clients = [];
  t.after(() => clients.forEach((c) => c.close()));
  const visit = (code) => new Visiting(code, { makePeer: (id) => new Peer(id) });
  const join = async (which = {}) => {
    const heard = [];
    const note = (name) => (v) => heard.push([name, v]);
    const link = which.code ? visit(which.code) : new Hosting({ makePeer: (id) => new Peer(id), makeWorker: () => worker(hubs) });
    const events = { prepare: async () => {}, ...Object.fromEntries(['problem', 'started', 'waiting', 'stopped', 'removed', 'lost'].map((n) => [n, note(n)])) };
    const client = await SharedTown.join(which.code ? which : { title: 'Class 5', ...which }, new Sim().addCar({ name: 'me' }), events, link);
    clients.push(client);
    return Object.assign(client, { heard });
  };
  return { known, hubs, join, visit };
}

test('a browser runs a world that others join and drive in', async (t) => {
  const { hubs, join } = open(t);
  const host = await join({ watch: true });
  assert.match(host.code, /^[1-9]\d{5}$/);
  assert.ok(host.link.hosting && host.host);
  const a = await join({ code: host.code });
  const b = await join({ code: host.code });
  assert.deepEqual([a.host, a.hostKey, a.title], [false, undefined, 'Class 5']);
  for (const d of [a, b]) { d.car.program = gap(follow, 25); d.drive(); }
  await until(() => a.driving && b.driving && a.car.speed > 0.3, 'both drive');
  await until(() => [...a.others.values()].some((v) => v.name === b.name) && host.drivers.length === 2, 'they see each other');
  for (const v of a.others.values()) assert.ok(!('said' in v || 'program' in v), 'speech and programs are private');

  host.manage('stop', a.car.id);
  await until(() => a.heard.some(([k, v]) => k === 'stopped' && v === 'host'), 'stopped by the host');
  b.close();
  await until(() => hubs[0].towns.find(host.code).sim.cars.length === 0, 'closing the page takes the car away');
  host.manage('remove', a.car.id);
  await until(() => a.closed && a.heard.some(([k]) => k === 'removed'), 'removed');
  assert.ok(!a.heard.some(([k]) => k === 'lost'));
});

test('the world closes for everyone when its page does', async (t) => {
  const { known, join } = open(t);
  const host = await join({ watch: true });
  const a = await join({ code: host.code });
  await until(() => a.time > 0, 'first picture');
  host.close();
  await until(() => a.closed && a.heard.some(([k]) => k === 'lost'), 'told at once', 2);
  await until(() => !known.size, 'its number is given up');
});

test('a lost connection is made again, with the same car', async (t) => {
  const { join } = open(t);
  const host = await join({ watch: true });
  const a = await join({ code: host.code });
  a.drive();
  await until(() => a.driving, 'driving');
  [...host.link.connected.values()][0].close();
  await until(() => a.heard.some(([k]) => k === 'problem'), 'noticed');
  const { time } = a;
  await until(() => a.time > time && host.link.connected.size === 1, 'connected again');
  assert.deepEqual(a.heard.filter(([k]) => k === 'stopped'), [['stopped', 'lost']]);
  a.drive();
  await until(() => a.driving, 'driving again');
  assert.equal(host.drivers.length, 1);
});

test('someone with a slow connection misses pictures, not answers', async (t) => {
  const { join } = open(t);
  const host = await join({ watch: true });
  const a = await join({ code: host.code });
  await until(() => a.time > 0, 'first picture');
  const [conn] = host.link.connected.values();
  conn.dataChannel.bufferedAmount = 1e6;
  await wait(50);
  const { time } = a;
  await a.link.post('do', { ...a.key, drive: false });
  await wait(300);
  assert.equal(a.time, time);
  conn.dataChannel.bufferedAmount = 0;
  await until(() => a.time > time, 'pictures again');
});

test('visitors can do no more than with a server', async (t) => {
  const { hubs, join, visit } = open(t);
  const host = await join({ watch: true });
  const link = visit(host.code);
  t.after(() => link.close());
  await assert.rejects(link.post('join', { title: 'Mine' }), { refused: true });
  assert.equal(hubs[0].towns.towns.size, 1, 'no worlds of their own');
  for (const [name, body] of [['nonsense', { code: host.code }], ['do', { code: host.code, id: 'c1', secret: 'x' }], ['close', {}], ['do', null], [undefined, 5]]) {
    await assert.rejects(link.post(name, body), { refused: true });
  }
  assert.equal(await link.live({ code: host.code, id: 'c1', secret: 'x' }, null, () => {}), false);
  const place = await link.post('join', { code: host.code });
  await assert.rejects(link.post('host', { ...place, action: 'lock' }), /Only the host/);
  await assert.rejects(link.post('do', { ...place, program: { tick: ['x'.repeat(70_000)] } }), /too big/);
  // far too much closes the connection, and harms nobody
  await assert.rejects(link.post('do', { ...place, program: { tick: ['x'.repeat(400_000)] } }));
  const { time } = host;
  await until(() => host.time > time, 'the world carries on');
});

test('a wrong number and a missing service are explained', async (t) => {
  const { join } = open(t);
  await assert.rejects(join({ code: '123456' }), { refused: true, message: 'There is no world with that number.' });
  network.down = true;
  t.after(() => { network.down = false; });
  await assert.rejects(join(), /Check the internet connection/);
  await assert.rejects(join({ code: '123456' }), /Check the internet connection/);
});

test('long texts are sent in pieces', () => {
  for (const length of [0, 1, 14_999, 15_000, 15_001, 45_000]) {
    const got = [];
    const hear = joinText(50_000, (text) => got.push(text), () => assert.fail('too long'));
    const text = 'x'.repeat(length);
    sendText({ send: hear }, text);
    sendText({ send: hear }, 'next');
    assert.deepEqual(got, length ? [text, 'next'] : ['next']);
  }
  let wrong = 0;
  const hear = joinText(20, () => assert.fail('it was too long'), () => { wrong++; });
  hear(`+${'x'.repeat(15)}`);
  hear(`.${'x'.repeat(15)}`);
  hear(new ArrayBuffer(4));
  assert.equal(wrong, 2);
});
