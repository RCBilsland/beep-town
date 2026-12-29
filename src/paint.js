// The colours a child can paint a vehicle. Every model takes its colours from one shared
// texture, with the paint in a cell of its own, so a vehicle is painted by pointing that
// part of the model at another cell. Windows, lamps and tyres have other cells and stay as
// they are. This has no browser code, so that it can be tested against the real models.

const COLUMNS = 16;
const ROWS = 4;
const EDGE = 0.02;         // corners of a triangle can sit right on the edge of a cell

/**
 *   cell    the column and row in the texture, whose shades go from light at the top to dark
 *   shades  the part of the cell to use, where all of it would look too much like another colour
 *   shown   the colour of its button
 */
export const PAINTS = {
  red: { name: 'Red', cell: [5, 3], shades: [0.55, 1], shown: '#dd413e' },
  orange: { name: 'Orange', cell: [11, 1], shown: '#ff9244' },
  yellow: { name: 'Yellow', cell: [9, 1], shown: '#ffcb5c' },
  green: { name: 'Green', cell: [7, 1], shown: '#4eb882' },
  teal: { name: 'Teal', cell: [9, 3], shades: [0.6, 1], shown: '#40897e' },
  blue: { name: 'Blue', cell: [15, 1], shown: '#6384d1' },
  purple: { name: 'Purple', cell: [3, 0], shown: '#8f63d8' },
  pink: { name: 'Pink', cell: [15, 3], shown: '#f094af' },
  white: { name: 'White', cell: [13, 2], shown: '#f4f4f8' },
  charcoal: { name: 'Charcoal', cell: [9, 2], shown: '#4a4d5c' },
};

const RED = { cell: [13, 1], shown: '#f36744' };   // the models' own red is nearer to orange than the paint
const own = ({ cell, shown }) => ({ cell, shown });

/**
 * The paint each vehicle comes with. Those left out keep their colours, so that everyone knows what they are.
 * `above` leaves out anything lower, such as number plates in the same white as the paint.
 */
export const OWN_PAINT = {
  'sedan-cockpit': RED,
  'sedan-sports': RED,
  'hatchback-sports': own(PAINTS.green),
  suv: own(PAINTS.green),
  'suv-luxury': own(PAINTS.yellow),
  truck: own(PAINTS.green),
  'truck-flat': { ...own(PAINTS.white), above: 0.03 },
  van: own(PAINTS.blue),
  delivery: own(PAINTS.green),
  'delivery-flat': RED,
  'garbage-truck': own(PAINTS.green),
  tractor: own(PAINTS.yellow),
  'tractor-shovel': own(PAINTS.green),
  race: RED,
  'race-future': own(PAINTS.blue),
};

export const canPaint = (model) => Object.hasOwn(OWN_PAINT, model);

/** The colours to offer for a vehicle: all but the one it comes with. */
export const paintsFor = (model) => (canPaint(model)
  ? Object.keys(PAINTS).filter((id) => String(PAINTS[id].cell) !== String(OWN_PAINT[model].cell)) : []);

/** Whether a vehicle can have this paint. Its own colours are null. */
export const isPaint = (model, paint) => paint === null || paintsFor(model).includes(paint);

/**
 * Paints a shape in place, given its `position` and `uv` as Three.js attributes. Each three corners are a
 * triangle, sharing none with the others, as a corner can be painted on one side and not on the other.
 * A few triangles run from the paint into the colour beside it, and those are painted all over.
 */
export function applyPaint({ position, uv }, model, paint) {
  if (!canPaint(model) || !Object.hasOwn(PAINTS, paint ?? '')) return;
  const { cell: [column, row], above = -Infinity } = OWN_PAINT[model];
  const { cell: [toColumn, toRow], shades: [light, dark] = [0, 1] } = PAINTS[paint];
  const inside = (part) => part > -EDGE && part < 1 + EDGE;
  const within = (part) => Math.min(0.95, Math.max(0.05, part));   // clear of the colours next to it
  const across = (i) => uv.getX(i) * COLUMNS - column;
  const down = (i) => uv.getY(i) * ROWS - row;
  for (let i = 0; i < uv.count; i += 3) {
    const corners = [i, i + 1, i + 2];
    if (!corners.some((c) => inside(across(c)) && inside(down(c)) && position.getY(c) >= above)) continue;
    for (const c of corners) {
      uv.setXY(c, (toColumn + within(across(c))) / COLUMNS, (toRow + within(light + within(down(c)) * (dark - light))) / ROWS);
    }
  }
}

/** Reads the colours that were kept on this device, leaving out anything that is not one. */
export function readPaints(text) {
  let kept;
  try { kept = JSON.parse(text); } catch { /* it was not ours */ }
  if (!kept || typeof kept !== 'object') return {};
  return Object.fromEntries(Object.entries(kept).filter(([model, paint]) => paint !== null && isPaint(model, paint)));
}
