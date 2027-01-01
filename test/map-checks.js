// Solving each map's challenges, and filling it with cars.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { challengesOn, progress } from '../src/challenges.js';
import { STARTS } from '../src/starts.js';
import { mapFor } from '../src/sim/maps.js';
import { answerCalls, brake, bumps, drive, follow, gap, head, less, makeWay, offRoad, pushedIn, rounds, speed, deliverTo, town, turn, exit, visit } from './helpers.js';
import { compileExample } from './advanced-checks.js';

/** Left at the first junction, then right at the rest. */
const leftThenRight = { id: 'w', op: 'if', branches: [{ when: less('passed', 1), do: [turn('left')] }], else: [turn('right')] };
const ANSWERS = {
  lap: gap(),
  signs: compileExample('signs'),
  lights: compileExample('lights'),
  manners: town(25, turn('left'), exit(2)),
  right: town(25, leftThenRight, exit(2)),
  way: makeWay(gap(follow, 25)),
  answer: answerCalls(25),
  school: visit(25, ...rounds('red', { red: 'school' })),
  parcels: visit(25, ...rounds('shop', { shop: 'blue', blue: 'yellow', yellow: 'red' })),
  harvest: visit(25, ...rounds('farm', { farm: 'shop', shop: 'school' })),
  summit: visit(25, ...rounds('lookout', { lookout: 'hospital' })),
  errands: visit(25, ...rounds('hall', { hall: 'hospital', hospital: 'school' })),
  light: visit(25, ...rounds('shop', { shop: 'lighthouse' })),
  trains: town(25, turn('left'), exit(2)),
  cargo: visit(25, ...rounds('shop', { shop: 'docks' })),
  toys: visit(25, ...rounds('factory', { factory: 'shop' })),
  catch: visit(25, ...rounds('blue', { blue: 'station' })),
  camp: visit(25, ...rounds('shop', { shop: 'campsite' })),
  keeper: visit(25, ...rounds('shop', { shop: 'lighthouse' })),
  crossing: visit(25, ...rounds('services', { services: 'hospital', hospital: 'school' })),
};

/** Nobody has seen a map from a code, so there are several sensible programs to try on one, as someone would. */
const slower = { tick: [{ id: 'i', op: 'if', branches: [{ when: { op: 'or', a: less('ahead', 3), b: less('shut', 3) }, do: [brake] }, { when: less('limit', 25), do: [speed(20)] }], else: [speed(25)] }, follow] };
const lefts = (n) => ({ id: 'w', op: 'if', branches: [{ when: less('passed', n), do: [turn('left')] }], else: [turn('right')] });
/** Round and round between some places or addresses. */
const between = (...stops) => visit(25, ...rounds(stops[0], Object.fromEntries(stops.map((stop, i) => [stop, stops[(i + 1) % stops.length]]))));
const tours = [between('red', 'blue', 'yellow', 'school', 'shop', 'hospital'), between('shop', 'red', 'hospital', 'school', 'blue', 'yellow'), between('red', 'school')];
/** To the address in the brief, and back from somewhere else. */
const backAndForth = ({ gaps }) => ['shop', 'red', 'school'].map((place) => between(gaps.address, place));
/** Back and forth between two roads that meet at some traffic lights. */
const acrossLights = (_, map) => {
  const lit = map.edges.filter((e) => e.kind === 'road' && e.light);
  const near = (e) => map.addressAt(...e.path.at(Math.max(0.6, e.length - 1.5))).address;
  return lit.slice(1).filter((e) => near(e) !== near(lit[0])).slice(0, 3).map((e) => between(near(lit[0]), near(e)));
};
const OTHERS = {
  lights: (c, map) => [...tours, ...acrossLights(c, map)],
  ring: [town(25, turn('left'), exit(2)), town(25, turn('left'), exit(1)), town(25, turn('right'), exit(2)), ...tours],
  oneway: backAndForth,
  turns: backAndForth,
  lap: [gap(follow, 25)],
  signs: [slower],
  trains: [gap(follow, 25)],
  right: [town(25, lefts(2), exit(2)), town(25, lefts(3), exit(3)), town(25, turn('right'), exit(1)), town(25, turn('right'), exit(3))],
};

export function checkMap(id) {
  const map = mapFor(id);

  for (const c of challengesOn(map)) {
    test(`${id}: "${c.name}" can be solved cleanly`, () => {
      const first = ANSWERS[c.id] ?? (c.addresses && deliverTo(...c.addresses));
      const others = map.made ? OTHERS[c.id] ?? [] : [];
      const programs = [...(first ? [first] : []), ...(typeof others === 'function' ? others(c, map) : others)];
      const attempt = (program) => STARTS.map((trafficShift) => {
        const sim = new Sim({ map: id, trafficShift });
        const car = sim.addCar({ name: 'a', program, model: c.vehicle });
        sim.setEmergencies(Boolean(c.emergencies), { answer: Boolean(c.vehicle) });
        while (sim.time < 300 && !(sim.ticks % 6 === 0 && progress(c, car, map).done)) sim.tick();
        const p = progress(c, car, map);
        assert.ok(p.done && p.clean, `shift ${trafficShift}: ${JSON.stringify(p)} ${car.error} ${car.trip.stops}`);
        return Math.round(sim.time);
      });
      let times = null;
      const wrong = [];
      for (const program of programs) {
        try { times = attempt(program); break; } catch (e) { if (!(e instanceof assert.AssertionError)) throw e; wrong.push(e.message); }
      }
      assert.ok(times, wrong.join('\n'));
      console.log(id, c.id, 'seconds:', times.join(' '));
    });
  }

  test(`${id}: a full world keeps moving, without bumps`, () => {
    const sim = new Sim({ map: id });
    const places = Object.keys(map.places);
    const ways = [['straight', 2], ['left', 1], ['right', 3], ['right', 2], ['left', 3], ['straight', 1]];
    const cars = Array.from({ length: map.most }, (_, i) => {
      const [way, n] = ways[i % ways.length];
      const program = i % 3 ? town(22 + (i % 4) * 2, turn(way), exit(n)) : visit(25, head(places[(i / 3) % places.length]));
      const car = { name: `c${i}`, model: 'sedan-cockpit', program };
      for (let k = 0; !sim.enter(car); k++) { assert.ok(k < 30 / TICK, 'there is never space'); sim.tick(); }
      return car;
    });
    drive(sim, 100, () => {
      if (sim.ticks % 60) return;
      for (const car of cars) {          // on to the next place
        const { place } = car.command;
        if (place && car.lastStop === place) car.program = visit(25, head(places[(places.indexOf(place) + 1) % places.length]));
      }
      for (const v of sim.vehicles) assert.ok(sim.time - v.movedAt < 45, `${v.name ?? v.model} is stuck at ${v.x}, ${v.z}`);
    });
    for (const car of cars) assert.deepEqual([car.error, bumps(car), offRoad(car), pushedIn(car)], [null, 0, 0, 0], car.name);
    assert.ok(cars.reduce((t, c) => t + c.trip.stops.length, 0) >= 4);
  });
}
