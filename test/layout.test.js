// The line between the blocks and the world.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shareAt } from '../src/layout.js';

test('the line goes where it is dragged, but never to either end', () => {
  assert.equal(shareAt(500, 0, 1000), 0.5);
  assert.equal(shareAt(350, 50, 1000), 0.3);
  assert.deepEqual([shareAt(-20, 0, 1000), shareAt(5000, 0, 1000)], [0.1, 0.9]);
});
