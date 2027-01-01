// Saved code: several sets on one device, and the files they are downloaded as.

import test from 'node:test';
import assert from 'node:assert/strict';
import './advanced-checks.js';
import { Codes, LARGEST_FILE, LONGEST_NAME, fileName, readFile, writeFile } from '../src/codes.js';
import { EXAMPLES } from '../src/programs.js';

const { canOpen } = await import('../src/blocks.js');

/** Like localStorage. It is full once it has `room` characters. */
class Shelf {
  #items = new Map();
  constructor(room = Infinity) { this.room = room; }
  get length() { return this.#items.size; }
  key(i) { return [...this.#items.keys()][i]; }
  getItem(key) { return this.#items.get(key) ?? null; }
  setItem(key, text) {
    if (text.length > this.room) throw new Error('QuotaExceededError');
    this.#items.set(key, text);
  }
  removeItem(key) { this.#items.delete(key); }
}
const state = { blocks: { languageVersion: 0, blocks: [{ type: 'car_start', id: 'a' }] } };

test('code is listed with the latest opened first, and other things in storage are left alone', () => {
  const shelf = new Shelf();
  shelf.setItem('lab-map', 'town');
  shelf.setItem('lab-code-bad', '{"name":');
  const codes = new Codes(shelf);
  codes.put('a', { name: 'Taxi', state, opened: 1 });
  codes.put('b', { name: 'Bus', state, opened: 3 });
  codes.put('c', { name: 'Van', state, opened: 2 });
  assert.deepEqual(codes.list().map(({ id }) => id), ['b', 'c', 'a']);
  codes.remove('b');
  assert.deepEqual(codes.list().map(({ name }) => name), ['Van', 'Taxi']);
  assert.equal(codes.get('b'), null);
  assert.equal(shelf.getItem('lab-map'), 'town');
});

test('no two sets of code have the same name', () => {
  const codes = new Codes(new Shelf());
  assert.equal(codes.freeName('Untitled'), 'Untitled');
  codes.put('a', { name: 'Untitled', state, opened: 1 });
  assert.equal(codes.freeName(' untitled '), 'untitled 2');
  codes.put('b', { name: 'Untitled 2', state, opened: 1 });
  assert.equal(codes.freeName('Untitled'), 'Untitled 3');
  assert.equal(codes.freeName('Untitled', 'a'), 'Untitled', 'it may keep its own');
  const long = 'x'.repeat(LONGEST_NAME);
  codes.put('c', { name: long, state, opened: 1 });
  assert.equal(codes.freeName(long).length, LONGEST_NAME);
  assert.notEqual(codes.freeName(long), long);
});

test('storage that is full or blocked says so, and does not stop the page', () => {
  assert.equal(new Codes(new Shelf(10)).put('a', { name: 'Taxi', state, opened: 1 }), false);
  const blocked = new Codes(null);
  assert.equal(blocked.put('a', {}), false);
  assert.deepEqual(blocked.list(), []);
  assert.equal(blocked.freeName('Taxi'), 'Taxi');
  blocked.remove('a');
});

test('a downloaded file opens as the same code', () => {
  for (const { state: blocks } of Object.values(EXAMPLES)) {
    const code = { name: 'Taxi', level: 'advanced', metric: true, state: JSON.parse(JSON.stringify(blocks)) };
    assert.deepEqual(readFile(writeFile(code)), code);
    // placeholder ("shadow") blocks need a web page
    assert.ok(canOpen(JSON.parse(JSON.stringify(code.state), (_, v) => (v?.shadow ? { block: v.block ?? v.shadow } : v))));
  }
});

test('files that are not ours are refused', () => {
  const ours = JSON.parse(writeFile({ name: 'Taxi', level: 'simple', metric: false, state }));
  for (const text of ['', 'hello', 'null', '[]', '{}', ...[{ app: 'other' }, { version: 99 }, { version: undefined }, { state: undefined }, { state: [] }].map((change) => JSON.stringify({ ...ours, ...change })), ' '.repeat(LARGEST_FILE) + JSON.stringify(ours)]) {
    assert.equal(readFile(text), null, text.slice(0, 80));
  }
  assert.equal(readFile(JSON.stringify({ ...ours, name: 7 })).name, '');
  assert.ok(!canOpen({ blocks: { languageVersion: 0, blocks: [{ type: 'car_start' }, { type: 'not_a_block' }] } }));
});

test('file names are allowed on every kind of computer', () => {
  assert.equal(fileName('Taxi 2'), 'Taxi 2.beeptown.json');
  assert.equal(fileName('a/b\\c:d*e?"f<g>|h'), 'a-b-c-d-e--f-g--h.beeptown.json');
  assert.equal(fileName('..'), 'code.beeptown.json');
});
