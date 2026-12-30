// Paints the road signs. One picture holds every sign, so that all the signs on a map are
// drawn together. It is painted again in place when the units or the side of the road change.
// The designs follow the shapes and colours of UK signs: https://www.gov.uk/guidance/the-highway-code/traffic-signs

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { limitIn } from './sim/units.js';
import { postAt } from './sim/signs.js';
import { GRASS_Y } from './sim/road.js';

const CELL = 256;
const [ACROSS, DOWN] = [6, 5];
const SIZE = 0.17;                        // how wide a sign is
const HEIGHT = 0.27;                      // from the ground to its middle
const RED = '#c8202c';
const BLUE = '#1c5fae';
const BLACK = '#161616';
const GREY = '#8b9097';
const NAMES = ['20', '30', '40', '60', 'giveWay', 'left bend', 'right bend', 'crossroads', 'tee', 'side left', 'side right', 'roundabout',
  'lights', 'crossing', 'school', 'hill up', 'hill down', 'tunnel', 'bridge', 'railway', 'narrow', 'one way', 'no entry', 'back triangle', 'back giveWay', 'back circle', '120'];
/** These turn round with the world when driving on the right. The others have to stay as they are. */
const TURNS = new Set(['left bend', 'right bend', 'side left', 'side right', 'roundabout']);

const TRIANGLE = [[128, 22], [240, 222], [16, 222]];
const GIVE_WAY = TRIANGLE.map(([x, y]) => [x, CELL - y]);

function shape(g, points, fill, edge, width) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.lineJoin = 'round';
  g.fillStyle = fill;
  g.strokeStyle = edge;
  g.lineWidth = width;
  g.fill();
  g.stroke();
}
function disc(g, x, y, r, colour) {
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function line(g, width, ...points) {
  g.strokeStyle = BLACK;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
const solid = (g, ...points) => shape(g, points, BLACK, BLACK, 1);

/** Someone walking: a head, a body, two arms and two legs. */
function walker(g, x, y, size) {
  const at = (a, b) => [x + a * size, y + b * size];
  g.lineCap = 'round';
  disc(g, ...at(0, -42), 9 * size, BLACK);
  line(g, 13 * size, at(0, -26), at(-2, 2));
  line(g, 8 * size, at(-2, 0), at(14, 18), at(16, 38));
  line(g, 8 * size, at(-2, 0), at(-9, 20), at(-22, 36));
  line(g, 6 * size, at(0, -24), at(17, -8));
  line(g, 6 * size, at(0, -24), at(-16, -6));
  g.lineCap = 'butt';
}

const INSIDE = {
  'right bend': (g) => { line(g, 19, [106, 204], [106, 152], [138, 130]); solid(g, [128, 104], [168, 112], [148, 148]); },
  crossroads: (g) => { line(g, 24, [128, 88], [128, 206]); line(g, 13, [82, 152], [174, 152]); },
  tee: (g) => { line(g, 22, [128, 206], [128, 134]); line(g, 22, [86, 134], [170, 134]); },
  'side right': (g) => { line(g, 24, [116, 88], [116, 206]); line(g, 13, [116, 152], [174, 152]); },
  roundabout: (g) => {
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(128, 154);
      g.rotate((i * Math.PI * 2) / 3);
      g.strokeStyle = BLACK;
      g.lineWidth = 12;
      g.beginPath();
      g.arc(0, 0, 34, -1.5, -0.15);      // clockwise, as traffic goes when driving on the left
      g.stroke();
      solid(g, [20, -7], [50, -9], [35, 18]);
      g.restore();
    }
  },
  lights: (g) => {
    g.fillStyle = BLACK;
    g.beginPath();
    g.roundRect(104, 92, 48, 116, 10);
    g.fill();
    ['#e0211b', '#ffb000', '#13b355'].forEach((colour, i) => disc(g, 128, 113 + i * 36, 14, colour));
  },
  crossing: (g) => {
    for (let i = 0; i < 5; i++) { g.fillStyle = BLACK; g.fillRect(64 + i * 28, 192, 16, 16); }
    walker(g, 128, 143, 0.98);
  },
  school: (g) => { walker(g, 108, 164, 0.98); walker(g, 152, 174, 0.76); },
  'hill up': (g) => solid(g, [66, 204], [178, 204], [178, 142]),
  'hill down': (g) => solid(g, [78, 142], [78, 204], [190, 204]),
  bridge: (g) => {                       // a hump in the road
    g.fillStyle = BLACK;
    g.beginPath();
    g.moveTo(62, 204);
    g.bezierCurveTo(108, 200, 100, 142, 128, 142);
    g.bezierCurveTo(156, 142, 148, 200, 194, 204);
    g.fill();
  },
  railway: (g) => {                      // a gate
    line(g, 11, [70, 142], [186, 142]);
    line(g, 11, [70, 172], [186, 172]);
    line(g, 11, [70, 202], [186, 202]);
    for (const x of [75, 112, 144, 181]) line(g, 11, [x, 130], [x, 210]);
  },
  narrow: (g) => {                       // both sides close in
    line(g, 13, [88, 206], [88, 168], [114, 136], [114, 92]);
    line(g, 13, [168, 206], [168, 168], [142, 136], [142, 92]);
  },
  tunnel: (g) => {
    g.fillStyle = BLACK;
    g.beginPath();
    g.arc(128, 160, 44, Math.PI, 0);
    g.lineTo(172, 206);
    g.lineTo(84, 206);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(128, 168, 25, Math.PI, 0);
    g.lineTo(153, 206);
    g.lineTo(103, 206);
    g.fill();
    solid(g, [122, 172], [134, 172], [143, 206], [113, 206]);
  },
};

function paintOne(g, name, metric) {
  if (name === 'back triangle') shape(g, TRIANGLE, GREY, GREY, 26);
  else if (name === 'back giveWay') shape(g, GIVE_WAY, GREY, GREY, 26);
  else if (name === 'back circle') disc(g, 128, 128, 120, GREY);
  else if (name === 'giveWay') {
    shape(g, GIVE_WAY, RED, RED, 26);
    shape(g, [[128, 176], [70, 72], [186, 72]], '#ffffff', '#ffffff', 6);
  } else if (name === 'one way') {
    disc(g, 128, 128, 120, BLUE);
    shape(g, [[116, 208], [140, 208], [140, 116], [172, 116], [128, 46], [84, 116], [116, 116]], '#ffffff', '#ffffff', 4);
  } else if (name === 'no entry') {
    disc(g, 128, 128, 120, RED);
    g.fillStyle = '#ffffff';
    g.fillRect(46, 106, 164, 44);
  } else if (Number(name)) {
    disc(g, 128, 128, 120, RED);
    disc(g, 128, 128, 91, '#ffffff');
    g.fillStyle = BLACK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = String(limitIn(Number(name), metric));
    g.font = `800 ${text.length > 2 ? 82 : 112}px system-ui, sans-serif`;
    g.fillText(text, 128, 135);
  } else {
    shape(g, TRIANGLE, '#ffffff', RED, 26);
    const other = { 'left bend': 'right bend', 'side left': 'side right' }[name];
    if (other) { g.translate(CELL, 0); g.scale(-1, 1); }
    INSIDE[other ?? name](g);
  }
}

/** Every sign in one picture. paint(metric, flip) paints or repaints it; flip is -1 in a mirrored world. */
export function makeSignPicture() {
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL * ACROSS, height: CELL * DOWN });
  const g = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const paint = (metric, flip) => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    NAMES.forEach((name, i) => {
      g.save();
      g.translate((i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL);
      if (flip < 0 && !TURNS.has(name)) { g.translate(CELL, 0); g.scale(-1, 1); }
      paintOne(g, name, metric);
      g.restore();
    });
    map.needsUpdate = true;
  };
  return { map, paint };
}

/** Points a flat or solid shape at one sign in the picture, or at one spot of it for a plain colour. */
function use(geometry, name, plain = false) {
  const i = NAMES.indexOf(name);
  const { uv } = geometry.attributes;
  for (let k = 0; k < uv.count; k++) {
    const [u, v] = plain ? [0.5, 0.5] : [uv.getX(k), uv.getY(k)];
    uv.setXY(k, ((i % ACROSS) + u) / ACROSS, 1 - (Math.floor(i / ACROSS) + 1 - v) / DOWN);
  }
  return geometry;
}

/** All the signs on a map, as one shape. */
export function signShapes({ signs, noEntry, heightAt }) {
  const all = [...signs.map(({ edge, s, picture }) => ({ ...postAt(edge, s), picture })), ...noEntry];
  return mergeGeometries(all.flatMap(({ at: [x, z], dir: [dx, dz], picture }) => {
    const back = picture === 'giveWay' ? 'back giveWay' : Number(picture) || picture === 'one way' || picture === 'no entry' ? 'back circle' : 'back triangle';
    const face = () => new THREE.PlaneGeometry(SIZE, SIZE);
    const parts = [
      use(face(), picture).translate(0, HEIGHT, 0.008),
      use(face().rotateY(Math.PI), back).translate(0, HEIGHT, 0.006),
      use(new THREE.BoxGeometry(0.012, HEIGHT + 0.04, 0.01), 'back circle', true).translate(0, (HEIGHT - 0.04) / 2, 0),
    ];
    // turned to face the drivers coming towards it
    for (const part of parts) part.rotateY(Math.atan2(-dx, -dz)).translate(x, GRASS_Y + heightAt(x, z), z);
    return parts;
  }));
}
