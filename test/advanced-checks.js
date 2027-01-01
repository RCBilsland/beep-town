// Runs example programs exactly as the page does: real blocks, compiled.

import { registerHooks } from 'node:module';
import { EXAMPLES } from '../src/programs.js';
import { convertProgram } from '../src/sim/units.js';

// use the same Blockly build as the browser, not its Node version
registerHooks({
  resolve: (name, context, next) => (name === 'blockly/core'
    ? { url: new URL('../node_modules/blockly/blockly.mjs', import.meta.url).href, shortCircuit: true }
    : next(name, context)),
});
const Blockly = await import('blockly/core');
// placeholder ("shadow") blocks need a web page, and so do functions with inputs. Blockly comes with one to use outside a browser
const { JSDOM } = await import('jsdom');
const { document, DOMParser, XMLSerializer } = new JSDOM().window;
Blockly.utils.xml.injectDependencies({ document, DOMParser, XMLSerializer });
await import('../src/blocks.js');
const { compile } = await import('../src/compile.js');

/** change: edits the saved blocks, as text, before they are opened. */
export function compileExample(name, change = (text) => text, metric = false) {
  const workspace = new Blockly.Workspace();
  // placeholder ("shadow") blocks need a web page; they compile just like ordinary ones
  const state = JSON.parse(change(JSON.stringify(!metric ? EXAMPLES[name].state : EXAMPLES[name].metric ?? convertProgram(EXAMPLES[name].state, true).state)), (_, v) =>
    (v?.shadow ? { block: v.block ?? v.shadow } : v));
  Blockly.serialization.workspaces.load(state, workspace);
  return compile(workspace, metric);
}

/** Compiles stacks of blocks. */
export function compileBlocks(...blocks) {
  const workspace = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { blocks } }, workspace);
  return compile(workspace);
}
