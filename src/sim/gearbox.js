// Gears and engine revs. A vehicle in automatic picks its own gear and drives just as its
// profile says. In manual, the gear decides how hard it can pull and how fast it can go.
// The figures are chosen to feel right and to differ. They are not real specifications.

import { VEHICLES } from './vehicles.js';

const box = (idle, red, gears) => ({ idle, red, gears });

//   idle, red   slowest and fastest turning speeds of the engine, revs a minute
export const GEARBOXES = {
  'sedan-cockpit': box(850, 5200, 5),
  'sedan-sports': box(850, 6300, 6),
  'hatchback-sports': box(950, 6800, 5),
  taxi: box(800, 4000, 5),
  police: box(800, 5800, 6),
  suv: box(700, 4600, 5),
  'suv-luxury': box(650, 5400, 6),
  truck: box(750, 3800, 5),
  'truck-flat': box(800, 3600, 5),
  van: box(850, 4100, 5),
  ambulance: box(800, 4200, 5),
  firetruck: box(600, 2300, 6),
  delivery: box(650, 2500, 6),
  'delivery-flat': box(620, 2400, 6),
  'garbage-truck': box(550, 2100, 6),
  tractor: box(700, 2300, 4),
  'tractor-police': box(750, 2600, 4),
  'tractor-shovel': box(650, 2100, 3),
  race: box(2200, 11000, 6),
  'race-future': box(0, 12000, 1),
};

export const MOST_GEARS = 6;
export const CHANGE = 0.1;               // seconds to change gear, without any pull. Cars here gain speed quickly, so this is short
export const DANGER = 0.88;              // where the red part of the rev counter starts
const SPREAD = 0.9;                      // the part of the revs used at the top speed in the top gear

/** Engine speed in a gear, out of its fastest, before any limits. `share` is the speed out of the vehicle's top speed. */
const turning = (b, gear, share) => ((share * b.gears) / (gear + 1)) * SPREAD;

/** Engine speed in revs a minute. Gears are counted from 0 here. */
export const revsAt = (b, gear, share) => Math.max(b.idle, Math.min(1, turning(b, gear, share)) * b.red);

/** The fastest a gear can go, out of the vehicle's top speed. */
export const limitOf = (b, gear) => Math.min(1, (gear + 1) / b.gears / SPREAD);

/** What automatic does: change when the engine is turning too fast or too slowly. */
export function nextGear(b, gear, share) {
  const strain = (g) => (share * b.gears) / (g + 1);
  let g = Math.min(gear, b.gears - 1);
  while (g < b.gears - 1 && strain(g) > 0.72) g++;
  while (g > 0 && strain(g - 1) < 0.55) g--;
  return g;
}

/**
 * How hard a gear pulls, where 1 is what automatic manages. A low gear pulls harder, but
 * runs out of revs. A high gear at a low speed hardly pulls at all.
 */
export function pull(b, gear, share) {
  if (b.gears === 1) return 1;
  const t = turning(b, gear, share);
  const strength = 1.7 - (0.7 * gear) / (b.gears - 1);
  const labouring = gear === 0 ? 1 : Math.max(0.15, Math.min(1, t / 0.4));
  const spent = gear === b.gears - 1 ? 1 : Math.max(0, Math.min(1, (1 - t) / 0.08));
  return strength * labouring * spent;
}

/** Whether a program changes gear anywhere, other than to automatic. */
export const choosesGears = (part) => part !== null && typeof part === 'object'
  && ((part.op === 'shift' && part.to !== 'auto') || Object.values(part).some(choosesGears));

/** Does what the program asked: 'auto', a gear from 1, or 'up' or 'down' by one. Ignored during a change. */
export function shiftGear(car, wanted) {
  if (wanted === null || car.changing > 0) return;
  if (wanted === 'auto') { car.manual = false; return; }
  car.manual = true;
  const { gears } = GEARBOXES[car.model];
  const next = wanted === 'up' ? car.gear + 1 : wanted === 'down' ? car.gear - 1 : wanted - 1;
  const gear = Math.max(0, Math.min(gears - 1, next));
  if (gear === car.gear) return;
  car.gear = gear;
  car.changing = CHANGE;
}

export const topSpeed = (model) => VEHICLES[model].top;
