// Shared towns over the network: src/towns.js, answering web requests. It needs no other packages.
//
//   POST api/join, api/live, api/do and api/host, with the JSON that src/towns.js describes

import { p } from '../src/sim/words.js';
import { Refused, Towns as Worlds } from '../src/towns.js';
import { MOST_BYTES } from '../src/wire.js';

/** Reads a small JSON request. */
async function read(request) {
  // other web sites cannot send this type without permission, so they cannot act for a child
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Refused(415, p('Send JSON.'));
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MOST_BYTES) throw new Refused(413, p('That program is too big to share.'));
    parts.push(part);
  }
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (body && typeof body === 'object') return body;
  } catch { /* handled below */ }
  throw new Refused(400, p('That request could not be read.'));
}

export class Towns extends Worlds {
  /** address() gives where others on the network can open the page, if they can. */
  constructor({ address } = {}) {
    super();
    this.address = address;
  }

  /** Answers a web request if it is for a town. Works as middleware: anything else goes to `next`. */
  handle = async (request, response, next) => {
    const name = /^\/api\/(join|live|do|host)$/.exec(request.url.split('?')[0])?.[1];
    if (!name) return next();
    const reply = (status, body) => {
      if (response.headersSent || response.destroyed) return;
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(body));
    };
    try {
      if (request.method !== 'POST') throw new Refused(405, p('Use POST.'));
      const { number, ...body } = await read(request);   // the server chooses the numbers
      if (name === 'join') return reply(200, { ...this.ask(name, body), network: this.address?.() });
      if (name !== 'live') return reply(200, this.ask(name, body));
      const left = this.watch(body, response);
      response.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
      response.flushHeaders();
      response.on('close', left);
    } catch (e) {
      if (!(e instanceof Refused)) console.error(e);
      const known = e instanceof Refused;
      reply(e.status ?? 500, { error: known ? e.message : 'Something went wrong in the world.', text: known ? e.text : p('Something went wrong in the world.'), gaps: e.gaps });
    }
    return undefined;
  };
}
