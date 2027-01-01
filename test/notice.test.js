// The message over the picture of the road.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Notice } from '../src/notice.js';

const open = (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const element = {};
  return { message: new Notice(element), seen: () => (element.hidden ? null : element.textContent), pass: (seconds) => t.mock.timers.tick(seconds * 1000) };
};

test('a message goes after its time, and a new one has its own', (t) => {
  const { message, seen, pass } = open(t);
  message.show('one');
  pass(4);
  message.show('two', '', 8);
  pass(7);
  assert.equal(seen(), 'two');
  pass(1);
  assert.equal(seen(), null);
  message.show('three', '', 0);
  pass(1000);
  assert.equal(seen(), 'three');
  message.show('');
  assert.equal(seen(), null);
});

test('code opened while driving in a shared world is still announced once the car has started again', (t) => {
  const { message, seen, pass } = open(t);
  message.opened('Taxi is open.', true);
  pass(1);
  message.started();
  pass(7);
  assert.equal(seen(), 'Taxi is open.', 'for its whole time');
  pass(1);
  assert.equal(seen(), null);
  message.started();
  assert.equal(seen(), null, 'only once');
});

test('starting the car clears any other message, and code opened before then is not announced again', (t) => {
  const { message, seen } = open(t);
  message.opened('Taxi is open.', false);   // parked, or not in a shared world
  assert.equal(seen(), 'Taxi is open.');
  message.started();
  assert.equal(seen(), null);
  message.opened('Bus is open.', true);
  message.stopped();                     // before it could start again
  message.show('The host has stopped your car.', '', 0);
  message.started();
  assert.equal(seen(), null);
});
