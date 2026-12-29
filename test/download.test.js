// Loading models: how much has arrived, however the files come.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createGzip } from 'node:zlib';
import { Arriving, download } from '../src/download.js';

const SIZE = 40000;
const model = Buffer.alloc(SIZE, 'road');
model.write('glTF', 0, 'latin1');
model.writeUInt32LE(2, 4);
model.writeUInt32LE(SIZE, 8);

let finish = [];                         // sends the second half of each file that is waiting
let lost = 0;
const asked = {};                        // file -> how many times it was asked for
const server = createServer((request, response) => {
  asked[request.url] = (asked[request.url] ?? 0) + 1;
  if (request.url === '/silent.glb' || request.url === '/stuck.glb') {
    if (asked[request.url] > 1) response.end(model);
    else if (request.url === '/stuck.glb') response.write(model.subarray(0, SIZE / 2));   // and then no more
    return;
  }
  if (request.url === '/steady.glb') {   // slow, but never silent for long
    let sent = 0;
    const timer = setInterval(() => {
      response.write(model.subarray(sent, sent += SIZE / 20));
      if (sent < SIZE) return;
      clearInterval(timer);
      response.end();
    }, 30);
    return;
  }
  if (request.url === '/queued.glb') {   // says nothing until the steady one is nearly done
    setTimeout(() => response.end(model), 500);
    return;
  }
  if (request.url === '/lost.glb' && lost++ === 0) {
    response.writeHead(503).end();
    return;
  }
  if (request.url === '/missing.glb') {
    response.writeHead(404).end();
    return;
  }
  if (request.url === '/lost.glb') {
    response.end(model);
    return;
  }
  response.writeHead(200, { 'content-encoding': 'gzip' });   // so its size on the way is not its real size
  const squeezed = createGzip();
  squeezed.pipe(response);
  squeezed.write(model.subarray(0, SIZE / 2));
  squeezed.flush();
  finish.push(() => squeezed.end(model.subarray(SIZE / 2)));
});
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
test.after(() => { server.closeAllConnections(); server.close(); });
const at = (name) => `http://127.0.0.1:${server.address().port}/${name}`;
const until = async (ready) => { while (!ready()) await new Promise((next) => { setTimeout(next, 5); }); };

test('progress shows while every file is still on its way', { timeout: 10000 }, async () => {
  finish = [];
  const arriving = new Arriving();
  assert.equal(arriving.part, 0);
  const files = ['a.glb', 'b.glb', 'c.glb'].map((name) => download(at(name)));
  for (const file of files) arriving.add(file);
  arriving.add(files[0]);                // asked for twice, but counted once
  await until(() => arriving.part >= 0.5);
  assert.equal(arriving.part, 0.5);
  for (const send of finish) send();
  for (const { data } of files) assert.deepEqual(Buffer.from(await data), model);
  assert.equal(arriving.part, 1);
});

test('a lost file is asked for again, and a missing one is an error', { timeout: 10000 }, async () => {
  const file = download(at('lost.glb'), { wait: 1 });
  assert.deepEqual(Buffer.from(await file.data), model);
  assert.equal(file.part, 1);
  const missing = download(at('missing.glb'), { wait: 1 });
  await assert.rejects(missing.data, /404/);
  assert.equal(missing.part, 0);
});

test('a connection that goes silent is given up, before or after some of a file has come', { timeout: 10000 }, async () => {
  const files = ['silent.glb', 'stuck.glb'].map((name) => download(at(name), { wait: 1, patience: [200, Infinity] }));
  for (const { data } of files) assert.deepEqual(Buffer.from(await data), model);
  assert.deepEqual([asked['/silent.glb'], asked['/stuck.glb']], [2, 2]);
});

test('a slow connection is left alone, and so is a file that waits for others', { timeout: 10000 }, async () => {
  const files = ['steady.glb', 'queued.glb'].map((name) => download(at(name), { wait: 1, patience: [250, Infinity] }));
  for (const { data } of files) assert.deepEqual(Buffer.from(await data), model);
  assert.deepEqual([asked['/steady.glb'], asked['/queued.glb']], [1, 1]);
});
