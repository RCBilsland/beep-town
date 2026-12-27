// Every language has every phrase, and the blocks work the same in all of them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES } from './words-checks.js';
import { begin, LANGUAGES, t } from '../src/i18n.js';
import { plain, speaker, translation } from '../src/sim/words.js';
import { EXAMPLES, sayExample } from '../src/programs.js';
import { mirrorProgram } from '../src/sim/sides.js';
import { Sim } from '../src/sim/sim.js';
import { drive } from './helpers.js';

const Blockly = await import('blockly/core');
const { compile } = await import('../src/compile.js');
const { warn } = console;                  // each language defines the same blocks again
console.warn = (...said) => (String(said[0]).includes('overwrites previous definition') ? undefined : warn(...said));
const others = Object.keys(LANGUAGES).filter((id) => id !== 'en');
const gaps = (text) => (text.match(/\{\w+\}|%\{\w+\}|%%|%\d/g) ?? []).sort();

test('the search for phrases finds them', () => {
  for (const known of ['Drive', 'the way is clear', 'Manage cars', 'my gear|car_my_gear', 'You are turning right', 'There is no such map.', 'Remove {name}', 'blue house']) {
    assert.ok(PHRASES.includes(known), known);
  }
});

for (const id of others) {
  test(`${LANGUAGES[id].name} has every phrase, with the same gaps`, async () => {
    const { default: phrases, blockly = {} } = await LANGUAGES[id].load();
    assert.deepEqual(PHRASES.filter((text) => translation(phrases, text) === undefined), []);
    for (const text of PHRASES) assert.deepEqual(gaps(translation(phrases, text)), gaps(plain(text)), text);
    const used = new Set(PHRASES.map(plain));
    assert.deepEqual(Object.keys(phrases).filter((text) => !used.has(plain(text))), [], 'nothing left over');
    for (const text of Object.values({ ...phrases, ...blockly })) assert.doesNotMatch(text, /—|^\s|\s$/);
    for (const [key, text] of Object.entries(blockly)) assert.deepEqual(gaps(text), gaps(Blockly.Msg[key]), key);
  });

  test(`the blocks and examples work in ${LANGUAGES[id].name}`, async () => {
    const programs = () => Object.entries(EXAMPLES).flatMap(([name, { state }]) => [state, mirrorProgram(state)].map((one) => {
      const workspace = new Blockly.Workspace();
      const real = JSON.parse(JSON.stringify(sayExample(one, t)), (_, v) => (v?.shadow ? { block: v.block ?? v.shadow } : v));
      Blockly.serialization.workspaces.load(real, workspace);
      const program = compile(workspace);
      // the same but for ids, and what a child reads
      return [name, JSON.stringify(program, (key, v) => (['id', 'name', 'text'].includes(key) ? undefined : v))];
    }));
    await begin('en');
    await import('../src/blocks.js?en');
    const english = programs();
    await begin(id);
    const { BLOCKS } = await import(`../src/blocks.js?${id}`);
    assert.deepEqual(programs(), english);
    const workspace = new Blockly.Workspace();
    for (const { type } of BLOCKS) {
      const shown = workspace.newBlock(type).toString();
      assert.doesNotMatch(shown, /%\d|BKY|\{/, type);
      const choices = workspace.newBlock(type).inputList.flatMap((i) => i.fieldRow).filter((f) => f.getOptions);
      for (const field of choices) {
        const labels = field.getOptions().map(([label]) => label);
        assert.equal(new Set(labels).size, labels.length, `${type} has two choices that read the same: ${labels}`);
      }
    }
    await begin('en');
  });
}

test('a car explains itself in the language of its program', async () => {
  await import('../src/lang/all.js');
  const log = (language) => {
    const sim = new Sim();
    const car = sim.addCar({ name: 'a', program: { rules: [], events: [], start: [{ id: 's', op: 'speed', v: { op: 'num', v: 30 } }], tick: [], auto: true, metric: true, language } });
    drive(sim, 1);
    return car.log[0].did[0];
  };
  assert.deepEqual(['en', 'fr', 'de', 'es', 'cy', 'constructor'].map(log), [
    'drive at 30 km/h', 'rouler à 30 km/h', 'mit 30 km/h fahren', 'conducir a 30 km/h', 'gyrru ar 30 km/h', 'drive at 30 km/h',
  ]);
});

test('a gap is filled once, whatever is put in it', () => {
  assert.equal(speaker('en')('{a} and {b}', { a: '{b}', b: '$&' }), '{b} and $&');
  assert.equal(speaker('en')('left|car_keep'), 'left');
});
