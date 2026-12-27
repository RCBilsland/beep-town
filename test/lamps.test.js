// The lamps found in the real vehicle models, and when each one lights.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findLamps, lampColour, COLOURS } from '../src/lamps.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ = { 5121: ['getUint8', 1], 5123: ['getUint16', 2], 5125: ['getUint32', 4], 5126: ['getFloat32', 4] };

function parts(model) {
  const file = readFileSync(new URL(`../public/models/vehicles/${model}.glb`, import.meta.url));
  const length = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + length));
  const data = new DataView(file.buffer, file.byteOffset + 28 + length);
  const values = (id) => {
    const a = gltf.accessors[id];
    const view = gltf.bufferViews[a.bufferView];
    const [read, bytes] = READ[a.componentType];
    const size = SIZES[a.type];
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count * size }, (_, i) =>
      data[read](start + Math.floor(i / size) * (view.byteStride ?? size * bytes) + (i % size) * bytes, true));
  };
  const found = [];
  const walk = (id, at) => {
    const node = gltf.nodes[id];
    const here = at.map((x, k) => x + (node.translation?.[k] ?? 0));
    for (const p of node.mesh === undefined || /wheel|steering/.test(node.name) ? [] : gltf.meshes[node.mesh].primitives) {
      if (p.attributes.TEXCOORD_0 === undefined) continue;
      found.push({ position: values(p.attributes.POSITION).map((x, i) => x + here[i % 3]), uv: values(p.attributes.TEXCOORD_0), index: values(p.indices) });
    }
    for (const child of node.children ?? []) walk(child, here);
  };
  for (const id of gltf.scenes[0].nodes) walk(id, [0, 0, 0]);
  return found;
}

const NO_LAMPS = ['tractor', 'tractor-police', 'tractor-shovel', 'race', 'race-future'];

test('the lamps in every model are found, as matching small pairs at the corners', () => {
  for (const model of Object.keys(VEHICLES)) {
    const lamps = findLamps(parts(model));
    for (const end of ['front', 'rear']) {
      const { left, right } = lamps[end];
      const expected = !NO_LAMPS.includes(model) && !(model === 'ambulance' && end === 'rear');
      assert.equal(left.length > 0, expected, `${model} ${end}`);
      assert.equal(left.length, right.length, `${model} ${end}: both sides match`);
      if (!expected) continue;
      const range = (list, axis) => { const all = list.filter((_, i) => i % 3 === axis); return [Math.min(...all), Math.max(...all)]; };
      const { half: [, l], offset } = VEHICLES[model];
      const [near, far] = range(left, 0);
      const [low, high] = range(left, 1);
      const [back, front] = range(left, 2);
      assert.ok(near > 0.03 && far - near < 0.04 && high - low < 0.03 && front - back < 0.03, `${model} ${end}: small`);
      assert.ok(end === 'front' ? front > offset + l - 0.05 : back < offset - l + 0.05, `${model} ${end}: at the end of the car`);
      assert.ok(Math.abs(range(right, 0)[0] + far) < 0.002, `${model} ${end}: mirrored`);
    }
  }
});

test('each lamp shows the right colour', () => {
  const lamp = (end, side, own = true) => ({ end, side, own });
  const now = (l, signal, slowing, blink) => lampColour(l, { signal, slowing, blink });
  assert.equal(now(lamp('rear', 'left'), null, false, true), COLOURS.rear);
  assert.equal(now(lamp('rear', 'left'), null, true, true), COLOURS.brake);
  assert.equal(now(lamp('front', 'left'), null, true, true), COLOURS.headlamp);
  // braking and indicating together: that side alternates, and the other stays red
  assert.equal(now(lamp('rear', 'left'), 'left', true, true), COLOURS.amber);
  assert.equal(now(lamp('rear', 'left'), 'left', true, false), COLOURS.brake);
  assert.equal(now(lamp('rear', 'right'), 'left', true, true), COLOURS.brake);
  assert.equal(now(lamp('front', 'left'), 'left', false, true), COLOURS.orange);
  assert.equal(now({ ...lamp('rear', 'left'), yellow: true }, 'left', false, true), COLOURS.orange);
  // an added lamp is hidden until it is lit
  assert.equal(now(lamp('rear', 'left', false), null, false, true), null);
  assert.equal(now(lamp('front', 'left', false), 'left', false, true), COLOURS.orange);
});
