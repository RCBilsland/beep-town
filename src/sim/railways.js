// Railways: where the track goes, the trains on it, and the level crossings. Where a train is depends only
// on the time, as with traffic lights, so everyone in a shared world sees the same without being told.
//
// A map gives `railways`, a list of lines:
//   points   the corners of the line, as squares. Track is only laid across a road that is straight
//   loop     true for a line that joins up. Otherwise both ends go off the edge of the map
//   trains   the vehicles of each train, from the front. On a loop they share it evenly. Otherwise they take turns,
//            every other one the opposite way, so that one track is enough
//
// Track adds nothing solid. A train has priority over everything, so a car has to wait at the barrier.

import { middleOf, Path } from './road.js';

export const RAIL_Y = 0.203;              // where the wheels rest
export const PACE = 1.4;                         // squares a second, about 38 mph
const PITCH = 0.37;                       // from one vehicle to the next
const HALF = 0.17;                        // half the length of one
const WIDE = 0.075;                       // and half the width
const BEYOND = 16;                        // how far the track goes on, off the map, so that trains leave in the haze
const REST = 6;                           // squares between one train leaving and the next arriving
const LINE = 0.4;                         // from the middle of a crossing to where cars wait
const REACH = 0.34;                       // and to where they are clear of the train
const FLASHING = 3;                       // seconds of lights before the barriers are down
const AMBER = 1.2;                        // the first of those seconds
const DOWN = 2;                           // and then before the train
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const key = (x, z) => `${x},${z}`;

/** Every square of a line, with the ways it leads: Map of "x,z" to { x, z, ways }. */
function squaresOf({ points, loop }, margin, W, H) {
  const corners = points.map(([x, z]) => [x, z]);
  if (!loop) {
    for (const [end, next] of [[0, 1], [corners.length - 1, corners.length - 2]]) {
      const [x, z] = corners[end];
      const [dx, dz] = [Math.sign(x - corners[next][0]), Math.sign(z - corners[next][1])];
      if (x > -margin && x < W + margin && z > -margin && z < H + margin) throw new Error(`The railway stops at ${x}, ${z}`);
      corners[end] = [x + dx * BEYOND, z + dz * BEYOND];
    }
  }
  const squares = new Map();
  const visit = (x, z, way) => {
    if (!squares.has(key(x, z))) squares.set(key(x, z), { x, z, ways: new Set() });
    squares.get(key(x, z)).ways.add(way);
  };
  corners.forEach(([x, z], i) => {
    const to = corners[i + 1] ?? (loop ? corners[0] : null);
    if (!to) return;
    const way = WAYS.findIndex(([dx, dz]) => dx === Math.sign(to[0] - x) && dz === Math.sign(to[1] - z));
    if (way < 0) throw new Error(`The railway from ${x}, ${z} to ${to} is not straight`);
    for (let [a, b] = [x, z]; a !== to[0] || b !== to[1]; a += WAYS[way][0], b += WAYS[way][1]) {
      visit(a, b, way);
      visit(a + WAYS[way][0], b + WAYS[way][1], (way + 2) % 4);
    }
  });
  return { corners, squares: [...squares.values()].map(({ x, z, ways }) => ({ x, z, ways: [...ways].sort() })) };
}

/** Lays the track: { squares, lines, crossings }. A square's `bend` says that it is a corner, and `road` that it is a crossing. A crossing's `railway` is which line it is on. */
export function layRailways(railways = [], { W, H, margin, at, cells, bends }) {
  const squares = new Map();
  const crossings = [];
  const lines = railways.map((line, n) => {
    const { corners, squares: mine } = squaresOf(line, margin, W, H);
    const path = new Path(middleOf(corners, Boolean(line.loop)), Boolean(line.loop));
    const trains = timetable(line.trains, path);
    for (const { x, z, ways } of mine) {
      if (squares.has(key(x, z))) throw new Error(`Two railways meet at ${x}, ${z}`);
      const bend = ways.length === 2 && ways[0] + 2 !== ways[1];
      const cell = cells.get(key(x, z));
      if ('~rboO'.includes(at(x, z)) && (x >= 0 && x <= W && z >= 0 && z <= H)) throw new Error(`The railway at ${x}, ${z} is in the water, or on a roundabout`);
      if (bends.has(key(x, z)) || cell && (bend || cell.kind !== 'straight' || cell.exits[ways[0]] || !'#p'.includes(cell.mark))) throw new Error(`The railway cannot cross the road at ${x}, ${z}`);
      squares.set(key(x, z), { x, z, ways, bend, road: Boolean(cell) });
      if (cell) {
        const { s } = path.nearest(x, z);
        crossings.push({ x, z, railway: n, along: ways[0] % 2 ? [0, 1] : [1, 0], passes: trains.map((train) => passOf(train, s, path)) });
      }
    }
    return { path, trains };
  });
  return { squares, lines, crossings };
}

/** When each train of a line runs: { cars, length, back, from, period, closed }, where it enters at `from` seconds. */
function timetable(trains, path) {
  const lengths = trains.map((cars) => (cars.length - 1) * PITCH + HALF * 2);
  if (path.closed) {
    const period = path.length / PACE;
    return trains.map((cars, i) => ({ cars, length: lengths[i], back: false, from: (period * i) / trains.length, period, closed: true }));
  }
  const slots = lengths.map((length) => (path.length + length + REST) / PACE);
  const period = slots.reduce((t, s) => t + s, 0);
  return trains.map((cars, i) => ({ cars, length: lengths[i], back: i % 2 === 1, from: slots.slice(0, i).reduce((t, s) => t + s, 0), period, closed: false }));
}

const wrap = (t, period) => ((t % period) + period) % period;

/** When a train is on a crossing: from this many seconds, every `period`, for `lasts`. */
function passOf({ back, from, period, length }, s, path) {
  const front = (back ? path.length - s : s) - REACH;
  return { from: from + front / PACE, period, lasts: (REACH * 2 + length) / PACE };
}

/**
 * What a level crossing shows: 'open'; 'flashing', when cars must stop if they can; or 'closed'.
 * `seconds` are until it opens, `amber` is whether the first, steady light is showing, and `arm` is how far
 * down the barriers are, from 0 to 1. The order is the UK one: amber, flashing red, barriers.
 * https://www.gov.uk/guidance/the-highway-code/road-works-level-crossings-and-tramways-288-to-307
 */
export function crossingAt({ passes }, time) {
  let worst = { state: 'open', seconds: 0, arm: 0, amber: false };
  for (const { from, period, lasts } of passes) {
    const t = wrap(time - from + FLASHING + DOWN, period);
    const seconds = FLASHING + DOWN + lasts - t;
    if (seconds <= 0) {                   // the barriers go up behind the train
      worst = { ...worst, arm: Math.max(worst.arm, 1 + seconds) };
      continue;
    }
    if (seconds < worst.seconds) continue;
    worst = { state: t < FLASHING ? 'flashing' : 'closed', seconds, amber: t < AMBER, arm: Math.min(1, Math.max(0, t - FLASHING + 1)) };
  }
  return worst;
}

/**
 * Where every railway vehicle is at a time: [{ model, x, z, heading, ahead: [dx, dz], line }]. Those off the end of their line are left out.
 * It keeps the same order, with `id` for each, so that the picture can follow them.
 */
export function trainsAt({ lines }, time) {
  const seen = [];
  lines.forEach(({ path, trains }, n) => trains.forEach(({ cars, back, from, period, closed }, i) => {
    const head = wrap(time - from, period) * PACE;
    cars.forEach((model, k) => {
      let s = head - HALF - k * PITCH;
      if (!closed && (s < 0 || s > path.length)) return;
      if (back) s = path.length - s;
      const way = back ? -1 : 1;
      const [front, rear] = [path.at(s + way * 0.1), path.at(s - way * 0.1)];
      seen.push({ id: `${n}.${i}.${k}`, model: `trains/train-${model}`, x: (front[0] + rear[0]) / 2, z: (front[1] + rear[1]) / 2, heading: Math.atan2(front[0] - rear[0], front[1] - rear[1]) });
    });
  }));
  return seen;
}

/** How far a circle must move to be clear of a train, or null if it is. */
export function pushFromTrain(vehicle, x, z, radius) {
  const [fx, fz] = [Math.sin(vehicle.heading), Math.cos(vehicle.heading)];
  const [dx, dz] = [x - vehicle.x, z - vehicle.z];
  const along = dx * fx + dz * fz;
  const left = dx * fz - dz * fx;
  const need = WIDE + radius - Math.abs(left);
  if (need <= 0 || Math.abs(along) > HALF + radius) return null;
  const side = left < 0 ? -1 : 1;
  return [fz * side * need, -fx * side * need];
}

/** Gives every road the level crossings on it: `rails`, a list of { s, line, crossing }, in order. */
export function placeCrossings({ railways: { crossings } }, { edges }) {
  for (const edge of edges) {
    if (edge.kind !== 'road') continue;
    edge.rails = crossings.flatMap((crossing) => {
      const { d, s } = edge.path.nearest(crossing.x, crossing.z, 0.3);
      if (!(d < 0.3)) return [];
      if (s < LINE + 0.5 || edge.length - s < LINE + 0.5) throw new Error(`The level crossing at ${crossing.x}, ${crossing.z} is too close to a junction`);
      return [{ s, line: s - LINE, clear: s + REACH, crossing }];
    }).sort((a, b) => a.s - b.s);
  }
}
