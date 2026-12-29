// The body colours, tested against the real models.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWN_PAINT, PAINTS, applyPaint, canPaint, isPaint, paintsFor, readPaints } from '../src/paint.js';
import { isYellow } from '../src/lamps.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const READ = { 5121: ['getUint8', 1], 5123: ['getUint16', 2], 5125: ['getUint32', 4], 5126: ['getFloat32', 4] };

/** Every shape in a model as separate triangles, with attributes that work like those in Three.js. */
function shapes(model) {
  const file = readFileSync(new URL(`../public/models/vehicles/${model}.glb`, import.meta.url));
  const length = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + length));
  const data = new DataView(file.buffer, file.byteOffset + 28 + length);
  const attribute = (id, corners) => {
    const a = gltf.accessors[id];
    const view = gltf.bufferViews[a.bufferView];
    const [read, bytes] = READ[a.componentType];
    const size = SIZES[a.type];
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const value = (i, part) => data[read](start + i * (view.byteStride ?? size * bytes) + part * bytes, true);
    const array = (corners ?? Array.from({ length: a.count }, (_, i) => i)).flatMap((i) => Array.from({ length: size }, (_, part) => value(i, part)));
    return {
      array, count: array.length / size, getX: (i) => array[i * size], getY: (i) => array[i * size + 1],
      setXY(i, x, y) { array[i * size] = x; array[i * size + 1] = y; },
    };
  };
  return gltf.nodes.filter((n) => n.mesh !== undefined && !/wheel|steering/.test(n.name)).flatMap((n) => gltf.meshes[n.mesh].primitives)
    .filter((p) => p.attributes.TEXCOORD_0 !== undefined)
    .map((p) => {
      const corners = attribute(p.indices).array;
      return { position: attribute(p.attributes.POSITION, corners), uv: attribute(p.attributes.TEXCOORD_0, corners) };
    });
}

test('the taxi and the emergency vehicles keep their own colours', () => {
  const fixed = Object.keys(VEHICLES).filter((model) => !canPaint(model));
  assert.deepEqual(fixed.sort(), ['ambulance', 'firetruck', 'police', 'taxi', 'tractor-police']);
  for (const model of Object.keys(OWN_PAINT)) assert.ok(VEHICLES[model], model);
  for (const model of fixed) assert.deepEqual([paintsFor(model), isPaint(model, null), isPaint(model, 'red')], [[], true, false]);
});

test('every colour paints whole triangles of every vehicle, and nothing but its paint', () => {
  for (const model of Object.keys(OWN_PAINT)) {
    const plain = shapes(model);
    for (const paint of paintsFor(model)) {
      const { cell: [column, row] } = PAINTS[paint];
      let painted = 0;
      shapes(model).forEach((shape, n) => {
        applyPaint(shape, model, paint);
        const changed = (i) => shape.uv.getX(i) !== plain[n].uv.getX(i) || shape.uv.getY(i) !== plain[n].uv.getY(i);
        for (let i = 0; i < shape.uv.count; i += 3) {
          const corners = [i, i + 1, i + 2];
          const count = corners.filter(changed).length;
          assert.ok(count === 0 || count === 3, `${model} ${paint}: a triangle is half painted`);
          if (!count) continue;
          painted++;
          for (const c of corners) assert.deepEqual([Math.floor(shape.uv.getX(c) * 16), Math.floor(shape.uv.getY(c) * 4)], [column, row]);
        }
      });
      assert.ok(painted >= 60, `${model} ${paint}: ${painted}`);
    }
  }
});

test('number plates stay white on the flatbed pick-up', () => {
  const [plain, painted] = [shapes('truck-flat'), shapes('truck-flat')];
  painted.forEach((shape) => applyPaint(shape, 'truck-flat', 'red'));
  plain.forEach(({ position, uv }, n) => {
    for (let i = 0; i < uv.count; i++) if (position.getY(i) < 0.025) assert.equal(painted[n].uv.getX(i), uv.getX(i));
  });
});

test('a vehicle is not offered the colour it has already', () => {
  assert.ok(!paintsFor('van').includes('blue'));
  assert.equal(paintsFor('van').length, Object.keys(PAINTS).length - 1);
  assert.equal(paintsFor('sedan-cockpit').length, Object.keys(PAINTS).length);   // its own red is a different one
});

test('only real colours are read back', () => {
  assert.deepEqual(readPaints('{"van":"red","taxi":"red","suv":"plaid","truck":null,"__proto__":"red","tank":"red"}'), { van: 'red' });
  for (const text of [null, '', 'x', '5', 'null', '[]']) assert.deepEqual(readPaints(text), {});
});

test('indicators suit the paint', () => {
  assert.deepEqual([isYellow('taxi'), isYellow('suv-luxury'), isYellow('van')], [true, true, false]);
  assert.deepEqual([isYellow('suv-luxury', 'blue'), isYellow('van', 'yellow')], [false, true]);
});
