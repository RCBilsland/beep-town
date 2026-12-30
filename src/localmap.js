// The small map in the drawer: the roads around one car, from above. The car stays in the middle, pointing up,
// and the map turns round it. It is drawn flat, from the same map as everything else, because drawing the 3D world twice would be too slow for some computers.

import { ARROWS, LANE } from './sim/road.js';
import { trainsAt } from './sim/railways.js';
import { boatAt, isShip } from './sim/boats.js';
import { PLACES } from './sim/town.js';
import { VEHICLES } from './sim/vehicles.js';
import { COLOURS, GRASS, GROUND } from './making.js';
import { t } from './i18n.js';

/** How many squares can be seen across it, from the closest. A square is about 12 metres. */
export const ZOOMS = [3, 4, 6, 8, 12, 16, 24];
export const FIRST_ZOOM = 8;
const TREES_TO = 12;                     // further out than this, trees would only be dots
const FADE = 200;                         // milliseconds for a name to come or go
const NAME_EVERY = 150;                  // pixels between the names of one road
const [ROAD, KERB, INK, MINE, PARCEL] = ['#4b5378', '#eef0f5', '#232a4a', '#d9502e', '#6b4a1f'];

/** The next zoom from one of ZOOMS, one step in or out, or the same at either end. */
export const nextZoom = (zoom, inwards) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + (inwards ? -1 : 1)))];

/**
 * Where a point of the world is drawn, in pixels. flip is -1 when driving on the right, as the world is then a mirror
 * image, and turn is how far the page is turned round its middle.
 */
export function onPaper([x, z], { centre, scale, flip, size, turn = 0 }) {
  const [across, down] = [(x - centre[0]) * scale * flip, (z - centre[1]) * scale];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return [size / 2 + across * cos - down * sin, size / 2 + across * sin + down * cos];
}

/** How far to turn the page so that something with this heading points up it. */
export const turnFor = (heading, flip) => -Math.PI / 2 - Math.atan2(Math.cos(heading), Math.sin(heading) * flip);

/**
 * Whether to turn a road's name over, so that it is not upside down. `over` is whether it is now: a name straight up
 * the page, like that of the road the car is on, stays as it is, however the car sways.
 */
export const turnOver = (angle, over) => (Math.cos(angle) * (over ? -1 : 1) < -0.3 ? !over : over);

/** Whether two boxes touch. Each has a middle, a width and height, and an angle. */
export function overlap(a, b) {
  const sides = ({ w, h, angle }) => [[Math.cos(angle) * w, Math.sin(angle) * w], [-Math.sin(angle) * h, Math.cos(angle) * h]];
  const all = [...sides(a), ...sides(b)];
  return [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2].every((way) => {
    const [x, y] = [Math.cos(way), Math.sin(way)];
    return Math.abs((b.x - a.x) * x + (b.y - a.y) * y) < all.reduce((sum, [p, q]) => sum + Math.abs(p * x + q * y), 0) / 2;
  });
}

const mix = (a, b, part) => a + (b - a) * part;
const mixAngle = (a, b, part) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * part;

/** One path for every line, from the middles of roads or railways. */
function linesOf(paths) {
  const all = new Path2D();
  for (const { points, closed } of paths) {
    const one = new Path2D();
    points.forEach(([x, z]) => one.lineTo(x, z));
    if (closed) one.closePath();
    all.addPath(one);
  }
  return all;
}

export class LocalMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.zoom = FIRST_ZOOM;
    this.centre = null;
    this.turn = 0;                       // how far the page is turned, so that the car points up
    this.drawn = 0;                      // when it was last drawn
  }

  /** Works out the parts of a map that never change. */
  #use(map) {
    this.map = map;
    this.centre = [map.W / 2, map.H / 2];
    this.names = null;
    this.roads = linesOf(map.edges.map((e) => e.path));
    this.rails = linesOf(map.railways.lines.map((line) => line.path));
    this.dashes = new Path2D();
    for (const { path } of map.streets) {
      for (let s = 0.1; s < path.length; s += 0.25) {
        const [from, to] = [path.at(s), path.at(s + 0.12)];
        const cell = map.cells.get(from.map(Math.round).join());
        if (!(cell?.kind === 'straight' || cell?.wide) || cell.mark === 'n' || cell.mark in ARROWS) continue;
        this.dashes.moveTo(...from);
        this.dashes.lineTo(...to);
      }
    }
    this.arrows = new Path2D();
    for (const { path, oneWay } of map.edges) {
      for (let s = 0.75; oneWay && s < path.length - 0.3; s += 1) {
        const [a, b] = [path.at(s), path.at(s + 0.2)];
        const [dx, dz] = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
        this.arrows.moveTo(...b);
        this.arrows.lineTo(a[0] - dz, a[1] + dx);
        this.arrows.lineTo(a[0] + dz, a[1] - dx);
        this.arrows.closePath();
      }
    }
    this.trees = new Path2D();
    for (const { x, z } of map.trees) {
      this.trees.moveTo(x + 0.13, z);
      this.trees.arc(x, z, 0.13, 0, Math.PI * 2);
    }
  }

  /** Lists every name in order of importance: parcels, then places, then roads. Only when the zoom or the parcels change. */
  #layOut(scale, flip, parcels) {
    const wanted = [scale, flip, parcels].join('|');
    if (this.names?.wanted === wanted) return;
    const { map, g } = this;
    const list = [];
    const add = (name) => {
      g.font = name.font;
      list.push({ ...name, wide: g.measureText(name.text).width + 10, strength: null, over: false });
    };
    const bold = '600 11px system-ui, sans-serif';
    for (const address of parcels) add({ text: address, at: map.besideRoad(address), colour: PARCEL, font: bold });
    for (const { name, at, colour } of Object.values(map.places)) add({ text: t(name), at, colour, font: bold });
    const apart = Math.max(4, NAME_EVERY / scale);
    for (const { name, path } of map.streets) {
      const n = Math.max(1, Math.floor(path.length / apart));
      for (let i = 0; i < n; i++) {
        const s = ((i + 0.5) * path.length) / n;
        const [a, b] = [path.at(s - 0.2), path.at(s + 0.2)];
        add({ text: name, at: path.at(s), along: Math.atan2(b[1] - a[1], (b[0] - a[0]) * flip), font: '600 10.5px system-ui, sans-serif' });
      }
    }
    this.names = { wanted, list };
  }

  /** car is in the middle, unless it is off the road. part is how far the time is between two ticks. */
  draw(sim, car, part, { flip, parcels = [] }) {
    if (sim.map !== this.map) this.#use(sim.map);
    const { canvas, g, map } = this;
    const size = canvas.clientWidth;
    if (!size) return;
    const sharp = Math.min(2, devicePixelRatio || 1);
    const pixels = Math.round(size * sharp);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const placeOf = (v) => (v.before ? [mix(v.before.x, v.x, part), mix(v.before.z, v.z, part)] : [v.x, v.z]);
    const here = !car.off && Number.isFinite(car.x);
    if (here) {
      this.centre = placeOf(car);
      this.turn = turnFor(mixAngle(car.before?.heading ?? car.heading, car.heading, part), flip);
    }
    const { centre, turn } = this;
    const scale = size / this.zoom;
    const paper = { centre, scale, flip, size, turn };
    const reach = (this.zoom / 2) * Math.SQRT2;            // as far as the corners, whichever way it is turned
    const near = (x, z, more = 1) => Math.abs(x - centre[0]) < reach + more && Math.abs(z - centre[1]) < reach + more;
    this.#layOut(scale, flip, parcels);

    const page = () => g.setTransform(sharp, 0, 0, sharp, 0, 0);
    const world = () => {
      const [x, y] = onPaper([0, 0], paper);
      const [cos, sin] = [Math.cos(turn) * sharp * scale, Math.sin(turn) * sharp * scale];
      g.setTransform(cos * flip, sin * flip, -sin, cos, sharp * x, sharp * y);
    };
    /** A rectangle for something that moves: half its width and length. */
    const block = (x, z, heading, half, colour) => {
      g.save();
      g.translate(x, z);
      g.rotate(-heading);
      g.fillStyle = colour;
      g.fillRect(-half[0], -half[1], half[0] * 2, half[1] * 2);
      g.lineWidth = 1 / scale;
      g.strokeStyle = INK;
      g.strokeRect(-half[0], -half[1], half[0] * 2, half[1] * 2);
      g.restore();
    };

    // ---- the land ----
    page();
    g.fillStyle = GROUND[map.theme.paint] ?? GRASS;
    g.fillRect(0, 0, size, size);
    world();
    const seam = 0.6 / scale;            // so that no line shows between two squares
    const looks = new Map();             // where the landscape is not the map's usual one
    const land = new Map();              // all the squares of a kind are filled together
    for (let z = Math.round(centre[1] - reach); z <= Math.round(centre[1] + reach); z++) {
      for (let x = Math.round(centre[0] - reach); x <= Math.round(centre[0] + reach); x++) {
        const found = map.at(x, z);
        const mark = '~rb'.includes(found) ? '~' : found;
        const paint = mark === '~' ? map.theme.paint : map.paintAt(x, z);
        if (paint !== map.theme.paint) {
          if (!looks.has(paint)) looks.set(paint, new Path2D());
          looks.get(paint).rect(x - 0.5, z - 0.5, 1 + seam, 1 + seam);
        }
        if (mark !== '~' && mark !== 'f' && mark !== 'y' && !map.fields?.[mark]) continue;
        if (!land.has(mark)) land.set(mark, new Path2D());
        land.get(mark).rect(x - 0.5, z - 0.5, 1 + seam, 1 + seam);
      }
    }
    for (const [paint, squares] of looks) {
      g.fillStyle = GROUND[paint] ?? GRASS;
      g.fill(squares);
    }
    for (const [mark, squares] of land) {
      g.globalAlpha = mark === '~' ? 1 : mark === 'f' ? 0.35 : 0.55;
      g.fillStyle = COLOURS[mark];
      g.fill(squares);
    }
    g.globalAlpha = 1;
    if (this.zoom <= TREES_TO) {
      g.fillStyle = 'rgb(62 110 50 / 0.6)';
      g.fill(this.trees);
    }
    for (const boat of map.boats) {
      const { x, z, heading } = boatAt(boat, sim.time);
      if (near(x, z, 2)) block(x, z, heading, isShip(boat.model) ? [0.4, 1.4] : [0.09, 0.22], '#ffffff');
    }

    // ---- roads, railways and buildings ----
    g.lineCap = g.lineJoin = 'round';
    for (const [colour, wide] of [[KERB, LANE * 2 + 0.16], [ROAD, LANE * 2 + 0.06]]) {
      g.strokeStyle = colour;
      g.lineWidth = wide;
      g.stroke(this.roads);
    }
    g.lineCap = 'butt';
    g.strokeStyle = g.fillStyle = '#ffffff';
    g.lineWidth = Math.max(0.02, 0.7 / scale);
    if (this.zoom <= TREES_TO) g.stroke(this.dashes);
    g.fill(this.arrows);
    g.strokeStyle = '#8a3b2a';
    g.lineWidth = 0.06;
    g.stroke(this.rails);
    g.lineWidth = 0.2;
    g.setLineDash([0.05, 0.12]);
    g.stroke(this.rails);
    g.setLineDash([]);
    for (const { x, z, box: [x0, z0, x1, z1] } of map.buildings) {
      if (!near(x, z)) continue;
      const place = Object.values(map.places).find(({ at }) => at[0] === x && at[1] === z);
      g.fillStyle = place?.colour ?? '#a99a94';
      g.fillRect(x0, z0, x1 - x0, z1 - z0);
    }

    // ---- everything that moves ----
    const goal = car.command?.place;
    for (const { at } of (goal && map.spotsFor(goal)) || []) {
      g.fillStyle = 'rgb(255 210 63 / 0.75)';
      g.beginPath();
      g.arc(...at, Math.max(0.16, 5 / scale), 0, Math.PI * 2);
      g.fill();
    }
    for (const { x, z, heading } of trainsAt(map.railways, sim.time)) if (near(x, z)) block(x, z, heading, [0.13, 0.42], '#b3263a');
    const grow = Math.max(1, 7 / (scale * 0.31));        // when far out, vehicles are drawn larger than they are
    for (const v of sim.vehicles) {
      if (v === car || v.off || !Number.isFinite(v.x)) continue;
      const [x, z] = placeOf(v);
      if (near(x, z)) block(x, z, mixAngle(v.before?.heading ?? v.heading, v.heading, part), VEHICLES[v.model].half.map((h) => h * grow), v.lights ? '#4f8bff' : '#ffffff');
    }
    if (sim.call?.scene) {
      const [x, y] = onPaper(sim.call.scene.at, paper);
      page();
      g.font = '700 18px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('⚠️', x, y);
    }

    this.#drawNames(page, paper);
    this.#drawNorth(page, paper);
    if (here) this.#drawMe(page, paper);
  }

  /**
   * Draws the names there is room for. Which ones fit changes as the map turns, so they fade in and out, and one
   * that is already there needs a little less room than a new one, so that none flickers.
   */
  #drawNames(page, paper) {
    const { g } = this;
    const now = performance.now();
    const fade = Math.min(1, (now - this.drawn) / FADE);
    this.drawn = now;
    const taken = [];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const name of this.names.list) {
      const { text, at, along, colour, font, wide } = name;
      const [x, y] = onPaper(at, paper);
      if (x < -wide || y < -wide || x > paper.size + wide || y > paper.size + wide) {
        name.strength = null;
        continue;
      }
      if (along !== undefined) name.over = turnOver(along + paper.turn, name.over);
      const angle = along === undefined ? 0 : along + paper.turn + (name.over ? Math.PI : 0);
      const spare = name.strength > 0 ? -2 : 2;
      const box = { x, y: along === undefined ? y - 14 : y, w: wide + spare, h: (along === undefined ? 17 : 14) + spare, angle };
      const fits = !taken.some((other) => overlap(other, box));
      if (fits) taken.push(box);
      name.strength = name.strength === null ? Number(fits) : Math.min(1, Math.max(0, name.strength + (fits ? fade : -fade)));
      if (!name.strength) continue;
      page();
      g.globalAlpha = name.strength;
      g.font = font;
      if (along !== undefined) {
        g.translate(x, y);
        g.rotate(angle);
        g.lineWidth = 3;
        g.strokeStyle = ROAD;
        g.strokeText(text, 0, 0);
        g.fillStyle = '#ffffff';
        g.fillText(text, 0, 0);
        continue;
      }
      g.fillStyle = colour;
      g.beginPath();
      g.roundRect(x - wide / 2, y - 22, wide, 16, 4);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillText(text, x, y - 13.5);
    }
    g.globalAlpha = 1;
  }

  /** Shows which way is north, now that it is not always at the top. */
  #drawNorth(page, { turn }) {
    const { g } = this;
    page();
    g.translate(20, 20);
    g.fillStyle = 'rgb(35 42 74 / 0.85)';
    g.beginPath();
    g.arc(0, 0, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = '700 11px system-ui, sans-serif';
    g.fillText(t('N'), 0, 0.5);
    g.rotate(turn);
    g.fillStyle = '#ff8a5c';
    g.beginPath();
    for (const [x, y] of [[0, -13.5], [4.5, -7.5], [-4.5, -7.5]]) g.lineTo(x, y);
    g.fill();
  }

  /** An arrow for the car in the middle, always the same size and pointing up. */
  #drawMe(page, { size }) {
    const { g } = this;
    page();
    g.translate(size / 2, size / 2);
    g.beginPath();
    for (const [x, y] of [[0, -11], [7.5, 8], [0, 4], [-7.5, 8]]) g.lineTo(x, y);
    g.closePath();
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = MINE;
    g.fill();
  }
}
