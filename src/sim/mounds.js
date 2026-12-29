// The hill that each tunnel goes through. It lies on top of the land and the tunnel, and the
// road below keeps its own height. It comes down to the ground before it reaches any other road,
// railway, building or water, so it is as large as there is room for. No drawing code here.

import { seeded } from './road.js';

export const STEP = 0.25;               // the shape is worked out at points this far apart
const TALL = 1.25;                      // the top of the hill, over the road
const REACH = 2.6;                      // how far it spreads from the tunnel, with nothing in the way
const COVER = 0.62;                     // just enough to hide the roof of the tunnel
const SLOPE = 1.1;                      // the steepest side
const SOLID = 0.15;                     // too high for a car to drive over
const HALF = 0.5;                       // the middle of the tunnel to its outside

const key = (x, z) => `${x},${z}`;

/** The tunnels, with squares in a row joined: { x0, z0, x1, z1, eastWest }. */
function joinTunnels(cells) {
  const found = [];
  for (const { x, z, mark, exits } of cells.values()) {
    if (mark !== 't') continue;
    const [dx, dz] = exits[0] ? [1, 0] : [0, 1];
    if (cells.get(key(x - dx, z - dz))?.mark === 't') continue;
    let n = 1;
    while (cells.get(key(x + dx * n, z + dz * n))?.mark === 't') n++;
    found.push({ x0: x - 0.5, z0: z - 0.5, x1: x + dx * (n - 1) + 0.5, z1: z + dz * (n - 1) + 0.5, eastWest: exits[0] });
  }
  return found;
}

/**
 * `keepOff` lists what the hills must not cover, as [x0, z0, x1, z1]. Returns:
 *   mounds    { x0, z0, x1, z1, u0, u1, middle, eastWest, heightOf } each, for drawing
 *   raisedAt  how far the hills rise above the land at a point: 0 away from them
 *   walls     what stops a car
 *   crown     where trees can grow over the tunnels, as [x, z]
 */
export function buildMounds(cells, keepOff) {
  const mounds = joinTunnels(cells).map((tunnel) => {
    const { eastWest } = tunnel;
    // u goes along the tunnel and v goes across it
    const turned = ([x0, z0, x1, z1]) => (eastWest ? [x0, z0, x1, z1] : [z0, x0, z1, x1]);
    const [u0, v0, u1, v1] = turned([tunnel.x0, tunnel.z0, tunnel.x1, tunnel.z1]);
    const middle = (v0 + v1) / 2;
    const near = keepOff.map(turned).filter(([a, b, c, d]) => c > u0 - REACH - 2 && a < u1 + REACH + 2 && d > v0 - REACH - 2 && b < v1 + REACH + 2);
    // a wall holds the hill up at each end of the tunnel, so what is beyond the ends takes nothing from the hill between them
    const beside = near.filter(([a, , c]) => c > u0 + 0.01 && a < u1 - 0.01);
    const shape = (u, v, inside) => {
      const away = Math.hypot(Math.max(u0 - u, 0, u - u1), Math.max(Math.abs(v - middle) - HALF, 0));
      const t = Math.min(1, away / REACH);
      const bumpy = 1 + 0.09 * Math.sin(u * 2.3 + v * 1.1) + 0.07 * Math.sin(v * 2.9 - u * 1.3);
      const deep = Math.min(1, Math.max(0, Math.min(u - u0, u1 - u)));   // lower over the ways in, so that the walls there are not too tall
      let h = TALL * (0.68 + 0.32 * deep) * bumpy * (1 - t * t * (3 - 2 * t));
      for (const [a, b, c, d] of inside ? beside : near) h = Math.min(h, SLOPE * Math.hypot(Math.max(a - u, 0, u - c), Math.max(b - v, 0, v - d)));
      return inside && Math.abs(v - middle) <= HALF + 1e-6 ? Math.max(h, COVER) : h;
    };
    const reach = Math.ceil(REACH / STEP) * STEP;
    const [from, to] = [[u0 - reach, v0 - reach], [u1 + reach, v1 + reach]];
    const across = Math.round((to[0] - from[0]) / STEP) + 1;
    const down = Math.round((to[1] - from[1]) / STEP) + 1;
    // the heights at the points, for the land between the ends of the tunnel and for the rest: both have the points at the ends
    const points = [false, true].map((inside) => Float64Array.from({ length: across * down }, (_, n) => {
      const u = from[0] + (n % across) * STEP;
      return (inside ? u >= u0 && u <= u1 : u <= u0 || u >= u1) ? Math.max(0, shape(u, from[1] + Math.floor(n / across) * STEP, inside)) : 0;
    }));
    // keep only what is joined to the tunnel, and not a hump on the far side of a road
    const joined = points.map(() => new Uint8Array(across * down));
    const todo = [[1, Math.round((middle - from[1]) / STEP) * across + Math.round((u0 - from[0]) / STEP)]];
    while (todo.length) {
      const [side, n] = todo.pop();
      if (joined[side][n] || points[side][n] < 0.001) continue;
      joined[side][n] = 1;
      const i = n % across;
      todo.push([1 - side, n]);
      if (i > 0) todo.push([side, n - 1]);
      if (i < across - 1) todo.push([side, n + 1]);
      if (n >= across) todo.push([side, n - across]);
      if (n < across * (down - 1)) todo.push([side, n + across]);
    }
    points.forEach((list, side) => list.forEach((_, n) => { if (!joined[side][n]) list[n] = 0; }));
    /** The height above the land. `inside` is whether it is between the ends of the tunnel, which matters exactly at the ends. */
    const heightOf = (u, v, inside) => {
      const [p, q] = [(u - from[0]) / STEP, (v - from[1]) / STEP];
      const [i, j] = [Math.min(across - 2, Math.max(0, Math.floor(p + 1e-6))), Math.min(down - 2, Math.max(0, Math.floor(q + 1e-6)))];
      const [a, b] = [p - i, q - j];
      const h = (di, dj) => points[inside ? 1 : 0][(j + dj) * across + i + di];
      return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b;
    };
    return { u0, u1, middle, eastWest, heightOf, from, to };
  });

  const raisedAt = (x, z) => mounds.reduce((most, m) => {
    const [u, v] = m.eastWest ? [x, z] : [z, x];
    if (u < m.from[0] || u > m.to[0] || v < m.from[1] || v > m.to[1]) return most;
    return Math.max(most, m.heightOf(u, v, u > m.u0 && u < m.u1));
  }, 0);

  const walls = [];
  for (const { u0, u1, middle, eastWest, heightOf, from, to } of mounds) {
    for (let v = from[1]; v < to[1] - 0.01; v += STEP) {
      let start = null;
      for (let u = from[0]; u < to[0] + 0.01; u += STEP) {
        const [a, b] = [u + STEP / 2, v + STEP / 2];
        const inside = a > u0 && a < u1;
        const high = u < to[0] - 0.01 && !(inside && Math.abs(b - middle) < HALF) && heightOf(a, b, inside) > SOLID;   // the tunnel has walls of its own
        if (high) start ??= u;
        else if (start !== null) {
          walls.push(eastWest ? [start, v, u, v + STEP] : [v, start, v + STEP, u]);
          start = null;
        }
      }
    }
  }

  const random = seeded(41);
  const crown = mounds.flatMap(({ u0, u1, middle, eastWest }) => Array.from({ length: Math.round(u1 - u0) * 2 }, (_, i) => {
    const [u, v] = [u0 + 0.3 + (i + random() * 0.4) * 0.45, middle + (i % 2 ? 0.25 : -0.25) + (random() - 0.5) * 0.2];
    return eastWest ? [u, v] : [v, u];
  }));
  return { mounds, raisedAt, walls, crown };
}
