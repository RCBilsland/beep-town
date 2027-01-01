// Draws the addresses: a name plate at each end of every road, a number in front of every
// building beside one, and for the whole map view, the names along the roads and the letters
// and numbers of the squares. One picture holds all the words of a map. It is painted again in
// place when the side of the road changes, because words must not be mirrored with the world.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRASS_Y, ROAD_Y } from './sim/road.js';
import { depthOf } from './sim/town.js';
import { postAt } from './sim/signs.js';
import { squareAt } from './sim/addresses.js';

const ROW = 64;                           // the picture has rows this high
const WIDTH = 1024;
const PLATE = 0.075;                      // how tall a name plate is
const THICK = 0.008;                      // and how thick
const NUMBER = 0.07;
const ALONG = 0.5;                        // how tall the names on the roads are, in the whole map view
const ASIDE = 0.37;                       // from the middle of a road to a name plate

const font = (size) => `700 ${size}px system-ui, sans-serif`;

/** Where the words of a map go in its picture: { cells: Map(id -> { x, y, w, look, text(flip) }), height }. */
function layOut(map, g) {
  const cells = new Map();
  let [x, y] = [0, 0];
  const add = (id, look, text, w) => {
    if (cells.has(id)) return;
    if (x + w > WIDTH) [x, y] = [0, y + ROW];
    cells.set(id, { x, y, w, look, text });
    x += w;
  };
  g.font = font(42);
  for (const { name } of map.streets) {
    const w = Math.ceil(g.measureText(name).width) + 36;
    add(`plate ${name}`, 'plate', () => name, w);
    add(`along ${name}`, 'along', () => name, w);
  }
  for (const b of map.buildings) if (b.front) add(`number ${b.number}`, 'number', () => b.number, 100);
  for (let i = 0; i <= map.W; i++) add(`across ${i}`, 'along', (flip) => squareAt(map, i, 0, flip < 0).replace(/\d+/, ''), 76);
  for (let i = 0; i <= map.H; i++) add(`down ${i}`, 'along', () => String(i + 1), 76);
  add('back', 'back', () => '', 32);
  return { cells, height: y + ROW };
}

const LOOKS = { plate: ['#ffffff', '#161616'], number: ['#232a4a', '#ffffff'], back: ['#8b9097', '#8b9097'] };

function paintOne(g, { w, look, text }, flip) {
  g.font = font(42);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (look === 'along') {                 // dark words with a pale edge, to be read over any ground
    g.lineJoin = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#ffffff';
    g.strokeText(text(flip), w / 2, ROW / 2 + 2);
    g.fillStyle = '#232a4a';
    g.fillText(text(flip), w / 2, ROW / 2 + 2);
    return;
  }
  const [ground, ink] = LOOKS[look];
  g.fillStyle = ground;
  g.fillRect(0, 0, w, ROW);
  if (look === 'back') return;
  g.strokeStyle = ink;
  g.lineWidth = 4;
  g.strokeRect(5, 5, w - 10, ROW - 10);
  g.fillStyle = ink;
  g.fillText(text(flip), w / 2, ROW / 2 + 2);
}

/** { near, wide, paint(flip), dispose() }: what to show in most views, and only with the whole map. */
export function makeNames(map, flip) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const { cells, height } = layOut(map, g);
  Object.assign(canvas, { width: WIDTH, height });
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  const paint = (side) => {
    g.clearRect(0, 0, WIDTH, height);
    for (const cell of cells.values()) {
      g.save();
      g.translate(cell.x, cell.y);
      if (side < 0) { g.translate(cell.w, 0); g.scale(-1, 1); }
      paintOne(g, cell, side);
      g.restore();
    }
    picture.needsUpdate = true;
  };
  paint(flip);

  /** Points some corners of a shape at one piece of the picture. `plain` uses one spot of it. */
  const use = (shape, id, { plain = false, from = 0, to = shape.attributes.uv.count } = {}) => {
    const cell = cells.get(id);
    const { uv } = shape.attributes;
    for (let k = from; k < to; k++) {
      const [u, v] = plain ? [0.5, 0.5] : [uv.getX(k), uv.getY(k)];
      uv.setXY(k, (cell.x + u * cell.w) / WIDTH, 1 - (cell.y + (1 - v) * ROW) / height);
    }
    return shape;
  };
  const wideOf = (id, tall) => (tall * cells.get(id).w) / ROW;
  /** An upright board with one piece of the picture on it. */
  const board = (id, tall, { wide = null, plain = false } = {}) => use(new THREE.PlaneGeometry(wide ?? wideOf(id, tall), tall), id, { plain });
  /** A solid plate with the same piece of the picture on its front and back, and plain edges. */
  const plate = (id, tall) => {
    const shape = new THREE.BoxGeometry(wideOf(id, tall), tall, THICK);
    use(shape, 'back', { plain: true, to: 16 });   // a box has its four edges first, then its front and back, with four corners each
    return use(shape, id, { from: 16 });
  };
  const ground = (x, z) => GRASS_Y + map.heightAt(x, z);

  // ---- name plates: on the left as a road begins, from either end. They stand along the kerb, as on a real street,
  // so they face across the road and are read from the junction, or on the way past. Both sides can be read ----
  const near = [];
  const posts = map.signs.map(({ edge, s }) => postAt(edge, s).at);
  const clear = ([x, z], space) => !map.onRoad(x, z) && Math.hypot(...map.pushOut(x, z, 0.12)) < 1e-6
    && posts.every(([a, b]) => Math.hypot(a - x, b - z) > space) && map.lights.every((light) => light.posts.every(([a, b]) => Math.hypot(a - x, b - z) > 0.3));
  for (const { name, path } of map.streets) {
    for (const way of [1, -1]) {
      const wide = wideOf(`plate ${name}`, PLATE);
      const first = 0.42 + wide / 2;      // just past the corner
      // well away from a road sign if it can be, so that neither hides the other
      const tries = [0.4, 0.2].flatMap((space) => Array.from({ length: Math.max(0, Math.ceil((path.length / 2 - first) / 0.1)) }, (_, i) => [first + i * 0.1, space]));
      for (const [s, space] of tries) {
        const [x, z] = path.at(way > 0 ? s : path.length - s);
        const { dir } = path.nearest(x, z);
        const [dx, dz] = [dir[0] * way, dir[1] * way];
        const at = [x + dz * ASIDE, z - dx * ASIDE];
        if (![-0.5, 0, 0.5].every((part) => clear([at[0] + dx * wide * part, at[1] + dz * wide * part], space))) continue;
        for (const part of [
          plate(`plate ${name}`, PLATE).translate(0, 0.15, 0),
          ...[-1, 1].map((side) => board('back', 0.13, { wide: 0.012, plain: true }).translate(side * wide * 0.35, 0.055, 0)),
        ]) near.push(part.rotateY(Math.atan2(-dz, dx)).translate(at[0], ground(...at), at[1]));
        break;
      }
    }
  }

  // ---- numbers: on a short post in front of each building ----
  for (const b of map.buildings) {
    if (!b.front) continue;
    const turn = (b.degrees * Math.PI) / 180;
    const [fx, fz] = [Math.round(Math.sin(turn)), Math.round(Math.cos(turn))];
    const out = depthOf(b.model) + 0.05;
    const across = b.model.startsWith('homes/') ? 0.17 : 0;   // beside the drive
    const [x, z] = [b.x + fx * out + fz * across, b.z + fz * out - fx * across];
    for (const part of [
      board(`number ${b.number}`, NUMBER).translate(0, 0.12, 0.004),
      board('back', 0.1, { wide: 0.012, plain: true }).translate(0, 0.045, 0),
    ]) near.push(part.rotateY(turn).translate(x, ground(x, z), z));
  }

  // ---- the whole map: names along the longest clear straight of each road, and the squares round the edge ----
  const wide = [];
  const junctions = [...map.cells.values()].filter((c) => c.kind === 'tee' || c.kind === 'cross' || c.kind === 'over').map((c) => [c.x, c.z]);
  const flat = (shape, x, z, up = false) => wide.push(shape.rotateX(-Math.PI / 2).rotateY(up ? Math.PI / 2 : 0).translate(x, ROAD_Y + 0.02 + map.heightAt(x, z), z));
  for (const { name, path } of map.streets) {
    let best = { long: 0 };
    path.points.slice(1).forEach((q, i) => {
      const from = path.points[i];
      const all = Math.hypot(q[0] - from[0], q[1] - from[1]);
      const way = [(q[0] - from[0]) / all, (q[1] - from[1]) / all];
      // the parts of it between junctions, so that the names of two roads do not cross
      const cuts = [0, ...junctions.map(([x, z]) => [(x - from[0]) * way[0] + (z - from[1]) * way[1], Math.abs((x - from[0]) * way[1] - (z - from[1]) * way[0])])
        .filter(([d, aside]) => aside < 0.1 && d > 0.1 && d < all - 0.1).map(([d]) => d).sort((c, d) => c - d), all];
      cuts.slice(1).forEach((to, k) => {
        const long = to - cuts[k];
        const middle = (to + cuts[k]) / 2;
        if (long > best.long + 1e-6) best = { long, x: from[0] + way[0] * middle, z: from[1] + way[1] * middle, up: Math.abs(way[1]) > Math.abs(way[0]) };
      });
    });
    const { w } = cells.get(`along ${name}`);
    const tall = Math.min(ALONG * Math.max(1, map.W / 14), ((best.long + 0.1) * ROW) / w);
    flat(board(`along ${name}`, tall), best.x, best.z, best.up);
  }
  const size = 0.4 * Math.max(1, map.W / 14);
  for (let i = 0; i <= map.W; i++) flat(board(`across ${i}`, map.W < 26 ? size : size * 0.78), i, -1.75);   // smaller where there are two letters
  for (let i = 0; i <= map.H; i++) flat(board(`down ${i}`, size), -1.5, i);

  // the same kind of material as the road signs, so that the graphics chip has nothing new to prepare
  const mesh = (shapes, more) => {
    const made = new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshBasicMaterial({ map: picture, alphaTest: 0.5, ...more }));
    made.matrixAutoUpdate = false;
    return made;
  };
  const over = mesh(wide, { depthTest: false });
  over.renderOrder = 5;
  over.visible = false;
  return { near: mesh(near, { side: THREE.DoubleSide }), wide: over, paint, dispose: () => picture.dispose() };
}
