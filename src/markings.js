// Paints what the road tiles do not have: arrows along one way roads, and the line to wait at
// where a single track road gives way, and the line and starting boxes of a race track. One mesh holds them all.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARROWS, ROAD_Y } from './sim/road.js';

const ABOVE = 0.004;
const DASHES = 4;
const CHECK = 0.04;                      // each square of a chequered line

function arrow() {
  const shape = new THREE.Shape([[-0.012, -0.16], [0.012, -0.16], [0.012, 0.03], [0.045, 0.03], [0, 0.16], [-0.045, 0.03], [-0.012, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);   // pointing along +z
}

/** The markings of a map as one mesh, or null if it has none. */
export function makeMarkings({ cells, edges, heightAt, circuit }) {
  const shapes = [];
  if (circuit) {                         // both are on roads that go along x
    const flat = (wide, long, x, z) => shapes.push(new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).translate(x, ROAD_Y + ABOVE + heightAt(x, z), z));
    const { line: [lx, lz], boxes } = circuit;
    const across = (z, n) => { for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) flat(CHECK, CHECK, lx + (k - 1) * CHECK, z + (i - (n - 1) / 2) * CHECK); };
    across(lz, 12);
    across(boxes[0][1], 6);
    for (const [x, z] of boxes) {
      flat(0.014, 0.21, x + 0.22, z);
      for (const side of [-1, 1]) flat(0.1, 0.014, x + 0.17, z + side * 0.1);
    }
  }
  for (const { x, z, mark } of cells.values()) {
    if (mark in ARROWS) shapes.push(arrow().rotateY([Math.PI / 2, 0, -Math.PI / 2, Math.PI][ARROWS[mark]]).translate(x, ROAD_Y + ABOVE + heightAt(x, z), z));
  }
  for (const edge of edges) {
    const track = edge.kind === 'road' && edge.junction?.straight;
    if (!track?.against || !track.yields.length) continue;
    const [x, z] = track.path.at(edge.line - edge.length + 0.02);
    const { dir: [dx, dz] } = edge.path.nearest(...edge.path.at(edge.length));
    for (const row of [0, 0.03]) {
      for (let i = 0; i < DASHES; i++) {
        shapes.push(new THREE.PlaneGeometry(0.036, 0.016).rotateX(-Math.PI / 2).translate((i - (DASHES - 1) / 2) * 0.054, 0, row)
          .rotateY(Math.atan2(dx, dz)).translate(x, ROAD_Y + ABOVE + heightAt(x, z), z));
      }
    }
  }
  if (!shapes.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}
