// The sounds as numbers: every vehicle has one, the loops join up, and the right ones are heard.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINES, SIRENS, RATE, engineLoop, roadLoop, sirenLoop, loopRevs, heard, shift, sirenOn } from '../src/engines.js';
import { nextGear, revsAt } from '../src/sim/gearbox.js';
import { VEHICLES } from '../src/sim/vehicles.js';

/** Strength of one note in a sound. */
function note(samples, hz) {
  let a = 0;
  let b = 0;
  samples.forEach((s, i) => { a += s * Math.cos((2 * Math.PI * hz * i) / RATE); b += s * Math.sin((2 * Math.PI * hz * i) / RATE); });
  return Math.hypot(a, b) / samples.length;
}

function checkLoop(samples, name) {
  let most = 0;
  let step = 0;
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Number.isFinite(samples[i]), name);
    most = Math.max(most, Math.abs(samples[i]));
    if (i) step = Math.max(step, Math.abs(samples[i] - samples[i - 1]));
  }
  assert.ok(most > 0.5 && most <= 1, `${name}: loud enough, without distorting`);
  assert.ok(Math.abs(samples[0] - samples.at(-1)) <= step, `${name}: no click where it joins`);
}

test('every vehicle has an engine, and every emergency vehicle a siren', () => {
  assert.deepEqual(Object.keys(ENGINES).sort(), Object.keys(VEHICLES).sort());
  assert.deepEqual(Object.keys(SIRENS).sort(), Object.keys(VEHICLES).filter((m) => VEHICLES[m].beacons).sort());
});

test('every loop is sound, and joins up with itself', () => {
  for (const e of new Set(Object.values(ENGINES))) checkLoop(engineLoop(e), `${e.cylinders} cylinders, ${e.body} Hz`);
  for (const kind of new Set(Object.values(SIRENS))) checkLoop(sirenLoop(kind), kind);
  checkLoop(roadLoop(), 'road');
});

test('no two vehicles have the same engine sound', () => {
  const kinds = Object.values(ENGINES).map((e) => JSON.stringify([e.cylinders, e.body, e.uneven, e.rattle]));
  assert.equal(new Set(kinds).size, kinds.length);
});

test('an engine sounds the note its cylinders and speed should make', () => {
  for (const model of ['sedan-cockpit', 'firetruck', 'race']) {
    const e = ENGINES[model];
    const firing = (loopRevs(e) / 120) * e.cylinders;
    const samples = engineLoop(e);
    assert.ok(note(samples, firing) > 3 * note(samples, firing * 1.27), model);
  }
});

test('engines rev up through the gears, and stay within their limits', () => {
  for (const [model, e] of Object.entries(ENGINES)) {
    let gear = 0;
    let changes = 0;
    for (let share = 0; share <= 1; share += 0.002) {
      const next = nextGear(e, gear, share);
      assert.ok(next >= gear, `${model}: never changes down while gaining speed`);
      if (next !== gear) changes++;
      gear = next;
      const revs = revsAt(e, gear, share);
      assert.ok(revs >= e.idle && revs <= e.red, model);
    }
    assert.equal(changes, e.gears - 1, `${model}: uses every gear`);
    // small changes of speed do not make it hunt between gears
    for (let share = 0.05; share < 1; share += 0.01) {
      const settled = nextGear(e, 0, share);
      assert.equal(nextGear(e, nextGear(e, settled, share + 0.004), share), nextGear(e, settled, share + 0.004), model);
    }
    for (let share = 1; share >= 0; share -= 0.002) gear = nextGear(e, gear, share);
    assert.equal(gear, 0, `${model}: back in first when stopped`);
  }
});

test('a siren sounds only while the lights flash, and stops once parked', () => {
  assert.ok(sirenOn({ model: 'ambulance', lights: true }, 0));
  assert.ok(sirenOn({ model: 'ambulance', lights: true }, 2), 'waiting at a junction');
  assert.ok(!sirenOn({ model: 'ambulance', lights: true }, 10), 'parked at the scene');
  assert.ok(!sirenOn({ model: 'ambulance', lights: false }, 0));
  assert.ok(!sirenOn({ model: 'taxi', lights: true }, 0));
});

test('the nearest vehicles are heard, with sirens first, and cars off the road never', () => {
  const at = (x, more) => ({ model: 'taxi', x, z: 0, ...more });
  const far = at(9, { model: 'police', lights: true });
  const all = [at(3), at(1), far, at(2), at(0.1, { off: true })];
  assert.deepEqual(heard(all, [0, 0, 0], 3), [far, all[1], all[3]]);
});

test('sounds rise in pitch when coming closer, and fall when going away', () => {
  assert.equal(shift(0), 1);
  assert.ok(shift(15) > 1.03 && shift(15) < 1.06);
  assert.ok(shift(-15) < 0.97);
  assert.ok(shift(1e6) < 1.2);
});
