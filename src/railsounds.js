// Which trains and level crossings can be heard, and what each sounds like. Like src/engines.js,
// nothing here needs a browser. The recordings are made by tools/engine-loops.js.

import { crossingAt, trainsAt } from './sim/railways.js';

//   seconds     exactly how long the loop is, or nothing for a sound that is played once
//   gain        makes them all equally strong
//   level       how loud it is in the game, chosen by ear
const loop = (seconds, gain, level) => ({ seconds, gain, level });
const once = (level) => ({ gain: 1, level });

export const RAIL = {
  steam: loop(2.58, 1.24, 1),
  'diesel-train': loop(5.66449, 1.01, 1),
  'diesel-shunter': loop(5.79678, 1, 0.9),
  'electric-train': loop(3.60898, 1, 0.75),
  'fast-train': loop(5.75179, 1, 0.9),
  'train-wheels': loop(5.75, 1.64, 0.6),
  'crossing-alarm': loop(1.57107, 1, 0.3),
  'train-horn': once(0.5),
  'steam-whistle': once(0.5),
};

const FAR = 26;                          // squares away, beyond which a train or a crossing is not heard
const WARN = 3;                          // seconds before a level crossing that a train sounds its horn
const BLAST = 0.5;                       // how long it has to begin it

/** The sound of a train's engine, from the vehicle at its front. */
export function trainSound(front) {
  if (front.startsWith('locomotive')) return 'steam';
  if (front.startsWith('diesel-box')) return 'diesel-shunter';
  if (front.startsWith('diesel')) return 'diesel-train';
  return front.startsWith('electric-bullet') ? 'fast-train' : 'electric-train';
}

export const hornOf = (sound) => (sound === 'steam' ? 'steam-whistle' : 'train-horn');

/** Every sound that the trains and crossings of a map need. */
export function railSounds({ lines, crossings }) {
  const engines = new Set(lines.flatMap(({ trains }) => trains.map(({ cars }) => trainSound(cars[0]))));
  if (!engines.size) return [];
  const warnings = crossings.length ? ['crossing-alarm', ...new Set([...engines].map(hornOf))] : [];
  return [...engines, 'train-wheels', ...warnings];
}

const nearestFirst = (list, most) => list.filter(({ away }) => away < FAR).sort((a, b) => a.away - b.away).slice(0, most);

/** The nearest trains: { id, sound, engine, wheels }. The wheels are heard from whichever part of the train is closest. */
export function trainsHeard(railways, time, [x, , z], most) {
  const found = new Map();
  for (const vehicle of trainsAt(railways, time)) {
    const id = vehicle.id.slice(0, vehicle.id.lastIndexOf('.'));
    const away = Math.hypot(vehicle.x - x, vehicle.z - z);
    const train = found.get(id);
    if (!train) {
      const [line, i] = id.split('.').map(Number);
      found.set(id, { id, sound: trainSound(railways.lines[line].trains[i].cars[0]), engine: vehicle, wheels: vehicle, away });
    } else if (away < train.away) Object.assign(train, { wheels: vehicle, away });
  }
  return nearestFirst([...found.values()], most);
}

/** The nearest level crossings whose lights are showing. Their alarm stops when the lights go out. */
export function alarmsHeard({ crossings }, time, [x, , z], most) {
  return nearestFirst(crossings.map((crossing) => ({ crossing, away: Math.hypot(crossing.x - x, crossing.z - z) })), most)
    .filter(({ crossing }) => crossingAt(crossing, time).state !== 'open').map(({ crossing }) => crossing);
}

/** Whether a train is just coming up to a level crossing, and should sound its horn. */
export function hornDue({ crossings }, id, time) {
  const [line, i] = id.split('.').map(Number);
  return crossings.some((crossing) => {
    if (crossing.railway !== line) return false;
    const { from, period } = crossing.passes[i];
    return (((time - from + WARN) % period) + period) % period < BLAST;
  });
}
