// How the blocks look: that none of their pictures is missing, and that none is saved.

import test from 'node:test';
import assert from 'node:assert/strict';
import './advanced-checks.js';           // uses the same Blockly as the browser

const Blockly = await import('blockly/core');
const { BLOCKS, englishToolbox, save } = await import('../src/blocks.js');
const { BLOCK_PICTURES, MENU_PICTURES, picture } = await import('../src/look.js');

const drawn = (name) => decodeURIComponent(picture(name, '#123456'));

test('every block that starts or does something has a picture, and the others do not', () => {
  for (const { type, output } of BLOCKS) assert.equal(Object.hasOwn(BLOCK_PICTURES, type), output === undefined, type);
  assert.deepEqual(Object.keys(BLOCK_PICTURES).filter((type) => !BLOCKS.some((b) => b.type === type)), []);
});

test('every part of the menu has a picture', () => {
  for (const level of ['simple', 'starter', 'advanced']) for (const { name } of englishToolbox(level).contents) assert.ok(MENU_PICTURES[name], name);
});

test('every picture can be drawn, in the colour behind it', () => {
  for (const name of [...Object.values(BLOCK_PICTURES), ...Object.values(MENU_PICTURES)]) assert.match(drawn(name), /^data:image\/svg\+xml,<svg .+<\/svg>$/);
  assert.match(drawn('eye'), /fill="#123456"/);
  assert.doesNotMatch(drawn('eye'), /"C"/);
});

test('pictures are not saved with a program', () => {
  const workspace = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [{ type: 'car_turn', id: 'a', x: 0, y: 0, fields: { WAY: 'left' } }] } }, workspace);
  assert.ok(workspace.getTopBlocks()[0].inputList[0].fieldRow[0] instanceof Blockly.FieldImage);
  assert.deepEqual(JSON.parse(JSON.stringify(save(workspace))).blocks.blocks[0], { type: 'car_turn', id: 'a', x: 0, y: 0, fields: { WAY: 'left' } });
});
