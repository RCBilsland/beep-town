// Draws the world with Three.js. It only reads the simulation, never changes it.

import { DANGER, GEARBOXES, nextGear, revsAt } from './sim/gearbox.js';
import { findLamps, isYellow, lampColour } from './lamps.js';
import { applyPaint } from './paint.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_Y, GRASS_Y, SEA_Y } from './sim/road.js';
import { STEP } from './sim/mounds.js';
import { PLACES } from './sim/town.js';
import { VEHICLES } from './sim/vehicles.js';
import { unitOf } from './sim/units.js';
import { makeLights } from './lights.js';
import { Mirror, takeMirror } from './mirror.js';
import { makeMarkings } from './markings.js';
import { makeMoving, trainsUsed } from './moving.js';
import { makeNames } from './names.js';
import { makeSignPicture, signShapes } from './signs.js';
import { t } from './i18n.js';
import { Flight } from './flying.js';
import { Studio } from './studio.js';
import { Arriving, download } from './download.js';
import { CAR_LENGTH, MPH, RADAR_LENGTHS, TICK } from './sim/sim.js';

const SKY = 0xbfdef2;
const WHEEL = /^wheel-(front|back)-(left|right)$/;
const COCKPIT = 'sedan-cockpit';          // the only model with an inside; the others borrow its dashboard
const DIAL_RADIUS = 0.0076;
const REVS = 0x5ad1c8;
const PARCEL = '#6b4a1f';                 // the boards where parcels are wanted
const ADDRESS = '#a03a6b';                // the mark outside an address, which has no colour of its own
const BEAM_PARTS = 24;
const LOOK = THREE.MathUtils.degToRad(75);   // how far the driver looks to the side
const LEAN = { side: 0.065, forward: 0.03 };          // to the side window, clear of the frame, as people do to see round a corner
const FLASH = 0.8;                        // seconds for both sides to flash once: 1.25 times a second each, below the safe limit of 3
// how to turn green roofs or land another colour: hue in degrees, and how vivid and how bright beside the green
const PAINTS = {
  red: [4, 1.25, 0.95], blue: [215, 1.15, 0.95], yellow: [44, 1.4, 1.2],
  sand: [40, 1.05, 1.42], wheat: [46, 1.25, 1.12], crops: [92, 1.05, 0.72], paving: [225, 0.14, 1.28],
  snow: [210, 0.35, 1.95], frost: [165, 0.3, 1.6], autumn: [52, 0.95, 1.05],
};
const SEA = 0x58b4d6;
const BLOCK = 3.5;                        // land is joined in blocks this wide, so that those out of sight are not drawn
const UP = new THREE.Vector3(0, 1, 0);
// the stone wall round the way into a tunnel, measured from the land
const ROOF = 0.45;                        // it starts here over the road, behind the edge of the roof
const LIP = 0.05;                         // how far it stands above the hill
const THICK = 0.04;

const mix = (a, b, t) => a + (b - a) * t;
const mixAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** 1 in or beside the tunnel, falling smoothly to 0 about a tile away. */
function tunnelNearness(tunnels, ...points) {
  const away = Math.min(...tunnels.flatMap(([x0, z0, x1, z1]) => points.map(([x, z]) =>
    Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)))));
  return 1 - THREE.MathUtils.smoothstep(away, 0.15, 1);
}

/** Where a speed sits on a dial that ends at `top`, in radians anticlockwise from the right. */
const dialAngle = (mph, top) => THREE.MathUtils.degToRad(225 - 270 * Math.min(1, Math.max(0, mph / top)));

/** A yellow triangle with an exclamation mark. */
function makeSign() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.fillStyle = '#ffd23f';
  g.strokeStyle = '#232a4a';
  g.beginPath();
  g.moveTo(64, 12);
  g.lineTo(118, 112);
  g.lineTo(10, 112);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#232a4a';
  g.font = '800 70px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('!', 64, 100);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** A name on a coloured board, with a pointer below it. */
function makeLabel(name, colour) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.fillStyle = colour;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(5, 5, 246, 62, 14);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(108, 69);
  g.lineTo(128, 92);
  g.lineTo(148, 69);
  g.fill();
  g.fillStyle = colour === PLACES.yellow.colour ? '#232a4a' : '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 38px system-ui, sans-serif';
  g.fillText(name[0].toUpperCase() + name.slice(1), 128, 38, 226);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function dye(colour, [hue, vivid, bright]) {
  const hsl = colour.getHSL({});
  return colour.setHSL(hue / 360, Math.min(1, hsl.s * vivid), Math.min(1, hsl.l * bright));
}

/** A copy of a colour texture with its greens changed to another colour. */
function repaint(source, [hue, vivid, bright]) {
  const { width, height } = source.image;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const g = canvas.getContext('2d');
  g.drawImage(source.image, 0, 0);
  const picture = g.getImageData(0, 0, width, height);
  const colour = new THREE.Color();
  for (let i = 0; i < picture.data.length; i += 4) {
    const [r, green, b] = picture.data.subarray(i, i + 3);
    if (green < r * 1.15 || green < b * 1.05) continue;
    dye(colour.setRGB(r / 255, green / 255, b / 255), [hue, vivid, bright]);
    picture.data.set([colour.r, colour.g, colour.b].map((v) => Math.round(v * 255)), i);
  }
  g.putImageData(picture, 0, 0);
  const map = source.clone();             // keeps its settings, such as which way up it is
  map.source = new THREE.TextureSource(canvas);
  map.needsUpdate = true;
  return map;
}

/** A plain shape for a model made here, with a colour that has a name so that shapes can be joined. */
const part = (group, name, color, geometry, x, y, z) => {
  const mesh = new THREE.Mesh(geometry.toNonIndexed(), new THREE.MeshLambertMaterial({ name, color }));
  mesh.position.set(x, y, z);
  group.add(mesh);
};

/** A stand beside a race track, with rows of coloured seats that look towards +z. */
function makeGrandstand() {
  const group = new THREE.Group();
  const seats = [['seats blue', 0x2f62c4], ['seats red', 0xc8372d], ['seats yellow', 0xf2b91d]];
  for (let i = 0; i < 4; i++) {
    const [y, z] = [0.1 + i * 0.1, 0.3 - i * 0.18];
    part(group, 'steps', 0xc9ccd4, new THREE.BoxGeometry(1.8, y, 0.18), 0, y / 2, z);
    for (let k = 0; k < 9; k++) part(group, ...seats[(k + i) % 3], new THREE.BoxGeometry(0.15, 0.07, 0.07), (k - 4) * 0.19, y + 0.035, z - 0.03);
  }
  for (const x of [-0.85, 0, 0.85]) part(group, 'posts', 0x353f6e, new THREE.BoxGeometry(0.04, 0.8, 0.04), x, 0.4, -0.36);
  part(group, 'roof', 0xf7f4ee, new THREE.BoxGeometry(1.84, 0.04, 0.72).rotateX(-0.12), 0, 0.82, -0.05);
  group.updateMatrixWorld(true);
  return group;
}

/**
 * The chequered board over the line of a race track, for a road that goes along z. It is just high enough for the
 * tallest vehicle, and for the camera behind it, which dips as it does in a tunnel.
 */
function makeGantry() {
  const group = new THREE.Group();
  const under = ROAD_Y - GRASS_Y + Math.max(...Object.values(VEHICLES).map((v) => v.height)) + 0.09;
  const top = under + 0.15;
  for (const x of [-0.36, 0.36]) part(group, 'posts', 0x353f6e, new THREE.BoxGeometry(0.05, top + 0.01, 0.05), x, (top + 0.01) / 2, 0);
  part(group, 'board', 0x161616, new THREE.BoxGeometry(0.78, 0.15, 0.04), 0, under + 0.075, 0);
  for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) part(group, 'white', 0xffffff, new THREE.BoxGeometry(0.0488, 0.05, 0.046), (i - 7.5) * 0.0488, under + 0.025 + k * 0.05, 0);
  group.updateMatrixWorld(true);
  return group;
}

/** A striped lighthouse, because the kits have none. */
function makeLighthouse() {
  const group = new THREE.Group();
  const add = (name, color, geometry, y) => {
    const mesh = new THREE.Mesh(geometry.toNonIndexed(), new THREE.MeshLambertMaterial({ name, color }));
    mesh.position.y = y;
    group.add(mesh);
  };
  const radius = (y) => 0.36 - y * 0.075;
  for (let i = 0; i < 5; i++) {
    const y = i * 0.46;
    add(i % 2 ? 'white' : 'red', i % 2 ? 0xf7f4ee : 0xc8372d, new THREE.CylinderGeometry(radius(y + 0.46), radius(y), 0.46, 14), y + 0.23);
  }
  add('dark', 0x353f6e, new THREE.CylinderGeometry(0.27, 0.27, 0.06, 14), 2.33);
  add('lamp', 0xffe58a, new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10), 2.48);
  add('red', 0xc8372d, new THREE.ConeGeometry(0.22, 0.2, 14), 2.7);
  group.updateMatrixWorld(true);
  return group;
}

/** A soft round glow. */
function makeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgb(255 255 255 / 0.9)');
  fade.addColorStop(0.4, 'rgb(255 255 255 / 0.3)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * A speedometer facing +z, with a rev counter round its edge and the gear in the middle.
 * `red` is the engine's highest revs. Call setUnits(metric) to paint its face, and show(mph, revs, gear, manual)
 * to move it. A `fast` vehicle has a dial that goes further.
 */
function makeDial(radius, fast, red) {
  let top = 0;
  let per = 1;
  const size = 640;                      // the speeds fill the middle 512
  const outside = size / 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const at = (v, r) => [size / 2 + Math.cos(dialAngle(v, top)) * r, size / 2 - Math.sin(dialAngle(v, top)) * r];
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // repainted in place: a new material would stop the picture for a second
  const setUnits = (metric) => {
    const unit = unitOf(metric);
    per = unit.per;
    top = metric ? (fast ? 200 : 100) : fast ? 120 : 60;
    const [every, numbered] = top > 120 ? [20, 40] : top > 60 ? [10, 20] : [5, 20];
    g.fillStyle = '#eef1fa';
    g.fillRect(0, 0, size, size);
    const arc = (from, to, colour, width) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(size / 2, size / 2, 285, -dialAngle(from, 1), -dialAngle(to, 1));
      g.stroke();
    };
    g.fillStyle = '#232a4a';
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    g.arc(size / 2, size / 2, 250, 0, Math.PI * 2, true);
    g.fill();
    arc(0, DANGER, '#4a5480', 42);
    arc(DANGER, 1, '#8c2433', 42);
    g.strokeStyle = g.fillStyle = '#232a4a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${top > 60 ? 58 : 74}px system-ui, sans-serif`;
    for (let v = 0; v <= top; v += every) {
      const big = v % numbered === 0;
      g.lineWidth = big ? 14 : 7;
      g.beginPath();
      g.moveTo(...at(v, 238));
      g.lineTo(...at(v, big ? 200 : 216));
      g.stroke();
      if (big) g.fillText(v, ...at(v, 146));
    }
    g.font = '700 42px system-ui, sans-serif';
    g.fillText(unit.name, size / 2, size * 0.36);   // lower down, the steering wheel would hide it
    map.needsUpdate = true;
  };

  const dial = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CircleGeometry(radius * outside, 48), new THREE.MeshBasicMaterial({ map }));
  const shape = new THREE.Shape([[-0.16, -0.05], [0.8, -0.015], [0.8, 0.015], [-0.16, 0.05]].map(([x, y]) => new THREE.Vector2(x * radius, y * radius)));
  const needle = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xd9502e }));
  // the revs so far: a band that grows round the edge, drawn a slice at a time
  const slices = 60;
  const band = new THREE.Mesh(
    new THREE.RingGeometry(radius * 1.03, radius * 1.195, slices, 1, dialAngle(0, 1), dialAngle(1, 1) - dialAngle(0, 1)),
    new THREE.MeshBasicMaterial({ color: REVS, side: THREE.DoubleSide }),
  );
  band.position.z = radius * 0.02;
  const small = document.createElement('canvas');
  small.width = small.height = 128;
  const digit = small.getContext('2d');
  const digitMap = new THREE.CanvasTexture(small);
  digitMap.colorSpace = THREE.SRGBColorSpace;
  const hub = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.24, 28), new THREE.MeshBasicMaterial({ map: digitMap }));
  let written = null;
  needle.position.z = radius * 0.03;
  hub.position.z = radius * 0.05;
  dial.add(face, band, needle, hub);
  const show = (mph, revs, gear, manual) => {
    needle.rotation.z = dialAngle(mph * per, top);
    const part = Math.min(1, revs / red);
    band.geometry.setDrawRange(0, Math.round(part * slices) * 6);
    band.material.color.set(part > DANGER ? 0xff3b30 : REVS);
    const text = `${gear}${manual}`;
    if (text === written) return;
    written = text;
    digit.fillStyle = manual ? '#ffd23f' : '#232a4a';
    digit.fillRect(0, 0, 128, 128);
    digit.fillStyle = manual ? '#232a4a' : '#ffffff';
    digit.font = '800 88px system-ui, sans-serif';
    digit.textAlign = 'center';
    digit.textBaseline = 'middle';
    digit.fillText(gear, 64, 70);
    digitMap.needsUpdate = true;
  };
  return { dial, show, setUnits };
}

/** For a single seat: the saloon's instrument hood goes to the middle, and the small screen there takes its place. */
function centreHood(geometry, side) {
  const at = geometry.attributes.position;
  const within = (v, low, high) => v > low && v < high;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    if (within(x - side, -0.014, 0.014) && within(y, 0.088, 0.105) && within(z, 0.0325, 0.051)) at.setX(i, x - side);
    else if (within(x, -0.0095, 0.0095) && within(y, 0.0825, 0.0915) && within(z, 0.035, 0.0385)) at.setX(i, x + side);
  }
  return geometry;
}

THREE.Cache.enabled = true;              // each kit has one picture for all its models, which is then only fetched once

export class View {
  constructor(canvas, sim, { better = false, metric = false } = {}) {
    this.metric = metric;                 // whether the dials are in km/h
    this.sim = sim;
    this.canvas = canvas;
    this.better = better;
    this.mode = 'chase';
    this.showSensors = true;
    this.looking = null;                  // 'left' or 'right' in the driver's view, or null for ahead
    this.headTurn = 0;                    // how far the driver's head has turned that way, in radians
    this.flight = new Flight();           // the camera's place when it flies by itself
    this.chaseHeading = null;
    this.flip = sim.side === 'right' ? -1 : 1;
    this.tilt = 0;                        // how much the view behind the car tips on a hill
    this.map = null;
    this.land = new THREE.Group();        // everything that belongs to the map
    this.paints = new Map();
    this.pictures = new Map();            // vehicle and colour -> the address of its picture
    this.studio = null;
    this.models = new Map([['made/lighthouse', makeLighthouse()], ['made/grandstand', makeGrandstand()], ['made/gantry', makeGantry()]]);
    this.coming = new Map();              // model -> the promise of it, while it is on its way
    this.arriving = new Arriving();       // how much has come of the models asked for. Replace it to start again
    this.nodes = new Map();               // vehicle -> its drawn parts

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: better, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, better ? 2 : 1));
    this.renderer.shadowMap.enabled = better;
    this.renderer.info.autoReset = false;   // so that the mirror is counted too
    this.mirror = new Mirror(better);
    this.scene = new THREE.Scene();
    this.world = new THREE.Group();       // mirrored when driving on the right
    this.scene.add(this.world);
    this.scene.background = new THREE.Color(SKY);
    this.world.add(this.land);
    this.scene.fog = new THREE.Fog(SKY, 5, 26);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
    this.camera.rotation.order = 'YXZ';

    this.glow = makeGlow();
    this.signs = makeSignPicture();
    this.signs.paint(metric, this.flip);
    // people who ask their device for less movement get steady lights
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.steady = calm.matches;
    calm.addEventListener('change', () => { this.steady = calm.matches; });
    this.world.add(new THREE.HemisphereLight(0xffffff, 0xb9c79a, 2));
    this.sun = new THREE.DirectionalLight(0xfff4e0, 1.9);
    this.world.add(this.sun, this.sun.target);
    if (better) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 });
      this.sun.shadow.bias = -0.002;
      this.sun.shadow.normalBias = 0.01;
    }
  }

  async load() {
    this.#buildSensors();
    await Promise.all([this.setMap(this.sim.map), ...this.sim.vehicles.map((v) => this.#fetch(`vehicles/${v.model}`))]);
  }

  /** Gets everything that a map needs, without showing it. */
  async fetchMap(map) {
    const names = new Set([...map.tiles, ...map.pillars, ...map.trees, ...map.plants, ...map.crowns, ...map.buildings, ...map.driveways, ...map.boats,
      ...trainsUsed(map).map((model) => ({ model }))].map((t) => t.model));
    await Promise.all([...names].map((name) => this.#fetch(name)));
  }

  /** Draws another map. The old one stays until everything for the new one has arrived. */
  async setMap(map) {
    this.wanted = map;
    await this.fetchMap(map);
    if (this.wanted !== map) return;     // another was chosen in the meantime
    this.map = map;
    this.land.traverse((o) => {
      if (!o.material) return;
      if (o.isSprite) o.material.map.dispose();
      else o.geometry.dispose();
      o.material.dispose();
    });
    this.land.clear();
    this.#buildLand();
    this.#buildPlaces();
    this.#buildSigns();
    const markings = makeMarkings(map);
    if (markings) this.land.add(markings);
    this.names?.dispose();
    this.names = makeNames(map, this.flip);
    this.land.add(this.names.near, this.names.wide);
    this.lights = makeLights(map);
    if (this.lights.meshes.length) this.land.add(...this.lights.meshes);
    this.moving = makeMoving(map, (name) => {
      const meshes = [];
      this.models.get(name).traverse((mesh) => { if (mesh.isMesh) meshes.push({ mesh, matrix: mesh.matrixWorld }); });
      return this.#join(meshes);
    });
    this.land.add(this.moving.group);
  }

  /** Gets a model once, however many ask for it, and adds it to `arriving`. */
  async #fetch(name) {
    if (this.models.has(name)) return;
    if (!this.coming.has(name)) {
      const file = download(`./models/${name}.glb`);
      const ready = file.data.then((bytes) => this.#unpack(name, bytes)).finally(() => this.coming.delete(name));
      this.coming.set(name, { file, ready });
    }
    const { file, ready } = this.coming.get(name);
    this.arriving.add(file);
    await ready;
  }

  async #unpack(name, bytes) {
    const { scene } = await new GLTFLoader().parseAsync(bytes, `./models/${name.slice(0, name.lastIndexOf('/') + 1)}`);
    scene.updateMatrixWorld(true);
    this.models.set(name, scene);
  }

  /** Fetches a vehicle's model, so that a car can change to it. */
  async prepare(model) {
    await Promise.all([this.#fetch(`vehicles/${model}`), this.#fetch(`vehicles/${COCKPIT}`)]);
  }

  /** A small picture of a vehicle in a colour, to match those in public/previews. Returns its address. */
  async picture(model, paint) {
    const key = `${model} ${paint}`;
    if (!this.pictures.has(key)) {
      await this.#fetch(`vehicles/${model}`);
      this.studio ??= new Studio();
      const parts = [];
      this.models.get(`vehicles/${model}`).traverse((o) => { if (o.isMesh) parts.push({ mesh: o, matrix: o.matrixWorld }); });
      this.pictures.set(key, this.studio.take(this.#join(parts, [model, paint])));
    }
    return this.pictures.get(key);
  }

  #material(source) {
    const m = new THREE.MeshLambertMaterial({ map: source.map, side: THREE.DoubleSide });
    if (!source.map && source.color) m.color.copy(source.color);
    if (source.transparent) Object.assign(m, { transparent: true, opacity: source.opacity, depthWrite: false });
    return m;
  }

  /** Lays a flat shape over the hills or a bridge, given its height at any point, and turns it to face the light in the same way. */
  #drape(geometry, heightAt) {
    const { position, normal } = geometry.attributes;
    const near = 0.25;
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      position.setY(i, position.getY(i) + heightAt(x, z));
      n.fromBufferAttribute(normal, i);
      if (Math.abs(n.y) < 0.1) continue;
      n.x -= n.y * (heightAt(x + near, z) - heightAt(x - near, z)) / (2 * near);
      n.z -= n.y * (heightAt(x, z + near) - heightAt(x, z - near)) / (2 * near);
      n.normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }

  /** Joins meshes that share a material, to keep the number of draw calls low. A vehicle can be painted on the way. */
  #join(meshes, [model, paint] = [null, null]) {
    const groups = new Map();
    for (const { mesh, matrix, drape } of meshes) {
      const key = `${mesh.material.name}`;
      if (!groups.has(key)) groups.set(key, { material: mesh.material, parts: [] });
      const g = (paint && mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(matrix);
      g.deleteAttribute('tangent');
      if (drape) this.#drape(g, drape);
      if (paint && g.attributes.uv) applyPaint(g.attributes, model, paint);
      groups.get(key).parts.push(g);
    }
    return [...groups.values()].map(({ material, parts }) => {
      const joined = new THREE.Mesh(mergeGeometries(parts), this.#material(material));
      joined.castShadow = !material.transparent;
      joined.receiveShadow = true;
      return joined;
    });
  }

  /** Lights up the model's own lamps, and adds simple ones where it has none. One mesh holds them all. */
  #makeLamps(meshes, { half: [w, l], offset }, yellow) {
    const found = findLamps(meshes.filter(({ mesh }) => mesh.geometry.attributes.uv).map(({ mesh, matrix }) => {
      const g = mesh.geometry.clone().applyMatrix4(matrix);
      const values = (a) => Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize));
      return { position: values(g.attributes.position), uv: values(g.attributes.uv), index: g.index?.array };
    }));
    const corners = [];
    const lamps = [];
    for (const end of ['front', 'rear']) {
      for (const side of ['left', 'right']) {
        const own = found[end][side].length > 0;
        const box = () => new THREE.BoxGeometry(0.026, 0.02, 0.02)
          .translate((side === 'left' ? 1 : -1) * (w - 0.012), 0.07, offset + (end === 'front' ? l : -l)).toNonIndexed().attributes.position.array;
        const shape = own ? found[end][side] : box();
        lamps.push({ end, side, own, yellow, from: corners.length / 3, to: (corners.length + shape.length) / 3 });
        corners.push(...shape);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    const paint = new THREE.Float32BufferAttribute(new Float32Array(corners.length / 3 * 4), 4);
    geometry.setAttribute('color', paint);
    // drawn just in front of the bodywork; an unlit added lamp is fully clear, so it is skipped
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    }));
    const colour = new THREE.Color();
    let shown = null;
    const show = (state) => {
      const next = lamps.map((lamp) => lampColour(lamp, state));
      if (shown?.every((c, i) => c === next[i])) return;
      shown = next;
      lamps.forEach(({ from, to }, i) => {
        colour.set(next[i] ?? 0);
        for (let k = from; k < to; k++) paint.setXYZW(k, colour.r, colour.g, colour.b, next[i] === null ? 0 : 1);
      });
      paint.needsUpdate = true;
    };
    return { mesh, show };
  }

  #buildLand() {
    const { map } = this;
    const { tiles, trees, buildings, driveways, W, H, heightAt } = map;
    const groups = {};                    // one for each block of land, colour texture and paint
    const add = (t, y, drape = null) => {
      const kit = t.model.split('/')[0];
      const paint = t.roof ?? t.paint;
      const group = groups[[kit, paint, Math.round(t.x / BLOCK), Math.round(t.z / BLOCK)].join()] ??= { kit, paint, meshes: [] };
      const turn = new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(t.degrees));
      const place = new THREE.Matrix4().compose(new THREE.Vector3(t.x, y, t.z), turn, t.tall ? new THREE.Vector3(t.wide, t.tall, t.wide) : new THREE.Vector3().setScalar(t.scale ?? 1));
      this.models.get(t.model).traverse((mesh) => {
        if (mesh.isMesh) group.meshes.push({ mesh, matrix: place.clone().multiply(mesh.matrixWorld), drape });
      });
    };
    const hilly = map.flat ? null : heightAt;
    // just inside its square, so that the ends and sides of a bridge are still on it
    const deck = (t) => (x, z) => map.surfaceAt(t.x + (x - t.x) * 0.99, t.z + (z - t.z) * 0.99, true);
    for (const t of tiles) add(t, 0, t.deck ? deck(t) : hilly);
    for (const t of map.pillars) add(t, t.foot);
    for (const t of [...trees, ...map.plants, ...map.crowns]) add(t, GRASS_Y + heightAt(t.x, t.z) + map.raisedAt(t.x, t.z));
    const bases = [];
    for (const b of buildings) {          // on a slope, a building stands on a level base
      const [x0, z0, x1, z1] = b.box;
      const corners = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => heightAt(x, z));
      const [low, high] = [Math.min(...corners), Math.max(...corners)];
      add(b, GRASS_Y + high);
      if (high - low < 0.01) continue;
      bases.push(new THREE.BoxGeometry(x1 - x0 + 0.04, high - low + 0.1, z1 - z0 + 0.04).translate((x0 + x1) / 2, GRASS_Y + (high + low) / 2 - 0.045, (z0 + z1) / 2));
    }
    for (const d of driveways) add(d, GRASS_Y + 0.001, hilly);
    if (bases.length) this.land.add(new THREE.Mesh(mergeGeometries(bases), new THREE.MeshLambertMaterial({ color: 0xb9b4a8 })));
    for (const { kit, paint, meshes } of Object.values(groups)) {
      for (const mesh of this.#join(meshes)) {
        if (paint) mesh.material.map = this.#painted(kit, mesh.material.map, paint);
        mesh.matrixAutoUpdate = false;
        mesh.userData.land = true;
        this.land.add(mesh);
      }
    }
    this.#buildMounds();
    const sea = map.around === '~';
    const flat = (color, y, shape) => {
      const plain = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color }));
      plain.rotation.x = -Math.PI / 2;
      plain.position.set(W / 2, y, H / 2);
      plain.userData.land = true;
      this.land.add(plain);
    };
    if (sea) flat(SEA, SEA_Y, new THREE.PlaneGeometry(200, 200));
    else {                                // with a gap for the map, because the water of a lake is lower than the land
      const [w, h] = [W / 2 + map.margin + 0.5, H / 2 + map.margin + 0.5];
      const box = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => new THREE.Vector2(a, b));
      const land = new THREE.Shape(box(100, 100));
      land.holes.push(new THREE.Path(box(w, h)));
      flat(this.#groundColour(map.theme.paint), 0.15, new THREE.ShapeGeometry(land));
      if (map.lake) flat(SEA, SEA_Y, new THREE.PlaneGeometry(w * 2, h * 2));
    }
  }

  /** The hills over the tunnels: grass on top, and a stone wall round each way in. */
  #buildMounds() {
    const { mounds, heightAt, paintAt } = this.map;
    const lands = new Map();             // the grass of the hills, by the colour of the land they stand on
    const stone = [];
    for (const { u0, u1, middle, eastWest, heightOf, from, to } of mounds) {
      const paint = paintAt(...(eastWest ? [(u0 + u1) / 2, middle] : [middle, (u0 + u1) / 2]));
      if (!lands.has(paint)) lands.set(paint, []);
      const grass = lands.get(paint);
      const point = (u, v, h) => {
        const [x, z] = eastWest ? [u, v] : [v, u];
        return [x, GRASS_Y + heightAt(x, z) + h, z];
      };
      const top = (u, v, inside) => { const h = heightOf(u, v, inside); return point(u, v, h > 0.001 ? h : -0.02); };   // tucked under the land where it ends
      for (let u = from[0]; u < to[0] - 0.01; u += STEP) {
        const inside = u + STEP / 2 > u0 && u + STEP / 2 < u1;
        for (let v = from[1]; v < to[1] - 0.01; v += STEP) {
          const corners = [[u, v], [u + STEP, v], [u + STEP, v + STEP], [u, v + STEP]];
          if (corners.every(([a, b]) => heightOf(a, b, inside) <= 0.001)) continue;
          const [a, b, c, d] = corners.map(([p, q]) => top(p, q, inside));
          grass.push(...(eastWest ? [a, d, c, a, c, b] : [a, c, d, a, b, c]).flat());
        }
      }
      // the wall fills the step between the hill and what is in front of it, and leaves the way in clear
      for (const [u, out] of [[u0, -1], [u1, 1]]) {
        for (let v = from[1]; v < to[1] - 0.01; v += STEP) {
          const over = Math.abs(v + STEP / 2 - middle) < 0.5;
          const [p, q] = [v, v + STEP].map((w) => [over ? ROOF : Math.max(0, heightOf(u, w, false)) - 0.02, heightOf(u, w, true) + LIP]);
          if (p[1] - p[0] < 0.03 + LIP && q[1] - q[0] < 0.03 + LIP) continue;
          const face = (w, h, part) => point(u + out * part, w, h);
          const [front, back] = [THICK, -0.02];
          for (const [a, b, c, d] of [
            [face(v, p[0], front), face(v + STEP, q[0], front), face(v + STEP, q[1], front), face(v, p[1], front)],
            [face(v, p[1], front), face(v + STEP, q[1], front), face(v + STEP, q[1], back), face(v, p[1], back)],
            // the inner edges of the way in: its top, and its two sides
            ...(over ? [[face(v, ROOF, back), face(v + STEP, ROOF, back), face(v + STEP, ROOF, front), face(v, ROOF, front)]] : []),
            ...[v, v + STEP].filter((w) => !over && Math.abs(Math.abs(w - middle) - 0.5) < 0.01).map((w) => [face(w, -0.02, back), face(w, -0.02, front), face(w, ROOF, front), face(w, ROOF, back)]),
          ]) stone.push(...(eastWest === (out > 0) ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat());
        }
      }
    }
    for (const [corners, color] of [...[...lands].map(([paint, grass]) => [grass, this.#groundColour(paint)]), [stone, 0xb9b4a8]]) {
      if (!corners.length) continue;
      const shape = new THREE.BufferGeometry();
      shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
      shape.computeVertexNormals();
      const mesh = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.userData.land = true;
      this.land.add(mesh);
    }
  }

  /** The colour of the top of a square of land, so that what lies beyond the map matches it. */
  #groundColour(paint) {
    let mesh;
    this.models.get('scenery/terrain-grass').traverse((o) => { if (o.isMesh) mesh = o; });
    const { position, uv } = mesh.geometry.attributes;
    let top = 0;
    for (let i = 0; i < position.count; i++) if (position.getY(i) > position.getY(top)) top = i;
    const { map } = mesh.material;
    const { image } = paint ? this.#painted('scenery', map, paint) : map;
    const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    g.drawImage(image, Math.floor(uv.getX(top) * image.width), Math.floor(uv.getY(top) * image.height), 1, 1, 0, 0, 1, 1);
    const [r, green, b] = g.getImageData(0, 0, 1, 1).data;
    return new THREE.Color().setRGB(r / 255, green / 255, b / 255, THREE.SRGBColorSpace);
  }

  /** A kit's colours with the greens changed, made once and then shared. */
  #painted(kit, map, paint) {
    const key = `${kit} ${paint}`;
    if (!this.paints.has(key)) this.paints.set(key, repaint(map, PAINTS[paint]));
    return this.paints.get(key);
  }

  /** A name board at the kerb by each place, and a mark on the road outside the one a car is heading for. */
  #buildPlaces() {
    this.parcels = [];                    // they went with the last map
    this.labels = Object.entries(this.map.places).map(([id, { name, at, road, colour }]) => {
      const away = Math.hypot(at[0] - road[0], at[1] - road[1]);
      const [x, z] = [0, 1].map((n) => road[n] + ((at[n] - road[n]) / away) * 0.42);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabel(t(name), colour), transparent: true, fog: false }));
      label.position.set(x, GRASS_Y + this.map.heightAt(x, z) + 0.42, z);
      label.center.set(0.5, 0);
      label.userData.id = id;
      this.land.add(label);
      return label;
    });
    this.marks = [0, 1].map(() => new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }),
    ));
    this.land.add(...this.marks);
  }

  /** Puts a board by each address where a parcel is wanted, in place of any others. */
  setParcels(addresses) {
    for (const board of this.parcels) {
      this.land.remove(board);
      board.material.map.dispose();
      board.material.dispose();
    }
    this.parcels = addresses.map((address) => {
      const [x, z] = this.map.besideRoad(address);
      const board = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabel(address, PARCEL), transparent: true, fog: false }));
      board.position.set(x, GRASS_Y + this.map.heightAt(x, z) + 0.42, z);
      board.center.set(0.5, 0);
      board.userData.id = address;
      this.land.add(board);
      return board;
    });
  }

  /** Takes away the boards of the parcels that have arrived. */
  showDelivered(addresses) {
    for (const board of this.parcels) board.visible = !addresses.includes(board.userData.id);
  }

  /** The addresses where a parcel is still wanted. */
  get parcelsLeft() {
    return this.parcels.filter((board) => board.visible).map((board) => board.userData.id);
  }

  /** Every road sign, drawn as one thing. */
  #buildSigns() {
    const signs = new THREE.Mesh(signShapes(this.map), new THREE.MeshBasicMaterial({ map: this.signs.map, alphaTest: 0.5 }));
    signs.castShadow = true;
    signs.matrixAutoUpdate = false;
    this.land.add(signs);
  }

  /** How steeply the land climbs at a point, facing along (dx, dz). */
  #slope(x, z, [dx, dz], reach) {
    if (this.map.level) return 0;
    return (this.map.laneHeight(x + dx * reach, z + dz * reach, [dx, dz]) - this.map.laneHeight(x - dx * reach, z - dz * reach, [dx, dz])) / (2 * reach);
  }

  /** The height of the road at a point, for a vehicle heading this way that was on a bridge, or was not. */
  #roadHeight(x, z, heading, up) {
    return this.map.surfaceAt(x, z, this.map.levelAt(x, z, heading, up));
  }

  /** How much larger names are when flying high up: 1 near the ground. */
  get #high() {
    return this.mode === 'fly' ? Math.max(1, this.flight.y / 3) : 1;
  }

  /** How high the camera is to show the whole map. */
  get #whole() {
    const margin = 4.2 + Math.max(0, this.map.W - 26) * 0.5;      // the near edge of a very large map looks wider
    return Math.max((this.map.W + margin) / this.camera.aspect, this.map.H + 4) / 2 / Math.tan(THREE.MathUtils.degToRad(20));
  }

  /** Flies on from where the camera is now. */
  startFlying() {
    this.flight.from(this.camera);
  }

  /** Moves the flying camera. */
  fly(dt, doing, fast) {
    const { W, H, heightAt, raisedAt } = this.map;
    this.flight.move(dt, doing, fast, { W, H, high: this.#whole, flip: this.flip, ground: (x, z) => heightAt(x, z) + raisedAt(x, z) });
  }

  /** Where the flying camera is on the map, like a vehicle, for the local map. */
  get flyer() {
    const { x, z, heading } = this.flight;
    return { x: x * this.flip, z, heading: (heading + Math.PI) * this.flip, model: COCKPIT };
  }

  /** In the whole map view, names and arrows grow with the map: 1 for the smallest. */
  get zoom() {
    return Math.max(1, (this.map.W + 4.2) / 12.2 * 0.85);
  }

  #drawPlaces(car) {
    const place = car.command?.place;
    const wide = this.mode === 'circuit';
    for (const label of [...this.labels, ...this.parcels]) {
      const size = (wide ? 1.35 * this.zoom : 0.42 * this.#high) * (label.userData.id === place ? 1.25 : 1);
      label.scale.set(size, size * 0.375, 1);
      label.material.depthTest = !wide;
    }
    this.marks.forEach((mark, i) => {
      const spot = place && this.map.spotsFor(place)?.[i];
      mark.visible = Boolean(spot);
      if (!spot) return;
      const { dir } = spot.edge.path.nearest(...spot.at);
      const slope = this.#slope(...spot.at, dir, 0.2);
      mark.position.set(spot.at[0], ROAD_Y + 0.01 + this.map.laneHeight(...spot.at, dir), spot.at[1]);
      mark.rotation.set(-Math.atan(slope), Math.atan2(dir[0], dir[1]), 0, 'YXZ');
      mark.material.color.set(PLACES[place]?.colour ?? ADDRESS);
    });
  }

  #buildSensors() {
    const paint = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    const flat = (geometry) => geometry.rotateX(-Math.PI / 2);
    this.sensors = new THREE.Group();
    // the radar beam is a ribbon that bends along the way the car plans to go
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BEAM_PARTS + 1) * 6), 3));
    ribbon.setIndex(Array.from({ length: BEAM_PARTS }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 2 + k)).flat());
    this.beam = new THREE.Mesh(ribbon, paint(0x2fbf71, 0.45));
    this.beam.frustumCulled = false;
    this.dots = new THREE.InstancedMesh(flat(new THREE.CircleGeometry(0.014, 12)), paint(0xffffff, 0.95), 9);
    this.dots.frustumCulled = false;
    this.aim = new THREE.Mesh(flat(new THREE.RingGeometry(0.022, 0.034, 20)), paint(0xffd23f, 1));
    this.sensors.add(this.beam, this.dots, this.aim);
    this.world.add(this.sensors);
    // an arrow over the car in the wide views, visible even through the tunnel
    this.pointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.26, 16).rotateX(Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, fog: false }),
    );
    this.pointer.renderOrder = 10;
    this.world.add(this.pointer);
    // a warning sign over the verge where an emergency vehicle is needed
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSign(), transparent: true, fog: false }));
    this.world.add(this.sign);
  }

  #nodeFor(v) {
    let node = this.nodes.get(v);
    const paint = v.paint ?? null;
    if (node?.model === v.model && node.paint === paint) return node;
    if (node) this.#discard(node);
    const profile = VEHICLES[v.model];
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    const shell = new THREE.Group();      // the outside
    root.add(shell);
    const fixed = [];
    node = { model: v.model, paint, root, shell, dash: null, wheels: [], steering: null, lamps: null, casing: null, dial: null, eye: null, showDial: null, mph: 0, revs: 0, gear: 0, setUnits: null };
    const addInside = (o, into) => {
      if (o.name === 'driver-eye') node.eye = o.position.clone();
      if (o.name === 'dial-mount') {
        const mount = new THREE.Group();
        mount.position.copy(o.position);
        mount.quaternion.copy(o.quaternion);
        const { dial, show, setUnits } = makeDial(DIAL_RADIUS, profile.top > 60, GEARBOXES[v.model].red);
        setUnits(this.metric);
        dial.rotation.y = Math.PI;        // the mount's -z faces the driver
        dial.position.z = -0.0003;        // just clear of the dashboard
        mount.add(dial);
        into.add(mount);
        Object.assign(node, { dial, showDial: show, setUnits });
      }
    };
    this.models.get(`vehicles/${v.model}`).traverse((o) => {
      addInside(o, shell);
      if (!o.isMesh) return;
      if (WHEEL.test(o.name) || o.name === 'steering') {
        const part = new THREE.Mesh(o.geometry, this.#material(o.material));
        part.castShadow = true;
        o.getWorldPosition(part.position);
        part.rotation.order = 'YXZ';
        shell.add(part);
        if (o.name === 'steering') node.steering = part;
        else {
          o.geometry.computeBoundingBox();
          const { min, max } = o.geometry.boundingBox;
          node.wheels.push({ part, front: o.name.includes('front'), radius: (max.y - min.y) / 2 });
        }
      } else {
        fixed.push({ mesh: o.name === 'interior' ? this.#takeMirror(node, o, shell) : o, matrix: o.matrixWorld });
      }
    });
    shell.add(...this.#join(fixed, [v.model, paint]));
    node.lamps = this.#makeLamps(fixed, profile, isYellow(v.model, paint));
    shell.add(node.lamps.mesh);
    node.beacons = profile.beacons ? [1, -1].map((side) => this.#makeBeacon(profile.beacons, side)) : [];
    if (node.beacons.length) shell.add(...node.beacons);
    if (!this.better) {                   // a painted shadow costs far less than a real one
      const { half, offset } = profile;
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(half[0] * 2.2, half[1] * 2.1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x10162c, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      shadow.position.set(0, 0.004, offset);
      root.add(shadow);
    }
    node.addDash = () => this.#addDash(node, profile, addInside);
    this.world.add(root);
    this.nodes.set(v, node);
    return node;
  }

  /** Makes the mirror a part of its own, and returns the rest of the interior. */
  #takeMirror(node, interior, into) {
    const [rest, casing] = takeMirror(interior);
    casing.material = this.#material(interior.material);
    node.casing = casing;
    into.add(casing);
    return rest;
  }

  /** The name of another person's car, above it. */
  #tag(node, { name }, show) {
    if (show && name && !node.tag) {
      node.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabel(name, '#353f6e'), transparent: true, fog: false }));
      node.tag.center.set(0.5, 0);
      node.tag.position.y = VEHICLES[node.model].height + 0.03;
      node.root.add(node.tag);
    }
    if (!node.tag) return;
    node.tag.visible = show;
    const size = this.mode === 'circuit' ? this.zoom : 0.24 * this.#high;
    node.tag.scale.set(size, size * 0.375, 1);
  }

  /** The blue lights on one side of an emergency vehicle, drawn over the model's own. */
  #makeBeacon(beacons, side) {
    const group = new THREE.Group();
    const lamps = beacons.map(([inner, outer, bottom, back, front]) => new THREE.BoxGeometry(outer - inner + 0.003, 0.015, front - back + 0.003)
      .translate(side * (inner + outer) / 2, bottom + 0.0065, (back + front) / 2));
    group.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: 0x3d9bff })));
    for (const [inner, outer, bottom, back, front] of beacons) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0x3d9bff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.set(side * (inner + outer) / 2, bottom + 0.014, (back + front) / 2);
      glow.scale.setScalar(0.11);
      group.add(glow);
    }
    return group;
  }

  /** A borrowed dashboard, at the right height, for the driver's view from other vehicles. */
  #addDash(node, profile, addInside) {
    const saloon = VEHICLES[COCKPIT];
    const dash = new THREE.Group();
    const parts = [];
    this.models.get(`vehicles/${COCKPIT}`).traverse((o) => {
      addInside(o, dash);
      if (o.name === 'interior' || o.parent?.name === 'interior') {
        if (o.isMesh) parts.push({ mesh: o.name === 'interior' ? this.#takeMirror(node, o, dash) : o, matrix: o.matrixWorld });
      } else if (o.name === 'steering') {
        node.steering = new THREE.Mesh(o.geometry, this.#material(o.material));
        o.getWorldPosition(node.steering.position);
        dash.add(node.steering);
      }
    });
    if (profile.single) {
      const side = node.eye.x;
      for (const { position } of dash.children) position.x -= side;   // the wheel and dial
      node.eye.x = 0;
      for (const part of parts) part.mesh = new THREE.Mesh(centreHood(part.mesh.geometry.clone(), side), part.mesh.material);
    }
    dash.add(...this.#join(parts));
    // the same distance behind the front bumper as in the saloon, and as high as the vehicle is tall
    const nose = ({ offset, half }) => offset + half[1];
    dash.position.set(0, node.eye.y * (profile.height / saloon.height - 1), nose(profile) - nose(saloon));
    node.eye.add(dash.position);
    node.dash = dash;
    node.root.add(dash);
  }

  /** Removes a vehicle's drawn parts when it changes model or colour. */
  #discard({ root, wheels, steering }) {
    this.world.remove(root);
    const shared = new Set([...wheels.map((w) => w.part), steering].filter(Boolean).map((m) => m.geometry));
    root.traverse((o) => {
      if (o.isSprite) {
        if (o.material.map !== this.glow) o.material.map.dispose();
        o.material.dispose();
      }
      if (!o.isMesh) return;
      if (!shared.has(o.geometry)) o.geometry.dispose();
      if (o.material.map?.isCanvasTexture) o.material.map.dispose();
      o.material.dispose();
    });
  }

  /** After a restart, put the camera straight behind the car again. */
  resetCamera() {
    this.chaseHeading = null;
    this.headTurn = 0;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
  }

  /** Changes the units on the dials. */
  setUnits(metric) {
    this.metric = metric;
    this.signs.paint(metric, this.flip);
    for (const node of this.nodes.values()) node.setUnits?.(metric);
  }

  /** Draws a different world from now on. */
  show(sim) {
    this.sim = sim;
    const flip = sim.side === 'right' ? -1 : 1;
    if (flip !== this.flip) {
      this.signs.paint(this.metric, flip);
      this.names.paint(flip);
    }
    this.flip = flip;
    this.resetCamera();
  }

  /** part: how far the time is between the last two ticks, from 0 to 1. */
  draw(car, part, dt) {
    let me;
    const { vehicles } = this.sim;
    this.lights.show(this.sim.time);
    this.moving.show(this.sim.time + (part - 1) * TICK, this.steady);
    this.world.scale.x = this.flip;
    this.names.wide.visible = this.mode === 'circuit' || this.#high > 4;
    for (const [v, node] of this.nodes) {
      if (vehicles.includes(v)) continue;
      this.#discard(node);
      this.nodes.delete(v);
    }
    for (const v of vehicles) {
      const node = this.#nodeFor(v);
      const { root, wheels, steering } = node;
      root.visible = !v.off;             // in a shared town, a car can be off the road
      this.#tag(node, v, v !== car);
      if (v === car && !node.eye && this.mode === 'driver') node.addDash();
      if (node.dash) {
        node.dash.visible = v === car && this.mode === 'driver';
        node.shell.visible = !node.dash.visible;
      }
      const blink = this.sim.time % 0.8 < 0.45;
      node.lamps.show({ signal: v.signal, slowing: v.slowing, blink });
      node.beacons.forEach((side, i) => {
        side.visible = v.lights && (this.steady || (this.sim.time % FLASH < FLASH / 2) === (i === 0));
      });
      root.position.set(mix(v.before.x, v.x, part), 0, mix(v.before.z, v.z, part));
      root.rotation.y = mixAngle(v.before.heading, v.heading, part);
      root.position.y = v.road === false ? GRASS_Y : ROAD_Y;
      node.up = v.up ?? this.map.levelAt(root.position.x, root.position.z, root.rotation.y, node.up);
      if (!this.map.level) {              // both axles rest on the ground, or on a bridge
        const { axles: [front, rear] } = VEHICLES[v.model];
        const [fx, fz] = [Math.sin(root.rotation.y), Math.cos(root.rotation.y)];
        const { x, z } = root.position;
        const [f, r] = [front, -rear].map((d) => this.#roadHeight(x + fx * d, z + fz * d, root.rotation.y, node.up));
        root.position.y += (f * rear + r * front) / (front + rear);
        root.rotation.x = -Math.atan((f - r) / (front + rear));
      } else {
        root.rotation.x = 0;
      }
      for (const w of wheels) {
        w.part.rotation.x = (v.roll / w.radius) % (Math.PI * 2);
        if (w.front) w.part.rotation.y = -v.steer;
      }
      if (steering) steering.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(25))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), v.steer * 2.6));
      if (node.showDial) {
        node.dial.scale.x = this.flip;    // its figures always read the right way round
        // a little lag, like a real needle
        node.mph = mix(node.mph, v.speed * MPH, 1 - Math.exp(-14 * dt));
        const box = GEARBOXES[v.model];
        const share = (v.speed * MPH) / VEHICLES[v.model].top;
        node.gear = v.gear ?? nextGear(box, node.gear, share);
        node.revs = mix(node.revs, revsAt(box, node.gear, share), 1 - Math.exp(-10 * dt));
        node.showDial(node.mph, node.revs, node.gear + 1, v.manual === true);
      }
      if (v === car) me = root;
    }
    this.pointer.visible = !car.off && (this.mode === 'above' || this.mode === 'circuit');
    this.pointer.position.set(me.position.x, me.position.y + 0.55, me.position.z);
    this.pointer.scale.setScalar(this.mode === 'circuit' ? 1.8 * this.zoom : 0.7);
    const scene = this.sim.call?.scene;
    this.sign.visible = Boolean(scene);
    if (scene) {
      const [x, z] = scene.at;
      const { dir } = scene.edge.path.nearest(x, z);
      this.sign.position.set(x + dir[1] * 0.3, 0.62 + this.map.heightAt(x, z), z - dir[0] * 0.3);
      this.sign.scale.setScalar(this.mode === 'circuit' ? 0.6 * this.zoom : 0.3);
    }
    this.#drawPlaces(car);
    this.#drawSensors(car, me);
    this.#moveCamera(car, me, dt);
    if (this.better) {
      const lit = me.position.clone();
      if (this.mode === 'fly') {          // shadows are only drawn near one point: here, a little way ahead
        const { x, z, heading } = this.flight;
        lit.set((x - Math.sin(heading) * 2) * this.flip, 0, z - Math.cos(heading) * 2);
      }
      this.sun.target.position.copy(lit);
      this.sun.position.copy(lit).add(new THREE.Vector3(-3, 6, 4));
    } else {
      this.sun.position.set(-3, 6, 4);
    }
    // from high up, the usual haze would hide the town
    const far = this.map.sight;
    Object.assign(this.scene.fog, this.mode === 'circuit' ? { near: this.camera.far, far: this.camera.far * 2 }
      : this.mode === 'fly' ? { near: 5 + this.flight.y * 2, far: this.camera.far - 1 } : { near: 5, far });
    this.renderer.info.reset();
    this.mirror.glass.visible = this.mode === 'driver';
    if (this.mode === 'driver' && me.visible) {
      const { casing, eye } = this.nodes.get(car);
      this.mirror.place(casing, eye, this.camera);
      this.mirror.draw(this.renderer, this.scene, me, casing, this.flip);
    }
    this.renderer.render(this.scene, this.camera);
  }

  #drawSensors(car, me) {
    this.sensors.visible = this.showSensors && !car.off && Boolean(car.radar);   // others' sensors are private
    if (!this.sensors.visible) return;
    const o = VEHICLES[car.model];
    const nose = o.offset + o.half[1];
    const { distance } = car.radar;
    const ribbon = this.beam.geometry.attributes.position;
    let before = this.sim.along(car, nose - 0.02);
    for (let i = 0; i <= BEAM_PARTS; i++) {
      const p = this.sim.along(car, nose + (distance * i) / BEAM_PARTS);
      const d = Math.hypot(p[0] - before[0], p[1] - before[1]) || 1;
      const x = ((p[1] - before[1]) / d) * 0.075;
      const z = (-(p[0] - before[0]) / d) * 0.075;
      const y = ROAD_Y + 0.012 + this.map.laneHeight(...p, [(p[0] - before[0]) / d, (p[1] - before[1]) / d]);
      ribbon.setXYZ(i * 2, p[0] + x, y, p[1] + z);
      ribbon.setXYZ(i * 2 + 1, p[0] - x, y, p[1] - z);
      before = p;
    }
    ribbon.needsUpdate = true;
    const lengths = distance / CAR_LENGTH;
    this.beam.material.color.set(lengths < 2 ? 0xe5383b : lengths < 4 ? 0xffa62b : 0x2fbf71);
    this.beam.material.opacity = lengths < RADAR_LENGTHS ? 0.55 : 0.3;
    const seen = car.laneView;
    this.dots.visible = Boolean(seen);
    this.aim.visible = Boolean(seen);
    if (!seen) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.dots.count; i++) {
      const [x, z] = this.sim.along(car, seen.along + 0.1 * (i + 1));
      const [bx, bz] = this.sim.along(car, seen.along + 0.1 * i);
      this.dots.setMatrixAt(i, m.makeTranslation(x, ROAD_Y + 0.016 + this.#roadHeight(x, z, Math.atan2(x - bx, z - bz)), z));
    }
    this.dots.instanceMatrix.needsUpdate = true;
    this.aim.position.set(seen.x, ROAD_Y + 0.018 + this.#roadHeight(seen.x, seen.z, me.rotation.y, this.nodes.get(car).up), seen.z);
  }

  #moveCamera(car, me, dt) {
    const c = this.camera;
    const heading = me.rotation.y;
    const pitch = -me.rotation.x;
    const p = me.position;
    this.tilt = mix(this.tilt, pitch, 1 - Math.exp(-4 * dt));
    this.chaseHeading = this.chaseHeading === null ? heading : mixAngle(this.chaseHeading, heading, 1 - Math.exp(-5 * dt));
    c.near = 0.02;
    c.fov = 60;
    c.far = this.map.sight === 26 ? 60 : this.map.sight + 1;
    if (this.mode !== 'driver') this.headTurn = 0;
    if (this.mode === 'driver') {
      // on the page, left is the other way round in a mirrored world
      const aim = { left: LOOK, right: -LOOK }[this.looking] ?? 0;
      this.headTurn = mix(this.headTurn, aim * this.flip, 1 - Math.exp(-10 * dt));
      const eye = this.nodes.get(car).eye.clone();
      const lean = Math.abs(this.headTurn) / LOOK;
      eye.x = mix(eye.x, Math.sign(this.headTurn) * LEAN.side, lean);
      eye.z += LEAN.forward * lean;
      c.near = 0.006;
      c.position.copy(eye.applyEuler(me.rotation).add(p));
      // the head turns inside the car, so on a hill the road still tips the right way
      c.rotation.set(pitch, heading + Math.PI - car.steer * 0.35, 0);
      c.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.13, this.headTurn, 0, 'YXZ')));
    } else if (this.mode === 'above') {
      c.position.set(p.x, p.y + 3, p.z + 1.1);
      c.lookAt(p.x, p.y, p.z - 0.1);
    } else if (this.mode === 'fly') {
      const { x, y, z, heading: way, pitch: tip } = this.flight;
      c.far = this.map.sight + 1 + y * 3;
      c.position.set(x, y, z);
      c.rotation.set(tip, way, 0);
    } else if (this.mode === 'circuit') {
      c.fov = 40;
      const { W, H } = this.map;
      const fit = this.#whole;
      c.far = fit * 2;
      c.position.set(W / 2, fit, H / 2 + fit * 0.28);
      c.lookAt(W / 2, 0, H / 2 + 0.2);
    } else {
      const a = this.chaseHeading;
      const { half, height } = VEHICLES[car.model];
      const taller = Math.max(0, height - 0.156);
      const back = 0.72 + Math.max(0, half[1] - 0.153) + taller;
      const x = p.x - Math.sin(a) * back;
      const z = p.z - Math.cos(a) * back;
      const { up: onBridge } = this.nodes.get(car);
      // dip under the tunnel roof, a bridge or the board over a finishing line, and stay low until the camera is out too
      const { tunnels, covers, circuit } = this.map;
      const line = circuit ? [[circuit.line[0], circuit.line[1] - 0.4, circuit.line[0], circuit.line[1] + 0.4]] : [];
      const dip = tunnelNearness(onBridge ? tunnels : [...tunnels, ...covers, ...line], [p.x, p.z], [x, z]);
      const up = mix(0.4 + taller, 0.22 + taller * 0.5, dip);
      // on a hill, stay behind the car and above the ground
      c.position.set(x, Math.max(p.y + up - Math.sin(this.tilt) * back, ROAD_Y + this.#roadHeight(x, z, a, onBridge) + mix(0.24, 0.2, dip)), z);
      c.rotation.set(mix(-0.38, -0.17, dip) + this.tilt, a + Math.PI, 0);
    }
    if (this.flip < 0 && this.mode !== 'fly') {   // the camera itself is not in the mirrored world
      c.position.x *= -1;
      c.rotation.set(c.rotation.x, -c.rotation.y, -c.rotation.z);
    }
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** The point of the map at a place on the page, as [x, z], or null for the sky. */
  pick(pageX, pageY) {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((pageX - left) / width) * 2 - 1, 1 - ((pageY - top) / height) * 2), this.camera);
    const [hit] = ray.intersectObjects(this.land.children.filter((o) => o.userData.land), false);
    return hit ? [hit.point.x * this.flip, hit.point.z] : null;
  }

  /** Where the top of the car is on the canvas, in page pixels, or null if out of sight. */
  labelPoint(car) {
    const { root } = this.nodes.get(car);
    const v = root.position.clone().add(new THREE.Vector3(0, VEHICLES[car.model].height + 0.045, 0));
    v.x *= this.flip;
    v.project(this.camera);
    if (v.z > 1 || this.mode === 'driver') return null;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
  }

  /** How much was drawn in the last picture. */
  get work() {
    const { triangles, calls } = this.renderer.info.render;
    return { triangles, calls };
  }

  get graphicsName() {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }
}
