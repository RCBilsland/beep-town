// Undo and redo, however soon they are pressed after a change.

import test from 'node:test';
import assert from 'node:assert/strict';
import './advanced-checks.js';

const Blockly = await import('blockly/core');
const { steadyUndo } = await import('../src/blocks.js');

const DRAW = 40;                         // milliseconds for each picture, as on a slow computer
const wait = (ms) => new Promise((ready) => { setTimeout(ready, ms); });
const settle = () => wait(DRAW * 5);
const here = (workspace) => workspace.getAllBlocks(false).map(({ id }) => id).sort().join(' ');

const open = async () => {
  const workspace = new Blockly.Workspace();
  steadyUndo(workspace);
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [
    { type: 'car_start', id: 'start', inputs: { DO: { block: { type: 'procedures_callnoreturn', id: 'use', extraState: { name: 'slow' } } } } },
    { type: 'procedures_defnoreturn', id: 'make', fields: { NAME: 'slow' } },
    { type: 'car_whenever', id: 'rule' },
  ] } }, workspace);
  await settle();
  workspace.clearUndo();
  return workspace;
};
const remove = (workspace, id) => {
  Blockly.Events.setGroup(true);
  workspace.getBlockById(id).dispose(true);
  Blockly.Events.setGroup(false);
};

test('undo after deleting a function brings back the blocks that use it, however soon it is pressed', async (t) => {
  const { requestAnimationFrame: before } = globalThis;
  globalThis.requestAnimationFrame = (draw) => setTimeout(draw, DRAW);
  t.after(() => { globalThis.requestAnimationFrame = before; });
  for (const delay of [0, 10, 50, 65, 75, 90, 200]) {
    const workspace = await open();
    remove(workspace, 'make');
    if (delay) await wait(delay);
    workspace.undo(false);
    await settle();
    assert.equal(here(workspace), 'make rule start use', `undo after ${delay} ms`);
    assert.equal(workspace.getBlockById('use').getParent()?.id, 'start', `undo after ${delay} ms`);
    workspace.undo(true);
    await settle();
    assert.equal(here(workspace), 'rule start', `redo, ${delay} ms`);
    workspace.undo(false);
    await settle();
    assert.equal(here(workspace), 'make rule start use', `undo again, ${delay} ms`);
  }
});

test('several quick undos and redos happen in order, one change each', async () => {
  const workspace = await open();
  remove(workspace, 'rule');
  await settle();
  remove(workspace, 'make');
  workspace.undo(false);
  await settle();
  assert.equal(here(workspace), 'make start use', 'only the last change');
  workspace.undo(true);
  workspace.undo(false);
  workspace.undo(false);
  await settle();
  assert.equal(here(workspace), 'make rule start use');
  workspace.undo(true);
  workspace.undo(true);
  await settle();
  assert.equal(here(workspace), 'start');
});
