// Map codes. A code is everything needed to make a map again: the choices, and a number (the seed)
// that settles the rest. Nothing is stored anywhere, so whoever has the code has the map.
//
//   10 letters and numbers, written ABCDE-FGHJK:
//     version   of the generator. See generate.js before changing anything that it uses
//     choices   the position of each in its list below. The lists can grow, but never change order
//     seed      a number under SEEDS
//   and a last letter that depends on the others, which finds any one wrong letter, or two that are swapped.
//
// The letters I, L, O and U are never used. I and L are read as 1, and O as 0.

import { p } from './words.js';

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LONG = 9;                         // without the last letter
export const SEEDS = 2 ** 22;

/** What someone can choose, each with its choices. */
export const CHOICES = {
  land: { name: p('Land'), of: { countryside: p('Countryside|land'), town: p('Town|land'), city: p('City|land'), forest: p('Forest|land'), desert: p('Desert|land'), industrial: p('Industrial|land') } },
  size: { name: p('Size'), of: { small: p('Small|size'), medium: p('Medium|size'), large: p('Large|size'), xlarge: p('Extra large|size') } },
  roads: { name: p('Roads'), of: { few: p('Few|roads'), some: p('Some|roads'), many: p('Many|roads') } },
  traffic: { name: p('Traffic'), of: { quiet: p('Quiet|traffic'), normal: p('Normal|traffic'), busy: p('Busy|traffic') } },
  railway: { name: p('Railway|making'), of: { none: p('None|railway'), loop: p('Loop|railway'), line: p('Main line|railway'), both: p('Both|railway') } },
  water: { name: p('Water'), of: { none: p('None|water'), river: p('River|water'), lake: p('Lake|water'), sea: p('Sea|water') } },
  hills: { name: p('Hills|making'), of: { none: p('None|hills'), gentle: p('Gentle|hills'), steep: p('Steep|hills') } },
  rings: { name: p('Roundabouts'), of: { none: p('None|rings'), some: p('Some|rings'), large: p('Large|rings') } },
  oneway: { name: p('One way roads'), of: { none: p('None|oneway'), some: p('Some|oneway') } },
  single: { name: p('Single track roads'), of: { none: p('None|single'), some: p('Some|single') } },
};
// what each part of a code can count up to. `later` was kept for one more choice: from version 2, it makes roundabouts large
const PARTS = { version: 16, land: 8, size: 4, roads: 4, traffic: 4, railway: 4, water: 4, hills: 4, rings: 2, oneway: 2, single: 2, later: 2, seed: SEEDS };

/** Multiplies two numbers under 32 as polynomials, so that each kind of mistake changes the last letter. */
function times(a, b) {
  let r = 0;
  for (; b; b >>= 1) {
    if (b & 1) r ^= a;
    a = a & 16 ? (a << 1) ^ 37 : a << 1;
  }
  return r;
}
function lastOf(digits) {
  let sum = 0;
  for (const d of digits) sum = times(sum ^ d, 2);
  return sum ^ 21;                      // so that ten zeros are not a code
}

/** The code for { version, land, size, roads, traffic, railway, water, hills, rings, oneway, single, seed }, without its dash. Anything after `traffic` is 'none' unless it is given. */
export function writeCode(what) {
  let number = 0;
  if (what.rings === 'large' && what.version >= 2) what = { ...what, rings: 'some', later: 1 };
  for (const [part, most] of Object.entries(PARTS)) {
    const value = CHOICES[part] ? Object.keys(CHOICES[part].of).indexOf(what[part] ?? 'none') : what[part] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value >= most) throw new Error(`There is no ${part} ${what[part]}`);
    number = number * most + value;
  }
  const digits = [];
  for (let i = 0; i < LONG; i++) {
    digits.unshift(number % 32);
    number = Math.floor(number / 32);
  }
  return [...digits, lastOf(digits)].map((d) => LETTERS[d]).join('');
}

/** A code as it is kept, from however someone typed it. */
export const tidyCode = (text) => String(text).toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
/** A code as people read it. */
export const showCode = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;

/** What a tidy code says, or null if it is not one. */
export function readCode(code) {
  if (typeof code !== 'string' || code.length !== LONG + 1) return null;
  const digits = [...code].map((c) => LETTERS.indexOf(c));
  if (digits.includes(-1) || lastOf(digits.slice(0, LONG)) !== digits[LONG]) return null;
  let number = digits.slice(0, LONG).reduce((n, d) => n * 32 + d, 0);
  const what = {};
  for (const [part, most] of Object.entries(PARTS).reverse()) {
    what[part] = number % most;
    number = Math.floor(number / most);
  }
  for (const [part, { of }] of Object.entries(CHOICES)) what[part] = Object.keys(of)[what[part]];
  if (what.version >= 2 && what.later && what.rings === 'some') Object.assign(what, { rings: 'large', later: 0 });
  return what;
}
