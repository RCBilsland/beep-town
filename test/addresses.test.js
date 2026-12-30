// Addresses: every road has a name, every part of it a number, and a car can drive to any of them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { isAddress, squareAt } from '../src/sim/addresses.js';
import { mirrorText } from '../src/sim/sides.js';
import { compileBlocks, compileExample } from './advanced-checks.js';
import { visit, drive, bumps, offRoad, pushedIn, n, speed, follow } from './helpers.js';

const Blockly = await import('blockly/core');
const { setRoads } = await import('../src/blocks.js');
const headTo = (number, road) => ({ id: 'h', op: 'headTo', number: n(number), road });
const maps = MAP_LIST.map(({ id }) => mapFor(id));

test('no two roads have the same name, on any map, and none changes when left and right are swapped', () => {
  const names = maps.flatMap((m) => [...m.streets.map((s) => s.name), ...m.ringNames]);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) {
    assert.equal(mirrorText(name), name);
    assert.ok(name.length < 40 && !/^\d/.test(name));
  }
});

for (const map of maps) {
  test(`${map.id}: every piece of road is on a named one, and every number has somewhere to stop`, () => {
    for (const edge of map.edges.filter((e) => e.kind === 'road')) {
      for (let s = 0; s < edge.length; s += 0.25) assert.ok(map.addressAt(...edge.path.at(s)).away < 0.4, `${edge.path.at(s)}`);
    }
    for (const { name, numbers } of map.streets) {
      for (let i = 1; i <= numbers; i++) {
        const spots = map.spotsFor(`${i} ${name}`);
        assert.ok(spots.length >= 1 && spots.length <= 2, `${i} ${name}`);
        for (const { edge, s } of spots) assert.ok(s > 0.4 && edge.length - s > 0.4);
      }
      for (const wrong of [`0 ${name}`, `${numbers + 1} ${name}`, `01 ${name}`, name, `1 ${name}s`]) assert.equal(map.spotsFor(wrong), null, wrong);
    }
  });

  test(`${map.id}: numbers are odd on the left and even on the right, and lead back to where they came from`, () => {
    for (const { name, path, numbers } of map.streets) {
      for (let i = 1; i <= numbers; i++) {
        const s = (Math.floor((i - 1) / 2) + 0.5) * 0.5;
        const [x, z] = path.at(s);
        const cell = map.cells.get(`${Math.round(x)},${Math.round(z)}`);
        if (cell?.kind !== 'straight' || cell.bend) continue;
        const { dir } = path.nearest(x, z);
        const out = i % 2 ? 0.12 : -0.12;
        assert.equal(map.addressAt(x + dir[1] * out, z - dir[0] * out).address, `${i} ${name}`);
      }
    }
  });

  test(`${map.id}: every building has an address of its own, and the places can be found by theirs`, () => {
    const all = map.buildings.map((b) => b.address);
    assert.equal(new Set(all).size, all.length);
    for (const [id, { at }] of Object.entries(map.places)) {
      const { address, front } = map.buildings.find((b) => b.x === at[0] && b.z === at[1]);
      assert.ok(front, id);
      const [spot] = map.spotsFor(address);
      assert.ok(map.spots[id].some((s) => s.edge === spot.edge && Math.abs(s.s - spot.s) <= 0.3), `${id} ${address}`);
    }
  });

  test(`${map.id}: every point of the map can be described`, () => {
    for (let x = -1; x <= map.W + 1; x += 0.5) {
      for (let z = -1; z <= map.H + 1; z += 0.5) {
        const { kind, address } = map.lookAt(x, z);
        assert.ok(kind);
        assert.match(address, /^\d+[A-Z]* \S/);
      }
    }
  });
}

test('what is at a point: a place, a junction, a roundabout, a field and the sea', () => {
  const town = mapFor('town');
  assert.equal(town.lookAt(2, 6.97).place.name, 'school');
  assert.equal(town.lookAt(2, 6.97).address, '10 High Street');
  assert.deepEqual(town.lookAt(4, 0).roads.sort(), ['Oak Lane', 'Tunnel Road']);
  assert.equal(town.lookAt(4, 3).ring, 'Oak Roundabout');
  const field = mapFor('countryside').lookAt(2, 2);
  assert.deepEqual([field.kind, field.near], ['field', true]);
  assert.equal(mapFor('coast').lookAt(9, 13).kind, 'sea');
});

test('squares have letters across and numbers down, which are not mirrored', () => {
  const town = mapFor('town');
  assert.deepEqual([squareAt(town, 0, 0), squareAt(town, 8, 6), squareAt(town, 8, 6, true), squareAt(town, -2, 0)], ['A1', 'I7', 'A7', null]);
  assert.deepEqual([25, 26, 33, 52].map((x) => squareAt({ W: 60 }, x, 2)), ['Z3', 'AA3', 'AH3', 'BA3']);
});

test('text that is not an address is never taken for one', () => {
  for (const wrong of ['school', '', null, undefined, 5, '12', '12 ', '-1 High Street', '99999 High Street']) assert.ok(!isAddress(wrong), `${wrong}`);
});

for (const [id, list] of [['town', [[5, 'Mill Lane'], [6, 'Elm Lane'], [1, 'High Street'], [16, 'Hospital Road'], [4, 'Oak Lane']]],
  ['countryside', [[30, 'Farm Road'], [17, 'Willow Lane']]], ['city', [[21, 'Queen Street'], [40, 'King Street']]], ['coast', [[22, 'Causeway Road']]]]) {
  test(`${id}: a car drives from one address to the next, and stops cleanly at each`, () => {
    for (const side of ['left', 'right']) {
      const sim = new Sim({ map: id, side });
      sim.traffic = [];
      const car = sim.addCar({ name: 'a', program: { tick: [] } });
      for (const [number, road] of list) {
        const address = `${number} ${road}`;
        car.program = visit(25, headTo(number, road));
        const before = car.trip.stops.length;
        for (let i = 0; i < 200 && car.trip.stops.length === before; i++) drive(sim, 1);
        assert.equal(car.error, null);
        assert.equal(car.lastStop, address, `${side} ${address}`);
        assert.ok(sim.map.spotsFor(address).some(({ at }) => Math.hypot(at[0] - car.x, at[1] - car.z) < 0.8), address);
      }
      assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
    }
  });
}

test('an address that is not on the map is no destination, and does not stop the program', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: { tick: [headTo(99, 'High Street'), speed(20), follow] } });
  drive(sim, 1);
  assert.equal(car.error, null);
  assert.equal(car.sensors.wayTo(car.command.place), null);
  assert.ok(car.log[0].did.includes('look for 99 High Street, which is not on this map'));
  car.program = { tick: [headTo(-3, 'constructor'), speed(20), follow] };
  drive(sim, 1);
  assert.equal(car.error, null);
});

test('a place reached by its address still counts as that place', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: visit(25, headTo(10, 'High Street')) });
  drive(sim, 60);
  assert.deepEqual(car.trip.stops, ['school']);
});

test('the "Rules for a delivery" example takes one parcel after another', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: compileExample('rulesDelivery') });
  drive(sim, 90);
  assert.equal(car.error, null);
  assert.ok(car.trip.stops.length >= 3);
  car.trip.stops.forEach((stop, i) => assert.equal(stop, ['shop', '5 Mill Lane'][i % 2]));
  assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
});

test('the blocks about the last stop work with an address, even that of a named place', () => {
  const at = { fields: { NUMBER: 10, ROAD: 'High Street' } };
  const { rules, tick } = compileBlocks({ type: 'car_whenever_address', ...at, inputs: { DO: { block: { type: 'car_brake' } } } },
    { type: 'car_tick', inputs: { DO: { block: { type: 'controls_if', inputs: { IF0: { block: { type: 'car_last_address', ...at } }, DO0: { block: { type: 'car_brake' } } } } } } });
  assert.deepEqual([rules[0].when, rules[0].place, tick[0].branches[0].when.place], ['stopped', '10 High Street', '10 High Street']);
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: visit(25, headTo(10, 'High Street')) });
  drive(sim, 60);
  car.program = { tick, rules, events: [], start: [] };
  drive(sim, 1);
  assert.equal(car.error, null);
  assert.ok(car.log.at(-1).because.some((why) => why.includes('10 High Street')), JSON.stringify(car.log.at(-1)));
});

test('the "Drive to an address" example stops there, and a car knows which road it is on', () => {
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program: compileExample('address') });
  const roads = new Set();
  drive(sim, 60, () => roads.add(car.sensors?.road));
  assert.deepEqual(car.trip.stops, ['5 Mill Lane']);
  assert.equal(sim.map.addressAt(car.x, car.z).address, '5 Mill Lane');
  assert.ok(roads.has('Mill Lane') && roads.size > 1);
  assert.deepEqual([bumps(car), offRoad(car), pushedIn(car)], [0, 0, 0]);
});

test('a block keeps a road from another map, and offers those of the map in use', () => {
  const block = { type: 'car_head_address', fields: { ROAD: 'Gull Lane' }, inputs: { NUMBER: { block: { type: 'math_number', fields: { NUM: 3 } } } } };
  const { start } = compileBlocks({ type: 'car_start', inputs: { DO: { block } } });
  assert.deepEqual([start[0].op, start[0].road, start[0].number.v], ['headTo', 'Gull Lane', 3]);
  const workspace = new Blockly.Workspace();
  const offered = () => workspace.newBlock('car_on_road').getField('ROAD').getOptions(false).map(([name]) => name);
  assert.ok(offered().includes('Mill Lane') && !offered().includes('Gull Lane'));
  setRoads(mapFor('coast'));
  assert.ok(offered().includes('Gull Lane') && !offered().includes('Mill Lane'));
  setRoads(mapFor('town'));
});
