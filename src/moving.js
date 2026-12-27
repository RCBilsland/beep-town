// Draws what moves by the clock: trains, the lights and barriers of level crossings, and boats.
// Where everything is comes from src/sim/railways.js and src/sim/boats.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boatAt } from './sim/boats.js';
import { crossingAt, RAIL_Y, trainsAt } from './sim/railways.js';
import { GRASS_Y, SEA_Y } from './sim/road.js';
import { postAt } from './sim/signs.js';

const DRAUGHT = 0.03;                     // how deep a boat sits
const RIVER_Y = 0.15;                     // the water of a river is higher than the sea
const BLINK = 0.8;                        // seconds for both red lights to flash once
const ARM = 0.36;                         // the length of a barrier, across its own lane
const UP = 1.35;                          // how far it lifts, in radians
const HEIGHT = 0.12;                      // of its hinge
const LAMPS = 0.27;

/** Every model that the trains of a map need. */
export const trainsUsed = ({ railways: { lines } }) => [...new Set(lines.flatMap(({ trains }) => trains.flatMap(({ cars }) => cars.map((car) => `trains/train-${car}`))))];

function paint(geometry, colour) {
  const c = new THREE.Color(colour);
  const { count } = geometry.attributes.position;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geometry;
}

/** The posts, lamps and barriers of every level crossing: { meshes, show }. */
function makeCrossings({ edges, heightAt }) {
  const fixed = [];
  const meshes = [];
  const sets = [];
  const stripes = mergeGeometries(Array.from({ length: 6 }, (_, i) => paint(new THREE.BoxGeometry(ARM / 6, 0.02, 0.008).translate((i + 0.5) * (ARM / 6), 0, 0), i % 2 ? 0xffffff : 0xd8232a)));
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const { edge, line, crossing } of edges.flatMap((edge) => (edge.rails ?? []).map((rail) => ({ edge, ...rail })))) {
    const { at: [x, z], dir: [dx, dz] } = postAt(edge, line);
    const turn = Math.atan2(-dx, -dz);    // facing the drivers coming towards it, who have the post on their left
    const y = GRASS_Y + heightAt(x, z);
    const place = (g) => g.rotateY(turn).translate(x, y, z);
    fixed.push(
      place(paint(new THREE.BoxGeometry(0.02, LAMPS + 0.04, 0.02).translate(0, LAMPS / 2, -0.016), 0x4a4f57)),
      place(paint(new THREE.BoxGeometry(0.13, 0.1, 0.012).translate(0, LAMPS, 0), 0x17191c)),
      place(paint(new THREE.BoxGeometry(0.05, 0.08, 0.05).translate(0, HEIGHT - 0.03, -0.03), 0x8b9097)),
    );
    const lamp = (colour, a, b) => {
      const mesh = new THREE.Mesh(place(new THREE.CircleGeometry(0.021, 16).translate(a, LAMPS + b, 0.0075)), new THREE.MeshBasicMaterial());
      mesh.userData = { lit: new THREE.Color(colour), unlit: new THREE.Color(colour).multiplyScalar(0.16) };
      meshes.push(mesh);
      return mesh;
    };
    const arm = new THREE.Mesh(stripes.clone(), material);
    arm.position.set(x, y + HEIGHT, z);
    arm.rotation.order = 'YXZ';
    arm.rotation.y = turn;
    meshes.push(arm);
    sets.push({ crossing, arm, reds: [lamp(0xff2a1f, -0.036, 0.014), lamp(0xff2a1f, 0.036, 0.014)], amber: lamp(0xffb000, 0, -0.024) });
  }
  if (!sets.length) return { meshes, show() {} };
  const body = new THREE.Mesh(mergeGeometries(fixed), material.clone());
  body.castShadow = true;
  const light = ({ material: m, userData }, on) => m.color.copy(on ? userData.lit : userData.unlit);
  return { meshes: [body, ...meshes], show(time, steady) {
    for (const { crossing, arm, reds, amber } of sets) {
      const now = crossingAt(crossing, time);
      const stop = now.state !== 'open' && !now.amber;
      const first = ((time % BLINK) + BLINK) % BLINK < BLINK / 2;
      reds.forEach((lamp, i) => light(lamp, stop && (steady || first === (i === 0))));
      light(amber, now.amber);
      arm.rotation.z = UP * (1 - now.arm);
    }
  } };
}

/** Everything on a map that moves by the clock: { group, show(time, steady) }. `build(model)` makes the meshes of a model. */
export function makeMoving(map, build) {
  const group = new THREE.Group();
  const made = new Map();                 // the shapes of each model are shared by all its copies
  const node = (model, scale = 1) => {
    if (!made.has(model)) made.set(model, build(model));
    const one = new THREE.Group();
    one.add(...made.get(model).map((mesh) => {
      const copy = new THREE.Mesh(mesh.geometry, mesh.material);
      copy.castShadow = true;
      return copy;
    }));
    one.rotation.order = 'YXZ';
    one.scale.setScalar(scale);
    group.add(one);
    return one;
  };
  const crossings = makeCrossings(map);
  if (crossings.meshes.length) group.add(...crossings.meshes);
  const trains = new Map();
  map.railways.lines.forEach((line, n) => line.trains.forEach(({ cars }, i) => cars.forEach((car, k) => trains.set(`${n}.${i}.${k}`, node(`trains/train-${car}`)))));
  const boats = map.boats.map((boat, i) => ({ boat, i, one: node(boat.model, boat.scale), water: boat.at && map.at(Math.round(boat.at[0]), Math.round(boat.at[1])) === 'r' ? RIVER_Y : SEA_Y }));

  function show(time, steady) {
    crossings.show(time, steady);
    for (const one of trains.values()) one.visible = false;
    for (const { id, x, z, heading } of trainsAt(map.railways, time)) {
      const one = trains.get(id);
      one.visible = true;
      const [fx, fz] = [Math.sin(heading) * 0.12, Math.cos(heading) * 0.12];
      const [front, rear] = [map.heightAt(x + fx, z + fz), map.heightAt(x - fx, z - fz)];
      one.position.set(x, RAIL_Y + (front + rear) / 2, z);
      one.rotation.set(-Math.atan((front - rear) / 0.24), heading, 0);
    }
    for (const { boat, i, one, water } of boats) {
      const { x, z, heading } = boatAt(boat, time);
      const swell = steady ? 0 : Math.sin(time * 1.1 + i * 2.3);
      one.position.set(x, water - DRAUGHT + swell * 0.006, z);
      one.rotation.set(0, heading, steady ? 0 : Math.sin(time * 0.8 + i) * 0.02);
    }
  }
  show(0, true);
  return { group, show };
}
