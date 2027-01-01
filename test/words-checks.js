// Finds every phrase that people can see, in English.

import { readFileSync, readdirSync } from 'node:fs';
import './advanced-checks.js';           // uses the same Blockly as the browser
import { CHALLENGES, challengesFor } from '../src/challenges.js';
import { EXAMPLES } from '../src/programs.js';
import { mirrorProgram } from '../src/sim/sides.js';
import { MAP_LIST } from '../src/sim/maps.js';
import { isAddress } from '../src/sim/addresses.js';
import { PLACES } from '../src/sim/town.js';
import { PAINTS } from '../src/paint.js';
import { VEHICLES, ratings } from '../src/sim/vehicles.js';

const { BLOCKS, englishToolbox } = await import('../src/blocks.js');
const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const scripts = (folder) => readdirSync(new URL(folder, root)).filter((f) => f.endsWith('.js')).map((f) => read(folder + f));

/** The strings in the first argument of each t('…') and p('…'). */
export function called(code) {
  const found = [];
  for (const { index, 0: start } of code.matchAll(/(?<![\w.$])[tp]\(/g)) {
    let depth = 0;
    for (let i = index + start.length; i < code.length; i++) {
      const c = code[i];
      if (c === "'") {
        const from = i;
        do i++; while (code[i] !== "'");
        if (!/===\s*$/.test(code.slice(index, from))) found.push(code.slice(from + 1, i));
      } else if (c === '(') depth++;
      else if (c === ')' && --depth < 0) break;
      else if (c === ',' && !depth) break;
    }
  }
  return found;
}

function page() {
  const html = read('index.html');
  const texts = [...html.replace(/<!--.*?-->|<(style|script)\b.*?<\/\1>/gs, '').matchAll(/>([^<]+)</g)].map((m) => m[1].trim());
  const attributes = [...html.matchAll(/ (?:aria-label|title|placeholder)="([^"]+)"/g)].map((m) => m[1]);
  return [...texts, ...attributes];
}

function examples() {
  const found = Object.values(EXAMPLES).map((e) => e.name);
  for (const { state, metric } of Object.values(EXAMPLES)) {
    for (const one of [state, mirrorProgram(state), ...(metric ? [metric] : [])]) {
      JSON.stringify(one, (key, v) => {
        if (key === 'TEXT') found.push(v);
        if (key === 'fields' && v.NAME) found.push(v.NAME);
        if (key === 'variables') found.push(...v.map((variable) => variable.name));
        return v;
      });
    }
  }
  return found;
}

const blocks = BLOCKS.flatMap(({ type, message0, tooltip, args0 = [] }) => [
  message0, tooltip, ...args0.flatMap((a) => [...(a.options ?? []).map(([label]) => label), ...(a.text ? [a.text] : [])]),
].map((text) => `${text}|${type}`));

/** Anything with a word in it. Units and bare gaps are the same everywhere. N, for north, is the only letter by itself. */
const worded = (text) => text === 'N' || /\p{L}{2}/u.test(text.split('|')[0].replace(/%\{\w+\}|\{\w+\}/g, '')) && !['mph', 'km/h'].includes(text);

export const PHRASES = [...new Set([
  ...['src/', 'src/sim/', 'server/'].flatMap(scripts).flatMap(called),
  ...page(), ...blocks, ...examples(),
  ...['simple', 'advanced'].flatMap((level) => englishToolbox(level).contents.map((c) => c.name)),
  ...[...CHALLENGES, ...challengesFor('right')].flatMap((c) => [c.name, c.brief, c.hint, ...c.goals.map((g) => g.text).filter((text) => !isAddress(text))]),
  ...MAP_LIST.flatMap((m) => [m.name, m.about]),
  ...Object.values(PLACES).map((place) => place.name),
  ...Object.values(VEHICLES).map((v) => v.name), ...Object.keys(ratings('taxi')),
  ...Object.values(PAINTS).map((paint) => paint.name),
])].filter(worded);
