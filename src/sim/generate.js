// Makes the plan of a map from a code, in the same form as the ones written by hand in maps.js.
//
// IMPORTANT: a code has to make the same map for ever. If a change here, or in how road.js chooses
// buildings and trees, would alter a map, keep the old way for old codes and give the new one the next
// VERSION. test/generate.test.js fails if a map has changed. Only whole numbers decide the layout,
// so that every device agrees.
//
//   1  the land is divided into blocks by a grid of possible roads, with gaps of 4 to 6 squares
//   2  the main road goes round the outside, after some blocks are taken away
//   3  side roads go from one road to another, so there are no dead ends
//      a roundabout and a single track road are put in first, because they need roads of a certain shape
//   4  a railway, river or lake goes along the middle of the blocks, so it only meets roads that are straight
//   5  places, crossings, buildings and fields go beside the roads
//   6  roads and the map get names

import { ARROWS, readPlan, seeded, WAYS } from './road.js';
import { trace } from './addresses.js';

// what each version added
//   1  the first
//   2  wide bends, roundabouts with 3 exits, and large roundabouts
export const VERSION = 2;

const nature = (...names) => names.map((n) => `nature/${n}`);
const SIZES = {                         // blocks across and down, the longest the main road's sides can be, and room for cars
  small: { across: 3, down: 2, wide: 15, high: 11, most: 12, lane: 4 },
  medium: { across: 4, down: 3, wide: 19, high: 14, most: 16, lane: 5 },
  large: { across: 5, down: 4, wide: 23, high: 18, most: 20, lane: 6 },
  xlarge: { across: 7, down: 5, wide: 32, high: 23, most: 20, lane: 8 },
};
const ROADS = { few: 15, some: 55, many: 100 };         // how much of the possible side road there is, out of 100
const TRAFFIC = { quiet: 50, normal: 100, busy: 140 };
// h, c, s: how many squares beside a road have a home, shop or tower, and f, field, yard: how much is forest, fields or paved yards, out of 100
const LANDS = {
  countryside: { h: 12, f: 10, field: 60, limit: 40, theme: { fields: { w: 'wheat', g: 'crops' }, most: 3 }, ends: ['Farm', 'Vale', 'Meadows', 'Green'] },
  town: { h: 42, c: 10, f: 8, limit: 30, theme: { most: 3 }, ends: ['Town', 'Village', 'Heath', 'Cross'] },
  city: { h: 10, c: 40, s: 16, f: 0, limit: 30, sight: 13, city: true, theme: { road: 'pavement-road', built: 'paving', most: 3 }, ends: ['City', 'Central', 'Park', 'Quarter'] },
  forest: { h: 8, f: 60, limit: 40, theme: { kinds: ['tree-pine', 'tree-pine-tall', 'tree-pine-tall', ...nature('tree_pineTallA', 'tree_pineRoundA')], most: 4, plants: nature('grass', 'plant_bush', 'mushroom_redGroup', 'stump_round', 'flower_purpleA') }, ends: ['Forest', 'Wood', 'Glade', 'Pines'] },
  desert: { h: 9, f: 0, limit: 40, theme: { paint: 'sand', kinds: [], rocks: 1, most: 2, stones: ['rocks', ...nature('rock_largeA', 'rock_tallA')], plants: nature('cactus_short', 'cactus_tall', 'cactus_tall'), growth: 1 }, ends: ['Desert', 'Sands', 'Canyon', 'Dunes'] },
  industrial: { h: 6, c: 8, s: 52, f: 0, yard: 65, limit: 30, theme: { towers: ['a', 'g', 'k', 'p', 'r', 's', 't'].map((n) => `industry/building-${n}`), built: 'paving', shore: 'paving', most: 2 }, ends: ['Works', 'Mills', 'Yard', 'Foundry'] },
};
const WORDS = ['Acorn', 'Badger', 'Beech', 'Bramble', 'Cedar', 'Cherry', 'Clover', 'Copper', 'Daisy', 'Eagle', 'Ember', 'Falcon', 'Fern', 'Fox', 'Hazel', 'Heron', 'Holly', 'Ivy', 'Juniper', 'Kestrel', 'Lark', 'Maple', 'Marble', 'Nettle', 'Otter', 'Pebble', 'Plum', 'Poppy', 'Raven', 'Robin', 'Rowan', 'Saffron', 'Silver', 'Sparrow', 'Swan', 'Thistle', 'Violet', 'Willow', 'Wren', 'Yarrow'];
// extra large maps have more roads to name. These are apart, because one more word in the list above would change every map
const MORE_WORDS = ['Alder', 'Amber', 'Aspen', 'Bluebell', 'Bracken', 'Buttercup', 'Cobalt', 'Cricket', 'Curlew', 'Damson', 'Dove', 'Elder', 'Finch', 'Flint', 'Garnet', 'Ginger', 'Hawthorn', 'Heather', 'Indigo', 'Jasper', 'Kite', 'Laurel', 'Lilac', 'Linnet', 'Magpie', 'Moss', 'Mulberry', 'Osprey', 'Pippin', 'Primrose', 'Quail', 'Ruby', 'Sorrel', 'Teal', 'Tulip'];
// what stands in a paved yard, and what is stacked there
const PLANT = ['chimney-large', 'chimney-medium', 'chimney-basic', 'detail-tank', 'detail-tank-large', 'water-tower', 'solar-panel-landscape-group'].map((n) => `industry/${n}`);
const CARGO = ['cargo-container-a', 'cargo-container-b', 'cargo-container-c', 'cargo-pile-a', 'cargo-pile-b'].map((n) => `boats/${n}`);
const TRAINS = {
  line: [
    ['diesel-a', 'carriage-container-blue', 'carriage-container-red', 'carriage-tank', 'carriage-box'],
    ['electric-bullet-a', 'electric-bullet-b', 'electric-bullet-b', 'electric-bullet-c'],
    ['locomotive-a', 'carriage-coal', 'carriage-coal', 'carriage-dirt'],
    ['electric-city-a', 'electric-city-b', 'electric-city-c'],
    ['diesel-box-a', 'carriage-lumber', 'carriage-wood', 'carriage-flatbed-wood'],
    ['electric-double-a', 'electric-double-b', 'electric-double-c'],
  ],
  loop: [
    ['locomotive-c', 'locomotive-passenger-a', 'locomotive-passenger-b'],
    ['locomotive-a', 'carriage-coal', 'carriage-dirt'],
    ['diesel-box-a', 'carriage-lumber', 'carriage-wood'],
  ],
};
const SHORTEST_LOOP = 28;                // squares, so that its barriers are up for most of the time
const NARROW = 2;                       // squares of single track road
const HILLS = { gentle: { tall: 30, more: 31, wide: 30 }, steep: { tall: 90, more: 61, wide: 35 } };   // hundredths of a square tall, and tenths wide
const PLACES = ['R', 'B', 'Y', 'S', 'M', 'H'];
const CARS = [
  ['taxi', 'van', 'ambulance', 'suv', 'truck', 'sedan-sports', 'delivery-flat', 'garbage-truck', 'suv-luxury', 'truck-flat', 'hatchback-sports', 'van'],
  ['police', 'delivery', 'hatchback-sports', 'truck-flat', 'suv-luxury', 'van', 'taxi', 'suv', 'delivery', 'truck', 'sedan-sports', 'delivery-flat'],
];

const key = (x, z) => `${x},${z}`;

/** Whether some choices go together. A railway cannot cross water, and one that leaves the map cannot go out to sea. Special roads need space of their own. */
export function goTogether({ size, railway, water, rings = 'none', oneway = 'none', single = 'none' }) {
  const loops = railway === 'loop' || railway === 'both';
  const inland = water === 'river' || water === 'lake';
  const special = [rings, oneway, single].filter((choice) => choice !== 'none').length;
  if (water === 'sea' && railway !== 'none' && railway !== 'loop') return false;
  if (rings === 'large' && size === 'small') return false;
  if (loops && inland && rings !== 'none' && (single !== 'none' || (size === 'medium' && railway === 'both'))) return false;
  if (size !== 'small') return true;
  if (special > 2 || (loops && (inland || special > 1 || single !== 'none'))) return false;
  if (rings !== 'none' && (water === 'lake' || railway === 'both')) return false;
  if (water === 'river' && railway === 'line' && rings !== 'none' && single !== 'none') return false;
  return !(water === 'lake' && (special > 1 || single !== 'none'));        // the single track road would be the only way through
}

/** The plan for a set of choices and a seed, or null if there is no room for it all. `base` has the parts of a theme that every map shares. */
export function makePlan(what, base) {
  // the first 400 are apart from those of every other seed. Only a few mixes of choices ever need more
  for (let attempt = 0; attempt < 1200; attempt++) {
    const plan = draw(what, base, seeded(what.seed * 400 + attempt + 1));
    if (plan) return plan;
  }
  return null;
}

/** One attempt, or null if it did not work out. */
function draw({ version, land, size, roads, traffic, railway, water, hills = 'none', rings = 'none', oneway = 'none', single = 'none', seed }, base, random) {
  const under = (n) => Math.floor(random() * n);
  const chance = (percent) => under(100) < percent;
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) { const j = under(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  };
  const { across, down, wide, high, most, lane } = SIZES[size];
  const kind = LANDS[land];

  // ---- the grid: nodes where roads can meet, at xs[i], zs[j] ----
  const large = rings === 'large';
  const centre = large && [1 + under(across - 1), 1 + under(down - 1)];      // the node of a large roundabout, which needs the widest gaps round it
  const spread = (n, longest, roomy) => {
    const gaps = Array(n).fill(4);
    if (roomy) gaps[roomy - 1] = gaps[roomy] = 6;
    for (let spare = longest - gaps.reduce((sum, g) => sum + g, 0) - under(3); spare > 0; spare--) {
      const room = gaps.flatMap((g, i) => (g < 6 ? [i] : []));
      if (room.length) gaps[room[under(room.length)]]++;
    }
    return gaps.reduce((list, g) => [...list, list.at(-1) + g], [1]);
  };
  const xs = spread(across, wide, centre[0]);
  const zs = spread(down, high, centre[1]);

  // ---- the main road, round the blocks that are left ----
  const there = Array.from({ length: down }, () => Array(across).fill(true));
  for (let n = under(across + 1); n > 0; n--) {
    const [i, j] = [under(across), under(down)];
    there[j][i] = false;
    if (!outline(there, across, down)) there[j][i] = true;
  }
  const loop = outline(there, across, down);
  const turning = new Set(loop.filter((_, n) => {
    const [a, b] = [loop.at(n - 1), loop[(n + 1) % loop.length]];
    return a[0] !== b[0] && a[1] !== b[1];
  }).map(([i, j]) => key(i, j)));

  // ---- a lake needs four blocks with no road between them ----
  const undivided = new Set();
  let lake = null;
  if (water === 'lake') {
    const fours = [];
    for (let i = 0; i + 1 < across; i++) for (let j = 0; j + 1 < down; j++) if (there[j][i] && there[j][i + 1] && there[j + 1][i] && there[j + 1][i + 1]) fours.push([i, j]);
    if (!fours.length) return null;
    lake = fours[under(fours.length)];
    undivided.add(key(lake[0] + 1, lake[1] + 1));
  }

  // ---- side roads: each is a walk along the grid from one road to another ----
  const block = (i, j) => there[j]?.[i] === true;
  const inside = ([i, j], w) => (w % 2 ? block(i - 1, w === 1 ? j : j - 1) && block(i, w === 1 ? j : j - 1) : block(w === 0 ? i : i - 1, j - 1) && block(w === 0 ? i : i - 1, j));
  const shut = new Set();                // nodes in the middle of a single track road, which no other road can join
  const allowed = (node, w) => inside(node, w) && !shut.has(key(...node)) && !shut.has(key(...step(node, w))) && !undivided.has(key(...node)) && !undivided.has(key(...step(node, w)));
  const step = ([i, j], w) => [i + WAYS[w][0], j + WAYS[w][1]];
  const edge = (a, b) => [key(...a), key(...b)].sort().join(' ');
  const joined = new Set(loop.map(([i, j]) => key(i, j)));
  const used = new Set();
  let possible = 0;
  for (let i = 0; i <= across; i++) for (let j = 0; j <= down; j++) for (const w of [0, 1]) if (allowed([i, j], w)) possible++;
  let wanted = Math.max(2, Math.floor((possible * ROADS[roads]) / 100));
  /** Roads that go straight on from a node, some ways, each to the first road it meets. */
  const extend = (node, ways) => ways.every((w) => {
    for (let here = node; ;) {
      const next = step(here, w);
      if (!allowed(here, w) || turning.has(key(...next))) return false;
      if (used.has(edge(here, next))) return true;
      used.add(edge(here, next));
      const met = joined.has(key(...next));
      joined.add(key(...next));
      if (met) return true;
      here = next;
    }
  });
  const main = new Set(joined);
  const centres = [];
  for (let i = 1; i < across; i++) for (let j = 1; j < down; j++) if (!main.has(key(i, j)) && !undivided.has(key(i, j))) centres.push([i, j]);
  const circles = [];                    // nodes that are roundabouts
  if (rings !== 'none') {
    const node = large ? centres.find(([i, j]) => i === centre[0] && j === centre[1]) : centres[under(centres.length)];
    const arms = [0, 1, 2, 3];
    if (version >= 2 && chance(35)) arms.splice(under(4), 1);        // though a side road may still come to the fourth side
    if (!node || !extend(node, arms)) return null;
    joined.add(key(...node));
    circles.push(node);
  }
  if (single !== 'none') {
    const fits = centres.flatMap((node) => [[0, 2], [1, 3]].map((ways) => ({ node, ways })))
      .filter(({ node, ways }) => [0, 1, 2, 3].every((w) => ways.includes(w) || !used.has(edge(node, step(node, w)))));
    const { node, ways } = fits[under(fits.length)] ?? {};
    if (!node || !extend(node, ways)) return null;
    joined.add(key(...node));
    shut.add(key(...node));
  }
  if (oneway !== 'none' || single !== 'none') wanted = Math.max(wanted, used.size + 3);     // there have to be other ways to go
  for (let tries = 0; tries < 200 && used.size < wanted; tries++) {
    const starts = [...joined].filter((k) => !turning.has(k));
    let here = starts[under(starts.length)].split(',').map(Number);
    let way = under(4);
    const walk = [here];
    for (;;) {
      const back = (way + 2) % 4;
      const open = [0, 1, 2, 3].filter((w) => (walk.length === 1 || w !== back) && allowed(here, w) && !used.has(edge(here, step(here, w)))
        && !turning.has(key(...step(here, w))) && !walk.some(([i, j]) => key(i, j) === key(...step(here, w))));
      if (!open.length) { walk.length = 0; break; }
      if (!open.includes(way) || chance(30)) way = open[under(open.length)];
      here = step(here, way);
      walk.push(here);
      if (joined.has(key(...here))) break;
    }
    walk.forEach((node, n) => {
      joined.add(key(...node));
      if (n) used.add(edge(walk[n - 1], node));
    });
  }
  if (used.size < 2) return null;

  // ---- the drawing ----
  const rows = Array.from({ length: zs.at(-1) + 2 }, () => Array(xs.at(-1) + 2).fill('.'));
  const pave = ([i, j], [k, l]) => {
    for (let z = Math.min(zs[j], zs[l]); z <= Math.max(zs[j], zs[l]); z++) for (let x = Math.min(xs[i], xs[k]); x <= Math.max(xs[i], xs[k]); x++) rows[z][x] = '#';
  };
  loop.forEach((node, n) => pave(node, loop[(n + 1) % loop.length]));
  for (const e of used) pave(...e.split(' ').map((k) => k.split(',').map(Number)));
  if (rings !== 'none' && size !== 'small') {            // other crossroads may be roundabouts too
    for (const [i, j] of centres) {
      const cross = [0, 1, 2, 3].every((w) => used.has(edge([i, j], step([i, j], w))));
      if (cross && circles.every(([k, l]) => Math.abs(i - k) + Math.abs(j - l) > 1) && chance(35)) circles.push([i, j]);
    }
  }
  // [x, z, across, down] of each, in the order they are drawn. The last two are how many squares it goes out from its middle
  const rounds = circles.map(([i, j], n) => [xs[i], zs[j], ...(large && !n ? [2 + under(2), 2 + under(2)] : [1, 1])]).sort(([a, b], [c, d]) => b - d || a - c);
  for (const [x, z, w, h] of rounds) for (let a = -w; a <= w; a++) for (let b = -h; b <= h; b++) rows[z + b][x + a] = !a && !b ? 'O' : Math.abs(a) === w || Math.abs(b) === h ? 'o' : '.';
  const byRound = (x, z, far) => rounds.some(([a, b, w, h]) => Math.abs(x - a) < w + far && Math.abs(z - b) < h + far);
  const { cells, rings: circuits } = readPlan({ rows: rows.map((r) => r.join('')) });
  const isJunction = (cell) => cell.kind === 'tee' || cell.kind === 'cross';

  // ---- the railway and the water ----
  const middle = (list, n) => list[n] + 2 + under(list[n + 1] - list[n] - 3);   // at least 2 squares from the roads on either side
  const track = new Set();
  const wet = new Set();
  const near = (set, x, z) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => set.has(key(x + a, z + b))));
  /** Every square along some straight pieces. */
  const along = (points) => points.slice(1).flatMap(([x1, z1], n) => {
    const [x0, z0] = points[n];
    const long = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
    return Array.from({ length: long + 1 }, (_, k) => [x0 + Math.sign(x1 - x0) * k, z0 + Math.sign(z1 - z0) * k]);
  });
  const [W, H] = [rows[0].length - 1, rows.length - 1];
  const boats = [];
  const railways = [];
  if (water === 'river') {               // from top to bottom, and perhaps across to another column on the way
    const [from, to] = [middle(xs, under(across)), middle(xs, under(across))];
    const turn = middle(zs, under(down));
    const straight = chance(35) || Math.abs(from - to) < 3;
    const course = along(straight ? [[from, 0], [from, H]] : [[from, 0], [from, turn], [to, turn], [to, H]]);
    for (const [x, z] of course) wet.add(key(x, z));
    if (large && course.some(([x, z]) => byRound(x, z, 2))) return null;
    for (const k of wet) { const [x, z] = k.split(',').map(Number); rows[z][x] = cells.has(k) ? 'b' : 'r'; }
    const calm = shuffle([...wet].map((k) => k.split(',').map(Number)).filter(([x, z]) => rows[z - 1]?.[x] === 'r' && rows[z][x] === 'r' && rows[z + 1]?.[x] === 'r'));
    ['boat-row-small', 'nature/canoe', 'boat-row-large'].forEach((model, n) => { if (calm[n]) boats.push({ model, at: [...calm[n], chance(50) ? 0 : 180] }); });
  }
  const lay = (points, loop) => {
    const squares = along(loop ? [...points, points[0]] : points);
    if (squares.some(([x, z]) => near(track, x, z) || near(wet, x, z) || byRound(x, z, 2))) return false;   // vehicles need space to wait after a roundabout
    for (const [x, z] of squares) track.add(key(x, z));
    return true;
  };
  if (railway === 'loop' || railway === 'both') {
    let points = null;
    for (let tries = 0; tries < 20 && !points; tries++) {
      const [x0, x1] = [middle(xs, under(across)), middle(xs, under(across))].sort((a, b) => a - b);
      const [z0, z1] = [middle(zs, under(down)), middle(zs, under(down))].sort((a, b) => a - b);
      if (x1 - x0 < 4 || z1 - z0 < 4 || 2 * (x1 - x0 + z1 - z0) < SHORTEST_LOOP) continue;
      const wish = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      if (along([...wish, wish[0]]).some(([x, z]) => cells.has(key(x, z))) && lay(wish, true)) points = wish;
    }
    if (!points) return null;
    railways.push({ points, loop: true, trains: [TRAINS.loop[under(TRAINS.loop.length)]] });
  }
  if (railway === 'line' || railway === 'both') {
    let points = null;
    for (let tries = 0; tries < 20 && !points; tries++) {
      const [x, z] = [middle(xs, under(across)), middle(zs, under(down))];
      const wish = chance(50) ? [[x, -3], [x, H + 3]] : [[-3, z], [W + 3, z]];
      if (lay(wish, false)) points = wish;
    }
    if (!points) return null;
    railways.push({ points, trains: shuffle([...TRAINS.line]).slice(0, 4) });
  }
  if (water === 'lake') {                // the largest rectangle that is clear of any railway
    const [i, j] = lake;
    const [x0, x1, z0, z1] = [xs[i] + 2, xs[i + 2] - 2, zs[j] + 2, zs[j + 2] - 2];
    let best = null;
    for (let a = x0; a <= x1; a++) for (let b = a + 2; b <= x1; b++) for (let c = z0; c <= z1; c++) for (let d = c + 2; d <= z1; d++) {
      const squares = (b - a + 1) * (d - c + 1);
      if (best && squares <= best.squares) continue;
      let clear = true;
      for (let x = a; clear && x <= b; x++) for (let z = c; clear && z <= d; z++) clear = !near(track, x, z) && !(large && byRound(x, z, 2));
      if (clear) best = { squares, a, b, c, d };
    }
    if (!best) return null;
    const { a, b, c, d } = best;
    const round = Math.min(b - a, d - c) >= 3;
    for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) {
      if (round && (x === a || x === b) && (z === c || z === d)) continue;
      wet.add(key(x, z));
      rows[z][x] = '~';
    }
    const inset = round ? 0.7 : 0.4;
    const route = [[a + inset, c + inset], [b - inset, c + inset], [b - inset, d - inset], [a + inset, d - inset]];
    const turn = round ? 0.8 : 0.5;
    boats.push({ model: 'boat-row-small', route, turn, pace: 0.1 }, { model: round ? 'boat-sail-a' : 'nature/canoe', route, turn, pace: 0.1, part: 0.5 });
    if (Math.min(b - a, d - c) >= 4) boats.push({ model: 'boat-row-large', at: [(a + b) / 2, (c + d) / 2, under(8) * 45] });
    boats.push({ model: 'nature/lily_large', at: [a, c + 1, 30] }, { model: 'nature/lily_large', at: [b, d - 1, 200] });
  }
  if (water === 'sea') {                 // all round, and into the gaps where blocks were taken away
    rows.forEach((row, z) => row.forEach((_, x) => {
      const land = there.some((line, j) => z >= zs[j] && z <= zs[j + 1] && line.some((_, i) => block(i, j) && x >= xs[i] && x <= xs[i + 1]));
      if (land || near(cells, x, z) || near(track, x, z)) return;
      wet.add(key(x, z));
      row[x] = '~';
    }));
    const ring = (out) => [[-out, -out], [W + out, -out], [W + out, H + out], [-out, H + out]];
    const ships = shuffle(['ship-cargo-a', 'ship-ocean-liner-small', 'ship-cargo-b', 'ship-small', 'ship-large', 'ship-ocean-liner']).slice(0, 3);
    ships.forEach((model, n) => boats.push({ model, route: ring(5), turn: 3, pace: 0.3, part: n / 3 }));
    ['boat-sail-a', 'boat-fishing-small', 'boat-sail-b'].forEach((model, n) => boats.push({ model, route: ring(2.2), turn: 2, pace: 0.2, part: n / 3 }));
    boats.push({ model: 'buoy', at: [-1.2, under(H), 0] }, { model: 'buoy-flag', at: [W + 1.2, under(H), 0] });
  }
  const busy = new Set([...cells.keys()].filter((k) => track.has(k) || wet.has(k)));   // level crossings, and bridges over the river
  const spare = (x, z) => !near(track, x, z) && !near(wet, x, z);

  // ---- wide bends, at some of the corners that have the space ----
  const curved = new Set();              // the squares of each, and one more along the road each way
  if (version >= 2) {
    for (const cell of cells.values()) {
      if (cell.kind !== 'corner') continue;
      const { x, z } = cell;
      const [[ax, az], [bx, bz]] = [0, 1, 2, 3].filter((w) => cell.exits[w]).map((w) => WAYS[w]);
      const beside = [[x + ax, z + az], [x + bx, z + bz]];
      const inner = [x + ax + bx, z + az + bz];
      const fits = beside.every(([i, j]) => rows[j][i] === '#' && cells.get(key(i, j)).kind === 'straight' && !near(busy, i, j) && !curved.has(key(i, j)))
        && rows[inner[1]][inner[0]] === '.' && spare(...inner);
      if (!fits || !chance(75)) continue;
      rows[z][x] = '@';
      rows[inner[1]][inner[0]] = ',';
      for (const [i, j] of [[x, z], ...beside, inner, [x + ax * 2, z + az * 2], [x + bx * 2, z + bz * 2]]) curved.add(key(i, j));
    }
  }

  // ---- one way and single track roads, along straight side roads with no bridge or level crossing ----
  const onMain = new Set();
  loop.forEach(([i, j], n) => {
    const [k, l] = loop[(n + 1) % loop.length];
    for (let z = Math.min(zs[j], zs[l]); z <= Math.max(zs[j], zs[l]); z++) for (let x = Math.min(xs[i], xs[k]); x <= Math.max(xs[i], xs[k]); x++) onMain.add(key(x, z));
  });
  const special = new Set();
  if (oneway !== 'none' || single !== 'none') {
    const stretches = [];                // { way, squares, ends }: from one junction, roundabout or bend to the next
    for (const from of cells.values()) {
      for (const way of [0, 1]) {
        const before = cells.get(key(from.x - WAYS[way][0], from.z - WAYS[way][1]));
        if (from.kind !== 'straight' || !from.exits[way] || before?.kind === 'straight' || onMain.has(key(from.x, from.z))) continue;
        const squares = [];
        let here = from;
        for (; here?.kind === 'straight'; here = cells.get(key(here.x + WAYS[way][0], here.z + WAYS[way][1]))) squares.push(here);
        if (!squares.some(({ x, z }) => busy.has(key(x, z)))) stretches.push({ way, squares, ends: [before, here] });
      }
    }
    if (single !== 'none') {             // short, so that nobody waits for long, with three squares at each end for a queue
      const long = stretches.filter(({ squares }) => squares.length >= NARROW + 6);
      if (!long.length) return null;
      const chosen = long[under(long.length)];
      stretches.splice(stretches.indexOf(chosen), 1);
      const skip = Math.floor((chosen.squares.length - NARROW) / 2);
      for (const { x, z } of chosen.squares.slice(skip, skip + NARROW)) { rows[z][x] = 'n'; special.add(key(x, z)); }
    }
    if (oneway !== 'none') {
      let left = { large: 2, xlarge: 3 }[size] ?? 1;
      const taken = new Set();
      for (const { way, squares, ends } of shuffle(stretches.filter(({ ends }) => ends.every((end) => end && isJunction(end))))) {
        if (!left || ends.some((end) => taken.has(end))) continue;
        for (const w of chance(50) ? [way, way + 2] : [way + 2, way]) {
          for (const { x, z } of squares) rows[z][x] = Object.keys(ARROWS).find((mark) => ARROWS[mark] === w);
          if (allReached(cells, rows, circuits)) { left--; ends.forEach((end) => taken.add(end)); break; }
          for (const { x, z } of squares) rows[z][x] = '#';
        }
        if (ends.every((end) => taken.has(end))) squares.forEach(({ x, z }) => special.add(key(x, z)));
      }
      if (!taken.size) return null;
    }
  }
  const awayFrom = (x, z, far) => ![...special].some((k) => { const [a, b] = k.split(',').map(Number); return Math.max(Math.abs(x - a), Math.abs(z - b)) < far; });

  // ---- places, away from junctions and from each other ----
  const clearOf = (cell) => {           // how many squares to the nearest junction, or to a corner if that is less, up to 3
    let nearest = 3;
    cell.exits.forEach((open, w) => {
      if (!open) return;
      for (let n = 1; n < nearest; n++) {
        const next = cells.get(key(cell.x + WAYS[w][0] * n, cell.z + WAYS[w][1] * n));
        if (!next) { nearest = Math.min(nearest, n); break; }    // a roundabout
        if (next.kind !== 'straight') { if (isJunction(next) || n < 2) nearest = Math.min(nearest, n); break; }
      }
    });
    return nearest;
  };
  const quiet = [...cells.values()].filter((c) => c.kind === 'straight' && clearOf(c) >= 2 && !curved.has(key(c.x, c.z)) && !near(busy, c.x, c.z) && awayFrom(c.x, c.z, 3));
  const plots = quiet.flatMap((road) => [0, 1, 2, 3].filter((w) => !road.exits[w]).map((w) => ({ x: road.x + WAYS[w][0], z: road.z + WAYS[w][1], road })))
    .filter(({ x, z }) => rows[z][x] === '.' && spare(x, z) && WAYS.filter(([dx, dz]) => rows[z + dz]?.[x + dx] === '#').length === 1);
  const chosen = [];
  for (const far of [6, 5, 4, 3]) {
    for (const plot of shuffle([...plots])) {
      if (chosen.length === PLACES.length) break;
      if (chosen.every((c) => c.road !== plot.road && Math.max(Math.abs(c.x - plot.x), Math.abs(c.z - plot.z)) >= far)) chosen.push(plot);
    }
  }
  if (chosen.length < PLACES.length) return null;
  const order = shuffle([...PLACES]);
  if (water === 'sea') {                 // the hospital is too deep for a plot on the shore
    const inland = chosen.findIndex(({ x, z }) => x > 0 && z > 0 && x < W && z < H);
    if (inland < 0) return null;
    const now = order.indexOf('H');
    [order[now], order[inland]] = [order[inland], order[now]];
  }
  order.forEach((mark, i) => { rows[chosen[i].z][chosen[i].x] = mark; });

  // a station by the railway, and a lighthouse by the sea, if there is space for them
  const marks = {};
  const landmark = (mark, id, suits) => {
    const plot = shuffle([...plots]).find((a) => suits(a) && chosen.every((c) => c.road !== a.road && Math.max(Math.abs(c.x - a.x), Math.abs(c.z - a.z)) >= 3));
    if (!plot) return;
    chosen.push(plot);
    marks[mark] = id;
    rows[plot.z][plot.x] = mark;
  };
  if (railways.length) landmark('N', 'station', ({ x, z }) => [-2, 0, 2].some((a) => [-2, 0, 2].some((b) => track.has(key(x + a, z + b)))));
  if (water === 'sea') landmark('L', 'lighthouse', ({ x, z }) => x === 0 || z === 0 || x === W || z === H);

  // ---- a zebra crossing or two, the first on the main road ----
  const zebra = kind.city ? 'Z' : 'z';
  const free = shuffle(quiet.filter((c) => chosen.every(({ road }) => Math.abs(road.x - c.x) + Math.abs(road.z - c.z) > 1)));
  const first = free.find((c) => onMain.has(key(c.x, c.z)));
  const second = size === 'small' ? null : free.find((c) => !onMain.has(key(c.x, c.z)));
  for (const c of [first, second]) if (c) rows[c.z][c.x] = zebra;

  // ---- buildings, forests and fields ----
  const beside = (x, z) => WAYS.some(([dx, dz]) => cells.has(key(x + dx, z + dz))) && !WAYS.some(([dx, dz]) => curved.has(key(x + dx, z + dz)));
  rows.forEach((row, z) => row.forEach((mark, x) => {
    if (mark !== '.') return;
    const lot = under(100);
    const { h = 0, c = 0, s = 0 } = kind;
    if (beside(x, z) && lot < h + c + s) row[x] = lot < h ? 'h' : lot < h + c ? 'c' : 's';
    else if (chance(kind.f)) row[x] = 'f';
  }));
  if (kind.field) {
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        if (!block(i, j) || !chance(kind.field)) continue;
        const crop = chance(50) ? 'w' : 'g';
        for (let z = zs[j] + 1; z < zs[j + 1]; z++) for (let x = xs[i] + 1; x < xs[i + 1]; x++) if ('.f'.includes(rows[z][x]) && !byRound(x, z, 1)) rows[z][x] = crop;
      }
    }
  }

  // ---- paved yards behind the factories: tanks and chimneys, or cargo in rows ----
  const buildings = [];
  const things = [];
  if (kind.yard) {
    rows.forEach((row, z) => row.forEach((mark, x) => {
      if (mark !== '.' || x < 1 || z < 1 || x >= W || z >= H || near(cells, x, z) || near(curved, x, z) || byRound(x, z, 2) || !spare(x, z) || !chance(kind.yard)) return;
      row[x] = 'y';
      const lone = [...buildings.map(([, a, b]) => ({ x: a, z: b })), ...chosen].every((o) => Math.max(Math.abs(o.x - x), Math.abs(o.z - z)) > 1);
      if (lone && chance(45)) buildings.push([PLANT[under(PLANT.length)], x, z, 0]);
      else if (chance(75)) {
        for (const line of [-0.2, 0.2]) {
          const model = CARGO[under(CARGO.length)];
          const [n, gap] = model.includes('pile') ? [2, 0.4] : [3, 0.24];
          for (let i = 0; i < n; i++) things.push([model, x + (i - (n - 1) / 2) * gap, z + line, 0]);
        }
      }
    }));
  }

  // ---- names ----
  const corners = loop.filter(([i, j]) => turning.has(key(i, j))).map(([i, j]) => [xs[i], zs[j]]);
  const ends = [0, 1, 2, 3].map((q) => corners[Math.floor((q * corners.length) / 4)]);
  const streets = trace({ cells }, ends);
  const times = new Map();
  for (const { squares } of streets) for (const s of new Set(squares.map(([x, z]) => key(x, z)))) times.set(s, (times.get(s) ?? 0) + 1);
  if (times.size < cells.size) return null;             // a road that never ends has no name
  const words = shuffle([...WORDS, ...(size === 'xlarge' ? MORE_WORDS : [])]);
  if (streets.length + rounds.length >= words.length) return null;
  const names = {};
  for (const { squares } of streets) {
    const own = squares.filter(([x, z]) => times.get(key(x, z)) === 1);
    if (!own.length) return null;
    const [x, z] = own[Math.floor(own.length / 2)];
    names[`${words.pop()} ${onMain.has(key(x, z)) ? 'Road' : kind.city ? 'Street' : 'Lane'}`] = [x, z];
  }

  const slopes = [];
  if (hills !== 'none') {
    const { tall, more, wide } = HILLS[hills];
    for (let n = down + 1, tries = 0; n > 0 && tries < 60; tries++) {
      const [x, z] = [xs[0] + 1 + under(xs.at(-1) - xs[0] - 1), zs[0] + 1 + under(zs.at(-1) - zs[0] - 1)];
      if (slopes.some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) < 6)) continue;
      slopes.push([x, z, (wide + under(11)) / 10, (tall + under(more)) / 100]);
      n--;
    }
  }

  const cars = Math.max(2, Math.floor((lane * TRAFFIC[traffic]) / 100));
  return {
    name: `${words.pop()} ${kind.ends[under(kind.ends.length)]}`,
    theme: { ...base, ...kind.theme, ...(kind.city && water !== 'none' && { shore: 'paving' }) }, limit: kind.limit, most: single === 'none' ? most : Math.floor(most * 0.6), seed: seed + 1,
    ...(kind.sight && (size === 'large' || size === 'xlarge') && { sight: kind.sight }),
    traffic: CARS.map((list) => list.slice(0, cars)),
    marks: { R: 'red', B: 'blue', Y: 'yellow', S: 'school', M: 'shop', H: 'hospital', ...marks },
    ...(railways.length && { railways }), ...(boats.length && { boats }), ...(water === 'sea' && { around: '~' }), ...(slopes.length && { hills: slopes }),
    ...(buildings.length && { buildings }), ...(things.length && { things }),
    streets: { names, ends, ...(rounds.length && { rings: rounds.map(() => `${words.pop()} Roundabout`) }) },
    rows: rows.map((r) => r.join('')),
  };
}

/** Whether every road can still be reached from every other, both ways along it, with the one way roads as they are drawn. */
function allReached(cells, rows, rings) {
  const next = new Map();                // "x,z,way" for leaving a square, to the same for each way on from the next
  const may = (cell, w) => !(rows[cell.z][cell.x] in ARROWS) || ARROWS[rows[cell.z][cell.x]] === w;
  const ahead = ({ x, z }, w, n = 1) => cells.get(key(x + WAYS[w][0] * n, z + WAYS[w][1] * n));
  const open = (cell, w) => cell.exits[w] && may(cell, w) && (!ahead(cell, w) || may(ahead(cell, w), w));
  for (const cell of cells.values()) {
    for (const w of [0, 1, 2, 3]) {
      if (!open(cell, w)) continue;
      const to = ahead(cell, w);
      if (to) {
        next.set(`${key(cell.x, cell.z)},${w}`, [0, 1, 2, 3].flatMap((v) => (v !== (w + 2) % 4 && open(to, v) ? [`${key(to.x, to.z)},${v}`] : [])));
        continue;
      }
      const [i, j] = [cell.x + WAYS[w][0], cell.z + WAYS[w][1]];     // the edge of a roundabout, which goes to all of its roads
      const [, , { arms }] = rings.find(([, , { box: [x0, z0, x1, z1] }]) => i >= x0 && i <= x1 && j >= z0 && j <= z1);
      next.set(`${key(cell.x, cell.z)},${w}`, arms.map(({ way, x, z }) => `${key(x + WAYS[way][0], z + WAYS[way][1])},${way}`));
    }
  }
  const before = new Map([...next.keys()].map((k) => [k, []]));
  for (const [k, list] of next) for (const n of list) before.get(n).push(k);
  const [first] = next.keys();
  return [next, before].every((links) => {
    const seen = new Set([first]);
    for (const k of seen) for (const n of links.get(k)) seen.add(n);
    return seen.size === next.size;
  });
}

/** The nodes round the outside of the blocks, clockwise, or null unless they are all in one piece with no hole. */
function outline(there, across, down) {
  const block = (i, j) => there[j]?.[i] === true;
  const next = new Map();                // each side of a block with nothing beyond it, going clockwise round the block
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      if (!block(i, j)) continue;
      const sides = [[i, j - 1, [i, j], [i + 1, j]], [i + 1, j, [i + 1, j], [i + 1, j + 1]], [i, j + 1, [i + 1, j + 1], [i, j + 1]], [i - 1, j, [i, j + 1], [i, j]]];
      for (const [bi, bj, from, to] of sides) {
        if (block(bi, bj)) continue;
        if (next.has(key(...from))) return null;         // two blocks that touch only at a corner
        next.set(key(...from), to);
      }
    }
  }
  if (!next.size) return null;
  const start = [...next.keys()][0].split(',').map(Number);
  const nodes = [start];
  for (let here = next.get(key(...start)); key(...here) !== key(...start); here = next.get(key(...here))) nodes.push(here);
  // big enough to have two side roads, and all one piece
  return nodes.length === next.size && there.flat().filter(Boolean).length >= Math.ceil((across * down) * 0.6) ? nodes : null;
}
