// Bridges, single track roads and one way roads.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { bumps, drive, follow, gap, offRoad, pushedIn, speed, town, turn, exit } from './helpers.js';

const [NORTH, EAST, SOUTH] = [Math.PI, Math.PI / 2, 0];
const maps = MAP_LIST.map(({ id }) => mapFor(id));

/** Empty roads with cars put in place: [model, x, z, heading, program]. */
function world(map, cars, side) {
  const sim = new Sim({ map, side });
  sim.traffic = [];
  const made = cars.map(([model, , , , program]) => sim.addCar({ name: model, model, program }));
  cars.forEach(([, x, z, heading], i) => Object.assign(made[i], { x, z, heading, up: undefined, edge: null, before: { x, z, heading } }));
  return [sim, ...made];
}
const clean = (car) => assert.deepEqual([car.error, bumps(car), offRoad(car), pushedIn(car)], [null, 0, 0, 0], car.name);

test('between them the larger maps have bridges over roads, rivers and the sea, single track roads and one way roads', () => {
  const having = (has) => maps.filter(has).map((m) => m.id);
  assert.deepEqual(having((m) => m.decks.some((d) => d.over.length)), ['city', 'desert']);
  assert.deepEqual(having((m) => m.decks.some((d) => d.sea)), ['coast', 'circuit']);
  assert.deepEqual(having((m) => [...m.cells.values()].some((c) => c.mark === 'b')), ['countryside', 'industrial']);
  assert.deepEqual(having((m) => m.edges.some((e) => e.against)), ['countryside', 'hills']);
  assert.deepEqual(having((m) => m.edges.some((e) => e.oneWay)), ['city', 'harbour', 'railway', 'circuit']);
});

test('a bridge is high enough for every vehicle to go under it, and gentle enough to climb', () => {
  const tallest = Math.max(...Object.values(VEHICLES).map((v) => v.height));
  for (const { decks, surfaceAt, heightAt } of maps) {
    for (const { axis, at, from, to, over } of decks) {
      const height = (a) => surfaceAt(...(axis ? [at, a] : [a, at]), true);
      for (const c of over) assert.ok(height(c) - heightAt(...(axis ? [at, c] : [c, at])) - 0.2 > tallest);
      for (let a = from; a < to - 0.1; a += 0.1) assert.ok(Math.abs(height(a + 0.1) - height(a)) < 0.029, `${a}`);
    }
  }
});

test('vehicles on a bridge and under it do not see, hold up or touch each other', () => {
  for (const side of ['left', 'right']) {
    const stop = { tick: [speed(0)] };
    const [sim, above, below, passing] = world('desert', [
      ['firetruck', 18.125, 8.12, SOUTH, stop], ['firetruck', 18, 8.125, -EAST, stop], ['taxi', 18.125, 5.2, SOUTH, { tick: [speed(20), follow] }],
    ], side);
    drive(sim, 0.5);
    assert.deepEqual([above.up, below.up], [true, false]);
    assert.ok(above.sensors.ahead === 8 && below.sensors.ahead === 8);
    assert.deepEqual([bumps(above), bumps(below)], [0, 0]);
    above.program = { tick: [speed(20), follow] };
    let climbed = 0;
    drive(sim, 5, () => {
      climbed = Math.max(climbed, passing.sensors.slope);
      assert.ok(passing.sensors.near.ahead?.who !== passing.sensors.near.oncoming?.who || !passing.sensors.near.ahead);
    });
    assert.ok(passing.z > 8.6 && climbed > 20, `${passing.z} ${climbed}`);
    [above, below, passing].forEach(clean);
  }
});

test('two vehicles on the same bridge do see each other, and one waiting to climb it sees one just on it', () => {
  const [sim, front, back] = world('desert', [['taxi', 18.125, 6, SOUTH, { tick: [speed(0)] }], ['taxi', 18.125, 5.2, SOUTH, { tick: [speed(0)] }]]);
  drive(sim, 0.2);
  assert.deepEqual([front.up, back.up], [true, false]);
  assert.ok(back.sensors.ahead < 2);
});

test('railings keep a careless car on a bridge, and nobody drives through the ramps below', () => {
  for (const heading of [0.4, 0.9, 1.3, 2.2, 3.4, 5]) {
    const [sim, car] = world('coast', [['race', 9.5, 14.95, heading, { tick: [speed(40)] }]]);
    drive(sim, 5, () => {
      assert.ok(sim.map.cells.has(`${Math.round(car.x)},${Math.round(car.z)}`) || sim.map.heightAt(car.x, car.z) > -0.3, `${car.x}, ${car.z}`);
    });
  }
  const [sim, car] = world('desert', [['taxi', 18.3, 7.6, SOUTH, { tick: [speed(20)] }]]);
  Object.assign(car, { x: 18.2, z: 8, up: false });
  drive(sim, 5, () => assert.ok(!car.up));
  assert.ok(car.z < 8.6);
});

test('vehicles take turns on a single track road, whichever arrives first', () => {
  for (const side of ['left', 'right']) {
    for (const [a, b] of [['taxi', 'taxi'], ['firetruck', 'tractor-shovel'], ['garbage-truck', 'race']]) {
      for (const late of [0, 0.8, 1.6, 2.6]) {
        const [sim, down, up] = world('countryside', [[a, 8.125, 8.1, SOUTH, town(20)], [b, 7.875, 13 + late * 0.35, NORTH, town(20)]], side);
        let both = 0;
        drive(sim, 16, () => { if (down.edge?.against && up.edge?.against) both++; });
        assert.equal(both, 0, `${a} and ${b}`);
        clean(down);
        clean(up);
        assert.ok(down.z > 12 && up.z < 10 || down.passed || up.passed, `${down.z} ${up.z}`);
      }
    }
  }
});

test('a car that does not wait at a single track road is told that the way was not clear', () => {
  const [sim, down, up] = world('countryside', [['taxi', 8.125, 9.2, SOUTH, { tick: [speed(15), follow] }], ['taxi', 7.875, 11.7, NORTH, { tick: [speed(0)] }]]);
  drive(sim, 1);
  assert.equal(up.sensors.clear, false);
  assert.ok(up.sensors.signs.warned.includes('narrow'));
  assert.equal(up.sensors.junction < 3 && !up.sensors.ways.left && !up.sensors.ways.right, true);
  assert.equal(down.passed, 0);          // it is not counted as a junction
});

test('nobody can turn the wrong way into a one way road', () => {
  const city = mapFor('city');
  const roads = city.edges.filter((e) => e.oneWay);
  assert.equal(roads.length, 2);
  for (const road of roads) {
    const [x, z] = road.path.at(road.length / 2);
    const { dir } = road.path.nearest(x, z);
    assert.equal(city.findEdge(x, z, -dir[0], -dir[1]), null);
    assert.ok(!city.roomToStop(road, road.length / 2, 0.5));
    assert.ok(city.noEntry.some(({ at }) => Math.hypot(at[0] - road.path.at(road.length)[0], at[1] - road.path.at(road.length)[1]) < 0.6));
  }
  // heading east along Theatre Street, there is no left turn into Garden Street
  const [sim, car] = world('city', [['taxi', 14.4, 8.875, EAST, town(20, turn('left'), exit(2))]]);
  drive(sim, 0.2);
  assert.deepEqual(car.sensors.ways, { left: false, straight: true, right: true });
  drive(sim, 5);
  assert.ok(car.x > 16.6 && car.z > 8.5, 'it goes straight on');
  clean(car);
});

test('no road passes over itself, and each lane of a bridge is at one height', () => {
  for (const map of maps) {
    for (const { axis, at, over } of map.decks) {
      for (const c of over) {
        const [x, z] = axis ? [at, c] : [c, at];
        const near = map.edges.filter((e) => e.path.nearest(x, z, 0.2).d < 0.2);
        assert.equal(near.length, 4, map.id);
        assert.deepEqual(near.map((e) => {
          const n = e.path.nearest(x, z);
          return map.laneHeight(n.x, n.z, n.dir) - map.heightAt(n.x, n.z) > 0.5;
        }).filter(Boolean).length, 2);
      }
    }
  }
});

test('a car on a bridge knows which of the two roads it is on', () => {
  const [sim, above, below] = world('desert', [['taxi', 18.125, 8, SOUTH, { tick: [speed(0)] }], ['taxi', 18, 8.125, -EAST, { tick: [speed(0)] }]]);
  drive(sim, 0.2);
  assert.deepEqual([above.sensors.road, below.sensors.road], ['Mirage Road', 'Lizard Road']);
  assert.equal(sim.map.lookAt(18, 8).kind, 'bridge');
  assert.equal(mapFor('countryside').lookAt(5, 4).kind, 'river');
});
