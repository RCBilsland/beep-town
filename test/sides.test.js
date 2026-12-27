// Driving on the right is the mirror image of driving on the left.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MAP_LIST } from '../src/sim/maps.js';
import { mirrorProgram, mirrorText } from '../src/sim/sides.js';
import { CHALLENGES, challengesFor } from '../src/challenges.js';
import { answerCalls, drive, exit, follow, gap, giveWay, head, judging, makeWay, n, plan, readRoute, speed, town, turn, visit } from './helpers.js';

const PROGRAMS = {
  'turning across the traffic': town(25, turn('right'), exit(3)),
  'judging gaps': judging(28, 1.5, ...plan('right'), exit(1)),
  'its own steering': gap({ id: 's', op: 'steer', v: { op: 'math', fn: 'MULTIPLY', a: { op: 'lane' }, b: n(1.5) } }, 25),
  'driving to a place': visit(25, head('yellow')),
  'keeping to the side, and its own signals': { tick: [
    { id: 'i', op: 'if', branches: [{ when: giveWay, do: [{ id: 'b', op: 'brake' }] }], else: [speed(20)] },
    turn('left'), { id: 'w', op: 'signal', way: 'right' }, { id: 'k', op: 'keep', side: 'left' },
  ] },
  'making way': [makeWay(town(25, turn('left'))), { answer: false }],
  'answering calls': [answerCalls(28, readRoute), { answer: true }, 'ambulance'],
};
const state = (sim) => sim.vehicles.map((v) => [v.x, v.z, v.heading, v.speed, v.signal, v.side]);

for (const { id: map, name } of MAP_LIST) {
  test(`${name}: a mirrored program drives the same way on the right`, () => {
    for (const [what, setup] of Object.entries(PROGRAMS)) {
      const [program, calls, model] = [setup].flat();
      const [left, right] = ['left', 'right'].map((side) => {
        const sim = new Sim({ map, side });
        sim.addCar({ name: 'a', model, program: side === 'left' ? program : mirrorProgram(program) });
        if (calls) sim.setEmergencies(true, calls);
        return sim;
      });
      for (let i = 0; i < 80; i++) {
        drive(left, 0.5);
        drive(right, 0.5);
        assert.deepEqual(state(right), state(left), `${what}, after ${left.time.toFixed(1)} s`);
      }
      const [a, b] = [left.cars[0], right.cars[0]];
      assert.equal(a.error, null);
      assert.ok(a.trip.fastest > 5, `${what}: it moved`);
      assert.deepEqual([b.trip, b.lap, b.passed], [a.trip, a.lap, a.passed], what);
      assert.deepEqual(b.log.map((l) => l.did.map(mirrorText)), a.log.map((l) => l.did), what);
    }
  });
}

test('left and right mean what a driver sees, whichever side they drive on', () => {
  const on = (side, way) => {
    const sim = new Sim({ side });
    const car = sim.addCar({ name: 'a', program: town(20, turn(way)) });
    while (!car.edge || car.edge.kind === 'road') sim.tick();
    return { sim, car };
  };
  // at first every side road is on the near side, so only that turn is offered
  assert.deepEqual([on('left', 'left').car.edge.name, on('left', 'right').car.edge.name], ['left', 'straight on']);
  assert.deepEqual([on('right', 'right').car.edge.name, on('right', 'left').car.edge.name], ['left', 'straight on']);
  const { sim, car } = on('right', 'right');
  assert.equal(car.signal, 'left');      // drawn mirrored, so it is the lamp on the right that flashes
  drive(sim, 0.4);
  assert.ok(car.sensors.bend > 0 || car.sensors.lane > 0, 'a right turn is more than 0');
});

test('pulling over is to the edge of the road on either side', () => {
  for (const side of ['left', 'right']) {
    const sim = new Sim({ side });
    const car = sim.addCar({ name: 'a', program: { tick: [{ id: 'p', op: 'pull' }] } });
    for (let i = 0; i < 60 && !car.sensors.pulledOver; i++) drive(sim, 0.5);
    assert.ok(car.sensors.pulledOver && car.lateral > 0.08, side);
    const { keep } = car.sensors;
    assert.ok(side === 'left' ? keep.right > keep.left : keep.left < keep.right);
  }
});

test('challenges and saved programs can be worded for the other side', () => {
  assert.equal(mirrorText('Turn right, then left. Left is not leftover.'), 'Turn left, then right. Right is not leftover.');
  const saved = { type: 'car_turn', id: 'left', fields: { WAY: 'left' }, extraState: { hasElse: true }, inputs: { N: 1, T: null } };
  assert.deepEqual(mirrorProgram(saved), { ...saved, fields: { WAY: 'right' } });
  assert.deepEqual(mirrorProgram(mirrorProgram(saved)), saved);
  const named = (side) => challengesFor(side).find((c) => c.id === 'right');
  assert.deepEqual([named('left').name, named('right').name, named('right').goals[0].text], ['Three right turns', 'Three left turns', 'Left turns']);
  assert.deepEqual(challengesFor('right').map((c) => c.id), CHALLENGES.map((c) => c.id));
});
