// Traffic lights: when each one changes, and where they stand. What a light shows depends only
// on the time, so everyone in a shared world sees the same without being told.
//   road.light = { phase, offset }   also on every turn from that road
// The two roads that cross take turns. The order is the UK one: red, red and amber, green, amber.
// https://www.gov.uk/guidance/the-highway-code/light-signals-controlling-traffic

import { LANE } from './road.js';
import { p } from './words.js';

export const LIGHTS = { red: p('red'), redAmber: p('red and amber'), amber: p('amber'), green: p('green') };

const GREEN = 7;                        // seconds. Short, so that nobody has to wait for long
const AMBER = 1.5;
const BOTH_RED = 2;                     // time for the junction to empty
const RED_AMBER = 1;                    // the last part of a red
const TURN = GREEN + AMBER + BOTH_RED;
export const CYCLE = TURN * 2;

/** What a light shows: { state, seconds }. The seconds are until it stops being green, or until it is green again. */
export function lightAt({ phase, offset }, time) {
  const t = (((time + offset - phase * TURN) % CYCLE) + CYCLE) % CYCLE;
  if (t < GREEN) return { state: 'green', seconds: GREEN - t };
  const seconds = CYCLE - t;
  return { state: t < GREEN + AMBER ? 'amber' : seconds > RED_AMBER ? 'red' : 'redAmber', seconds };
}
/** Whether a light means that nobody may set off past it. */
export const isRed = (state) => state === 'red' || state === 'redAmber';

const ASIDE = 0.24;                     // from the lane centre to the post
const ACROSS = 1.1;                     // from the end of the road to the second light, over the junction
const FACING = 0.88;                    // and where there is no road straight on

/** Two lights for each road with them, one at the line and one over the junction, and a line to stop at. */
export function placeLights({ onRoad, pushOut }, { edges }) {
  const clear = ([x, z]) => !onRoad(x, z) && Math.hypot(...pushOut(x, z, 0.04)) < 1e-6;
  return { lights: edges.filter((e) => e.kind === 'road' && e.light).map((edge) => {
    const [x, z] = edge.path.at(edge.length);
    const { dir } = edge.path.nearest(x, z);
    const from = (ahead, left) => [x + dir[0] * ahead + dir[1] * left, z + dir[1] * ahead - dir[0] * left];
    const places = [from(-0.02, ASIDE), edge.shape.straight ? from(ACROSS, edge.oneWay ? ASIDE + LANE : ASIDE) : from(FACING, 0)];
    return { light: edge.light, dir, posts: places.filter(clear), line: from(edge.line - edge.length + 0.02, 0) };
  }) };
}
