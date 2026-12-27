// Many cars delivering at once, as in a shared world.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { mapFor } from '../src/sim/maps.js';
import { deliverTo, drive, follow, gap, bumps, offRoad, pushedIn } from './helpers.js';

/** A car's program, started just past the shop's door. */
function besideTheShop(program) {
  const sim = new Sim();
  const lane = sim.map.lanes[1];
  let start = 0;                         // along the main road until the shop's door is just behind
  const passed = (at) => {
    const { edge, s } = sim.map.findEdge(...lane.at(at), ...lane.nearest(...lane.at(at)).dir) ?? {};
    return sim.map.spotsFor('shop').some((t) => t.edge === edge && s - t.s > 0.3 && s - t.s < 0.6);
  };
  while (start < lane.length && !passed(start)) start += 0.1;
  assert.ok(start < lane.length);
  const car = sim.addCar({ name: 'a', program, start });
  return { sim, car };
}

test('a car that starts beside the place it is heading for can stop there, and then goes on', () => {
  const { sim, car } = besideTheShop(deliverTo('6 Elm Lane'));
  drive(sim, 60);
  assert.equal(car.error, null);
  assert.deepEqual(car.trip.stops.slice(0, 2), ['shop', '6 Elm Lane']);
});

test('a car that starts beside a place without heading for it has not stopped there', () => {
  const { sim, car } = besideTheShop({ tick: [{ id: 'b', op: 'brake' }, follow] });
  drive(sim, 10);
  assert.deepEqual([car.speed, car.trip.stops], [0, []]);
});

test('when a full town delivers from one shop, every car gets moving and nobody crashes', () => {
  const sim = new Sim();
  const cars = Array.from({ length: mapFor('town').most }, (_, i) => {
    const car = { name: `c${i}`, model: 'sedan-cockpit', program: deliverTo('6 Elm Lane') };
    for (let k = 0; !sim.enter(car); k++) { assert.ok(k < 30 / TICK, 'there is never space'); sim.tick(); }
    return car;
  });
  const from = cars.map(({ x, z }) => [x, z]);
  const moved = new Set();
  drive(sim, 100, () => cars.forEach((c, i) => { if (Math.hypot(c.x - from[i][0], c.z - from[i][1]) > 0.3) moved.add(c.name); }));
  assert.equal(moved.size, cars.length);
  for (const car of cars) assert.deepEqual([car.error, bumps(car), offRoad(car), pushedIn(car)], [null, 0, 0, 0], car.name);
  assert.ok(cars.filter((c) => c.trip.stops.includes('shop')).length >= 5, cars.map((c) => c.trip.stops.length).join());
});

test('a new car starts away from the places others stop at, while there is room', () => {
  const sim = new Sim({ map: 'desert' });
  for (let i = 0; i < 12; i++) {
    const car = { name: `c${i}`, model: 'sedan-cockpit', program: gap() };
    assert.ok(sim.enter(car));
    for (const spot of Object.values(sim.map.spots).flat()) assert.ok(spot.edge !== car.edge || Math.abs(spot.s - car.s) >= 0.77, car.name);
  }
});
