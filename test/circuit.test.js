// The race track: one way round, a start and a stop in the pits, lap times, and nothing else to do.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { challengesOn, cleanLaps, progress } from '../src/challenges.js';
import { bumps, drive, follow, giveWay, head, less, brake, offRoad, pushedIn, speed, turn } from './helpers.js';
import { compileExample } from './advanced-checks.js';

const map = mapFor('circuit');
const [LAPS] = challengesOn(map);
const whole = map.lanes[1].length;
const or = (a, b) => ({ op: 'or', a, b });
/** Drives at one speed, and goes back to the pits once it has gone through this many junctions. */
const race = (mph, junctions = 1) => ({ tick: [
  { id: 'p', op: 'if', branches: [{ when: less('passed', junctions), do: [{ id: 'i', op: 'if', branches: [{ when: giveWay, do: [brake] }], else: [speed(mph)] }] }], else: [
    head('pits'), { id: 'j', op: 'if', branches: [{ when: or(less('toPlace', 2), giveWay), do: [brake] }], else: [speed(mph)] },
  ] },
  follow,
] });
const alone = (program, more = {}) => {
  const sim = new Sim({ map: 'circuit', ...more });
  return [sim, sim.addCar({ name: 'a', program, model: more.model })];
};
const finish = (sim, car, seconds = 330) => { while (sim.time < seconds && !car.error && !progress(LAPS, car, map).done) sim.tick(); };

test('lap times are the only challenge there, and only there', () => {
  assert.deepEqual(challengesOn(map).map((c) => c.id), ['laps']);
  for (const { id } of MAP_LIST) if (id !== 'circuit') assert.ok(challengesOn(mapFor(id)).every((c) => !c.laps), id);
  assert.equal(new Sim({ map: 'circuit' }).traffic.length, 0);
});

test('it is the largest map, with every kind of landscape', () => {
  for (const { id } of MAP_LIST) if (id !== 'circuit') assert.ok(whole > mapFor(id).lanes[1].length, id);
  const seen = new Set();
  for (let s = 0; s < whole; s += 0.5) seen.add(map.paintAt(...map.lanes[1].at(s)) ?? 'grass');
  assert.deepEqual([...seen].sort(), ['autumn', 'grass', 'sand', 'snow']);
  assert.ok(map.tunnels.length && map.decks.some((d) => d.sea));
});

test('nobody can drive round it the wrong way', () => {
  for (const { kind, path } of map.edges) {
    if (kind !== 'road') continue;
    const [x, z] = path.at(path.length / 2);
    const { dir } = path.nearest(x, z);
    assert.equal(map.findEdge(x, z, -dir[0], -dir[1]), null);
  }
  const [sim, car] = alone({ tick: [turn('right'), speed(25), follow] });
  drive(sim, 30);
  assert.ok(car.passed >= 1 && car.x > 32, `${car.x}`);
  assert.deepEqual([bumps(car), offRoad(car)], [0, 0]);
});

for (const side of ['left', 'right']) {
  test(`driving on the ${side}, a car starts in the pits, does a lap and stops in the pits`, () => {
    const [sim, car] = alone(race(35), { side });
    assert.ok(map.edges.find((e) => e.oneWay).path.nearest(car.x, car.z).d < 0.01);
    finish(sim, car);
    assert.ok(progress(LAPS, car, map).done, `${car.error} ${car.x} ${car.z}`);
    assert.deepEqual([car.laps.length, cleanLaps(car).length, car.trip.stops, bumps(car), offRoad(car), pushedIn(car)], [1, 1, ['pits'], 0, 0, 0]);
    assert.ok(car.speed < 0.05);
  });
}

test('laps are timed from line to line, and agree with the distance and speed', () => {
  const [sim, car] = alone({ tick: [speed(25), follow] });
  while (car.laps.length < 2 && sim.time < 700) sim.tick();
  const [, flying] = car.laps;
  const fast = 25 / 27;
  assert.ok(Math.abs(flying.seconds - whole / fast) < whole / fast * 0.03, `${flying.seconds} ${whole / fast}`);
  assert.ok(flying.seconds % TICK > 1e-6, 'to a part of a tick');
});

test('a lap with a mistake does not count, but the next one can', () => {
  const [sim, car] = alone({ tick: [speed(35), follow] });
  while (car.lap.distance < 30) sim.tick();
  car.lap.offRoad = 0.5;
  while (!car.laps.length && sim.time < 400) sim.tick();
  assert.deepEqual([car.laps.length, cleanLaps(car).length, progress(LAPS, car, map).goals[0].met], [1, 0, false]);
  while (car.laps.length < 2 && sim.time < 700) sim.tick();
  assert.equal(cleanLaps(car).length, 1);
});

test('crossing the line without going round is not a lap', () => {
  const [sim, car] = alone({ tick: [speed(20), follow] });
  for (let i = 0; i < 3; i++) {
    drive(sim, 6);
    assert.equal(car.lap.timed, true);
    const [x, z] = map.circuit.boxes[0];
    Object.assign(car, { x, z, edge: null });
  }
  drive(sim, 6);
  assert.equal(car.laps.length, 0);
});

test('the "Rules for a lap" example does the challenge', () => {
  const [sim, car] = alone(compileExample('rulesLap'));
  finish(sim, car);
  assert.ok(progress(LAPS, car, map).done && car.trip.stops.join() === 'pits', `${car.error} ${car.x} ${car.z} ${JSON.stringify(car.laps)}`);
});

test('there is a box in the pits for every car of a shared world, and they can all race', () => {
  assert.ok(map.circuit.boxes.length >= map.most);
  for (const [x] of map.circuit.boxes) assert.ok(x < map.circuit.line[0], 'a car that starts beyond the line has to go round before its first lap');
  const sim = new Sim({ map: 'circuit' });
  const program = { tick: [{ id: 'i', op: 'if', branches: [{ when: or(less('ahead', 2), giveWay), do: [brake] }], else: [speed(30)] }, follow] };
  const cars = Array.from({ length: map.most }, (_, i) => ({ name: `c${i}`, model: 'sedan-cockpit', program }));
  for (const car of cars) assert.ok(sim.enter(car), car.name);
  assert.equal(sim.enter({ name: 'late', model: 'sedan-cockpit', program }), false);
  drive(sim, 60);
  for (const car of cars) assert.deepEqual([car.error, bumps(car), offRoad(car), pushedIn(car), car.passed > 0, car.lap.timed], [null, 0, 0, 0, true, true], car.name);
});
