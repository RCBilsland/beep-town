// Every map: its drawing, its junctions and its hills.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MAP_LIST } from '../src/sim/maps.js';
import { checkGround } from './ground-checks.js';
import { follow, speed, drive } from './helpers.js';

for (const { id } of MAP_LIST) checkGround(id);

/** A steep straight, as somewhere to put a car: { x, z, heading }, facing uphill. */
function steepest(map) {
  let best = { climb: 0 };
  for (const edge of map.edges.filter((e) => e.kind === 'road')) {
    for (let s = 1; s + 1 < edge.length; s += 0.25) {
      const [a, b] = [edge.path.at(s - 0.5), edge.path.at(s + 0.5)];
      const climb = map.heightAt(...b) - map.heightAt(...a);
      if (climb > best.climb && Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 1) < 0.001) best = { climb, x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
  }
  return best;
}

test('hills slow heavy vehicles, and can be felt', () => {
  const time = (model, down) => {
    const sim = new Sim({ map: 'hills' });
    sim.traffic = [];
    const car = sim.addCar({ name: 'a', model, program: { tick: [speed(40), follow] } });
    const { x, z, heading } = steepest(sim.map);
    Object.assign(car, { x, z, heading });
    if (down) Object.assign(car, { x: x + Math.sin(heading), z: z + Math.cos(heading), heading: heading + Math.PI });
    drive(sim, 0.7);
    return { mph: car.speed * 27, slope: car.sensors.slope };
  };
  for (const model of ['garbage-truck', 'tractor-shovel', 'sedan-cockpit']) {
    const [up, down] = [time(model, false), time(model, true)];
    assert.ok(up.slope > 15 && down.slope < -15, `${up.slope} ${down.slope}`);
    assert.ok(up.mph > 0 && up.mph < down.mph - 3, `${model}: ${up.mph} up, ${down.mph} down`);
  }
});

test('the town is flat', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a' });
  assert.ok(sim.map.flat);
  assert.equal(car.sensors.slope, 0);
});

test('a place that is not on the map is no destination, and does not stop the program', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [{ id: 'h', op: 'head', place: 'lighthouse' }, { id: 'g', op: 'goTo' }, speed(20), follow] } });
  drive(sim, 5);
  assert.equal(car.error, null);
  assert.equal(car.sensors.wayTo('lighthouse'), null);
});

test('a car cannot drive into the sea', () => {
  const sim = new Sim({ map: 'coast' });
  sim.traffic = [];
  const car = sim.addCar({ name: 'a', program: { tick: [speed(40)] } });
  for (const heading of [0, 1, 2, 3, 4, 5]) {
    Object.assign(car, { x: 10, z: 15.1, heading });
    drive(sim, 6, () => assert.ok(sim.map.cells.has(`${Math.round(car.x)},${Math.round(car.z)}`) || sim.map.heightAt(car.x, car.z) > -0.3));
  }
});
