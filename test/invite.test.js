// The link to a shared world that a host gives to others.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { inviteLink } from '../src/invite.js';
import { Towns } from '../server/towns.js';

const NETWORK = 'http://192.168.1.20:4180';

test('the link has the number and nothing else from the address', () => {
  assert.equal(inviteLink('https://example.org/beep-town/?map=ABC&world=9#x', '123456'), 'https://example.org/beep-town/?world=123456');
  assert.equal(inviteLink('http://192.168.1.7:4180/index.html', '1234', NETWORK), 'http://192.168.1.7:4180/index.html?world=1234');
});

test('a host on the computer with the server gives its address on the network', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    assert.equal(inviteLink(`http://${host}:4180/`, '1234', NETWORK), `${NETWORK}/?world=1234`);
  }
  assert.equal(inviteLink('http://localhost:5173/', '1234'), 'http://localhost:5173/?world=1234');
  assert.equal(inviteLink('http://localhost.example.org/', '1234', NETWORK), 'http://localhost.example.org/?world=1234');
});

test('the server says where it is on the network to those who join', async (t) => {
  const towns = new Towns({ address: () => NETWORK });
  const server = createServer((q, r) => towns.handle(q, r, () => r.end())).listen(0, '127.0.0.1');
  t.after(() => { towns.close(); server.close(); });
  await once(server, 'listening');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Class 5' }) });
  assert.equal((await response.json()).network, NETWORK);
});
