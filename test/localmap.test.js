// The local map: its zoom, and where things are drawn on it.

import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_ZOOM, ZOOMS, nextZoom, onPaper, overlap, turnFor, turnOver } from '../src/localmap.js';

test('zooming goes one step at a time, and stops at both ends', () => {
  assert.ok(ZOOMS.includes(FIRST_ZOOM));
  assert.deepEqual([...ZOOMS].sort((a, b) => a - b), ZOOMS);
  assert.ok(nextZoom(FIRST_ZOOM, true) < FIRST_ZOOM && nextZoom(FIRST_ZOOM, false) > FIRST_ZOOM);
  assert.equal(nextZoom(nextZoom(FIRST_ZOOM, true), false), FIRST_ZOOM);
  assert.deepEqual([nextZoom(ZOOMS[0], true), nextZoom(ZOOMS.at(-1), false)], [ZOOMS[0], ZOOMS.at(-1)]);
});

test('the car is always in the middle, and east changes sides when driving on the right', () => {
  const paper = { centre: [5, 7], scale: 30, size: 240 };
  for (const flip of [1, -1]) assert.deepEqual(onPaper([5, 7], { ...paper, flip }), [120, 120]);
  assert.deepEqual(onPaper([6, 9], { ...paper, flip: 1 }), [150, 180]);
  assert.deepEqual(onPaper([6, 9], { ...paper, flip: -1 }), [90, 180]);
});

test('the page turns so that the car always points up it', () => {
  for (const flip of [1, -1]) {
    for (let heading = -4; heading < 4; heading += 0.37) {
      const paper = { centre: [5, 7], scale: 30, size: 240, flip, turn: turnFor(heading, flip) };
      const ahead = onPaper([5 + Math.sin(heading), 7 + Math.cos(heading)], paper);
      assert.ok(Math.hypot(ahead[0] - 120, ahead[1] - 90) < 1e-9, `${heading} ${flip}`);
      assert.deepEqual(onPaper([5, 7], paper), [120, 120]);
    }
  }
});

test('road names are never upside down, and do not flip over and back on the road ahead', () => {
  let over = false;
  for (let angle = 0; angle < 20; angle += 0.05) {
    over = turnOver(angle, over);
    assert.ok(Math.cos(angle + (over ? Math.PI : 0)) > -0.31, String(angle));
  }
  for (const way of [Math.PI / 2, -Math.PI / 2]) {
    for (const start of [true, false]) {
      for (const sway of [0.1, -0.1]) assert.equal(turnOver(way + sway, start), start);
    }
  }
});

test('names that would touch are found, at any angle', () => {
  const box = (x, y, angle = 0) => ({ x, y, w: 60, h: 14, angle });
  assert.ok(overlap(box(0, 0), box(50, 10)));
  assert.ok(!overlap(box(0, 0), box(0, 16)));
  assert.ok(!overlap(box(0, 0), box(40, 0, Math.PI / 2)) && overlap(box(0, 0), box(30, 0, Math.PI / 2)));
  // side by side on a slope: the upright boxes round them would touch, but they do not
  assert.ok(!overlap(box(0, 0, Math.PI / 4), box(14, -14, Math.PI / 4)));
});
