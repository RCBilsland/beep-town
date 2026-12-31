// Cuts a loop from each recording in audio-sources, for src/sound.js to play: engines, sirens, trains and level crossings.
// It needs ffmpeg. Run it from this folder with: node tools/engine-loops.js

import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { ENGINES, LEAD, SIRENS, engineLoop, sirenLoop } from '../src/engines.js';

const HZ = 44100;
// `from` and `seconds` are the steady part to use, and `cycle` is how long two turns of the engine take in it
const CUTS = {
  'car-interior': { source: '556692', model: 'sedan-cockpit', from: 9, seconds: 6, cycle: 0.154 },
  'v8-idle': { source: '651534', model: 'sedan-sports', from: 6.95, seconds: 1.2, cycle: 0.175 },
  'diesel-truck': { source: '128160', model: 'delivery', from: 7, seconds: 5.5, cycle: 0.187 },
  'classic-v8': { source: '348430', model: 'suv', from: 2.4, seconds: 3, cycle: 0.231 },
  'diesel-car': { source: '399773', model: 'taxi', from: 0.6, seconds: 3, cycle: 0.1767 },
  'diesel-pickup': { source: '565598', model: 'truck', from: 5.8, seconds: 5, cycle: 0.1877 },
  bus: { source: '540398', model: 'firetruck', from: 4, seconds: 5, cycle: 0.169 },
  'garbage-truck': { source: '254228', model: 'garbage-truck', from: 72.5, seconds: 5, cycle: 0.1775 },
  combine: { source: '637514', model: 'tractor', from: 8, seconds: 5, cycle: 0.0892 },
  // people talk in this one, so its loop is mixed from turns of the engine at many moments
  v12: { source: '112075', model: 'race', from: 8.6, seconds: 6.6, cycle: 0.1095, mixed: 40 },
};

const strength = (s) => Math.sqrt(s.reduce((sum, x) => sum + x * x, 0) / s.length);

/** How alike the sound is at two places, up to 1. */
function alike(s, a, b, size) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < size; i += 2) {
    ab += s[a + i] * s[b + i];
    aa += s[a + i] ** 2;
    bb += s[b + i] ** 2;
  }
  return ab / Math.sqrt(aa * bb);
}

/** The same random numbers every time, so that the loop is too. */
function chance(seed) {
  let a = seed;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/**
 * A loop of `count` turns, each the sum of several from different moments. The engine is alike
 * in all of them and adds up. Voices and other passing sounds are not, and are lost.
 */
function mixTurns(s, begin, end, turn, count) {
  // follow the engine from one turn to the next, as its speed drifts
  const marks = [begin];
  let size = turn;
  while (marks.at(-1) + 3 * size < end) {
    const at = marks.at(-1);
    let best = { match: -1 };
    for (let next = Math.round(size * 0.96); next < size * 1.04; next++) {
      const match = alike(s, at, at + next, turn);
      if (match > best.match) best = { match, next };
    }
    size = best.next;
    marks.push(at + size);
  }
  // two turns from each mark, all stretched to the same length
  const pieces = marks.slice(0, -2).map((at, i) => Float32Array.from({ length: 2 * turn }, (_, k) => {
    const x = k < turn ? at + (k / turn) * (marks[i + 1] - at) : marks[i + 1] + ((k - turn) / turn) * (marks[i + 2] - marks[i + 1]);
    const whole = Math.floor(x);
    return s[whole] + (s[whole + 1] - s[whole]) * (x - whole);
  }));
  const random = chance(12);
  const loop = new Float32Array(count * turn);
  let last = [];
  for (let c = 0; c < count; c++) {
    const chosen = [];
    while (chosen.length < 14) {
      const i = Math.floor(random() * pieces.length);
      if (!chosen.includes(i) && !last.includes(i)) chosen.push(i);
    }
    last = chosen;
    for (const i of chosen) {
      for (let k = 0; k < 2 * turn; k++) {   // each fades in over one turn and out over the next
        loop[(c * turn + k) % loop.length] += pieces[i][k] * Math.sin((Math.PI * k) / (2 * turn)) ** 2;
      }
    }
  }
  return loop;
}

/** A steady part of the recording as it is, joined where it best matches itself, at most `slack` from `seconds`. */
function cut(all, begin, seconds, turn, slack = turn) {
  // the join goes where the sound best matches what it will run into
  let best = { match: -1 };
  for (let a = begin; a < begin + turn; a += Math.round(turn / 12)) {
    const near = a + Math.round(seconds * HZ);
    for (let b = near - slack; b < near + slack && b + turn <= all.length; b += 4) {
      const match = alike(all, a, b, turn);
      if (match > best.match) best = { match, a, b };
    }
  }
  const loop = all.slice(best.a, best.b);
  for (let i = 0; i < turn; i++) {       // what follows the end fades into the beginning
    const t = i / turn;
    const into = Math.sqrt(t * t + (1 - t) ** 2 + 2 * t * (1 - t) * best.match);   // keeps the strength steady
    loop[i] = (all[best.a + i] * t + all[best.b + i] * (1 - t)) / into;
  }
  return loop;
}

/** A recording as numbers, after ffmpeg's `filter`. */
function read(source, filter) {
  const file = readdirSync('audio-sources').find((f) => f.startsWith(`${source}_`));
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `audio-sources/${file}`, '-af', filter, '-ac', '1', '-ar', HZ, '-f', 'f32le', '-'], { maxBuffer: 1e9 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}

function write(name, samples) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', HZ, '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '96k', `public/sounds/${name}.mp3`], { input: Buffer.from(samples.buffer) });
}

/** Some of the loop is repeated at each end, as MP3 adds silence there. */
function withLead(loop, gain) {
  const { length } = loop;
  const lead = Math.round(LEAD * HZ);
  return Float32Array.from({ length: length + 2 * lead }, (_, i) => loop[(((i - lead) % length) + length) % length] * gain);
}

const peakOf = (s) => s.reduce((most, x) => Math.max(most, Math.abs(x)), 0);

for (const [name, { source, model, from, seconds, cycle, mixed }] of Object.entries(CUTS)) {
  const all = read(source, 'highpass=f=25');
  const turn = Math.round(cycle * HZ);
  const begin = Math.round(from * HZ);
  const loop = mixed ? mixTurns(all, begin, begin + Math.round(seconds * HZ), turn, mixed) : cut(all, begin, seconds, turn);
  const { length } = loop;

  // as strong as the made sound it replaces, as far as it can be without distorting
  const wanted = strength(engineLoop(ENGINES[model]));
  const gain = Math.min(0.95 / peakOf(loop), wanted / strength(loop));
  write(name, withLead(loop, gain));
  console.log(`${name}: seconds ${(length / HZ).toFixed(5)}, revs ${Math.round((120 * HZ * Math.round(length / turn)) / length)}, gain ${(wanted / strength(loop) / gain).toFixed(2)}`);
}

// ---- sirens ----

// `seconds` is a whole number of turns of the tune, and `match` how much of the sound to compare to find the best join
const SIREN_CUTS = {
  'siren-ambulance': { source: '706294', model: 'ambulance', from: 1, seconds: 9.27, match: 0.12 },
  'siren-fire': { source: '706295', model: 'firetruck', from: 2, seconds: 7.62, match: 0.15 },
  'siren-police': { source: '325280', model: 'police', from: 22, seconds: 6, match: 0.12 },
  'siren-tractor': { source: '706296', model: 'tractor-police', from: 3, seconds: 9.27, match: 0.12 },
};
const MOST = 3.5;                        // more gain than this would distort

for (const [name, { source, model, from, seconds, match }] of Object.entries(SIREN_CUTS)) {
  const loop = cut(read(source, 'highpass=f=250'), Math.round(from * HZ), seconds, Math.round(match * HZ), Math.round(0.015 * HZ));   // so that the tune keeps time
  const wanted = strength(sirenLoop(SIRENS[model]));   // as strong as the made siren it replaces
  const gain = Math.min(0.95 / peakOf(loop), wanted / strength(loop));
  write(name, withLead(loop, gain));
  console.log(`${name}: seconds ${(loop.length / HZ).toFixed(5)}, gain ${Math.min(MOST, wanted / strength(loop) / gain).toFixed(2)}`);
}

// ---- trains, level crossings and crashes ----

// `above` leaves out the rumble of wind and traffic below that note, in Hz. `even` is for a train that was
// going past: it keeps the loudness level over that many seconds. `beat` is the time between puffs of steam, or
// any other rhythm the loop must keep. `whole` is a recording that is already a loop, and `once` a sound that is not one.
const RAIL_CUTS = {
  steam: { source: '578759', from: 8.4, seconds: 2.58, above: 45, even: 1.3, beat: 1.29 },
  'diesel-train': { source: '417553', from: 5, seconds: 5.86, above: 30, cycle: 0.1955 },
  'diesel-shunter': { source: '234678', from: 60, seconds: 5.8, above: 30, cycle: 0.223 },
  'electric-train': { source: '174023', from: 4.6, seconds: 3.6, above: 40, even: 1, cycle: 0.2 },
  'fast-train': { source: '631588', from: 7.3, seconds: 6, above: 60, even: 1, cycle: 0.3 },
  'train-wheels': { source: '402074', above: 60, whole: true },
  'crossing-alarm': { source: '712799', from: 23.05, seconds: 1.05, above: 1500, cycle: 0.525 },
  'train-horn': { source: '278176', from: 11.4, seconds: 2.4, above: 220, once: true },
  'steam-whistle': { source: '71778', from: 0.35, seconds: 2.85, above: 350, once: true },
  crash: { source: '237375', from: 0.27, seconds: 2.6, above: 40, once: true },
};
const STEADY = 0.2;                      // how strong each one is, once its `gain` is applied

/** Takes out the slow rise and fall in loudness, measured over `span` seconds. */
function evenOut(s, span) {
  const half = Math.round((span * HZ) / 2);
  const sums = new Float64Array(s.length + 1);
  for (let i = 0; i < s.length; i++) sums[i + 1] = sums[i] + s[i] ** 2;
  return s.map((x, i) => {
    const [a, b] = [Math.max(0, i - half), Math.min(s.length, i + half)];
    return (x / Math.sqrt((sums[b] - sums[a]) / (b - a) + 1e-12)) * STEADY;
  });
}

/** Exactly `seconds` long, to keep the rhythm, with a short fade over the join. */
function cutBeat(all, begin, seconds) {
  const length = Math.round(seconds * HZ);
  const fade = Math.round(0.06 * HZ);
  const loop = all.slice(begin, begin + length);
  for (let i = 0; i < fade; i++) loop[i] = all[begin + i] * Math.sqrt(i / fade) + all[begin + length + i] * Math.sqrt(1 - i / fade);
  return loop;
}

for (const [name, { source, from = 0, seconds, above, even, beat, cycle, whole, once }] of Object.entries(RAIL_CUTS)) {
  let all = read(source, `highpass=f=${above},highpass=f=${above}`);
  const begin = Math.round(from * HZ);
  if (once) {
    const sound = all.slice(begin, begin + Math.round(seconds * HZ));
    const [into, out] = [0.01 * HZ, 0.5 * HZ];
    for (let i = 0; i < sound.length; i++) sound[i] *= Math.min(1, i / into, (sound.length - 1 - i) / out);
    const gain = 0.9 / peakOf(sound);
    write(name, sound.map((x) => x * gain));
    console.log(`${name}: once, ${seconds} seconds`);
    continue;
  }
  if (even) all = evenOut(all, even);
  const loop = whole ? all : beat ? cutBeat(all, begin, seconds) : cut(all, begin, seconds, Math.round(cycle * HZ));
  const gain = Math.min(0.95 / peakOf(loop), STEADY / strength(loop));
  write(name, withLead(loop, gain));
  console.log(`${name}: seconds ${(loop.length / HZ).toFixed(5)}, gain ${(STEADY / strength(loop) / gain).toFixed(2)}`);
}
