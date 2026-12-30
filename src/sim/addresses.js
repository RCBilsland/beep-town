// The addresses of a map. Every road has a name, and every half square along it has two
// numbers, whether or not anything stands there: odd on the left and even on the right, going
// away from the middle of the map. So a number says how far along its road a place is, a field
// or a beach has one too, and a new building never changes the others.
//
// An address is written '14 High Street', in every language, and that is also how a program
// names one as its destination. Away from the roads, a place is in a square of the map such as
// B4, and is found from the nearest address. All for driving on the left: see sides.js.
//
// A map gives `streets`:
//   names    { road name: a square of that road }. A road goes round corners and straight on at
//            junctions, until it ends at another road, a roundabout or one of the `ends`
//   ends     squares where one road ends and the next begins
//   rings    the names of the roundabouts, in the order they appear in the drawing

import { Path, LANE, WIDE, cornerOf, middleOf } from './road.js';

const PLOT = 0.5;                       // how much road each pair of numbers has
const NEAR_JUNCTION = 0.8;              // stop at least this far from the ends of a road, if it is long enough
const IN_FRONT = 1.4;                   // a building this close to the road it faces is on it
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = (x, z) => `${x},${z}`;
const back = (way) => (way + 2) % 4;

/** Whether some text is an address, on any map. */
export const isAddress = (place) => typeof place === 'string' && /^\d{1,4} \S/.test(place);

/** The square of the map that a point is in: letters go across, with AA after Z, and numbers go down. */
export function squareAt({ W }, x, z, mirrored = false) {
  const column = mirrored ? W - Math.round(x) : Math.round(x);
  const row = Math.round(z) + 1;
  if (column < 0 || column >= 26 * 27 || row < 1) return null;
  const letters = (column < 26 ? '' : String.fromCharCode(64 + Math.floor(column / 26))) + String.fromCharCode(65 + (column % 26));
  return `${letters}${row}`;
}

/** Each road of a map, as the squares it goes through: [{ squares: [[x, z]...], start, end }]. */
export function trace({ cells }, ends) {
  const done = new Set();                // "x,z,way" for each way out of a square that has been followed
  const stops = new Set(ends.map(([x, z]) => key(x, z)));
  const through = (cell, into) => {      // the way out of a square for a road that comes in heading `into`, or null
    if (stops.has(key(cell.x, cell.z))) return null;
    if (cell.exits[into]) return into;
    return cell.kind === 'corner' ? cell.exits.findIndex((open, w) => open && w !== back(into)) : null;
  };
  const found = [];
  for (const cell of cells.values()) {
    cell.exits.forEach((open, way) => {
      const [bx, bz] = [cell.x - WAYS[way][0], cell.z - WAYS[way][1]];
      const ring = cell.exits[back(way)] && !cells.has(key(bx, bz)) ? [bx, bz] : null;
      // a road begins at the edge of a roundabout, where it is made to, and where it leaves the side of another
      const begins = open && (ring || stops.has(key(cell.x, cell.z)) || (cell.kind !== 'corner' && !cell.exits[back(way)]));
      if (!begins || done.has(`${cell.x},${cell.z},${way}`)) return;
      const squares = [[cell.x, cell.z]];
      let here = cell;
      let w = way;
      let last = null;
      for (;;) {
        const next = cells.get(key(here.x + WAYS[w][0], here.z + WAYS[w][1]));
        if (!next) { last = [here.x + WAYS[w][0], here.z + WAYS[w][1]]; break; }   // a roundabout
        squares.push([next.x, next.z]);
        here = next;
        const out = through(here, w);
        if (out === null) break;
        w = out;
      }
      done.add(`${here.x},${here.z},${back(w)}`);     // the same road from its other end
      const half = (from, to) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      found.push({ squares, points: [...(ring ? [half(ring, squares[0])] : []), ...squares, ...(last ? [half(last, squares.at(-1))] : [])] });
    });
  }
  return found;
}

/** The names, numbers and addresses of everything on a map. */
export function placeAddresses(ground, { edges, spots }, { names, ends = [], rings: ringNames = [] }) {
  const { W, H, cells, rings, buildings, places, at, fields } = ground;
  const roads = edges.filter((e) => e.kind === 'road');

  // ---- roads ----
  const fromMiddle = ([x, z]) => Math.hypot(x - W / 2, z - H / 2);
  const isWide = ([x, z]) => Boolean(cells.get(key(x, z))?.wide);
  /** The rest of a road that ends at a wide bend: round the curve, as far as the middle of it, where the next road begins. */
  const halfBend = (end, from) => {
    if (!isWide(end)) return [];
    const [x, z] = end;
    const along = [Math.sign(from[0] - x), Math.sign(from[1] - z)];
    const { exits } = cells.get(key(x, z));
    const side = WAYS.find(([dx, dz], way) => exits[way] && !(dx === along[0] && dz === along[1]));
    return Array.from({ length: 21 }, (_, i) => {
      const [a, b] = [Math.cos((i * Math.PI) / 80), Math.sin((i * Math.PI) / 80)];
      return [0, 1].map((n) => end[n] + WIDE * ((1 - b) * along[n] + (1 - a) * side[n]));
    });
  };
  const insideOf = (turns) => [isWide(turns[0]) ? 1 : 0, isWide(turns.at(-1)) ? -1 : undefined];
  const streets = trace(ground, ends).map(({ squares, points }) => {
    const mine = Object.keys(names).filter((name) => squares.some(([x, z]) => x === names[name][0] && z === names[name][1]));
    if (mine.length !== 1) throw new Error(`The road from ${squares[0]} to ${squares.at(-1)} has ${mine.length} names: ${mine}`);
    if (fromMiddle(points.at(-1)) < fromMiddle(points[0]) - 1e-9) points.reverse();
    const turns = points.filter((q, i) => {
      const [before, after] = [points[i - 1], points[i + 1]];
      return !before || !after || Math.abs((q[0] - before[0]) * (after[1] - q[1]) - (q[1] - before[1]) * (after[0] - q[0])) > 1e-9;
    });
    const middle = middleOf(turns.map(([x, z]) => cornerOf({ x, z, wide: cells.get(key(x, z))?.wide })), false);
    const path = new Path([...halfBend(turns[0], turns[1]).reverse(), ...middle.slice(...insideOf(turns)), ...halfBend(turns.at(-1), turns.at(-2))], false);
    return { name: mine[0], path, numbers: Math.ceil(path.length / PLOT - 1e-6) * 2 };
  });
  if (streets.length !== Object.keys(names).length) throw new Error('Some names are not beside a road of their own');
  if (rings.length !== ringNames.length) throw new Error('Every roundabout needs a name');
  const streetBy = new Map(streets.map((s) => [s.name, s]));

  /** The number on one side of a road, some way along it. */
  const numberAt = (street, s, left) => Math.min(street.numbers / 2 - 1, Math.floor(s / PLOT + 1e-9)) * 2 + (left ? 1 : 2);

  /** The nearest address to a point, on a road that goes the way of `dir` if there is one: { street, number, address, away }. */
  function addressAt(x, z, dir = null) {
    let best = { d: Infinity };
    for (const street of streets) {
      const n = street.path.nearest(x, z, best.d);
      if (dir && n.dir && Math.abs(n.dir[0] * dir[0] + n.dir[1] * dir[1]) < 0.5) continue;   // the road that passes above or below
      if (n.d < best.d - 1e-6) best = { ...n, street };
    }
    if (!best.street) return addressAt(x, z);
    const { street, s, dir: along } = best;
    const left = (x - best.x) * along[1] - (z - best.z) * along[0] >= 0;
    const number = numberAt(street, s, left);
    return { street: street.name, number, address: `${number} ${street.name}`, away: best.d };
  }

  const ringAt = (x, z) => {
    const i = rings.findIndex(([, , { box: [x0, z0, x1, z1] }]) => x > x0 - 0.5 && x < x1 + 0.5 && z > z0 - 0.5 && z < z1 + 0.5);
    return i < 0 ? null : ringNames[i];
  };

  // ---- buildings: numbered on the road they face, or if they stand further back, on the nearest ----
  const taken = new Map();
  const doors = buildings.map((b) => {
    const [fx, fz] = [Math.round(Math.sin((b.degrees * Math.PI) / 180)), Math.round(Math.cos((b.degrees * Math.PI) / 180))];
    for (let d = 0; d <= IN_FRONT + 0.001; d += 0.05) {
      const [x, z] = [b.x + fx * d, b.z + fz * d];
      const near = addressAt(x, z);
      // just before the middle of the road, so that the side is still known
      if (near.away < 0.1 && cells.has(key(Math.round(x), Math.round(z)))) return { b, ...near, away: d, front: true };
    }
    return { b, ...addressAt(b.x, b.z), front: false };
  });
  for (const { b, address, number, street, front } of [...doors].sort((p, q) => q.front - p.front || p.away - q.away)) {
    const before = taken.get(address) ?? 0;
    taken.set(address, before + 1);
    const letter = before ? String.fromCharCode(64 + before) : '';   // 14, then 14A and 14B behind it
    Object.assign(b, { number: `${number}${letter}`, address: `${number}${letter} ${street}`, front });
  }
  for (const place of Object.values(places)) place.address = buildings.find((b) => b.x === place.at[0] && b.z === place.at[1]).address;
  const placeAt = (b) => Object.values(places).find((place) => place.at[0] === b.x && place.at[1] === b.z);

  // ---- finding an address ----
  const known = new Map();
  /** Where to stop for a place or an address, as in `spots`, or null if it is not on this map. */
  function spotsFor(place) {
    if (Object.hasOwn(spots, place)) return spots[place];
    if (!isAddress(place)) return null;
    if (known.has(place)) return known.get(place);
    const [, digits, name] = place.match(/^(\d+) (.+)$/) ?? [];
    const street = streetBy.get(name);
    const number = Number(digits);
    if (!street || String(number) !== digits || number < 1 || number > street.numbers) return null;
    const [x, z] = street.path.at((Math.floor((number - 1) / 2) + 0.5) * PLOT);
    const { dir } = street.path.nearest(x, z);
    const crosses = (n) => ground.onDeck(x, z) && n.dir && Math.abs(n.dir[0] * dir[0] + n.dir[1] * dir[1]) < 0.5;
    const all = roads.map((edge) => ({ edge, ...edge.path.nearest(x, z, 2.5) })).filter((n) => !crosses(n));
    const nearest = Math.min(...all.map((n) => n.d));
    const found = all.filter((n) => n.d < Math.max(LANE * 1.5, nearest + 0.01)).map(({ edge, s }) => {
      const space = Math.min(NEAR_JUNCTION, edge.length / 2);
      const stop = Math.min(edge.length - space, Math.max(space, s));
      return { edge, s: stop, at: edge.path.at(stop) };
    }).filter(({ at }, _, [first]) => Math.hypot(at[0] - first.at[0], at[1] - first.at[1]) < 1);   // at one end of a single track road
    known.set(place, found);
    return found;
  }

  /** A point at the side of the road by an address on this map. */
  function besideRoad(address) {
    const [, number, name] = address.match(/^(\d+) (.+)$/);
    const { path } = streetBy.get(name);
    const [x, z] = path.at((Math.floor((number - 1) / 2) + 0.5) * PLOT);
    const { dir } = path.nearest(x, z);
    const out = number % 2 ? 0.42 : -0.42;
    return [x + dir[1] * out, z - dir[0] * out];
  }

  /**
   * What is at any point of the map, on or off the road, and its address:
   *   { kind, building, place, ring, roads, address, near }
   * `near` is true when the point is not beside its road. `roads` are those that meet at a junction.
   */
  function lookAt(x, z) {
    const building = buildings.find(({ box: [x0, z0, x1, z1] }) => x > x0 - 0.03 && x < x1 + 0.03 && z > z0 - 0.03 && z < z1 + 0.03);
    if (building) return { kind: 'building', building, place: placeAt(building), address: building.address, near: !building.front };
    const { address, away } = addressAt(x, z);
    const ring = ringAt(x, z);
    if (ring) return { kind: 'ring', ring, address, near: true };
    const [cx, cz] = [Math.round(x), Math.round(z)];
    const cell = cells.get(key(cx, cz));
    const meet = cell && cell.kind !== 'straight' && cell.kind !== 'over' ? streets.filter((s) => s.path.nearest(cx, cz, 0.3).d < 0.3).map((s) => s.name) : [];
    if (meet.length > 1) return { kind: 'junction', roads: meet, address, near: false };
    const mark = cell?.mark ?? at(cx, cz);
    const rails = ground.railways.squares.has(key(cx, cz));
    const kind = rails ? (cell ? 'levelCrossing' : 'railway') : cell ? { '=': 'bridge', '+': 'bridge', b: 'bridge', n: 'narrow', '>': 'oneWay', '<': 'oneWay', '^': 'oneWay', V: 'oneWay', k: 'parking', K: 'parking', z: 'crossing', Z: 'crossing', t: 'tunnel' }[mark] ?? 'road'
      : mark === '~' ? 'sea' : mark === 'r' ? 'river' : mark === 'f' ? 'forest' : fields?.[mark] ? 'field' : 'land';
    return { kind, address, near: away > 1 };
  }

  return { streets, ringNames, addressAt, ringAt, spotsFor, besideRoad, lookAt };
}
