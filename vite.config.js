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
function licenceText() {
  const files = { blockly: 'LICENSE', three: 'LICENSE', peerjs: 'LICENSE', eventemitter3: 'LICENSE', 'peerjs-js-binarypack': 'LICENSE', '@msgpack/msgpack': 'LICENSE', 'webrtc-adapter': 'LICENSE.md', sdp: 'LICENSE', '@fontsource/nunito': 'LICENSE' };
  return Object.entries(files).map(([name, file]) => `${name}\n\n${readFileSync(new URL(`./node_modules/${name}/${file}`, import.meta.url), 'utf8').trim()}\n`).join(`\n${'-'.repeat(70)}\n\n`);
}

const licences = {
  name: 'licences',
  configureServer: ({ middlewares }) => {
    middlewares.use('/licences.txt', (request, response) => {
      response.setHeader('Content-Type', 'text/plain; charset=utf-8');
      response.end(licenceText());
    });
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licenceText() });
  },
};

export default defineConfig({
  base: './',
  plugins: [shared, licences],
  optimizeDeps: { include: ['peerjs'] },   // it is loaded late, and finding it then would load the page again
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'projects.html'] } },
});
