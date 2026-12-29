// The ground of a map: road tiles, land, hills, trees, walls and the two lanes of its
// main road. It is built from a plan, which is mostly a drawing in text: see maps.js.
// One tile is 1 unit, about 12 metres. Points are [x, z]. A car facing +z has
// its left side towards +x. No drawing code here, so a server can use it too.

import { buildDecks, findDecks } from './decks.js';
import { makeBuilding, driveway, depthOf, PLACES } from './town.js';
import { layRailways } from './railways.js';
import { planBoats } from './boats.js';
import { buildMounds } from './mounds.js';
import { plantField, ROCKS, scaleOf } from './nature.js';

export const ROAD_Y = 0.2;          // height of the tarmac on flat land
export const GRASS_Y = 0.183;
export const SEA_Y = 0.06;          // height of the sea
export const LANE = 0.125;          // centre line to lane centre
const HALF_ROAD = 0.25;
const HALF_NARROW = 0.135;          // a road with room for one vehicle, and a little of its kerb
const KERB = 0.005;                       // a long vehicle may just touch the kerb as it joins a roundabout
const TRUNK = 0.1;                  // tree trunk radius
const ROCK = 0.26;
const CROWN = 0.2;                  // trees keep this far from buildings
const FRONT = 0.62;                 // road centre to the front of a building
const SHORE = SEA_Y - GRASS_Y - 0.03;   // land heights at the edge of the sea, and under it
const SEA_BED = -0.6;
const STEEPEST = 0.28;              // a road never climbs more than this in one square
const RAIL_STEEPEST = 0.16;         // and a railway never more than this

export const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // east, south, west, north: clockwise
// the straight pieces of road, and the tile each uses; # is whatever suits the map
const STRAIGHTS = { p: 'pavement-road', z: 'grass-road-pedestrian', Z: 'pavement-road-pedestrian', k: 'pavement-road-parking', K: 'pavement-road-parking', t: 'tunnel' };
/** The way traffic may go along a one way road, as an index of WAYS. */
export const ARROWS = { '>': 0, V: 1, '<': 2, '^': 3 };
const NARROW = 'n' + Object.keys(ARROWS).join('');
const ROADS = '#vxbn=+' + Object.keys(ARROWS).join('') + Object.keys(STRAIGHTS).join('');
const RIVER = 'rb';

const key = (x, z) => `${x},${z}`;
const spin = (steps) => (((steps % 4) + 4) % 4) * 90;

/** Small repeatable random number generator, so every device grows the same trees. */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A path that can be searched by position or by distance along it. A closed one is a loop. */
export class Path {
  constructor(points, closed = true) {
    this.points = points;
    this.parts = closed ? points.length : points.length - 1;
    this.closed = closed;
    this.marks = [0];
    for (let i = 0; i < this.parts; i++) {
      const p = points[i];
      const q = points[(i + 1) % points.length];
      this.marks.push(this.marks[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
    }
    this.length = this.marks[this.parts];
    const xs = points.map((p) => p[0]);
    const zs = points.map((p) => p[1]);
    this.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  }

  wrap(s) {
    if (!this.closed) return Math.min(this.length, Math.max(0, s));
    return ((s % this.length) + this.length) % this.length;
  }

  at(s) {
    s = this.wrap(s);
    let lo = 0;
    let hi = this.parts - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.marks[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const a = this.points[lo];
    const b = this.points[(lo + 1) % this.points.length];
    const t = (s - this.marks[lo]) / Math.max(this.marks[lo + 1] - this.marks[lo], 1e-9);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /**
   * Nearest place: distance along (s), distance away (d), point, and direction of travel.
   * If the whole path is further than `within`, d is Infinity; most searches end there.
   */
  nearest(x, z, within = Infinity) {
    let best = { d: Infinity };
    const [x0, z0, x1, z1] = this.box;
    if (Math.max(x0 - x, x - x1, z0 - z, z - z1) > within) return best;
    for (let i = 0; i < this.parts; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.points.length];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const len = Math.hypot(ex, ez);
      if (len < 1e-9) continue;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (len * len)));
      const px = a[0] + ex * t;
      const pz = a[1] + ez * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, s: this.marks[i] + len * t, x: px, z: pz, dir: [ex / len, ez / len] };
    }
    return best;
  }
}

/** Reads a plan's drawing: what is in each square, and which ways each road square leads. */
export function readPlan({ rows, margin = 3, around = '.' }) {
  const W = rows[0].length - 1;
  const H = rows.length - 1;
  rows.forEach((row, z) => { if (row.length !== W + 1) throw new Error(`Row ${z} is ${row.length} wide, not ${W + 1}`); });
  const at = (x, z) => rows[z]?.[x] ?? ((z < 0 || z > H) && RIVER.includes(rows[z < 0 ? 0 : H][x] ?? '-') ? 'r' : around);   // a river flows on, off the map
  const cells = new Map();
  const rings = [];
  for (let z = 0; z <= H; z++) {
    for (let x = 0; x <= W; x++) {
      const mark = at(x, z);
      if (mark === 'O') rings.push([x, z]);
      if (!ROADS.includes(mark)) continue;
      const exits = WAYS.map(([dx, dz]) => ROADS.includes(at(x + dx, z + dz)) || at(x + 2 * dx, z + 2 * dz) === 'O');
      const count = exits.filter(Boolean).length;
      const kind = mark === '+' ? 'over' : count === 4 ? 'cross' : count === 3 ? 'tee' : count === 2 ? (exits[0] === exits[2] ? 'straight' : 'corner') : null;
      if (!kind) throw new Error(`The road at ${x}, ${z} leads nowhere`);
      if (mark === '+' && count !== 4) throw new Error(`The bridge at ${x}, ${z} needs a road below it and one above`);
      if (kind !== 'straight' && (STRAIGHTS[mark] || 'b='.includes(mark) || (mark in ARROWS && exits[0] !== !(ARROWS[mark] % 2)))) throw new Error(`The special piece of road at ${x}, ${z} is not on a straight`);
      cells.set(key(x, z), { x, z, mark, kind, exits });
    }
  }
  for (const [x, z] of rings) {
    for (const [dx, dz] of WAYS) if (!cells.has(key(x + dx * 2, z + dz * 2))) throw new Error(`The roundabout at ${x}, ${z} needs four roads`);
  }
  return { W, H, margin, at, cells, rings };
}

/** The corners of the main road, clockwise: the way round that goes straight on at every junction. */
function traceLoop({ cells }) {
  const first = [...cells.values()].find((c) => c.kind === 'corner' && c.exits[0] && c.exits[1]);
  const corners = [];
  let here = first;
  let way = 0;
  for (let i = 0; i < 2000; i++) {
    if (here.kind === 'corner') {
      corners.push([here.x, here.z]);
      way = here.exits.findIndex((open, w) => open && w !== (way + 2) % 4);
    } else if (!here.exits[way]) {
      break;
    }
    here = cells.get(key(here.x + WAYS[way][0], here.z + WAYS[way][1]));
    if (here === first) return corners;
    if (!here) break;
  }
  throw new Error('The main road is not a loop that goes straight on at every junction');
}

/** The middle of a road that turns at some corners, `radius` wide. A closed one is a loop. */
export function middleOf(corners, closed, radius = 0.5) {
  const unit = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  };
  const middle = closed ? [] : [corners[0]];
  corners.forEach((c, i) => {
    if (!closed && (i === 0 || i === corners.length - 1)) return;
    const into = unit(corners[(i + corners.length - 1) % corners.length], c);
    const out = unit(c, corners[(i + 1) % corners.length]);
    for (let k = 0; k <= 16; k++) {
      const a = (Math.PI / 2) * (k / 16);
      const p = [0, 1].map((n) => c[n] - into[n] * radius + out[n] * radius - out[n] * radius * Math.cos(a) + into[n] * radius * Math.sin(a));
      const last = middle.at(-1);        // two bends in a row share a point
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) middle.push(p);
    }
  });
  if (!closed) middle.push(corners.at(-1));
  else if (Math.hypot(middle[0][0] - middle.at(-1)[0], middle[0][1] - middle.at(-1)[1]) < 1e-6) middle.pop();
  return middle;
}

/** The lane on the left of the middle of a road, in the direction of its points. */
export function laneBeside(path, closed) {
  const n = path.length;
  return path.map((p, i) => {
    const [a, b] = closed ? [path[(i + n - 1) % n], path[(i + 1) % n]] : [path[Math.max(0, i - 1)], path[Math.min(n - 1, i + 1)]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] + ((b[1] - a[1]) / d) * LANE, p[1] - ((b[0] - a[0]) / d) * LANE];
  });
}

/**
 * Hills. Heights are kept at the corners of the squares and are even in between.
 * Roads are level from side to side, and junctions and bends are flat, so squares'
 * corners that have to match are put in one group, which gets its average height.
 */
function buildHeights({ W, H, margin, at, cells, rings }, { hills = [], around }, decks, rivers, rails) {
  const flat = !hills.length && around !== '~' && ![...Array(H + 1)].some((_, z) => [...Array(W + 1)].some((__, x) => at(x, z) === '~'));
  if (flat) return { flat, heightAt: () => 0 };
  const across = W + 2 * margin + 2;     // corners in a row; corner (i, j) is at x = i - margin - 0.5
  const down = H + 2 * margin + 2;
  const index = (i, j) => j * across + i;
  const group = Array.from({ length: across * down }, (_, i) => i);
  const find = (i) => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
  const same = (list) => list.forEach((i) => { group[find(i)] = find(list[0]); });
  const road = new Set();
  const corners = (x, z, size = 1) => {
    const list = [];
    const half = (size - 1) / 2;
    for (let j = z - half; j <= z + half + 1; j++) for (let i = x - half; i <= x + half + 1; i++) list.push(index(i + margin, j + margin));
    return list;
  };
  for (const { x, z, mark, kind, exits } of cells.values()) {
    if (mark === '=') continue;          // a bridge has its own height
    const [nw, ne, sw, se] = corners(x, z);
    [nw, ne, sw, se].forEach((i) => road.add(i));
    if (kind !== 'straight') same([nw, ne, sw, se]);
    else if (exits[0]) { same([nw, sw]); same([ne, se]); } else { same([nw, ne]); same([sw, se]); }
  }
  for (const [x, z] of rings) { const all = corners(x, z, 3); all.forEach((i) => road.add(i)); same(all); }
  // a single track road is level, and so is the road at each end of it, where vehicles wait
  for (const { x, z, mark } of cells.values()) {
    if (mark !== 'n') continue;
    for (const [dx, dz] of WAYS) if (cells.has(key(x + dx, z + dz))) same([...corners(x, z), ...corners(x + dx, z + dz)]);
  }
  // a railway is level from side to side, and all of it is level at bends and crossings
  const near = [...rails.values()].filter(({ x, z }) => x >= -margin && x <= W + margin && z >= -margin && z <= H + margin);
  for (const { x, z, ways, bend, road: crossing } of near) {
    const [nw, ne, sw, se] = corners(x, z);
    [nw, ne, sw, se].forEach((i) => road.add(i));
    if (bend || crossing) same([nw, ne, sw, se]);
    else if (ways[0] % 2) { same([nw, ne]); same([sw, se]); } else { same([nw, sw]); same([ne, se]); }
  }
  // a bridge starts and ends at the same height, and land below one is level
  const ends = decks.map((deck) => {
    const land = deck.squares.flatMap(({ x, z }) => corners(x, z));
    const [first, last] = [deck.squares[0], deck.squares.at(-1)].map(({ x, z }) => corners(x, z));
    const mine = deck.sea ? (deck.axis ? [first[0], first[1], last[2], last[3]] : [first[0], first[2], last[1], last[3]]) : land;
    mine.forEach((i) => road.add(i));
    same(mine);
    return mine[0];
  });
  const water = rivers.flatMap(([x, z]) => corners(x, z));
  if (water.length) same(water);         // rivers are level
  water.forEach((i) => road.add(i));
  const height = new Float64Array(across * down);
  const sea = around === '~';
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const [x, z] = [i - margin - 0.5, j - margin - 0.5];
      let h = hills.reduce((t, [hx, hz, wide, tall]) => t + tall * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / wide ** 2), 0);
      if (!road.has(index(i, j))) {
        const edge = Math.min(i, j, across - 1 - i, down - 1 - j);
        if (!sea) h *= Math.min(1, edge / margin);     // the land beyond the map is flat
        const around4 = [[0, 0], [-1, 0], [0, -1], [-1, -1]].map(([a, b]) => at(x + 0.5 + a, z + 0.5 + b));
        const wet = around4.filter((mark) => mark === '~').length;
        if (wet) h = wet === 4 ? SEA_BED : SHORE;
      }
      height[index(i, j)] = h;
    }
  }
  const totals = new Map();
  height.forEach((h, i) => {
    const g = totals.get(find(i)) ?? [0, 0];
    totals.set(find(i), [g[0] + h, g[1] + 1]);
  });
  height.forEach((_, i) => { const [t, n] = totals.get(find(i)); height[i] = t / n; });
  if (water.length) { const level = find(water[0]); height.forEach((_, i) => { if (find(i) === level) height[i] = 0; }); }
  // where a road would be too steep, share the climb with the squares on either side
  const climbs = [...cells.values()].filter((c) => c.kind === 'straight' && c.mark !== '=').map(({ x, z, exits }) => {
    const [nw, ne, sw] = corners(x, z);
    return [...(exits[0] ? [find(nw), find(ne)] : [find(nw), find(sw)]), STEEPEST];
  });
  for (const { x, z, ways, bend, road: crossing } of near) {
    if (bend || crossing) continue;
    const [nw, ne, sw] = corners(x, z);
    climbs.push([find(nw), find(ways[0] % 2 ? sw : ne), RAIL_STEEPEST]);
  }
  for (let i = 0; i < 400; i++) {
    let steep = false;
    for (const [p, q, most] of climbs) {
      const over = Math.abs(height[p] - height[q]) - most;
      if (over < 1e-6) continue;
      steep = true;
      const up = Math.sign(height[p] - height[q]) * over * 0.5;
      height[p] -= up;
      height[q] += up;
    }
    if (!steep) break;
  }
  height.forEach((_, i) => { height[i] = height[find(i)]; });
  decks.forEach((deck, i) => { deck.base = height[ends[i]]; });
  const heightAt = (x, z) => {
    const u = Math.min(across - 1.000001, Math.max(0, x + margin + 0.5));
    const v = Math.min(down - 1.000001, Math.max(0, z + margin + 0.5));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    return (height[index(i, j)] * (1 - a) + height[index(i + 1, j)] * a) * (1 - b)
      + (height[index(i, j + 1)] * (1 - a) + height[index(i + 1, j + 1)] * a) * b;
  };
  return { flat, heightAt };
}

/** Everything about a map except its lanes. */
export function buildGround(plan) {
  const { theme } = plan;
  const drawing = readPlan(plan);
  const { W, H, margin, at, cells, rings } = drawing;
  const tiles = [];                      // { model, x, z, degrees, paint }
  const trees = [];                      // { model, x, z, degrees, radius }, and rocks
  const occupied = new Set();
  const tunnels = [];                    // road under a tunnel roof: [x0, z0, x1, z1]
  const solid = [];                      // tunnel walls and the sea, the same
  const bays = [];                       // parking beside the road, the same
  const rivers = [];
  for (let z = -margin; z <= H + margin; z++) for (let x = -margin; x <= W + margin; x++) if (RIVER.includes(at(x, z))) rivers.push([x, z]);
  const spans = findDecks(drawing);
  const isWet = (deck, { x, z }) => (deck.axis ? [at(x - 1, z), at(x + 1, z)] : [at(x, z - 1), at(x, z + 1)]).every((mark) => mark === '~');
  const overSea = new Set(spans.flatMap((deck) => deck.squares.filter((cell) => isWet(deck, cell))));

  // ---- railways ----
  const railways = layRailways(plan.railways, drawing);
  const onRails = (x, z) => railways.squares.get(key(x, z));
  for (const { x, z, ways, bend, road } of railways.squares.values()) {
    const model = road ? 'roads/rail-road-crossing' : bend ? 'roads/rail-corner' : 'roads/rail-straight';
    // the corner joins south to east, and the straight pieces go north to south, except the crossing, whose road does
    const turned = bend ? spin(-ways.find((w) => ways.includes((w + 1) % 4))) : ways[0] % 2 !== (road ? 1 : 0) ? 0 : 90;
    tiles.push({ model, x, z, degrees: turned, paint: theme.paint });
  }

  // ---- roads ----
  const lay = (model, x, z, degrees) => tiles.push({ model: `roads/${model}`, x, z, degrees, paint: theme.paint });
  const oneWay = (x, z) => cells.get(key(x, z))?.mark in ARROWS;
  for (const cell of cells.values()) {
    const { x, z, mark, kind, exits } = cell;
    occupied.add(key(x, z));
    if (onRails(x, z)) continue;         // a level crossing has been laid
    const eastWest = mark === '+' ? cells.get(key(x + 1, z)).mark !== '=' : exits[0];
    const side = kind === 'tee' ? (exits.indexOf(false) + 2) % 4 : null;
    if (mark === '=') {                  // the bridge itself is laid below
      if (!overSea.has(cell)) tiles.push({ model: 'scenery/terrain-grass', x, z, degrees: 0, paint: theme.paint });
      else tiles.push({ model: 'scenery/terrain-grass', x, z, degrees: 0, paint: 'sand' });
    } else if (NARROW.includes(mark)) {
      if (kind === 'corner') lay(`${theme.road}-small-corner`, x, z, spin(2 - exits.findIndex((open, w) => open && exits[(w + 1) % 4])));
      else lay(`${theme.road}-small`, x, z, eastWest ? 90 : 0);
    } else if (mark === 'b') lay('grass-river-bridge', x, z, eastWest ? 90 : 0);
    else if (side !== null && oneWay(x + WAYS[side][0], z + WAYS[side][1])) lay(`${theme.road}-junction-small`, x, z, spin(-side));
    else if (kind === 'corner') lay(`${theme.road}-corner`, x, z, spin(-exits.findIndex((open, w) => open && exits[(w + 1) % 4])));
    else if (kind === 'tee') lay(`${theme.road}-junction`, x, z, spin(1 - exits.indexOf(false)));
    else if (kind === 'cross') lay(`${theme.road}-crossing`, x, z, 0);
    else if (mark === 't') {
      lay('tunnel', x, z, eastWest ? 0 : 90);
      const [w, d] = eastWest ? [0.5, HALF_ROAD] : [HALF_ROAD, 0.5];
      tunnels.push([x - w, z - d, x + w, z + d]);
      if (eastWest) solid.push([x - 0.5, z - 0.5, x + 0.5, z - 0.25], [x - 0.5, z + 0.25, x + 0.5, z + 0.5]);
      else solid.push([x - 0.5, z - 0.5, x - 0.25, z + 0.5], [x + 0.25, z - 0.5, x + 0.5, z + 0.5]);
    } else {
      // the parking model has its bay on the right (+x); k puts it south or east, K north or west
      const bay = mark === 'k' ? 1 : mark === 'K' ? -1 : 0;
      lay(STRAIGHTS[mark] ?? theme.road, x, z, eastWest ? (bay < 0 ? 90 : bay > 0 ? 270 : 90) : (bay < 0 ? 180 : 0));
      if (bay) {
        const [near, far] = [0.2 * bay, 0.43 * bay].sort((a, b) => a - b);
        bays.push(eastWest ? [x - 0.4, z + near, x + 0.4, z + far] : [x + near, z - 0.4, x + far, z + 0.4]);
      }
    }
  }
  for (const [x, z] of rings) {
    lay(`${theme.road}-roundabout-assembled`, x, z, 0);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) occupied.add(key(x + i, z + j));
  }
  for (const [x, z] of rivers) {
    if (at(x, z) === 'b') {              // the water on both sides of a bridge
      const eastWest = cells.get(key(x, z)).exits[0];
      for (const side of [-1, 1]) {
        const [a, b] = [0.38 * side, 0.5 * side].sort((p, q) => p - q);
        solid.push(eastWest ? [x - 0.25, z + a, x + 0.25, z + b] : [x + a, z - 0.25, x + b, z + 0.25]);
      }
      continue;
    }
    const wet = WAYS.map(([dx, dz]) => RIVER.includes(at(x + dx, z + dz)));
    if (wet.filter(Boolean).length !== 2) throw new Error(`The river at ${x}, ${z} stops, or divides`);
    occupied.add(key(x, z));
    if (wet[0] !== wet[2]) lay('grass-river-corner', x, z, spin(-wet.findIndex((open, w) => open && wet[(w + 1) % 4])));
    else lay('grass-river', x, z, wet[0] || wet[2] ? 90 : 0);
    solid.push([x - 0.25, z - 0.25, x + 0.25, z + 0.25]);
    WAYS.forEach(([dx, dz], w) => { if (wet[w]) solid.push([x + Math.min(dx * 0.5, dz ? -0.25 : 0), z + Math.min(dz * 0.5, dx ? -0.25 : 0), x + Math.max(dx * 0.5, dz ? 0.25 : 0), z + Math.max(dz * 0.5, dx ? 0.25 : 0)]); });
  }
  const heights = buildHeights(drawing, plan, spans, rivers, railways.squares);
  const above = buildDecks(spans, heights.heightAt);
  tiles.push(...above.tiles);

  // ---- buildings: listed in the plan, or drawn in it beside a road ----
  const random = seeded(plan.seed ?? 7);
  const buildings = (plan.buildings ?? []).map(makeBuilding);
  const places = Object.fromEntries(Object.entries(plan.places ?? {}).map(([id, where]) => [id, { ...PLACES[id], ...where }]));
  const apart = ([ax0, az0, ax1, az1], [bx0, bz0, bx1, bz1]) => ax1 <= bx0 || bx1 <= ax0 || az1 <= bz0 || bz1 <= az0;
  const fits = ({ box }) => {
    for (let x = Math.round(box[0]); x <= Math.round(box[2]); x++) for (let z = Math.round(box[1]); z <= Math.round(box[3]); z++) if (occupied.has(key(x, z)) || onRails(x, z) || at(x, z) === '~') return false;
    return buildings.every((b) => apart(b.box, box));
  };
  /** A building facing the road beside a square. */
  const face = (x, z, model, roof) => {
    const way = [1, 3, 0, 2].find((w) => {
      const beside = cells.get(key(x + WAYS[w][0], z + WAYS[w][1]));
      return beside?.kind === 'straight' && beside.mark !== '=';
    });
    if (way === undefined) return null;
    const [dx, dz] = WAYS[way];
    const away = 1 - FRONT - depthOf(model);
    return { way, ...makeBuilding([model, x + dx * away, z + dz * away, spin(1 - way), roof]) };
  };
  const drawn = [];
  for (let z = 0; z <= H; z++) for (let x = 0; x <= W; x++) drawn.push([x, z, at(x, z)]);
  for (const [x, z, mark] of drawn) {    // the places first, so that nothing else takes their space
    const id = plan.marks?.[mark];
    if (!id) continue;
    const b = face(x, z, PLACES[id].model, PLACES[id].roof);
    if (!b || !fits(b)) throw new Error(`The ${PLACES[id].name} does not fit at ${x}, ${z}`);
    buildings.push(b);
    places[id] = { ...PLACES[id], at: [b.x, b.z], road: [x + WAYS[b.way][0], z + WAYS[b.way][1]] };
  }
  const pick = (list) => list[Math.floor(random() * list.length)];
  for (const [x, z, mark] of drawn) {
    const kinds = { h: theme.homes, c: theme.shops, s: theme.towers }[mark];
    if (!kinds) continue;
    for (let tries = 0; tries < 6; tries++) {
      const model = pick(kinds);
      const b = face(x, z, model, null) ?? makeBuilding([model, x, z, spin(Math.floor(random() * 4))]);
      if (!fits(b)) continue;
      buildings.push(b);
      break;
    }
  }
  const driveways = buildings.map(driveway).filter(Boolean);

  // ---- land ----
  const builtOn = ({ x, z, radius }) => buildings.some(({ box: [x0, z0, x1, z1] }) => {
    const space = radius ? radius + 0.05 : CROWN;
    return x > x0 - space && x < x1 + space && z > z0 - space && z < z1 + space;
  });
  const { kinds = ['tree', 'tree-tall', 'tree-pine', 'tree-pine-tall'], most = 4, rocks = 0, stones = ['rocks'], plants: small = [], growth = 2 } = theme;
  const inKit = (model) => (model.includes('/') ? model : `scenery/${model}`);
  const chance = seeded((plan.seed ?? 7) + 100);   // apart from the trees, so that small plants move none of them
  const plants = [];                     // { model, x, z, degrees, scale } for anything a car can drive through
  for (let x = -margin; x <= W + margin; x++) {
    for (let z = -margin; z <= H + margin; z++) {
      if (occupied.has(key(x, z))) continue;
      const mark = at(x, z);
      const paint = theme.fields?.[mark] ?? (mark === '~' || WAYS.some(([a, b]) => at(x + a, z + b) === '~') ? theme.shore ?? 'sand' : 'hcsy'.includes(mark) ? theme.built ?? theme.paint : theme.paint);
      if (mark === '~') {
        solid.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5]);
        // only the sea beside a raised road has land to draw, because the rest is under water
        if (![[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].some(([a, b]) => heights.heightAt(x + a, z + b) > SHORE - 0.01)) continue;
      }
      if (!onRails(x, z)) tiles.push({ model: 'scenery/terrain-grass', x, z, degrees: 0, paint });
      if (theme.fields?.[mark] && !onRails(x, z)) plants.push(...plantField(x, z, theme.fields[mark]));
      if (mark === '~' || mark === ',' || mark === 'y' || theme.fields?.[mark]) continue;
      for (let i = small.length && !'hcs'.includes(mark) ? Math.floor(chance() * (growth + 1)) : 0; i > 0; i--) {
        const model = small[Math.floor(chance() * small.length)];
        plants.push({ model, x: x + chance() * 0.9 - 0.45, z: z + chance() * 0.9 - 0.45, degrees: chance() * 360, scale: scaleOf(model) });
      }
      const count = Math.floor(random() * (mark === 'f' ? 5 : 'hcs'.includes(mark) ? 2 : most));
      for (let i = 0; i < count; i++) {
        const rock = rocks > 0 && random() < rocks;
        const model = inKit(rock ? stones[(x * 7 + z * 13 + i + 700) % stones.length] : kinds[Math.floor(random() * kinds.length)]);
        const tree = {
          model,
          x: x + random() * 0.7 - 0.35,
          z: z + random() * 0.7 - 0.35,
          degrees: random() * 360,
          ...(model.includes('nature/') && { scale: scaleOf(model) }),
          ...(rock && (ROCKS[model] ? { radius: ROCKS[model] } : { radius: ROCK, scale: 0.6 })),
        };
        const near = rock ? 0.85 : 0.5;  // keep big rocks off the road
        if (rock && WAYS.some(([a, b]) => occupied.has(key(x + a, z + b)) && Math.max(Math.abs(tree.x - x - a), Math.abs(tree.z - z - b)) < near)) continue;
        if (trees.every((t) => Math.hypot(t.x - tree.x, t.z - tree.z) >= (rock || t.radius ? 0.5 : 0.35))) trees.push(tree);
      }
    }
  }
  // cut down last, so that adding a building leaves every other tree where it was
  const clear = (t) => !builtOn(t) && !onRails(Math.round(t.x), Math.round(t.z));
  trees.splice(0, trees.length, ...trees.filter(clear));
  // what the map asks for by name: rocks and trees stop a car, and the rest does not
  for (const [model, x, z, degrees = 0, scale = scaleOf(model)] of plan.things ?? []) {
    if (ROCKS[model] || /tree|cactus|statue|tent/.test(model)) trees.push({ model, x, z, degrees, scale, radius: ROCKS[model] ?? (/tent/.test(model) ? 0.15 : undefined) });
    else plants.push({ model, x, z, degrees, scale, kept: true });
  }
  plants.splice(0, plants.length, ...plants.filter((t) => t.kept || clear(t)));
  for (const [x, z] of rings) trees.push({ model: inKit(theme.island ?? 'tree-tall'), x, z, degrees: 0, scale: scaleOf(theme.island ?? '') });

  // ---- the hills that tunnels go through, in the space that is left ----
  const square = ([x, z], r = 0.5) => [x - r, z - r, x + r, z + r];
  const { mounds, raisedAt, walls: slopes, crown } = buildMounds(cells, [
    ...[...cells.values()].filter((c) => c.mark !== 't').map(({ x, z }) => square([x, z])), ...rings.map((ring) => square(ring, 1.5)),
    ...[...railways.squares.values()].map(({ x, z }) => square([x, z])), ...rivers.map((at) => square(at)),
    ...drawn.filter(([, , mark]) => mark === '~').map((at) => square(at)), ...buildings.map((b) => b.box),
  ]);
  const crowns = crown.map(([x, z], i) => {   // trees over the road, apart from the rest because they must not stop a car in the tunnel
    const model = inKit(kinds[i % kinds.length] ?? stones[0]);
    return { model, x, z, degrees: i * 77, scale: scaleOf(model) };
  });

  // ---- what stops a car, looked up by square ----
  const walls = [...buildings.map((b) => b.box), ...solid, ...slopes, ...above.walls];
  const nearby = (list, reach) => {
    const squares = new Map();
    list.forEach((item) => {
      const [x0, z0, x1, z1] = reach(item);
      for (let x = Math.round(x0); x <= Math.round(x1); x++) for (let z = Math.round(z0); z <= Math.round(z1); z++) {
        if (!squares.has(key(x, z))) squares.set(key(x, z), []);
        squares.get(key(x, z)).push(item);
      }
    });
    return (x, z) => squares.get(key(Math.round(x), Math.round(z))) ?? [];
  };
  const treesBy = nearby(trees, (t) => [t.x - 0.6, t.z - 0.6, t.x + 0.6, t.z + 0.6]);
  const wallsBy = nearby(walls, ([x0, z0, x1, z1]) => [x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4]);

  /**
   * How far a circle must move to be clear of trees, buildings and walls. `up` is whether it is on a bridge;
   * without it, the circle must be clear of everything on both levels.
   */
  function pushOut(x, z, radius, up) {
    let px = x;
    let pz = z;
    for (const t of up ? [] : treesBy(x, z)) {
      const dx = px - t.x;
      const dz = pz - t.z;
      const d = Math.hypot(dx, dz);
      const gap = d - radius - (t.radius ?? TRUNK);
      if (gap < 0 && d > 1e-9) {
        px -= (dx / d) * gap;
        pz -= (dz / d) * gap;
      }
    }
    for (const [x0, z0, x1, z1, level] of wallsBy(x, z)) {
      if (up !== undefined && (level ?? 'down') !== (up ? 'up' : 'down')) continue;
      const nx = Math.min(x1, Math.max(x0, px));
      const nz = Math.min(z1, Math.max(z0, pz));
      const d = Math.hypot(px - nx, pz - nz);
      if (d > 1e-4 && d < radius) {
        px = nx + ((px - nx) / d) * radius;
        pz = nz + ((pz - nz) / d) * radius;
      } else if (d <= 1e-4) {
        pz = pz < (z0 + z1) / 2 ? z0 - radius : z1 + radius;
      }
    }
    const edge = margin - 0.6;
    px = Math.min(W + edge, Math.max(-edge, px));
    pz = Math.min(H + edge, Math.max(-edge, pz));
    return [px - x, pz - z];
  }

  function onRoad(x, z) {
    const arm = HALF_ROAD + KERB;
    for (const [rx, rz] of rings) {
      const dx = Math.abs(x - rx);
      const dz = Math.abs(z - rz);
      const r = Math.hypot(dx, dz);
      if (r < 1.5 && r > 0.745 && (r < 1.25 || Math.min(dx, dz) < arm)) return true;
      if (Math.max(dx, dz) <= 1.5 && Math.min(dx, dz) < arm && r >= 1.2) return true;
    }
    if (bays.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) return true;
    const cell = cells.get(key(Math.round(x), Math.round(z)));
    if (!cell) return false;
    const [dx, dz] = [x - cell.x, z - cell.z];
    const half = NARROW.includes(cell.mark) ? HALF_NARROW : HALF_ROAD;
    if (cell.kind === 'corner') {        // part of a ring round the corner of the square
      const cx = cell.exits[0] ? 0.5 : -0.5;
      const cz = cell.exits[1] ? 0.5 : -0.5;
      return Math.abs(Math.hypot(dx - cx, dz - cz) - 0.5) < half;
    }
    const [e, s, w, n] = cell.exits;
    return (Math.abs(dz) < half && (dx > 0 ? e : w)) || (Math.abs(dx) < half && (dz > 0 ? s : n));
  }

  const middle = middleOf(traceLoop(drawing), true);
  const lanes = [middle, [...middle].reverse()].map((path) => new Path(laneBeside(path, true)));
  const { decks, pillars, covers, levelAt, surfaceAt, laneHeight, apart: levelsApart, onDeck } = above;
  return {
    W, H, margin, at, fields: theme.fields, cells, rings, tiles, trees, plants, buildings, driveways, places, tunnels, mounds, raisedAt, crowns, railways, boats: planBoats(plan.boats), lake: plan.around !== '~' && plan.rows.some((row) => row.includes('~')), lanes, onRoad, pushOut, ...heights,
    decks, pillars, covers, levelAt, surfaceAt, laneHeight, levelsApart, onDeck, level: heights.flat && !decks.length,
  };
}
