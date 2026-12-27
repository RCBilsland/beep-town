// Sending the files of the built page: compressed, kept by browsers, and never from outside the folder.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { serveFiles } from '../server/files.js';

const long = 'driving '.repeat(500);
const folder = await mkdtemp(join(tmpdir(), 'lab-files-'));
const page = join(folder, 'page');
await mkdir(join(page, 'assets'), { recursive: true });
await mkdir(join(page, 'models'));
await writeFile(join(page, 'index.html'), `<p>${long}</p>`);
await writeFile(join(page, 'assets', 'main-abc.js'), long);
await writeFile(join(page, 'models', 'car.glb'), long);
await writeFile(join(page, 'models', 'car.png'), long);
await writeFile(join(folder, 'secret.txt'), 'secret');
const server = createServer(serveFiles(page));
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
test.after(async () => {
  server.close();
  await rm(folder, { recursive: true });
});
const get = (path, headers = {}) => new Promise((done, failed) => {
  request({ host: '127.0.0.1', port: server.address().port, path, headers, agent: false }, (r) => {
    const parts = [];
    r.on('data', (part) => parts.push(part));
    r.on('end', () => done({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }));
  }).on('error', failed).end();
});
const GZIP = { 'accept-encoding': 'gzip, deflate' };

test('code and models are compressed, for browsers that can read that', async () => {
  for (const path of ['/', '/assets/main-abc.js', '/models/car.glb']) {
    const [small, plain] = [await get(path, GZIP), await get(path)];
    assert.equal(small.headers['content-encoding'], 'gzip', path);
    assert.ok(small.body.length < plain.body.length / 5);
    assert.deepEqual(gunzipSync(small.body), plain.body);
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(plain.headers.vary, 'accept-encoding');
  }
  assert.equal((await get('/models/car.png', GZIP)).headers['content-encoding'], undefined, 'pictures are compressed already');
  assert.equal((await get('/', { 'accept-encoding': 'gzip;q=0' })).headers['content-encoding'], undefined);
  assert.equal((await get('/', { 'accept-encoding': 'br, gzip;q=0.5' })).headers['content-encoding'], 'gzip');
});

test('browsers may keep files, but always ask about the page itself', async () => {
  const keep = async (path) => (await get(path)).headers['cache-control'];
  assert.equal(await keep('/'), 'no-cache');
  assert.match(await keep('/assets/main-abc.js'), /immutable/);
  assert.match(await keep('/models/car.glb'), /max-age=3600/);
});

test('a file that has not changed is not sent again, and one that has is', async () => {
  const { headers: { etag } } = await get('/');
  const again = await get('/', { 'if-none-match': etag });
  assert.deepEqual([again.status, again.body.length], [304, 0]);
  await writeFile(join(page, 'index.html'), 'a new build');
  const after = await get('/', { 'if-none-match': etag });
  assert.deepEqual([after.status, after.body.toString()], [200, 'a new build']);
});

test('nothing outside the page is sent, and what is missing is not remembered', async () => {
  for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/gone.js', '/models', '/%']) {
    const { status, headers, body } = await get(path);
    assert.deepEqual([status, headers['cache-control'], body.toString()], [404, 'no-store', 'Not found'], path);
  }
});
