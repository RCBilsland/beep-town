// Road signs: where they stand, and the speed limits they set. They are worked out from the
// roads, so every map gets them. Cars can read them, but nothing here stops a car: a program
// has to choose to obey. All for driving on the left, like the rest of the map: see sides.js.
//   { edge, s, kind, picture, limit, until }
//     s        how far along its road a sign stands, on the driver's side
//     kind     what it tells a program
//     picture  what is painted on it
//     until    how far along the road the thing it warns of ends

import { p } from './words.js';

/** What a sign can warn of. The names must read the right way round when left and right are swapped. */
export const WARNINGS = {
  bend: p('a bend'), 'left bend': p('a bend to the left'), 'right bend': p('a bend to the right'),
  junction: p('a junction'), roundabout: p('a roundabout'),
  lights: p('traffic lights'), crossing: p('a zebra crossing'), school: p('a school'),
  'hill up': p('a steep climb'), 'hill down': p('a steep way down'), tunnel: p('a tunnel'),
  bridge: p('a bridge'), railway: p('a level crossing'), narrow: p('a single track road'),
};
/** Everything a sign can be. */
export const SIGNS = { limit: p('a speed limit'), giveWay: p('a give way sign'), oneWay: p('a one way sign'), ...WARNINGS };
/** Whether a sign's kind is what was asked about: "a bend" is a bend either way. */
export const matches = (kind, asked) => kind === asked || (asked === 'bend' && (kind === 'left bend' || kind === 'right bend'));

const SLOW = 20;                        // mph, by schools and crossings
const SIDE_ROAD = 30;                   // the most on a short road, and in the pits
const SHORT = 4;
const ASIDE = 0.24;                     // from the lane centre to the post
const SPACE = 0.35;                     // between signs
const STEP = 0.1;
const TIGHT = 0.5;                      // how sharply a road turns before it counts as a bend
const STEEP = 0.12;                     // and how steep before it counts as a hill

/** Where a sign's post stands. */
export function postAt(edge, s) {
  const [x, z] = edge.path.at(s);
  const { dir } = edge.path.nearest(x, z);
  return { at: [x + dir[1] * ASIDE, z - dir[0] * ASIDE], dir };
}

/** The stretches of a road where test(s) gives the same true answer: [from, to, answer]. Close ones are joined. */
function stretches(length, test, join = 0) {
  const found = [];
  for (let s = 0; s <= length; s += STEP) {
    const is = test(s);
    if (!is) continue;
    const last = found.at(-1);
    if (last && s - last[1] <= STEP * 1.5 + join && (join || last[2] === is)) last[1] = s;
    else found.push([s, s, is]);
  }
  return found;
}

/** Puts signs beside every road, and gives each road its `signs` and `limits`: [{ s, limit }...]. */
export function placeSigns({ circuit, tunnels, cells, places, onRoad, onDeck, pushOut, flat, laneHeight }, { edges, spots }, usual) {
  const roads = edges.filter((e) => e.kind === 'road');
  const inTunnel = ([x, z], space) => tunnels.some(([x0, z0, x1, z1]) => x > x0 - space && x < x1 + space && z > z0 - space && z < z1 + space);
  /** Whether a post here is clear of the road, trees, buildings and the way in to a place. */
  const clear = ([x, z]) => {
    return !onRoad(x, z) && Math.hypot(...pushOut(x, z, 0.08)) < 1e-6
      && Object.values(places).every(({ road }) => Math.hypot(road[0] - x, road[1] - z) > 0.55);
  };
  const markAt = ([x, z]) => cells.get(`${Math.round(x)},${Math.round(z)}`)?.mark;

  // ---- limits: slow by schools and crossings, and otherwise what suits the map ----
  for (const edge of roads) {
    const { length, path } = edge;
    const [mx, mz] = path.at(length / 2);
    const back = roads.find((e) => e !== edge && e.path.nearest(mx, mz, 0.4).d < 0.3);
    const pits = circuit && edge.oneWay;
    const normal = pits || Math.max(length, back?.length ?? 0) < SHORT ? Math.min(usual, SIDE_ROAD) : usual;
    edge.crossings = stretches(length, (s) => 'zZ'.includes(markAt(path.at(s)) ?? '-'));
    edge.schools = (spots.school ?? []).filter((spot) => spot.edge === edge).map(({ s }) => [s - 0.3, s + 0.3]);
    const slow = [...edge.crossings, ...edge.schools].map(([a, b]) => [a - 1.3, b + 0.8]).sort((a, b) => a[0] - b[0]);
    edge.limits = [{ s: 0, limit: normal }];
    for (const [a, b] of normal > SLOW ? slow : []) {
      const last = edge.limits.at(-1);
      if (a < last.s + 1.5) {            // too close to the last change for another sign
        if (last.limit !== SLOW) last.limit = SLOW;
        if (edge.limits.length > 1 && edge.limits.at(-2).limit === SLOW) edge.limits.pop();
      } else edge.limits.push({ s: a, limit: SLOW });
      if (b < length - 1.5) edge.limits.push({ s: b, limit: normal });
    }
  }
  const before = new Map(roads.map((e) => [e, new Set()]));
  for (const edge of roads) {
    const next = edge.junction ? Object.values(edge.junction).map((e) => e.next()) : edge.roundabout.ring.exit.map((e) => e.next());
    for (const e of next) before.get(e).add(edge.limits.at(-1).limit);
  }

  // ---- signs ----
  for (const edge of roads) {
    const { length, path } = edge;
    const signs = edge.signs = [];
    const free = (s) => s >= 0.25 && s <= length - (edge.light ? 0.3 : 0.03) && signs.every((o) => Math.abs(o.s - s) >= SPACE)
      && !inTunnel(path.at(s), 0.2) && clear(postAt(edge, s).at);
    /** Stands a sign as near as it can to s: back towards `from`, or else forward as far as `to`. */
    const stand = (s, from, to, sign) => {
      for (const way of [-1, 1]) {
        for (let at = s; way < 0 ? at >= from : at <= to; at += way * STEP) {
          if (!free(at)) continue;
          const placed = { edge, s: at, ...sign };
          signs.push(placed);
          return placed;
        }
      }
      return null;
    };
    const warn = (kind, start, until, lead, picture = kind) => stand(Math.max(0.25, start - lead), 0.25, start - 0.4, { kind, picture, until });

    edge.limits.forEach((zone, i) => {
      if (i === 0 && [...before.get(edge)].every((limit) => limit === zone.limit)) return;
      const placed = stand(Math.max(0.3, zone.s), 0.25, length, { kind: 'limit', picture: String(zone.limit), limit: zone.limit });
      if (placed) zone.s = placed.s;     // a limit starts at its sign
    });

    if (edge.oneWay) stand(0.3, 0.25, length, { kind: 'oneWay', picture: 'one way' });
    const gives = edge.line > length && !edge.light;
    if (gives) stand(length - 0.05, length - 0.4, length, { kind: 'giveWay', picture: 'giveWay' });
    if (edge.roundabout) warn('roundabout', length, length, 1.7);
    else if (edge.light) warn('lights', length, length, 1.7);
    else if (edge.junction.straight?.against) warn('narrow', length, length, 1.2);
    else if (!gives || length > SHORT) {
      const { left, straight, right } = edge.shape;
      warn('junction', length, length, 1.7, !straight ? 'tee' : left && right ? 'crossroads' : left ? 'side left' : 'side right');
    }
    for (const [a, b] of edge.schools) warn('school', a, b, 0.9);
    for (const [a, b] of edge.crossings) warn('crossing', a, b, 0.9);
    for (const { line, clear: end } of edge.rails) warn('railway', line, end, 1.1);
    const facing = (s) => { const [a, b] = [path.at(s - STEP), path.at(s + STEP)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); };
    const bends = stretches(length, (s) => {
      if (s < 0.2 || s > length - 0.2) return null;
      const change = facing(s + STEP) - facing(s - STEP);
      const right = -Math.atan2(Math.sin(change), Math.cos(change)) / (2 * STEP);
      return Math.abs(right) > TIGHT ? (right > 0 ? 'right bend' : 'left bend') : null;
    }, 0.9);
    for (const [a, b, kind] of bends) warn(kind, a, b, 1.1);
    for (const [a, b] of stretches(length, (s) => inTunnel(path.at(s), 0), 1)) warn('tunnel', a, b, 0.9);
    for (const [a, b] of stretches(length, (s) => Boolean(onDeck(...path.at(s))))) warn('bridge', a, b, 0.9);
    if (!flat) {
      const height = (s) => laneHeight(...path.at(s), path.nearest(...path.at(s)).dir);
      const climb = (s) => height(s + 0.3) - height(s - 0.3);
      const hills = stretches(length, (s) => (!onDeck(...path.at(s)) && Math.abs(climb(s)) > STEEP * 0.6 ? (climb(s) > 0 ? 'hill up' : 'hill down') : null));
      for (const [a, b, kind] of hills) if (b - a > 0.7) warn(kind, a, b, 0.8);
    }
    signs.sort((a, b) => a.s - b.s);
  }
  // no entry signs at the far end of each one way road, for drivers who might turn into it. No car needs to
  // read them, because the junction offers no turn that way
  const signs = roads.flatMap((e) => e.signs);
  const posts = signs.map(({ edge, s }) => postAt(edge, s).at);
  const noEntry = roads.filter((e) => e.oneWay).flatMap(({ path, length }) => {
    const [x, z] = path.at(length - 0.3);
    const { dir: [dx, dz] } = path.nearest(x, z);
    return [1, -1].map((side) => ({ at: [x + dz * ASIDE * side, z - dx * ASIDE * side], dir: [-dx, -dz], picture: 'no entry' }));
  }).filter(({ at }) => clear(at) && posts.every((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) > 0.18));
  return { signs, noEntry };
}

/** The limit in force at a place on a road, or null before its first sign, where the last one still counts. */
export const limitAt = (edge, s) => edge.limits.findLast((zone) => zone.s <= s)?.limit ?? null;
