// Vehicle footprints: rectangles with their corners cut off, that turn with the vehicle.

import { VEHICLES } from './vehicles.js';

const D = Math.SQRT1_2;

/** The corners of a vehicle's footprint, and the directions its sides face. */
function footprint({ model, x, z, heading }) {
  const { half: [w, l], offset, cut: [front, back] } = VEHICLES[model];
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const corners = [];
  for (const side of [-1, 1]) {
    for (const [across, along] of [[w - front, l], [w, l - front], [w, back - l], [w - back, -l]]) {
      const a = across * side;
      const b = along + offset;
      corners.push([x + fz * a + fx * b, z - fx * a + fz * b]);
    }
  }
  return { corners, axes: [[fx, fz], [fz, -fx], [(fx + fz) * D, (fz - fx) * D], [(fx - fz) * D, (fz + fx) * D]] };
}

/** How deeply two vehicles overlap; zero or less means they are apart. */
export function overlap(a, b) {
  // most pairs are far apart, so check that first
  const oa = VEHICLES[a.model];
  const ob = VEHICLES[b.model];
  const reach = Math.hypot(...oa.half) + Math.abs(oa.offset) + Math.hypot(...ob.half) + Math.abs(ob.offset);
  const away = Math.hypot(a.x - b.x, a.z - b.z);
  if (away > reach) return reach - away;
  const p = footprint(a);
  const q = footprint(b);
  let depth = Infinity;
  for (const [ax, az] of [...p.axes, ...q.axes]) {
    const [p0, p1, q0, q1] = [p, q].flatMap(({ corners }) => {
      const at = corners.map(([x, z]) => x * ax + z * az);
      return [Math.min(...at), Math.max(...at)];
    });
    depth = Math.min(depth, p1 - q0, q1 - p0);
  }
  return depth;
}

/** Distance along a ray to a vehicle, or Infinity if it misses. */
export function rayHit(x, z, dx, dz, vehicle) {
  const o = VEHICLES[vehicle.model];
  const f = [Math.sin(vehicle.heading), Math.cos(vehicle.heading)];
  const r = [f[1], -f[0]];
  const px = x - vehicle.x - f[0] * o.offset;
  const pz = z - vehicle.z - f[1] * o.offset;
  let near = 0;
  let far = Infinity;
  for (const [axis, half] of [[r, o.half[0]], [f, o.half[1]]]) {
    const p = px * axis[0] + pz * axis[1];
    const d = dx * axis[0] + dz * axis[1];
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > half) return Infinity;
      continue;
    }
    const t0 = (-half - p) / d;
    const t1 = (half - p) / d;
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near <= far ? near : Infinity;
}
