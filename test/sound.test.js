// The sounds as numbers: every vehicle has one, the loops join up, and the right ones are heard.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ENGINES, RECORDED, RECORDED_SIRENS, LEAD, SIRENS, hurry, soar, RATE, crashLoudness, engineLoop, roadLoop, sirenLoop, loopRevs, heard, loudness, shift, sirenOn } from '../src/engines.js';
import { RAIL, alarmsHeard, hornDue, hornOf, railSounds, trainSound, trainsHeard } from '../src/railsounds.js';
import { Sim, TICK } from '../src/sim/sim.js';
import { MAP_LIST, mapFor } from '../src/sim/maps.js';
import { crossingAt, trainsAt } from '../src/sim/railways.js';
import { nextGear, revsAt, topSpeed } from '../src/sim/gearbox.js';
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

test('every emergency vehicle has a recording of its own siren', () => {
  assert.deepEqual(Object.keys(RECORDED_SIRENS).sort(), Object.keys(SIRENS).sort());
  const files = Object.values(RECORDED_SIRENS).map(({ file }) => file);
  assert.equal(new Set(files).size, files.length);
  for (const { file, seconds, gain } of Object.values(RECORDED_SIRENS)) {
    assert.ok(existsSync(new URL(`../public/sounds/${file}.mp3`, import.meta.url)), file);
    assert.ok(seconds > 4 * LEAD && gain >= 1 && gain <= 3.5, file);
  }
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

test('every engine has a recording, and every recording its file', () => {
  assert.deepEqual(Object.keys(RECORDED).sort(), Object.keys(ENGINES).filter((m) => !ENGINES[m].electric).sort());
  for (const [model, { file, seconds, revs, pitch }] of Object.entries(RECORDED)) {
    assert.ok(existsSync(new URL(`../public/sounds/${file}.mp3`, import.meta.url)), file);
    assert.ok(seconds > 4 * LEAD, `${file}: long enough to loop`);
    // a racing engine idles faster than any road car
    const idling = hurry(ENGINES[model].idle / revs);
    assert.ok(idling > 0.6 && idling < 1.6, `${model}: idles much as it was recorded`);
    assert.ok(hurry(ENGINES[model].red / revs) * pitch < 3.6, `${model}: never played so fast that it sounds like a toy`);
  }
});

test('vehicles that share a recording can be told apart, waiting or driving', () => {
  const pitch = (model, mph) => {
    const e = ENGINES[model];
    const share = Math.min(1, mph / topSpeed(model));
    return hurry(revsAt(e, nextGear(e, 0, share), share) / RECORDED[model].revs) * RECORDED[model].pitch;
  };
  const models = Object.keys(RECORDED);
  for (const [i, one] of models.entries()) {
    for (const other of models.slice(i + 1).filter((m) => RECORDED[m].file === RECORDED[one].file)) {
      for (const mph of [0, 20, 25, 30]) {
        const [a, b] = [pitch(one, mph), pitch(other, mph)];
        assert.ok(Math.max(a / b, b / a) > 1.06, `${one} and ${other} at ${mph} mph: ${a.toFixed(2)}, ${b.toFixed(2)}`);
      }
    }
  }
});

test('a recording rises in pitch with the revs, but more gently', () => {
  assert.equal(hurry(1), 1);
  for (let faster = 1.1; faster < 10; faster += 0.1) {
    assert.ok(hurry(faster) > hurry(faster - 0.1));
    assert.ok(hurry(faster) < faster);
  }
});

test('the future racer hums while it waits, and soars as it speeds up', () => {
  assert.ok(soar(0) > 0.4);
  for (let spin = 0.05; spin <= 1; spin += 0.05) assert.ok(soar(spin) > soar(spin - 0.05));
  assert.ok(soar(1) > 3 * soar(0));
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

const railwayMaps = () => MAP_LIST.map(({ id }) => mapFor(id)).filter((map) => map.railways.lines.length);

test('every train and level crossing has its recordings', () => {
  for (const [name, { seconds, gain, level }] of Object.entries(RAIL)) {
    assert.ok(existsSync(new URL(`../public/sounds/${name}.mp3`, import.meta.url)), name);
    assert.ok(seconds === undefined || seconds > 4 * LEAD, `${name}: long enough to loop`);
    assert.ok(gain >= 1 && gain < 2 && level > 0 && level <= 1, name);
  }
  const maps = railwayMaps();
  assert.ok(maps.length > 5);
  const used = new Set(maps.flatMap((map) => railSounds(map.railways)));
  assert.deepEqual([...used].sort(), Object.keys(RAIL).sort(), 'every recording is used, and there is one for everything');
  assert.deepEqual(railSounds({ lines: [], crossings: [] }), []);
});

test('each kind of train has its own sound, and steam trains whistle', () => {
  assert.equal(trainSound('locomotive-c'), 'steam');
  assert.equal(trainSound('diesel-a'), 'diesel-train');
  assert.equal(trainSound('diesel-box-a'), 'diesel-shunter');
  assert.equal(trainSound('electric-bullet-a'), 'fast-train');
  assert.equal(trainSound('electric-city-a'), 'electric-train');
  assert.equal(hornOf('steam'), 'steam-whistle');
  assert.equal(hornOf('fast-train'), 'train-horn');
});

test('a train is heard from its engine and its closest wheels, and not from far away', () => {
  for (const { railways } of railwayMaps()) {
    const time = 20;
    const vehicles = trainsAt(railways, time);
    if (!vehicles.length) continue;
    const last = vehicles.at(-1);
    const [train] = trainsHeard(railways, time, [last.x, 1, last.z], 2);
    assert.equal(train.wheels.id, last.id);
    assert.ok(last.id.startsWith(`${train.id}.`) && train.engine.id.startsWith(`${train.id}.`));
    assert.deepEqual(trainsHeard(railways, time, [1000, 1, 1000], 2), []);
  }
});

test('the alarm sounds while the lights show, and a train sounds its horn once before each crossing', () => {
  for (const { railways } of railwayMaps()) {
    for (const crossing of railways.crossings) {
      const ears = [crossing.x, 1, crossing.z];
      const { from, period, lasts } = crossing.passes[0];
      for (let t = 0; t < 60; t += 0.5) {
        assert.equal(alarmsHeard(railways, t, ears, 9).includes(crossing), crossingAt(crossing, t).state !== 'open');
      }
      const id = `${crossing.railway}.0`;
      assert.ok(hornDue(railways, id, from + period - 2.9), 'on the way');
      assert.equal(crossingAt(crossing, from + period - 2.9).state, 'flashing', 'after the lights have begun');
      assert.ok(lasts > 0 && trainsHeard(railways, from + period, ears, 9).some((t) => t.id === id), 'and it is that train that arrives');
    }
  }
});

test('the volume goes from silent to full, always upwards', () => {
  assert.equal(loudness(0), 0);
  assert.equal(loudness(1), 1);
  for (let v = 5; v <= 100; v += 5) assert.ok(loudness(v / 100) > loudness((v - 5) / 100));
});

/** A car that drives straight on whatever happens, and everything it bumps into, by the number of each crash. */
function crashInto(mph, seconds = 12, place = null) {
  const sim = new Sim();
  const car = sim.addCar({ name: 'A' });
  const crashes = new Map();
  if (place) place(sim, car);
  for (let i = 0; i < seconds / TICK; i++) {
    Object.assign(car.command, { mph, steer: 0 });
    sim.tick();
    for (const v of sim.vehicles) if (v.crash) crashes.set(v.crash.id, v.crash);
  }
  return { sim, car, crashes: [...crashes.values()] };
}

test('a crash makes one sound, and a faster one is louder', () => {
  const behind = (sim, car) => {       // another car stands still in front
    const other = sim.traffic[0];
    sim.traffic = [other];
    Object.assign(other, { x: car.x + Math.sin(car.heading) * 0.9, z: car.z + Math.cos(car.heading) * 0.9, heading: car.heading });
    sim.tick = ((tick) => () => { const { x, z, heading } = other; tick(); Object.assign(other, { x, z, heading, speed: 0 }); })(sim.tick.bind(sim));
  };
  const slow = crashInto(12, 8, behind);
  const fast = crashInto(40, 8, behind);
  for (const { crashes, car } of [slow, fast]) {
    assert.equal(crashes.length, 1, 'once, though it keeps pushing');
    assert.ok(car.lap.bumps >= 1);
  }
  assert.ok(fast.crashes[0].speed > slow.crashes[0].speed);
  assert.ok(crashLoudness(fast.crashes[0].speed) > crashLoudness(slow.crashes[0].speed));
  assert.ok(crashLoudness(0) > 0.1 && crashLoudness(10) === 1);
});

test('a car that hits something at the side of the road makes a sound too', () => {
  const { crashes, car } = crashInto(30);
  assert.ok(car.lap.bumps > 0);
  assert.ok(crashes.length > 0 && crashes.length <= car.lap.bumps + 1, `${crashes.length} for ${car.lap.bumps} bumps`);
  assert.ok(crashes.every(({ speed }) => speed > 0));
});

test('nothing crashes while nobody bumps, and starting again forgets the last one', () => {
  const { sim, car } = crashInto(30);
  assert.ok(car.crash);
  const { id } = car.crash;
  sim.reset();
  assert.ok(sim.vehicles.every((v) => v.crash === null));
  assert.ok(sim.lastCrash >= id, 'the next one has a new number');
  assert.ok(existsSync('public/sounds/crash.mp3'));
});
