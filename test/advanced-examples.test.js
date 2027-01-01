import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { drive, bumps, offRoad, pushedIn } from './helpers.js';
import { compileExample, compileBlocks } from './advanced-checks.js';
import { CHALLENGES, progress } from '../src/challenges.js';

function results(program, seconds) {
  return [0, 0.9, 1.8, 2.7, 3.6].map((trafficShift) => {
    const sim = new Sim({ trafficShift });
    const car = sim.addCar({ name: 'a', program });
    let warned = 0;
    let watch = null;
    drive(sim, seconds, () => { if (car.watch && car.watch !== watch) warned++; watch = car.watch; });
    assert.equal(car.error, null);
    assert.deepEqual([bumps(car), pushedIn(car), offRoad(car)], [0, 0, 0], `shift ${trafficShift}`);
    return { passed: car.passed, laps: car.laps.length, warned };
  });
}

test('"Judge the gap yourself" gives way safely without "the way is clear"', () => {
  const program = compileExample('judge');
  assert.ok(!JSON.stringify(program).includes('"clear"'));
  const all = results(program, 120);
  assert.ok(all.every((r) => r.passed >= 15), JSON.stringify(all));
  // it takes safe gaps that "the way is clear" would refuse, and is not marked down for it
  assert.ok(all.some((r) => r.warned > 0), JSON.stringify(all));
});

test('"Watch other vehicles" drives cleanly and comments on what it sees', () => {
  const program = compileExample('lookout');
  assert.ok(results(program, 80).every((r) => r.passed >= 6));
  const comments = (on, trafficShift) => {
    const sim = new Sim({ trafficShift });
    sim.setEmergencies(on);
    const car = sim.addCar({ name: 'a', program });
    const said = new Set();
    drive(sim, 120, () => said.add(car.said));
    return [...said].filter(Boolean).sort();
  };
  assert.deepEqual(comments(false, 2.7), ['They are turning left', 'They are turning right']);
  assert.ok(comments(true, 0).includes('Flashing lights near me!'));
});

test('"Judge the gap yourself" needs improving to solve "Mind the gap"', () => {
  const challenge = CHALLENGES.find((c) => c.id === 'gaps');
  const finish = (program) => {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program });
    while (sim.time < 120 && !progress(challenge, car, sim.map).done) sim.tick();
    assert.ok(progress(challenge, car, sim.map).clean);
    return sim.time;
  };
  assert.ok(finish(compileExample('judge')) > challenge.seconds);
  assert.ok(finish(compileExample('judge', (text) => text.replaceAll('"NUM":25', '"NUM":30'))) < challenge.seconds);
});

test('"Drive with the pedals" gives clean laps', () => {
  assert.ok(results(compileExample('pedals'), 80).every((r) => r.laps >= 2));
});

test('"Make your own functions" drives cleanly, and slower when the roundabout is next', () => {
  const program = compileExample('functions');
  assert.deepEqual(Object.keys(program.functions).sort(), ['I must stop', 'drive carefully']);
  assert.ok(results(program, 120).every((r) => r.passed >= 12));
  const sim = new Sim();
  const car = sim.addCar({ name: 'a', program });
  const speeds = { true: new Set(), false: new Set() };
  drive(sim, 120, () => { if (car.sensors && !car.command.brake) speeds[car.sensors.roundabout].add(car.command.mph); });
  assert.deepEqual([[...speeds.true], [...speeds.false]], [[15], [25]]);
});

test('the emergency blocks compile to what the car understands', () => {
  const program = compileBlocks({ type: 'car_tick', inputs: { DO: { block: {
    type: 'controls_if',
    inputs: {
      IF0: { block: { type: 'car_called' } },
      DO0: { block: { type: 'car_go_to', next: { block: {
        type: 'controls_if',
        inputs: {
          IF0: { block: { type: 'car_advice', fields: { WAY: 'exit3' } } },
          DO0: { block: { type: 'car_speed', inputs: { MPH: { block: { type: 'car_to_emergency' } } } } },
        },
      } } } },
    },
  } } } });
  const text = JSON.stringify(program);
  for (const part of ['"op":"called"', '"op":"goTo"', '"op":"advice","way":"exit3"', '"op":"toEmergency"']) assert.ok(text.includes(part), `${part} in ${text}`);
});
