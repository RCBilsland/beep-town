// The lamps on each vehicle. Most of the models have headlamps and rear lamps of their
// own: every model shares one texture, and each kind of lamp has its own cell of it.
// This has no browser code, so that it can be tested against the real models.

const COLUMNS = 16;
const HEADLAMP = 3;
const REAR = 5;
const LOWEST_ROW = 0.75;   // the lamps' colours are in the bottom quarter of the texture
const TALLEST = 0.12;      // the same red is used for the lights on a police car's roof

export const COLOURS = {
  headlamp: 0xffd02b,
  rear: 0x7d1a1a,          // much darker than the model's own red, so that braking is easy to see
  brake: 0xff0a14,
  amber: 0xffc81e,
  orange: 0xff6200,        // stands out from yellow headlamps and yellow paint
};

/**
 * Finds the lamps in a vehicle's parts, each `{ position, uv, index }` in the vehicle's
 * own space. Returns the corners of the triangles in each lamp, empty where there is none.
 */
export function findLamps(parts) {
  const lamps = { front: { left: [], right: [] }, rear: { left: [], right: [] } };
  for (const { position, uv, index } of parts) {
    const count = index ? index.length : position.length / 3;
    for (let i = 0; i < count; i += 3) {
      const corners = [0, 1, 2].map((k) => (index ? index[i + k] : i + k));
      const middle = (from, size, part) => corners.reduce((sum, c) => sum + from[c * size + part], 0) / 3;
      const column = Math.floor(middle(uv, 2, 0) * COLUMNS);
      const ahead = middle(position, 3, 2) > 0;
      if (column !== (ahead ? HEADLAMP : REAR) || middle(uv, 2, 1) < LOWEST_ROW || middle(position, 3, 1) > TALLEST) continue;
      const lamp = lamps[ahead ? 'front' : 'rear'][middle(position, 3, 0) > 0 ? 'left' : 'right'];
      for (const c of corners) lamp.push(position[c * 3], position[c * 3 + 1], position[c * 3 + 2]);
    }
  }
  return lamps;
}

const YELLOW = ['taxi', 'suv-luxury'];

/** Whether a vehicle is yellow, where amber would be hard to see. `paint` is null for the colours it came with. */
export const isYellow = (model, paint = null) => (paint === null ? YELLOW.includes(model) : paint === 'yellow');

/** The colour of one lamp now, or null if it is not lit and is not part of the model. */
export function lampColour({ end, side, own, yellow = false }, { signal, slowing, blink }) {
  if (blink && signal === side) return end === 'front' || yellow ? COLOURS.orange : COLOURS.amber;
  if (end === 'rear' && slowing) return COLOURS.brake;
  if (!own) return null;
  return end === 'rear' ? COLOURS.rear : COLOURS.headlamp;
}
