// Boats: moored ones, and those that sail round and round. Like trains, where they are depends only on the time.
//
// A map gives `boats`, a list of:
//   model, at: [x, z, degrees]      moored
//   model, route: [[x, z]...]       the corners of a loop to sail. `turn` is how widely it goes round them,
//                                   `pace` its speed in squares a second, and `part` how far round it starts, from 0 to 1
// The tests check that every boat keeps to the water, and that big ships keep to the open sea.

import { scaleOf } from './nature.js';
import { middleOf, Path } from './road.js';

const PACE = 0.22;
/** Ships that belong on the open sea, away from any land. */
export const isShip = (model) => model.startsWith('boats/ship-');

export function planBoats(boats = []) {
  return boats.map(({ model: name, at, route, turn = 0.5, pace = PACE, part = 0 }) => {
    const model = name.includes('/') ? name : `boats/${name}`;
    return { model, scale: scaleOf(model), ...(at ? { at } : { path: new Path(middleOf(route, true, turn)), pace, part }) };
  });
}

/** Where a boat is at a time: { x, z, heading }. */
export function boatAt({ at, path, pace, part }, time) {
  if (at) return { x: at[0], z: at[1], heading: (at[2] * Math.PI) / 180 };
  const s = path.length * part + time * pace;
  const [a, b] = [path.at(s - 0.2), path.at(s + 0.2)];
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
