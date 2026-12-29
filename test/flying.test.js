// The camera that a watching host can fly.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight } from '../src/flying.js';

const space = { W: 20, H: 14, high: 30, flip: 1, ground: () => 0 };
const start = (heading = 0) => Object.assign(new Flight(), { x: 10, y: 3, z: 7, heading });
const go = (flight, seconds, doing = [], more = {}, fast = false) => { for (let i = 0; i < seconds * 60; i++) flight.move(1 / 60, new Set(doing), fast, { ...space, ...more }); return flight; };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('it flies the way it faces, and sideways', () => {
  const north = go(start(), 1, ['forward']);
  assert.ok(north.z < 6);
  near(north.x, 10);
  const west = go(start(Math.PI / 2), 1, ['forward']);
  assert.ok(west.x < 9);
  near(west.z, 7);
  assert.ok(go(start(), 1, ['right']).x > 11 && go(start(), 1, ['left']).x < 9 && go(start(), 1, ['back']).z > 8);
  assert.ok(go(start(), 1, ['turnLeft']).heading > 0.5 && go(start(), 1, ['turnRight']).heading < -0.5);
  assert.ok(go(start(), 1, ['forward'], {}, true).z < north.z, 'faster with Shift');
});

test('it stops by itself, and opposite keys cancel out', () => {
  const flight = go(start(), 0.5, ['forward']);
  go(flight, 2);
  const { z } = flight;
  go(flight, 1);
  near(flight.z, z);
  near(go(start(), 1, ['forward', 'back']).z, 7);
});

test('it stays over the map and above the ground, on either side of the road', () => {
  assert.equal(go(start(), 60, ['forward']).z, -4);
  assert.equal(go(start(), 60, ['right']).x, 24);
  assert.equal(go(start(), 60, ['up']).y, 30);
  assert.equal(go(start(), 60, ['down'], { ground: (x, z) => (x === 10 && z === 7 ? 1 : 0) }).y, 1.25);
  const mirrored = Object.assign(start(), { x: -10 });
  assert.equal(go(mirrored, 60, ['left'], { flip: -1 }).x, -24);
  assert.equal(go(mirrored, 60, ['right'], { flip: -1 }).x, 4);
});

test('looking round never turns it over, and scrolling goes towards the middle of the picture', () => {
  const flight = start();
  flight.look(0, 1e5);
  assert.ok(flight.pitch > 1.4 && flight.pitch < Math.PI / 2);
  flight.look(0, -1e5);
  assert.ok(flight.pitch < -1.4 && flight.pitch > -Math.PI / 2);
  flight.zoom(1);
  assert.ok(flight.y < 2.1);
});

test('the keys and buttons tilt it up and down, without turning it over or moving it', () => {
  const up = go(start(), 0.5, ['lookUp']);
  assert.ok(up.pitch > -0.4);
  assert.deepEqual([up.x, up.y, up.z, up.heading], [10, 3, 7, 0]);
  assert.ok(go(start(), 0.5, ['lookDown']).pitch < -0.6);
  assert.equal(go(start(), 10, ['lookUp']).pitch, 1.5);
  assert.equal(go(start(), 10, ['lookDown']).pitch, -1.5);
});

test('it sets off from where the camera was', () => {
  const flight = new Flight();
  flight.from({ position: { x: 1, y: 2, z: 3 }, rotation: { x: -0.4, y: 0.7 } });
  assert.deepEqual([flight.x, flight.y, flight.z, flight.pitch, flight.heading], [1, 2, 3, -0.4, 0.7]);
});
