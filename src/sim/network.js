// The lanes of a map as a network: roads joined by the turns at each junction and by
// roundabouts. Every edge is a one-way path along the middle of a lane.
//   road   between junctions; `line` is where the front of a car should stop
//   turn   one way across a junction, or on to or off a roundabout
//   ring   part of a roundabout
// A single track road is also a turn, from the place to wait at one end to that at the other. The one the
// opposite way is its `against`. One of the two yields, but nobody sets off while another is coming.
// A one way road has an edge in one direction only, along the middle, because it has room for one vehicle.
// `yields` lists the edges whose traffic has priority over that turn. `swing` is an
// edge where only long vehicles have priority, because they swing wide.
// At traffic lights, roads and turns also have a `light`: see lights.js. `facing` is the part of `yields`
// that has a green light at the same time, and `across` is every turn that crosses from the other road.

import { ARROWS, Path, LANE, cornerOf, middleOf, laneBeside } from './road.js';

const REACH = 0.5;                     // junction centre to the start of its turns
const RING_REACH = 1.45;               // roundabout centre to the start of its entries
const RING_LANE = 1.125;               // radius of the outer lane, which cars use
const ROUND = 8;                       // further than all the way round a small roundabout and off it
const MERGE = (36 * Math.PI) / 180;    // how far round the ring an entry or exit joins it
const NOSE = 0.15;                     // stop lines are this far past the end of a road that gives way
const CLEAR = 1;                       // others need this much road after a junction before they can pull out to pass
const NARROWS = 1.35;                  // centre of the last square of a single track road to where vehicles wait
const SHORTEST = 1;                    // a road between junctions needs room for a lorry to wait

const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // east, south, west, north: clockwise
const left = ([x, z]) => [z, -x];
const add = (p, ...moves) => moves.reduce(([x, z], [d, k]) => [x + d[0] * k, z + d[1] * k], p);

const straight = (a, b) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * (i / n), a[1] + (b[1] - a[1]) * (i / n)]);
};

/** A quarter circle from p, heading h, turning towards `side`. */
function quarter(p, h, side, radius) {
  const centre = add(p, [side, radius]);
  return Array.from({ length: 13 }, (_, i) => {
    const a = (Math.PI / 2) * (i / 12);
    return add(centre, [side, -radius * Math.cos(a)], [h, radius * Math.sin(a)]);
  });
}

/**
 * A turn into another road. `room` is the radius that would just fit; driving on
 * a little and turning more tightly keeps left turns off the square kerb, and
 * right turns away from cars turning left beside them.
 */
function corner(p, h, side, ahead, across, radius) {
  const begin = add(p, [h, ahead - radius]);
  const curve = quarter(begin, h, side, radius);
  return [...straight(p, begin), ...curve.slice(1), add(curve.at(-1), [side, across - radius])];
}
// `from` and `to` are how far left of the middle of each road the lane is
const leftTurn = (p, h, side, from, to) => corner(p, h, side, REACH - to, REACH - from, 0.3);
const rightTurn = (p, h, side, from, to) => corner(p, h, side, REACH + to, REACH + from, 0.48);

function bezier(a, b, c, d) {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const u = 1 - t;
    return [0, 1].map((n) => u ** 3 * a[n] + 3 * u * u * t * b[n] + 3 * u * t * t * c[n] + t ** 3 * d[n]);
  });
}

// ---- moving through a network: these need only the edges themselves ----

/**
 * The edge after this one. going: { turn, exit, from }, where from is the
 * roundabout arm the vehicle came in by, or null.
 */
export function nextEdge(e, going) {
  if (e.junction) return e.junction[going.turn] ?? e.junction.straight ?? e.junction.left ?? e.junction.right;
  if (e.roundabout) return e.roundabout;
  return e.next(going.from === null || !e.arms ? null : (going.from + Math.min(going.exit, e.arms)) % e.arms);   // the last exit goes back
}

/** Which way to signal on the way in to a roundabout: 'left', 'right' or null, from where the chosen exit lies. */
export function signalFor({ arm, ring }, exit) {
  const count = ring.arms.length;
  const turned = (ring.arms[(arm + Math.min(exit, count)) % count].way - ring.arms[arm].way + 4) % 4;
  if (turned === 0) return exit === 1 ? 'left' : 'right';   // back the way it came, or by another road on the same side
  return [null, 'left', null, 'right'][turned];
}

/** Every edge within `range` ahead, with the distance from the vehicle to its start. */
export function route(vehicle, range) {
  const going = { ...vehicle.going };
  const out = [];
  let e = vehicle.edge;
  let start = -vehicle.s;
  while (e && start < range) {
    out.push({ edge: e, start });
    start += e.length;
    e = nextEdge(e, going);
    if (e.arm !== undefined) going.from = e.arm;
  }
  return out;
}

/** The place this far along a vehicle's route; it may be a little behind. */
export function along(v, distance) {
  if (!v.edge) return [v.x + Math.sin(v.heading) * distance, v.z + Math.cos(v.heading) * distance];
  const s = v.s + distance;
  if (s < 0 && v.previous) return v.previous.path.at(v.previous.length + s);
  if (s <= v.edge.length) return v.edge.path.at(s);
  const last = route(v, distance + 0.001).at(-1);
  return last.edge.path.at(distance - last.start);
}

/** The lanes and junctions of a map, from its ground. */
export function buildNetwork(ground) {
  const { lanes, cells, rings, tunnels, places } = ground;
  const edges = [];

  function edge(name, kind, points) {
    const path = new Path(points, false);
    const e = { name, kind, path, length: path.length, yields: [], next: null };
    edges.push(e);
    return e;
  }

  // An arm is one road's end at a junction: { node, way, reach, waits, out, in }.
  // `way` points out of the junction. `out` is the road that leaves by it and `in` the
  // road that arrives. `waits` is whether arriving traffic has to give way.
  const nodes = [];
  const armAt = new Map();               // "x,z,way" -> arm
  const onLoop = (centre, h) => lanes.findIndex((l) => {
    const p = add(centre, [left(h), LANE]);
    const n = l.nearest(...p);
    return n.d < 0.01 && n.dir[0] * h[0] + n.dir[1] * h[1] > 0.9;
  });
  const joint = (node, w, reach, waits, centre = node.centre) => {
    const arm = { node, centre, way: w, reach, waits, out: null, in: null };
    armAt.set([...centre, w].join(), arm);
    return arm;
  };

  // ---- one way roads: which ways no longer lead out of, or into, the junctions at their ends ----

  const oneWay = new Set();              // "x,z,way" for the end of a one way road, going out of a junction
  const noOut = new Set();
  const noIn = new Set();
  for (const { x, z, mark } of cells.values()) {
    if (!(mark in ARROWS)) continue;
    const way = ARROWS[mark];
    for (const [w, shut] of [[way, noOut], [(way + 2) % 4, noIn]]) {
      let here = [x, z];
      let going = w;
      while (cells.get(here.join())?.mark in ARROWS) {
        const cell = cells.get(here.join());
        if (cell.kind === 'corner') going = cell.exits.findIndex((open, k) => open && k !== (going + 2) % 4);
        here = add(here, [WAYS[going], 1]);
      }
      if (!['tee', 'cross'].includes(cells.get(here.join())?.kind)) throw new Error(`The one way road at ${x}, ${z} has to go from one junction to another`);
      const end = [...here, (going + 2) % 4].join();
      shut.add(end);
      oneWay.add(end);
    }
  }

  // ---- T-junctions and crossroads: one road goes straight through and has priority ----

  const oppositeOf = (w) => (w + 2) % 4;
  const leftOf = (w) => (w + 3) % 4;     // going clockwise, the way on the left is the one before
  const rightOf = (w) => (w + 1) % 4;

  function junction({ x, z, mark, kind, exits }) {
    const lit = mark === 'x' || (kind === 'cross' && onLoop([x, z], WAYS[0]) < 0 && onLoop([x, z], WAYS[1]) < 0);
    const node = { centre: [x, z], kind: 'junction', arms: [], inbound: [] };
    const closed = exits.indexOf(false);
    // `a` is one direction along the road with priority. On a T, it is the one with the side road on its left.
    const northSouth = onLoop(node.centre, WAYS[0]) < 0 && (onLoop(node.centre, WAYS[1]) >= 0 || mark === 'v');
    const a = closed >= 0 ? leftOf(closed) : northSouth ? 1 : 0;
    const b = oppositeOf(a);
    const lane = (w) => (oneWay.has([x, z, w].join()) ? 0 : LANE);     // where vehicles drive on the road that way
    const from = (w) => add(node.centre, [WAYS[w], -REACH], [left(WAYS[w]), lane(oppositeOf(w))]);
    const to = (w) => add(node.centre, [WAYS[w], REACH], [left(WAYS[w]), lane(w)]);
    const turns = {};                    // by the way a vehicle is facing as it arrives
    const has = (w, turn) => turns[w]?.[turn];
    const make = (w, turn) => {
      const h = WAYS[w];
      const out = { straight: w, left: leftOf(w), right: rightOf(w) }[turn];
      if (!exits[oppositeOf(w)] || !exits[out] || noIn.has([x, z, oppositeOf(w)].join()) || noOut.has([x, z, out].join())) return;
      const lanes = [lane(oppositeOf(w)), lane(out)];
      const e = turn === 'straight' ? edge('straight on', 'turn', lanes[0] === lanes[1] ? straight(from(w), to(w))
        : bezier(from(w), add(from(w), [h, 0.35]), add(to(w), [h, -0.35]), to(w)))
        : turn === 'left' ? edge('left', 'turn', leftTurn(from(w), h, WAYS[out], ...lanes)) : edge('right', 'turn', rightTurn(from(w), h, WAYS[out], ...lanes));
      e.next = () => node.arms[out].out;
      (turns[w] ??= {})[turn] = e;
    };
    for (const [w, turn] of [[a, 'straight'], [b, 'straight'], [a, 'left'], [b, 'left'], [b, 'right'], [a, 'right']]) make(w, turn);
    for (const w of [leftOf(a), rightOf(a)]) for (const turn of ['straight', 'left', 'right']) make(w, turn);

    // who gives way: the main road's right turns, then the other road, and its right turns last
    const priority = (w, turn, list, swing) => {
      const e = has(w, turn);
      if (!e) return;
      e.yields = list.map(([v, t]) => has(v, t)).filter(Boolean);
      if (swing && has(...swing)) e.swing = has(...swing);
    };
    for (const w of [a, b]) priority(w, 'right', [[oppositeOf(w), 'straight'], [oppositeOf(w), 'left'], ...(w === b ? [[a, 'right']] : [])]);
    for (const w of [leftOf(a), rightOf(a)]) {
      const [l, r, o] = [leftOf(w), rightOf(w), oppositeOf(w)];   // main road traffic heading left, and heading right
      priority(w, 'left', [[l, 'straight'], [r, 'right']], [l, 'left']);
      priority(w, 'straight', [[l, 'straight'], [r, 'straight'], [r, 'left'], [l, 'right'], [r, 'right']], [l, 'left']);
      priority(w, 'right', [[l, 'straight'], [r, 'straight'], [l, 'left'], [r, 'right'], [l, 'right'], [o, 'straight'], [o, 'left'],
        ...(w === rightOf(a) ? [[o, 'right']] : [])]);
    }
    if (lit) {
      const offset = (nodes.length * 5) % 21;     // so that they do not all change together
      const all = Object.entries(turns).flatMap(([w, by]) => Object.values(by).map((e) => ({ e, phase: (w - a) % 2 ? 1 : 0 })));
      node.lights = [0, 1].map((phase) => ({ phase, offset }));
      for (const { e, phase } of all) {
        const others = all.filter((o) => o.phase !== phase).map((o) => o.e);
        e.light = node.lights[phase];
        e.facing = e.yields.filter((o) => !others.includes(o));
        e.across = others.filter((o) => e.yields.includes(o) || o.yields.includes(e) || o.swing === e || e.swing === o);
      }
    }
    node.main = a;
    node.exits = exits;
    node.arms = WAYS.map((_, w) => (exits[w] ? joint(node, w, REACH, w !== a && w !== b) : null));
    node.turns = turns;
    nodes.push(node);
  }

  // ---- roundabouts ----
  // An arm is a road that meets it, numbered clockwise. A small one is a circle, 3 squares wide. The road of a
  // larger one is made of ordinary pieces, so vehicles join and leave it as they turn left at a T-junction.

  function roundabout([cx, cz, shape]) {
    const { small, box: [x0, z0, x1, z1] } = shape;
    const centre = [cx, cz];
    const count = shape.arms.length;
    const node = { centre, kind: 'ring', arms: [], entry: [], exit: [], pass: [], gap: [] };
    // the lane, by how far round it is: an angle for a circle, and otherwise a distance
    const circle = {
      all: Math.PI * 2,
      merge: MERGE,
      at: (a) => [centre[0] + Math.cos(a) * RING_LANE, centre[1] + Math.sin(a) * RING_LANE],
      part: (p, q) => Array.from({ length: 13 }, (_, i) => circle.at(p + (q - p) * (i / 12))),
      of: ({ way }) => (way * Math.PI) / 2,
    };
    const rounded = () => {
      const path = new Path(laneBeside(middleOf([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => cornerOf({ x, z, wide: true })), true), true));
      return {
        all: path.length,
        merge: REACH,
        at: (s) => path.at(s),
        part: (p, q) => { const n = Math.ceil((q - p) / 0.04); return Array.from({ length: n + 1 }, (_, i) => path.at(p + (q - p) * (i / n))); },
        of: ({ x, z, way }) => path.nearest(...add([x, z], [WAYS[way], LANE])).s,
      };
    };
    const lane = small ? circle : rounded();
    const flow = (angle) => [-Math.sin(angle), Math.cos(angle)];
    const middles = shape.arms.map(lane.of);
    shape.arms.forEach(({ way, x, z }, arm) => {
      const out = WAYS[way];
      const back = WAYS[oppositeOf(way)];
      const on = middles[arm] + lane.merge;
      const off = middles[arm] - lane.merge;
      const after = (arm + 1) % count;
      const joins = small ? joint(node, way, RING_REACH, true) : joint(node, way, REACH, true, [x, z]);
      const start = add(joins.centre, [out, joins.reach], [left(back), LANE]);
      const end = add(joins.centre, [out, joins.reach], [left(out), LANE]);
      joins.index = arm;
      node.arms[arm] = joins;
      node.entry[arm] = edge('roundabout', 'turn', small ? bezier(start, add(start, [back, 0.3]), add(lane.at(on), [flow(on), -0.36]), lane.at(on))
        : leftTurn(start, back, left(back), LANE, LANE));
      node.exit[arm] = edge('roundabout exit', 'turn', small ? bezier(lane.at(off), add(lane.at(off), [flow(off), 0.36]), add(end, [out, -0.3]), end)
        : leftTurn(lane.at(off), left(back), out, LANE, LANE));
      node.pass[arm] = edge('roundabout', 'ring', lane.part(off, on));
      const next = middles[after] + (middles[after] > middles[arm] ? 0 : lane.all) - lane.merge;
      node.gap[arm] = edge('roundabout', 'ring', lane.part(on, next));
      node.entry[arm].yields = [node.pass[arm]];
      Object.assign(node.entry[arm], { arm, ring: node });
      node.exit[arm].exitArm = arm;
      node.exit[arm].arms = count;
      node.exit[arm].next = () => joins.out;
    });
    for (let arm = 0; arm < count; arm++) {
      const following = (arm + 1) % count;
      node.entry[arm].next = () => node.gap[arm];
      node.pass[arm].next = () => node.gap[arm];
      node.gap[arm].arms = count;
      // leave at the chosen exit; a car that does not know where it is going leaves at the next
      node.gap[arm].next = (target) => (target === following || target === null ? node.exit : node.pass)[following];
    }
    // further than on to it, all the way round, and off again
    node.around = small ? ROUND : lane.all + ROUND - Math.PI * 2 * RING_LANE;
    nodes.push(node);
  }

  // ---- single track roads ----

  function narrows(squares) {
    const ends = [[squares[0], squares[1]], [squares.at(-1), squares.at(-2)]].map(([end, next]) => {
      const w = end.exits.findIndex((open, k) => open && !(next && end.x + WAYS[k][0] === next.x && end.z + WAYS[k][1] === next.z));
      return { centre: [end.x, end.z], w };
    });
    if (squares.length === 1) ends[1].w = oppositeOf(ends[0].w);
    const node = { centre: ends[0].centre, kind: 'narrow', turns: {} };
    for (const { centre, w } of ends) {
      if (cells.get(add(centre, [WAYS[w], 1]).join())?.kind !== 'straight') throw new Error(`The single track road at ${centre} needs a straight road at each end`);
    }
    // traffic going south or east has priority
    node.arms = ends.map(({ centre, w }) => joint(node, w, NARROWS, w === 0 || w === 1, centre));
    const pair = [[0, 1], [1, 0]].map(([p, q]) => {
      const [a, b] = [node.arms[p], node.arms[q]];
      const [h, g] = [WAYS[oppositeOf(a.way)], WAYS[b.way]];
      const start = add(a.centre, [h, -NARROWS], [left(h), LANE]);
      const end = add(b.centre, [g, NARROWS], [left(g), LANE]);
      const [on, off] = [add(a.centre, [h, -REACH]), add(b.centre, [g, REACH])];
      const bends = (p ? [...squares].reverse() : squares).filter((c) => c.kind === 'corner').map(cornerOf);
      const middle = middleOf([on, ...bends, off], false);
      const path = middle.flatMap((m, i) => (i ? straight(middle[i - 1], m).slice(1) : []));
      const e = edge('single track', 'turn', [
        ...bezier(start, add(start, [h, 0.35]), add(on, [h, -0.35]), on), ...path,
        ...bezier(off, add(off, [g, 0.35]), add(end, [g, -0.35]), end).slice(1),
      ]);
      e.next = () => b.out;
      node.turns[oppositeOf(a.way)] = { straight: e };
      return e;
    });
    pair.forEach((e, i) => {
      e.against = pair[1 - i];
      if (node.arms[i].waits) e.yields = [pair[1 - i]];
    });
    nodes.push(node);
  }

  for (const cell of cells.values()) if (cell.kind === 'tee' || cell.kind === 'cross') junction(cell);
  const tracks = new Set();
  for (const cell of cells.values()) {   // from the squares at the ends
    const beside = (c) => WAYS.map((way) => cells.get(add([c.x, c.z], [way, 1]).join())).filter((o, w) => o?.mark === 'n' && c.exits[w]);
    if (cell.mark !== 'n' || tracks.has(cell) || beside(cell).length > 1) continue;
    const squares = [];
    for (let c = cell; c; c = beside(c).find((o) => !tracks.has(o))) { squares.push(c); tracks.add(c); }
    narrows(squares);
  }
  rings.forEach(roundabout);

  // ---- roads between junctions ----

  /** Follows a road from a junction to the next one: the corners on the way, and the arm it arrives at. */
  function follow(arm) {
    const { centre, way, reach } = arm;
    const first = reach === RING_REACH ? 2 : 1;
    let [x, z] = add(centre, [WAYS[way], first]);
    let w = way;
    const corners = [centre];
    for (let i = 0; i < 1000; i++) {
      const cell = cells.get(`${x},${z}`);
      const met = armAt.get([x, z, oppositeOf(w)].join()) ?? (cell ? null : armAt.get([...add([x, z], [WAYS[w], 1]), oppositeOf(w)].join()));
      if (met) return { corners: [...corners, met.centre], end: met };
      if (!cell) throw new Error(`The road from ${centre} stops at ${x}, ${z}`);
      if (cell.kind === 'corner') {
        corners.push(cornerOf(cell));
        w = cell.exits.findIndex((open, k) => open && k !== oppositeOf(w));
      }
      [x, z] = add([x, z], [WAYS[w], 1]);
    }
    throw new Error('A road never ends');
  }

  function connect(start, name, points) {
    const { end } = start.journey;
    if (noOut.has([...start.centre, start.way].join())) return;
    const road = edge(name, 'road', points);
    if (road.length < SHORTEST - 1e-6) throw new Error(`The road from ${start.centre} to ${end.centre} is too short`);
    start.out = end.in = road;
    road.line = road.length + (end.waits ? NOSE : 0);
    road.oneWay = oneWay.has([...start.centre, start.way].join());
    if (start.node.kind === 'ring') road.side = start.way;
    if (end.node.kind === 'ring') {
      road.side = end.way;
      road.roundabout = end.node.entry[end.index];
    } else {
      road.junction = end.node.turns[oppositeOf(end.way)];
      const { exits } = end.node;        // the roads that can be seen, whichever way their traffic goes
      if (exits) road.shape = { left: exits[rightOf(end.way)], straight: exits[oppositeOf(end.way)], right: exits[leftOf(end.way)] };
      if (end.node.lights) road.light = end.node.lights[(end.way - end.node.main) % 2 ? 1 : 0];
    }
  }

  const loops = [[], []];                // the arms where each lane of the main road leaves a junction
  const others = [];
  for (const node of nodes) {
    for (const arm of node.arms) {
      if (!arm) continue;
      arm.journey = follow(arm);
      const lane = node.kind !== 'junction' ? -1 : onLoop(node.centre, WAYS[arm.way]);
      if (lane >= 0) loops[lane].push({ arm, s: lanes[lane].nearest(...add(node.centre, [left(WAYS[arm.way]), LANE])).s });
      else others.push(arm);
    }
  }
  const sampled = (path, begin, length) => {
    const n = Math.ceil(length / 0.04);
    return Array.from({ length: n + 1 }, (_, k) => path.at(begin + length * (k / n)));
  };
  for (const arm of others) {
    const { corners, end } = arm.journey;
    if (corners.length > 2) {
      const middle = middleOf(corners, false);
      const path = new Path(oneWay.has([...arm.centre, arm.way].join()) ? middle : laneBeside(middle, false), false);
      connect(arm, 'side road', sampled(path, arm.reach, path.length - arm.reach - end.reach));
    } else {
      // both lanes are measured from the junction that is not a roundabout, or from the first
      const h = WAYS[arm.way];
      const lane = oneWay.has([...arm.centre, arm.way].join()) ? 0 : LANE;
      const far = Math.abs(corners[1][0] - corners[0][0]) + Math.abs(corners[1][1] - corners[0][1]);
      connect(arm, 'side road', arm.node.kind === 'ring' && end.node.kind !== 'ring'
        ? straight(add(corners[1], [h, -(far - arm.reach)], [left(h), lane]), add(corners[1], [h, -end.reach], [left(h), lane]))
        : straight(add(corners[0], [h, arm.reach], [left(h), lane]), add(corners[0], [h, far - end.reach], [left(h), lane])));
    }
  }
  loops.forEach((list, index) => {
    const lane = lanes[index];
    list.sort((p, q) => p.s - q.s);
    list.forEach(({ arm, s }, i) => {
      const length = lane.wrap(list[(i + 1) % list.length].s - s) - 2 * REACH;
      connect(arm, 'main road', sampled(lane, s + REACH, length));
    });
  });

  // ---- a circuit: everyone goes the same way round, so the other lane is no part of the network ----

  if (ground.circuit) {
    const gone = new Set();
    for (const { arm } of loops[0]) {
      gone.add(arm.out);
      arm.journey.end.in = null;
      arm.out = null;
    }
    for (const node of nodes) {
      for (const [w, by] of Object.entries(node.turns)) {
        for (const [turn, e] of Object.entries(by)) {
          if (node.arms[oppositeOf(Number(w))]?.in && e.next()) continue;
          gone.add(e);
          delete by[turn];
        }
      }
    }
    edges.splice(0, edges.length, ...edges.filter((e) => !gone.has(e)));
    for (const e of edges) {
      e.yields = e.yields.filter((o) => !gone.has(o));
      if (gone.has(e.swing)) delete e.swing;
    }
  }

  // ---- who can be seen approaching ----
  // Each road has `sides`: for the left, ahead and right, the edges other vehicles
  // arrive on, and how far along each one (measured from its start) the junction is.

  for (const node of nodes) {
    if (node.kind === 'ring') {
      const { pass, gap, entry } = node;
      for (let arm = 0; arm < pass.length; arm++) {
        const before = (arm + pass.length - 1) % pass.length;    // traffic comes round from the right
        const last = gap[before].length;
        node.arms[arm].in.sides = { left: [], ahead: [], right: [
          [pass[arm], 0], [gap[before], last], [pass[before], pass[before].length + last], [entry[before], entry[before].length + last],
        ] };
      }
      continue;
    }
    const inbound = node.arms.filter((arm) => arm?.in).map((arm) => {
      const road = arm.in;
      const start = arm.journey.end;     // where that road comes from
      const places = [[road, road.line], ...Object.values(road.junction).map((t) => [t, 0])];
      if (start.node.kind === 'ring') places.push([start.node.exit[start.index], start.node.exit[start.index].length + road.line]);
      return { way: oppositeOf(arm.way), road, places };
    });
    for (const { way, road } of inbound) {
      road.sides = { left: [], ahead: [], right: [] };
      for (const other of inbound) {
        if (other.road === road) continue;
        const side = node.kind === 'narrow' ? 'ahead' : other.way === leftOf(way) ? 'right' : other.way === rightOf(way) ? 'left' : 'ahead';
        road.sides[side].push(...other.places);
      }
    }
  }

  // ---- finding places and the way to them ----

  const rank = (e) => (e.kind === 'road' ? 0 : e.name === 'straight on' ? 1 : 2);
  const ordered = [...edges].sort((p, q) => rank(p) - rank(q));

  /** The lane at a place, for a vehicle facing (fx, fz), or null. */
  function findEdge(x, z, fx, fz, reach = 0.45) {
    let best = null;
    let bestD = reach;
    // roads and straight-on edges come before turns that start in the same place
    for (const e of ordered) {
      const n = e.path.nearest(x, z, bestD);
      if (n.d < bestD - 0.002 && n.dir[0] * fx + n.dir[1] * fz > 0.3) {
        bestD = n.d;
        best = { edge: e, s: n.s };
      }
    }
    return best;
  }

  const roads = edges.filter((e) => e.kind === 'road');

  /** Each road that can follow this one: how to get there, and how far it is between them. */
  function onward(road) {
    if (road.junction) {
      return Object.entries(road.junction).map(([turn, e]) => ({ turn, road: e.next(), between: e.length }));
    }
    const { arm: from, ring } = road.roundabout;
    const count = ring.arms.length;
    return ring.arms.map((_, i) => {
      const exit = i + 1;
      const arm = (from + exit) % count;
      let between = road.roundabout.length + ring.exit[arm].length;
      for (let k = 0; k < exit; k++) between += ring.gap[(from + k) % count].length + (k ? ring.pass[(from + k) % count].length : 0);
      return { exit, road: ring.exit[arm].next(), between };
    });
  }

  /** The best way from the end of one road to the start of every other, worked out once. */
  const known = new Map();
  function waysFrom(edge) {
    if (known.has(edge)) return known.get(edge);
    const best = new Map();
    const open = [{ road: edge, distance: 0, steps: [], roads: [edge] }];
    while (open.length) {
      open.sort((a, b) => a.distance - b.distance);
      const here = open.shift();
      if (here.steps.length) {
        if (best.has(here.road)) continue;
        best.set(here.road, here);
      }
      for (const { turn = 'straight', exit = 2, road, between } of onward(here.road)) {
        if (!best.has(road)) open.push({ road, distance: here.distance + between + road.length, steps: [...here.steps, { turn, exit }], roads: [...here.roads, road] });
      }
    }
    known.set(edge, best);
    return best;
  }

  /**
   * The shortest way from a place on one road to a place on another: { distance, steps, roads }, one step for each junction.
   * With `round`, it leaves this road first, even if the place is further along it.
   */
  function findWay(edge, s, target, at, round = false) {
    if (edge === target && at > s && !round) return { distance: at - s, steps: [], roads: [edge] };
    const way = waysFrom(edge).get(target);
    return way ? { ...way, distance: edge.length - s + way.distance - target.length + at } : null;
  }

  /** Whether there is space to stop at the side here, with this much of the road left to do it in. */
  function roomToStop(edge, s, needed) {
    if (edge?.kind !== 'road' || edge.oneWay || s < CLEAR || edge.length - s < needed) return false;
    const way = (d) => { const [a, b] = [edge.path.at(s + d), edge.path.at(s + d + 0.1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); };
    if (Math.abs(Math.sin(way(0.7) - way(-0.2))) > 0.05) return false;   // not on a bend
    return [0, 0.3, 0.6].every((d) => {
      const [x, z] = edge.path.at(s + d);
      return !ground.onDeck(x, z) && tunnels.every(([x0, z0, x1, z1]) => x < x0 - 0.3 || x > x1 + 0.3 || z < z0 - 0.3 || z > z1 + 0.3);
    });
  }

  /** Places where an emergency can happen: wherever there is room to stop. */
  const onWideBend = (edge) => edge.path.points.some(([x, z]) => ground.bends.has(`${Math.round(x)},${Math.round(z)}`));
  /** The place nearest to s with room to stop. Only a road with a wide bend is searched, as those leave few places. */
  const nearestRoom = (edge, s) => {
    for (let d = 0; d < (onWideBend(edge) ? edge.length : 0.1); d += 0.5) {
      const found = [s + d, s - d].find((at) => roomToStop(edge, at, 0.9));
      if (found !== undefined) return found;
    }
    return null;
  };
  const scenes = roads.flatMap((edge) => [0.25, 0.6].map((part) => ({ edge, s: nearestRoom(edge, edge.length * part) })))
    .filter(({ s }, i, all) => s !== null && !(i % 2 && all[i - 1].s !== null && Math.abs(all[i - 1].s - s) < 1))
    .map((place) => ({ ...place, at: place.edge.path.at(place.s) }));

  /** Where to stop for each place on the map: one spot on each side of the road outside it. */
  const spots = Object.fromEntries(Object.entries(places).map(([id, { road: [x, z] }]) => [id, roads.flatMap((edge) => {
    const { d, s } = edge.path.nearest(x, z, LANE * 1.5);
    return d < LANE * 1.5 ? [{ edge, s, at: edge.path.at(s) }] : [];
  })]));

  return { edges, findEdge, findWay, roomToStop, scenes, spots };
}
