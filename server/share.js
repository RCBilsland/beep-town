// Serves the built page and its shared towns to a classroom: npm run share

import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { serveFiles } from './files.js';
import { Towns } from './towns.js';

const PORT = Number(process.env.PORT) || 4180;
const HOST = process.env.HOST;            // set to 127.0.0.1 to keep it to this computer
const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const serveFile = serveFiles(ROOT);
/** Where others on the network can open the page. It is looked up each time, as a computer can change networks. */
const addresses = () => (HOST ? [] : Object.values(networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => `http://${a.address}:${PORT}`));
const towns = new Towns({ address: () => addresses()[0] });

createServer((request, response) => towns.handle(request, response, () => serveFile(request, response))).listen(PORT, HOST, () => {
  console.log(['', 'Beep Town is ready. Keep this window open.', '', `  On this computer:  http://localhost:${PORT}`,
    ...addresses().map((a) => `  On this network:   ${a}`), ''].join('\n'));
});
