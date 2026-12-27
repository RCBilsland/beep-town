// Paints what the road tiles do not have: arrows along one way roads, and the line to wait at
// where a single track road gives way. One mesh holds them all.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARROWS, ROAD_Y } from './sim/road.js';

const ABOVE = 0.004;
const DASHES = 4;

function arrow() {
  const shape = new THREE.Shape([[-0.012, -0.16], [0.012, -0.16], [0.012, 0.03], [0.045, 0.03], [0, 0.16], [-0.045, 0.03], [-0.012, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);   // pointing along +z
}

/** The markings of a map as one mesh, or null if it has none. */
export function makeMarkings({ cells, edges, heightAt }) {
  const shapes = [];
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
