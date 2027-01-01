// Miles or kilometres an hour. The simulation always works in miles an hour. A program with
// `metric` reads and gives its speeds in kilometres an hour, and they are changed on the way.

export const MILE = 1.609344;            // kilometres
export const UNITS = { mph: { name: 'mph', per: 1 }, kmh: { name: 'km/h', per: MILE } };
/** Speed limits are round numbers in either unit, as they are on real signs. */
const LIMITS = { 20: 30, 30: 50, 40: 60, 50: 80, 60: 100, 120: 200 };
export const limitIn = (mph, metric) => (metric ? LIMITS[mph] ?? Math.round(mph * MILE) : mph);
export const unitOf = (metric) => (metric ? UNITS.kmh : UNITS.mph);

/** A speed in mph, as people read it. */
export const speedText = (mph, metric) => `${Math.round(mph * unitOf(metric).per) || 0} ${unitOf(metric).name}`;

/** A speed someone typed, in the other unit: a whole number, unless that would be too far out. */
export function convertSpeed(v, metric) {
  const exact = metric ? v * MILE : v / MILE;
  const whole = Math.round(exact);
  return Math.abs(whole - exact) <= Math.abs(exact) * 0.03 ? whole : Math.round(exact * 10) / 10;
}

// ---- changing the numbers in a saved Blockly program ----

const SPEEDS = ['car_mph', 'car_top', 'car_closing', 'car_limit'];
const inside = (input) => input?.block ?? input?.shadow;
const inputs = (block) => Object.values(block?.inputs ?? {}).map(inside).filter(Boolean);
const isSpeed = (b) => SPEEDS.includes(b?.type) || (['car_near', 'car_that', 'car_other'].includes(b?.type) && b.fields?.WHAT === 'mph');
const isSum = (b) => b?.type === 'math_arithmetic' || b?.type === 'math_choose';
/** Whether a value is worked out from a speed. */
const hasSpeed = (b) => isSpeed(b) || (isSum(b) && inputs(b).some(hasSpeed));

/** Whether a value has nothing in it but speeds and numbers. */
const onlySpeeds = (b) => isSpeed(b) || b.type === 'math_number' || (isSum(b) && inputs(b).every(onlySpeeds));

/**
 * A saved program with its speeds in the other unit, and whether every one was understood:
 * { state, sure }. A number is a speed if it goes into "drive at", or is compared with or
 * added to a speed. What is kept in a variable is not known, so that is left for the child.
 */
export function convertProgram(saved, metric) {
  const state = structuredClone(saved);
  let sure = true;
  const scale = (b) => { b.fields.NUM = convertSpeed(Number(b.fields.NUM), metric); };

  /** Changes a number compared with a speed limit, which has its own round numbers. */
  const limit = (b) => {
    const now = Number(b.fields.NUM);
    const same = Object.entries(LIMITS).find(([mph, kmh]) => (metric ? Number(mph) : kmh) === now);
    if (same) b.fields.NUM = metric ? same[1] : Number(same[0]);
    else scale(b);
  };

  /** Changes a value that is meant to be a speed. */
  const speed = (input) => {
    const b = inside(input);
    if (!b) return;
    if (input.block && input.shadow?.type === 'math_number') scale(input.shadow);   // out of sight, but it comes back
    if (b.type === 'math_number') return void scale(b);
    if (isSpeed(b)) return;
    if (!isSum(b)) {
      sure = false;
      return;
    }
    const { A, B } = b.inputs ?? {};
    const op = b.fields?.OP;
    if (op !== 'MULTIPLY' && op !== 'DIVIDE') {
      speed(A);
      speed(B);
    } else if (hasSpeed(inside(A))) {    // the other number is how many times, not a speed
      if (hasSpeed(inside(B))) sure = false;
      speed(A);
    } else if (op === 'MULTIPLY' && (hasSpeed(inside(B)) || inside(A)?.type !== 'math_number')) {
      speed(B);
    } else {
      speed(A);
    }
  };

  const walk = (b) => {
    const { A, B } = b.inputs ?? {};
    if (b.type === 'car_speed') {
      speed(b.inputs?.MPH);
    } else if (b.type === 'logic_compare') {
      const sides = [inside(A), inside(B)];
      const number = sides.find((s) => s?.type === 'math_number');
      if (number && sides.some((s) => s?.type === 'car_limit')) {
        limit(number);
      } else if (sides.some(hasSpeed)) {
        // compared with something else, such as vehicle lengths, the sum is not a speed at all
        if (sides.every((s) => !s || onlySpeeds(s))) { speed(A); speed(B); } else sure = false;
      }
    } else {
      for (const input of Object.values(b.inputs ?? {})) {
        const value = inside(input);
        if (!isSum(value) || !hasSpeed(value)) continue;
        speed(input);                    // a sum with a speed in it, used for something else, such as a pedal
        sure = false;
      }
    }
    if (['RETURN', 'VALUE'].some((name) => b.type.startsWith('procedures_') && hasSpeed(inside(b.inputs?.[name])))) sure = false;   // it may be compared with a number anywhere
    for (const input of Object.values(b.inputs ?? {})) if (inside(input)) walkOn(inside(input));
    if (inside(b.next)) walk(inside(b.next));
  };
  // sums have been dealt with from outside, but may hold something else
  const walkOn = (b) => (isSum(b) ? inputs(b).forEach(walkOn) : walk(b));
  for (const b of state.blocks?.blocks ?? []) walk(b);
  return { state, sure };
}
