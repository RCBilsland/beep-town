import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, TICK } from '../src/sim/sim.js';
import { CHALLENGES as ALL, progress, suits } from '../src/challenges.js';
import { mapFor } from '../src/sim/maps.js';
import { less, turn, exit, follow, speed, town, gap, plan, judging, makeWay, answerCalls, visit, rounds, deliverTo, quickly } from './helpers.js';
import { compileExample } from './advanced-checks.js';

// the other maps' challenges are in map-checks.js
const CHALLENGES = ALL.filter((c) => suits(c, mapFor('town')));
const when = (count, yes, no) => ({ id: 'w', op: 'if', branches: [{ when: less('passed', count), do: [yes] }], else: [no] });
const oneOf = (count, yes, no) => ({ id: 'w', op: 'if', branches: [{ when: less('passed', count), do: yes }], else: no });
const rightTurns = oneOf(1, plan('left'), plan('right'));
// one answer to each challenge, using only what the blocks can do
const ANSWERS = {
  lap: gap(),
  signs: compileExample('signs'),
  town: town(25, turn('left'), exit(1)),
  manners: town(25, turn('left'), exit(2)),
  right: town(25, when(1, turn('left'), turn('right')), exit(2)),
  exits: town(25, turn('left'), when(3, exit(1), when(6, exit(2), exit(3)))),
  sides: town(25, turn('left'), exit(2)),
  tour: town(30, when(1, turn('left'), turn('right')), when(3, exit(3), when(6, exit(2), exit(1)))),
  gaps: judging(30, 1.2, ...plan('left'), exit(2)),
  way: makeWay(gap(follow, 25)),
  answer: answerCalls(25),
  school: visit(25, ...rounds('red', { red: 'school' })),
  parcels: visit(25, ...rounds('shop', { shop: 'blue', blue: 'yellow', yellow: 'red' })),
  'delivery-town': deliverTo('6 Elm Lane'),
  'round-town': deliverTo('12 Maple Avenue', '2 Mill Lane', '17 Tunnel Road'),
  'quick-town': quickly('17 Tunnel Road', '3 Tunnel Road', '22 Maple Avenue'),
  rights: judging(30, 1.5, rightTurns, exit(2)),
};

function attempt(challenge, program, trafficShift, seconds, model = challenge.vehicle) {
  const sim = new Sim({ trafficShift });
  const car = sim.addCar({ name: 'a', program, model });
  sim.setEmergencies(Boolean(challenge.emergencies), { answer: Boolean(challenge.vehicle) });
  for (let t = 0; t < seconds; t += TICK) {
    sim.tick();
    const p = progress(challenge, car, sim.map);
    if (p.done) return { ...p, seconds: Math.round(sim.time * 10) / 10 };
  }
  return progress(challenge, car, sim.map);
}

for (const c of CHALLENGES) {
  test(`"${c.name}" can be solved cleanly, wherever the traffic starts`, () => {
    const times = [0, 0.9, 1.8, 2.7, 3.6].map((shift) => {
      const p = attempt(c, ANSWERS[c.id], shift, 240);
      assert.ok(p.done && p.clean, `shift ${shift}: ${JSON.stringify(p)}`);
      assert.ok(!c.seconds || p.seconds <= c.seconds, `shift ${shift}: ${p.seconds} s`);
      return p.seconds;
    });
    console.log(c.id, 'seconds:', times.join(' '));
  });
}

// the page always starts the traffic in the first of these positions
test('"the way is clear" is too careful for the two junction challenges', () => {
  const find = (id) => CHALLENGES.find((c) => c.id === id);
  const gaps = attempt(find('gaps'), town(30, turn('left'), exit(2)), 0, 120);
  assert.ok(gaps.done && gaps.clean && gaps.seconds > find('gaps').seconds, `${gaps.seconds}`);
  for (const shift of [0, 0.9, 1.8, 2.7, 3.6]) {
    const rights = attempt(find('rights'), town(30, rightTurns, exit(2)), shift, 180);
    assert.ok(rights.done && rights.clean && rights.seconds > find('rights').seconds, `${rights.seconds}`);
  }
});

test('a timed challenge cannot be won by breaking the speed limit', () => {
  for (const c of CHALLENGES.filter((x) => x.seconds)) {
    const p = attempt(c, judging(40, 1.5, ...plan('left'), exit(2)), 0, 20);
    assert.equal(p.faults.speeding, 40);
    assert.ok(!p.clean);
    assert.equal(attempt(c, town(30, turn('left'), exit(2)), 0, 20).faults.speeding, 0);
  }
});

test('only the best order is quick enough for the quickest round, even in the fastest car', () => {
  const c = CHALLENGES.find((x) => x.id === 'quick-town');
  const orders = (left) => (left.length < 2 ? [left] : left.flatMap((one, i) => orders(left.filter((_, k) => k !== i)).map((rest) => [one, ...rest])));
  for (const model of ['sedan-cockpit', 'race-future']) {
    const times = orders(c.addresses).map((order) => attempt(c, quickly(...order), 0, 60, model)).map((p) => (p.done ? p.seconds : Infinity));
    assert.equal(times.filter((seconds) => seconds <= c.seconds).length, 1, `${model}: ${times}`);
  }
});

test('a parcel must be collected before it is delivered', () => {
  const c = CHALLENGES.find((x) => x.id === 'delivery-town');
  assert.ok(!attempt(c, visit(25, { id: 'h', op: 'headTo', number: { op: 'num', v: 6 }, road: 'Elm Lane' }), 0, 60).done);
});

test('the first example does not solve any challenge', () => {
  for (const c of CHALLENGES) {
    const p = attempt(c, { tick: [speed(30), follow] }, 0, 90);
    assert.ok(!(p.done && p.clean), c.id);
  }
});

test('each challenge starts with nothing done', () => {
  const car = new Sim().addCar({ name: 'a' });
  for (const c of CHALLENGES) {
    const p = progress(c, car, mapFor('town'));
    assert.ok(p.clean && p.goals.every((g) => !g.met));
  }
});
