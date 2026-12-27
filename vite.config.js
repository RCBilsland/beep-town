import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { Towns } from './server/towns.js';

/** Shared towns also work while developing. */
const shared = {
  name: 'shared-towns',
  configureServer: ({ middlewares }) => { middlewares.use(new Towns().handle); },
  configurePreviewServer: ({ middlewares }) => { middlewares.use(new Towns().handle); },
};

/** The page includes this code from other people, and their licences ask for this text to go with it. */
const licences = {
  name: 'licences',
  generateBundle() {
    const source = ['blockly', 'three'].map((name) => `${name}\n\n${readFileSync(new URL(`./node_modules/${name}/LICENSE`, import.meta.url), 'utf8').trim()}\n`).join(`\n${'-'.repeat(70)}\n\n`);
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source });
  },
};

export default defineConfig({
  base: './',
  plugins: [shared, licences],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'projects.html'] } },
});
