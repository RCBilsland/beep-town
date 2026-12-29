// The places where the traffic can start, and whether a program solves a challenge from each of them. A program that only
// repeats what worked once, without looking, usually fails from another start. No page code here, so the tests can use it.

import { Sim } from './sim/sim.js';
import { challengesOn, progress } from './challenges.js';

/**
 * How far along its lane each vehicle in the traffic starts, from its usual place. The first is the usual start, which
 * every Restart returns to unless the child chooses another. The programs in the projects are driven from all of them by the
 * tests, so check those before changing one.
 */
export const STARTS = [0, 0.9, 1.8, 3.6];

/** The start after this one, going round. */
export const startAfter = (shift) => STARTS[(STARTS.indexOf(shift) + 1) % STARTS.length];

const LOOK_EVERY = 6;                   // ticks between looks at the goals
/** Seconds to allow from another start: more than it took this time, because there may be more waiting. */
const patience = (seconds) => Math.max(seconds * 2, seconds + 60);

/** Drives a program from one start until the challenge is done, a mistake is made or it is taking too long. */
function attempt({ map, side, id, program, model, seconds }, shift) {
  const sim = new Sim({ map, side, trafficShift: shift });
  const challenge = challengesOn(sim.map, side).find((c) => c.id === id);
  const car = sim.addCar({ name: 'My car', program, model });
  sim.setEmergencies(Boolean(challenge.emergencies), { answer: Boolean(challenge.vehicle) });
  let now;
  do {
    for (let i = 0; i < LOOK_EVERY; i++) sim.tick();
    now = progress(challenge, car, sim.map);
  } while (now.clean && !now.done && !car.error && sim.time < patience(seconds));
  // the target times are only for the usual start
  const slow = shift === STARTS[0] && Boolean(challenge.seconds) && sim.time > challenge.seconds;
  return { solved: now.done && now.clean && !slow, shift, done: now.done, slow, seconds: sim.time, faults: now.faults, fastest: car.trip.fastest };
}

/**
 * Tries a program that has just solved a challenge from every other start. `seconds` is how long it took, and `shift` where
 * the traffic started. Returns the first start that goes wrong and what happened there, or null if they all go well.
 */
export function firstProblem({ shift, ...drive }) {
  for (const other of STARTS) {
    if (other === shift) continue;
    const result = attempt(drive, other);
    if (!result.solved) return result;
  }
  return null;
}
