// Driving by hand, with the arrow keys or the arrows on the picture.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compileBlocks, compileExample } from './advanced-checks.js';
import { ARROWS, Arrows, setUpArrows } from '../src/arrows.js';
import { Sim } from '../src/sim/sim.js';
import { mirrorProgram } from '../src/sim/sides.js';
import { EXAMPLES } from '../src/programs.js';
import { drive } from './helpers.js';

const { englishToolbox, setArrows } = await import('../src/blocks.js');

/** The child's own car, with the example that drives by hand. */
function byHand(side = 'left') {
  const sim = new Sim({ side, empty: true });
  const car = sim.addCar({ name: 'a', program: compileExample('arrows') });
  const arrows = car.arrows = new Arrows();
  arrows.use(car.program.arrows);
  return { sim, car, arrows };
}

test('the car goes, steers and stops only as the arrows say', () => {
  for (const side of ['left', 'right']) {
    const { sim, car, arrows } = byHand(side);
    drive(sim, 2);
    assert.equal(car.speed, 0);
    arrows.press('key', 'ArrowUp');
    drive(sim, 2);
    assert.ok(car.sensors.mph > 15);
    for (const [arrow, steer] of [['ArrowLeft', -50], ['ArrowRight', 50]]) {
      arrows.press('other', arrow);
      drive(sim, 0.1);
      assert.equal(car.command.steer, steer, `${side} ${arrow}`);
      arrows.release('other');
    }
    drive(sim, 0.1);
    assert.equal(car.command.steer, 0);
    arrows.release('key');
    arrows.press('key', 'ArrowDown');
    drive(sim, 3);
    assert.equal(car.speed, 0);
    assert.equal(car.error, null);
  }
});

test('a quick tap between two decisions counts once, and only arrows in the program count', () => {
  const arrows = new Arrows();
  arrows.use(['ArrowUp']);
  arrows.press('a', 'ArrowUp');
  arrows.release('a');
  arrows.press('b', 'ArrowLeft');
  assert.deepEqual([...arrows.read()], ['ArrowUp']);
  assert.deepEqual([...arrows.read()], []);
  arrows.press('a', 'ArrowUp');
  arrows.press('b', 'ArrowUp');
  arrows.release('a');
  arrows.read();
  assert.deepEqual([...arrows.read()], ['ArrowUp'], 'the other finger still holds it');
  arrows.use([]);
  assert.deepEqual([...arrows.read()], []);
});

test('a program lists the arrows it uses, wherever they are, and no others', () => {
  const arrow = (ARROW) => ({ block: { type: 'car_arrow', fields: { ARROW } } });
  const when = (ARROW) => ({ type: 'car_when_true', inputs: { TEST: arrow(ARROW), DO: { block: { type: 'car_brake' } } } });
  assert.deepEqual(compileBlocks(when('ArrowDown'), when('ArrowDown'), arrow('ArrowLeft').block).arrows, ['ArrowDown'], 'a loose block does nothing');
  assert.equal(compileBlocks({ type: 'car_start' }).arrows, undefined);
  assert.deepEqual(compileExample('arrows').arrows.toSorted(), ARROWS.toSorted());
  assert.deepEqual(mirrorProgram(EXAMPLES.arrows.state), EXAMPLES.arrows.state, 'the same on both sides of the road');
});

test('driving by hand is remembered until the car starts again, even without the blocks', () => {
  const { sim, car } = byHand();
  assert.equal(car.trip.byHand, false);
  drive(sim, 0.1);
  car.program = compileExample('first');
  drive(sim, 0.1);
  assert.equal(car.trip.byHand, true);
  sim.reset();
  drive(sim, 0.1);
  assert.equal(car.trip.byHand, false);
});

test('a car without arrows, as in a shared world, says why they do nothing', () => {
  const sim = new Sim({ empty: true });
  const car = sim.addCar({ name: 'a', program: compileExample('arrows') });
  drive(sim, 2);
  assert.deepEqual([car.speed, car.error, car.trip.byHand], [0, null, false]);
  assert.match(car.log[0].because.join(), /only in your own world/);
});

test('the menu offers the arrows only in the child\'s own world, from Starter up', () => {
  const offered = (level) => JSON.stringify(englishToolbox(level)).includes('car_arrow');
  assert.deepEqual(['simple', 'starter', 'advanced'].map(offered), [false, true, true]);
  setArrows(false);
  assert.ok(!offered('starter') && !offered('advanced'));
  setArrows(true);
});

test('the keys and touch areas work together, and leave typing and other keys alone', () => {
  const heard = {};
  globalThis.addEventListener = (type, run) => { heard[type] = run; };
  globalThis.document = { querySelector: () => null };
  try {
    const button = { setPointerCapture() {} };
    const arrows = setUpArrows({ ArrowUp: button });
    let stopped = 0;
    const key = (name, more) => ({ key: name, target: { closest: () => null }, preventDefault() { stopped++; }, ...more });
    heard.keydown(key('ArrowUp'));
    assert.deepEqual([arrows.held.size, stopped], [0, 0], 'not in the program');
    arrows.use(['ArrowUp']);
    heard.keydown(key('ArrowUp', { target: { closest: () => ({}) } }));
    heard.keydown(key('ArrowUp', { altKey: true }));
    heard.keydown(key('ArrowLeft'));
    assert.deepEqual([arrows.held.size, stopped], [0, 0]);
    heard.keydown(key('ArrowUp'));
    button.onpointerdown({ button: 0, pointerId: 1 });
    heard.keyup(key('ArrowUp'));
    assert.deepEqual([[...arrows.held], stopped], [['ArrowUp'], 1]);
    button.onpointerup();
    assert.equal(arrows.held.size, 0);
    heard.keydown(key('ArrowUp'));
    heard.blur();
    assert.equal(arrows.held.size, 0);
  } finally {
    delete globalThis.addEventListener;
    delete globalThis.document;
  }
});
