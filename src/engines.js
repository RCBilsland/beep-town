// What every vehicle sounds like, worked out as plain numbers. Nothing here needs a
// browser, so it can be tested. The page plays the results with src/sound.js.
// The figures are chosen by ear to be believable and different. They are not measurements.

import { GEARBOXES } from './sim/gearbox.js';

export const RATE = 22050;               // samples a second
const LOOP = 1.6;                        // roughly how long an engine loop lasts, in seconds

//   cylinders   how many bangs for every two turns of the engine
//   body        the note the exhaust rings at, Hz
//   uneven      how much the bangs differ from one another
//   rattle      the hard clatter of a diesel
//   level       how loud it is
// How fast each one turns, and its gears, are in src/sim/gearbox.js.
const engine = (cylinders, body, uneven, rattle, level) => ({ cylinders, body, uneven, rattle, level });

const VOICES = {
  'sedan-cockpit': engine(4, 170, 0.12, 0.12, 0.7),
  'sedan-sports': engine(6, 185, 0.1, 0.05, 0.85),
  'hatchback-sports': engine(4, 225, 0.15, 0.06, 0.85),
  taxi: engine(4, 125, 0.18, 0.55, 0.75),
  police: engine(6, 150, 0.12, 0.08, 0.85),
  suv: engine(8, 98, 0.26, 0.08, 0.85),
  'suv-luxury': engine(8, 128, 0.1, 0.02, 0.7),
  truck: engine(6, 112, 0.2, 0.4, 0.85),
  'truck-flat': engine(4, 108, 0.24, 0.65, 0.85),
  van: engine(4, 142, 0.16, 0.45, 0.8),
  ambulance: engine(5, 132, 0.14, 0.4, 0.8),
  firetruck: engine(8, 78, 0.14, 0.45, 1),
  delivery: engine(6, 88, 0.16, 0.6, 0.95),
  'delivery-flat': engine(6, 97, 0.22, 0.5, 0.95),
  'garbage-truck': engine(6, 70, 0.26, 0.75, 1),
  tractor: engine(3, 95, 0.28, 0.7, 1),
  'tractor-police': engine(4, 104, 0.2, 0.55, 0.95),
  'tractor-shovel': engine(3, 80, 0.34, 0.85, 1),
  race: engine(8, 290, 0.1, 0.02, 1),
  'race-future': { ...engine(0, 0, 0, 0, 1), electric: true },
};

export const ENGINES = Object.fromEntries(Object.entries(VOICES).map(([model, e]) => [model, { ...e, ...GEARBOXES[model] }]));

// Each kind of emergency vehicle can be told apart with your eyes shut. These are made by the page, and play if a recording has not arrived.
export const SIRENS = { ambulance: 'wail', police: 'yelp', firetruck: 'horns', 'tractor-police': 'horns' };

// Recordings of real sirens, also from tools/engine-loops.js, with how long each loop is and how much louder to play it.
export const RECORDED_SIRENS = {
  ambulance: { file: 'siren-ambulance', seconds: 9.27104, gain: 2.44 },
  police: { file: 'siren-police', seconds: 5.99406, gain: 3.5 },
  firetruck: { file: 'siren-fire', seconds: 7.62141, gain: 2.22 },
  'tractor-police': { file: 'siren-tractor', seconds: 9.26569, gain: 1.77 },
};

// Recordings of real engines, made into loops by tools/engine-loops.js.
//   seconds     exactly how long the loop is
//   revs        how fast the engine was turning, worked out from the recording
//   gain        makes it as strong as the made sound it replaces
const recording = (file, seconds, revs, gain) => ({ file, seconds, revs, gain, pitch: 1 });
const CAR = recording('car-interior', 5.99603, 780, 1.67);
const V8 = recording('v8-idle', 1.23018, 683, 1.4);
const DIESEL = recording('diesel-truck', 5.43553, 640, 1.75);
const CLASSIC = recording('classic-v8', 2.77662, 519, 1.8);
const DIESEL_CAR = recording('diesel-car', 3.1766, 680, 2.1);
const PICKUP = recording('diesel-pickup', 5.06653, 639, 1.33);
const COMBINE = recording('combine', 4.99007, 1347, 1);

// Which vehicle has which. `pitch` sets apart those that share one. The future racer has none,
// as there is nothing like it to record.
export const RECORDED = {
  'sedan-cockpit': CAR,
  'sedan-sports': V8,
  'hatchback-sports': { ...CAR, pitch: 1.08 },
  taxi: DIESEL_CAR,
  police: { ...V8, pitch: 0.9 },
  suv: CLASSIC,
  'suv-luxury': { ...CLASSIC, pitch: 0.8 },
  truck: PICKUP,
  'truck-flat': { ...PICKUP, pitch: 1.18 },
  van: { ...DIESEL_CAR, pitch: 1.2 },
  ambulance: { ...DIESEL_CAR, pitch: 0.9 },
  firetruck: recording('bus', 5.06782, 710, 1.72),
  delivery: DIESEL,
  'delivery-flat': { ...DIESEL, pitch: 0.9 },
  'garbage-truck': recording('garbage-truck', 5.15283, 675, 1),
  tractor: COMBINE,
  'tractor-police': { ...COMBINE, pitch: 1.25 },
  'tractor-shovel': { ...COMBINE, pitch: 0.8 },
  race: { ...recording('v12', 4.38005, 1096, 1.55), pitch: 0.95 },
};
export const LEAD = 0.15;                // seconds of the loop repeated before and after it in the file

/**
 * How much faster to play a recording when the engine turns `faster` times as fast as it did
 * then. The engines here rev high even in town, and an idling engine sounds wrong when played
 * four times as fast, so the pitch rises more gently than the revs.
 */
export const hurry = (faster) => faster ** 0.55;

/** The turning speed each loop is made at, in the middle of what it has to cover. */
export const loopRevs = (e) => Math.sqrt(e.idle * e.red);

/** How fast to play the future racer's loop: it hums while it waits, and soars. `spin` is from 0 to 1. */
export const soar = (spin) => 0.6 + 2 * spin ** 0.7;

/** The same random numbers every time, so that the sounds are too. */
function chance(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function level(samples, peak) {
  let most = 0;
  let sum = 0;
  for (const s of samples) sum += s;
  const middle = sum / samples.length;
  for (const s of samples) most = Math.max(most, Math.abs(s - middle));
  return samples.map((s) => ((s - middle) / most) * peak);
}

/**
 * The future racer's drive: a deep hum that throbs, a chord that shimmers over it, and a
 * turbine's whistle on top. Every note and wobble fits the loop a whole number of times.
 */
function driveLoop() {
  const seconds = 4;
  return level(Float32Array.from({ length: RATE * seconds }, (_, i) => {
    const t = i / RATE;
    const wave = (hz, bend = 0) => Math.sin(2 * Math.PI * hz * t + bend);
    const throb = 0.7 + 0.3 * wave(5);
    const hum = Math.tanh(1.8 * (wave(55) + wave(55.5) + 0.5 * wave(110.25))) * throb;
    // the wobble inside each note opens and closes slowly, which is what makes it sound unearthly
    const open = 1.6 + 1.2 * wave(0.5);
    const chord = wave(220, open * wave(330.25)) + 0.8 * wave(330.5, open * wave(110)) + 0.6 * wave(441, open * wave(660.75));
    const whistle = wave(1320, 1.2 * wave(6)) + 0.7 * wave(1327, 1.2 * wave(6.5)) + 0.4 * wave(1980.5, wave(4));
    return hum * 0.5 + chord * 0.3 + whistle * 0.13 * (0.75 + 0.25 * wave(2.5));
  }), 0.9);
}

/** A loop of the engine running steadily. It joins up with itself exactly. */
export function engineLoop(e) {
  if (e.electric) return driveLoop();
  const random = chance(e.cylinders * 1000 + e.body);
  const cycle = Math.round((RATE * 120) / loopRevs(e));   // two turns of the engine, when every cylinder fires once
  const cycles = Math.max(1, Math.round((LOOP * RATE) / cycle));
  const length = cycle * cycles;
  const samples = new Float32Array(length);
  const habits = Array.from({ length: e.cylinders }, () => 1 + (random() - 0.5) * 2 * e.uneven);   // no two cylinders are quite alike
  const ring = Math.round(RATE * 0.05);
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < e.cylinders; k++) {
      const start = Math.round(c * cycle + ((k + (random() - 0.5) * e.uneven * 0.15) * cycle) / e.cylinders);
      const push = habits[k] * (1 + (random() - 0.5) * e.uneven);
      for (let i = 0; i < ring; i++) {
        const t = i / RATE;
        const thump = Math.sin(2 * Math.PI * e.body * t) * Math.exp(-t * 75);
        const edge = Math.sin(2 * Math.PI * e.body * 2.7 * t) * Math.exp(-t * 160) * 0.4;
        const hiss = (random() - 0.5) * Math.exp(-t * 260) * 0.35;
        const clatter = Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-t * 520) * e.rattle * 0.6;
        samples[(((start + i) % length) + length) % length] += push * (thump + edge + hiss + clatter);
      }
    }
  }
  return level(samples, 0.9);
}

/** Tyres and wind: a loop of soft noise, faded into itself at the join. */
export function roadLoop() {
  const random = chance(7);
  const length = RATE * 2;
  const fade = Math.round(RATE / 4);
  const noise = new Float32Array(length + fade);
  let low = 0;
  for (let i = 0; i < noise.length; i++) {
    low += (random() * 2 - 1 - low) * 0.12;
    noise[i] = low;
  }
  const samples = noise.slice(0, length);
  for (let i = 0; i < fade; i++) samples[i] = noise[i] * Math.sqrt(i / fade) + noise[length + i] * Math.sqrt(1 - i / fade);
  return level(samples, 0.9);
}

const TUNES = {
  // a slow rise and fall
  wail: { seconds: 4.4, pitch: (t) => 620 + 780 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 4.4)) },
  // quick sweeps
  yelp: { seconds: 2.4, pitch: (t) => 650 + 850 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 0.4)) },
  // two notes, one after the other
  horns: { seconds: 2, pitch: (t) => (t % 1 < 0.5 ? 465 : 620) },
};

/** One whole turn of a siren's tune. */
export function sirenLoop(kind) {
  const { seconds, pitch } = TUNES[kind];
  const length = Math.round(seconds * RATE);
  let turns = 0;
  for (let i = 0; i < length; i++) turns += pitch(i / RATE) / RATE;
  const fit = Math.round(turns) / turns;   // a whole number of waves, so that the join cannot be heard
  let phase = 0;
  return level(Float32Array.from({ length }, (_, i) => {
    const s = Math.tanh(2.2 * Math.sin(2 * Math.PI * phase)) + 0.25 * Math.sin(6 * Math.PI * phase);
    phase += (pitch(i / RATE) / RATE) * fit;
    return s;
  }), 0.9);
}

const STOPPED = 4;                       // seconds parked before a siren is turned off, as at the scene of an emergency

/** Keeps a siren going while the lights flash, unless the vehicle has parked. `v.still` counts the seconds it has not moved. */
export const sirenOn = (v, still) => Boolean(v.lights && SIRENS[v.model] && still < STOPPED);

/** The vehicles worth hearing: every siren, then the nearest others. */
export function heard(vehicles, [x, , z], most) {
  return vehicles.filter((v) => !v.off && ENGINES[v.model])
    .map((v) => ({ v, rank: Math.hypot(v.x - x, v.z - z) - (v.lights ? 1000 : 0) }))
    .sort((a, b) => a.rank - b.rank).slice(0, most).map(({ v }) => v);
}

/** How strong to make the sound for a volume from 0 to 1, so that half way sounds about half as loud. */
export const loudness = (volume) => volume ** 1.7;

/** How loud a crash is, up to 1, for how fast it was in squares a second. Even a gentle one can be heard. */
export const crashLoudness = (speed) => Math.min(1, 0.25 + speed / 1.6);

/** How a sound's pitch shifts as it comes closer (above 1) or goes away (below 1). `closing` is in metres a second. */
export function shift(closing) {
  const limited = Math.max(-40, Math.min(40, closing));
  return 343 / (343 - limited);
}
