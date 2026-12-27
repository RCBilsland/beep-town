// The two sides of the road. Maps, lanes and movement are always worked out for driving on
// the left. Driving on the right is exactly the mirror image of that: the view draws the
// world mirrored, and here left and right are swapped in what a program senses and asks for.
// So both sides follow the same rules, and a mirrored program does just as well.

/** Where a car can choose to drive, measured to the left of the lane centre in the unmirrored world. */
// Keeping to the inside is only for passing vehicles that have pulled over: it crosses the centre line slightly.
export const KEEP = { left: 0.1, middle: 0, right: -0.12 };

/** The side of the road that cars drive on. */
export const ROAD_SIDES = ['left', 'right'];
export const isRoadSide = (side) => ROAD_SIDES.includes(side);

/** Left for right and right for left. Anything else, such as straight on, stays as it is. */
export const opposite = (way) => (way === 'left' ? 'right' : way === 'right' ? 'left' : way);

const SWAP = { left: 'right', right: 'left', Left: 'Right', Right: 'Left' };
/** The same words for the other side of the road. */
export const mirrorText = (text) => text.replace(/\b(left|right)\b/gi, (word) => SWAP[word] ?? word);

/** A saved Blockly program for the other side of the road. */
export function mirrorProgram(state) {
  if (Array.isArray(state)) return state.map(mirrorProgram);
  if (state === null || typeof state !== 'object') return typeof state === 'string' ? mirrorText(state) : state;
  return Object.fromEntries(Object.entries(state).map(([key, v]) => [key, key === 'type' || key === 'id' ? v : mirrorProgram(v)]));
}
