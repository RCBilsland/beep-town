// Looking left and right from the driver's seat.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Glancing, Looking, setUpLooking, waitingAt } from '../src/looking.js';
import { mapFor } from '../src/sim/maps.js';
import { Sim } from '../src/sim/sim.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { drive, exit, town, turn } from './helpers.js';

test('a quick press keeps looking until the next one, and a long one only until it ends', () => {
  const looking = new Looking();
  const tap = (way) => { looking.press(way, 0); looking.release(100); return looking.way; };
  const hold = (way) => { looking.press(way, 0); const during = looking.way; looking.release(900); return [during, looking.way]; };
  assert.equal(looking.way, null);
  assert.equal(tap('left'), 'left');
  assert.equal(tap('right'), 'right');
  assert.equal(tap('right'), null);
  assert.deepEqual(hold('left'), ['left', null]);
  tap('left');
  assert.deepEqual(hold('left'), ['left', null]);
  tap('left');
  looking.ahead();
  assert.equal(looking.way, null);
  looking.release(1000);                 // nothing was held
  assert.equal(looking.way, null);
});

test('the Q and E keys look only in the driver\'s view, and not while typing or in a program', () => {
  const heard = {};
  globalThis.addEventListener = (type, run) => { heard[type] = run; };
  globalThis.document = { querySelector: () => null };
  try {
    let inside = true;
    const looking = setUpLooking({ left: {}, right: {} }, () => inside);
    const key = (name, more) => ({ key: name, timeStamp: 0, target: { closest: () => null }, ...more });
    const press = (...e) => { heard.keydown(key(...e)); const { way } = looking; heard.keyup(key(...e)); return [way, looking.way]; };
    assert.deepEqual(press('q'), ['left', null]);
    assert.deepEqual(press('e'), ['right', null]);
    assert.deepEqual(press('Q'), ['left', null], 'with Caps Lock');
    assert.deepEqual(press('ArrowLeft'), [null, null], 'the arrow keys are for driving');
    assert.deepEqual(press('q', { target: { closest: () => ({}) } }), [null, null]);
    assert.deepEqual(press('q', { altKey: true }), [null, null]);
    inside = false;
    assert.deepEqual(press('q'), [null, null]);
    inside = true;
    heard.keydown(key('q'));
    heard.keydown(key('e'));
    heard.keyup(key('q'));
    assert.equal(looking.way, 'right');
    heard.blur();
    assert.equal(looking.way, null);
  } finally {
    delete globalThis.addEventListener;
    delete globalThis.document;
  }
});

test('a waiting driver looks towards the nearest traffic first, then the other way, and stops when the car moves', () => {
  const looks = (at, right, seconds) => {
    const glancing = new Glancing();
    const seen = [];
    for (let i = 0; i < seconds * 10; i++) {
      const way = glancing.look(at, right, 0.1);
      if (way !== seen.at(-1)) seen.push(way);
    }
    return [seen, glancing.look(null, right, 0.1), glancing.look(at, right, 0.1)];
  };
  assert.deepEqual(looks('junction', false, 5), [[null, 'right', 'left', 'right', null, 'right'], null, null]);
  assert.deepEqual(looks('junction', true, 4.5), [[null, 'left', 'right', 'left', null], null, null]);
  assert.deepEqual(looks('roundabout', false, 3), [[null, 'right', null], null, null]);
  assert.deepEqual(looks('roundabout', true, 3), [[null, 'left', null], null, null]);
  assert.deepEqual(looks(null, false, 3), [[null], null, null]);
});

test('every vehicle knows when it is waiting to give way, at the line of every road', () => {
  for (const id of ['town', 'countryside', 'city']) {
    const map = mapFor(id);
    for (const edge of map.edges.filter((e) => e.kind === 'road')) {
      const lineUp = (model, back, speed = 0) => {
        const s = edge.line - VEHICLES[model].half[1] - back;
        const [x, z] = edge.path.at(Math.min(s, edge.length));
        const { dir } = edge.path.nearest(x, z);
        const over = Math.max(0, s - edge.length);
        return waitingAt(map, { model, x: x + dir[0] * over, z: z + dir[1] * over, heading: Math.atan2(...dir), speed });
      };
      const gives = edge.line > edge.length && !edge.light && !edge.junction?.straight?.against;
      const wanted = !gives ? null : edge.roundabout ? 'roundabout' : 'junction';
      for (const model of Object.keys(VEHICLES)) assert.equal(lineUp(model, 0.05), wanted, `${id} ${edge.name} ${model}`);
      assert.equal(lineUp('taxi', 0.05, 0.5), null);
      assert.equal(lineUp('taxi', 0.45), null);
    }
  }
});

test('a car that gives way in traffic is seen to wait, on both sides of the road', () => {
  for (const side of ['left', 'right']) {
    const sim = new Sim({ map: 'town', side });
    const car = sim.addCar({ name: 'a', program: town(25, turn(side), exit(2)) });
    const seen = new Set();
    let wrong = 0;
    drive(sim, 120, () => {
      const at = waitingAt(sim.map, car);
      if (at) seen.add(at);
      if (at && car.sensors.junction > 1.05) wrong++;
    });
    assert.ok(seen.size, side);
    assert.equal(wrong, 0);
  }
});
