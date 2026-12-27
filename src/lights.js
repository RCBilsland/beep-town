// Draws the traffic lights: every post and box as one shape, and every lamp as another
// whose colours change in place.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightAt } from './sim/lights.js';
import { GRASS_Y, ROAD_Y } from './sim/road.js';

const HEIGHT = 0.34;                      // to the middle of the box
const SPACE = 0.056;                      // between lamps
const LAMPS = [                           // from the top: which states light it, and its colours lit and unlit
  [['red', 'redAmber'], 0xff2a1f, 0x3d1512],
  [['amber', 'redAmber'], 0xffb000, 0x3d2f10],
  [['green'], 0x19e36b, 0x10351f],
];

function paint(geometry, colour) {
  const c = new THREE.Color(colour);
  const { count } = geometry.attributes.position;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geometry;
}

/** The lights on a map: { meshes, show }. Call show(time) to set the lamps. There may be none. */
export function makeLights({ lights, heightAt }) {
  if (!lights.length) return { meshes: [], show() {} };
  const fixed = [];
  const lamps = [];
  const groups = [];                      // which corners each light has in the lamps' shape
  let corners = 0;
  for (const { light, dir: [dx, dz], posts, line } of lights) {
    const turn = Math.atan2(-dx, -dz);    // facing the drivers coming towards it
    const from = corners;
    for (const [x, z] of posts) {
      const y = GRASS_Y + heightAt(x, z);
      const place = (g) => g.rotateY(turn).translate(x, y, z);
      fixed.push(
        place(paint(new THREE.BoxGeometry(0.016, HEIGHT, 0.016).translate(0, HEIGHT / 2 - 0.02, -0.012), 0x4a4f57)),
        place(paint(new THREE.BoxGeometry(0.09, 0.2, 0.008).translate(0, HEIGHT, -0.006), 0xf4f4f0)),
        place(paint(new THREE.BoxGeometry(0.076, 0.186, 0.03).translate(0, HEIGHT, 0.008), 0x17191c)),
      );
      LAMPS.forEach((_, i) => {
        const lamp = new THREE.CircleGeometry(0.023, 16).translate(0, HEIGHT + (1 - i) * SPACE, 0.0245);
        lamps.push(place(lamp));
        corners += lamp.attributes.position.count;
      });
    }
    groups.push({ light, from, each: 18, posts: posts.length, state: null });
    // a line across the lane to stop at
    const [x, z] = line;
    fixed.push(paint(new THREE.PlaneGeometry(0.21, 0.03).rotateX(-Math.PI / 2), 0xffffff).rotateY(turn).translate(x, ROAD_Y + 0.004 + heightAt(x, z), z));
  }
  const body = new THREE.Mesh(mergeGeometries(fixed), new THREE.MeshLambertMaterial({ vertexColors: true }));
  body.castShadow = true;
  const shape = mergeGeometries(lamps);
  const colours = new THREE.Float32BufferAttribute(new Float32Array(corners * 3), 3);
  shape.setAttribute('color', colours);
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true }));
  const colour = new THREE.Color();
  const show = (time) => {
    for (const group of groups) {
      const { state } = lightAt(group.light, time);
      if (state === group.state) continue;
      group.state = state;
      for (let k = 0; k < group.posts * LAMPS.length; k++) {
        const [states, lit, unlit] = LAMPS[k % LAMPS.length];
        colour.set(states.includes(state) ? lit : unlit);
        for (let i = 0; i < group.each; i++) colours.setXYZ(group.from + k * group.each + i, colour.r, colour.g, colour.b);
      }
      colours.needsUpdate = true;
    }
  };
  return { meshes: [body, mesh], show };
}
