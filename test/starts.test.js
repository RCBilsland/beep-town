// Trying a program from the other places where the traffic can start.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js';
import { challengesOn, progress } from '../src/challenges.js';
import { STARTS, firstProblem, startAfter } from '../src/starts.js';
import { brake, drive, exit, follow, speed, town, turn } from './helpers.js';
import { compileBlocks } from './advanced-checks.js';

/** Drives as the page does. Returns what the page sends to be checked, if the finish was clean. */
function finish(id, program, { map = 'town', shift = 0, each = () => {} } = {}) {
  const sim = new Sim({ map, trafficShift: shift });
  const car = sim.addCar({ name: 'a', program });
  const challenge = challengesOn(sim.map).find((c) => c.id === id);
  while (sim.time < 250 && !progress(challenge, car, sim.map).done) { sim.tick(); each(car); }
  const { done, clean } = progress(challenge, car, sim.map);
  assert.ok(done && clean, `${id} from ${shift}`);
  return { map, side: 'left', id, program, model: 'sedan-cockpit', seconds: sim.time, shift };
}

const careful = town(25, turn('left'), exit(2));
/** The same drive, repeated by the clock without looking at anything. */
function pattern() {
  const parts = [];
  finish('manners', careful, { each: ({ command, sensors }) => {
    if (parts.at(-1)?.brake !== command.brake) parts.push({ brake: command.brake, from: sensors.time });
  } });
  const doing = (part) => (part.brake ? brake : speed(25));
  const until = (v) => ({ op: 'compare', fn: 'LT', a: { op: 'time' }, b: { op: 'num', v } });
  const branches = parts.slice(1).map((next, i) => ({ when: until(next.from - 0.001), do: [doing(parts[i])] }));
  return { tick: [{ id: 'i', op: 'if', branches, else: [doing(parts.at(-1))] }, turn('left'), exit(2), follow] };
}

test('the usual start is first, and the button goes round them all', () => {
  assert.equal(STARTS[0], new Sim().trafficShift);
  let shift = STARTS[0];
  const seen = STARTS.map(() => (shift = startAfter(shift)));
  assert.deepEqual(seen, [...STARTS.slice(1), STARTS[0]]);
});

test('choosing a start moves the traffic, and a restart keeps it there', () => {
  const sim = new Sim();
  sim.addCar({ name: 'a' });
  const places = () => JSON.stringify(sim.traffic.map((v) => [v.x, v.z]));
  const all = STARTS.map((shift) => {
    sim.trafficShift = shift;
    sim.reset();
    const before = places();
    drive(sim, 5);
    assert.notEqual(places(), before);
    sim.reset();
    assert.equal(places(), before);
    return before;
  });
  assert.equal(new Set(all).size, STARTS.length);
});

test('a program that looks solves a challenge from every start, wherever it began', () => {
  for (const shift of STARTS) assert.equal(firstProblem(finish('manners', careful, { shift })), null);
});

test('a pattern that ignores the traffic is found out', () => {
  const problem = firstProblem(finish('manners', pattern()));
  assert.ok(STARTS.includes(problem.shift) && problem.shift !== 0);
  assert.ok(problem.faults.bumps + problem.faults.pushedIn > 0 || !problem.done);
});

test('the target time counts from the usual start only', () => {
  const gaps = finish('gaps', careful, { shift: STARTS[1] });
  const problem = firstProblem(gaps);
  assert.deepEqual([problem.shift, problem.slow, problem.done], [STARTS[0], true, true]);
  assert.equal(firstProblem({ ...gaps, shift: STARTS[0] }), null);
});

for (const [project, map, programs] of [
  ['first-drive', 'town', { '2-safe-gap': ['lap'], '3-into-town': ['town'] }],
  ['rules-of-the-road', 'countryside', { '1-speed-limit': ['signs'], '3-good-manners': ['manners'] }],
  ['special-delivery', 'park', { '3-school-run': ['school'], '4-round': ['camp'] }],
  ['station-taxi', 'railway', { '1-catch': ['catch', 'trains'] }],
  ['city-driver', 'city', { '1-lights': ['lights'], '2-give-way': ['lights'], '3-quickest': ['errands'] }],
]) {
  test(`${project}: its programs solve its challenges from every start, as its text says`, () => {
    for (const [name, ids] of Object.entries(programs)) {
      const file = new URL(`../projects/${project}/en/solutions/${name}.json`, import.meta.url);
      const { blocks } = JSON.parse(readFileSync(file, 'utf8'), (_, v) => (v?.shadow ? { block: v.shadow } : v));
      for (const id of ids) assert.equal(firstProblem(finish(id, compileBlocks(...blocks.blocks), { map })), null, `${name}, ${id}`);
    }
  });
}
