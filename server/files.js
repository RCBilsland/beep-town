// Sends the files of the built page: compressed, and with word of how long a browser may keep them,
// because a class often shares one slow network.

import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.cur': 'image/x-icon', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const SMALLER = new Set(['.html', '.js', '.css', '.svg', '.glb', '.txt', '.wav']);     // the others are compressed already
const squeeze = promisify(gzip);

/** How long a browser may keep a file without asking about it again. */
function keepFor(path) {
  if (path.startsWith('assets/')) return 'public, max-age=31536000, immutable';        // the name changes if what is in it does
  if (path.endsWith('.html')) return 'no-cache';                                        // asked about every time, so that a new build is seen
  return 'public, max-age=3600, stale-while-revalidate=604800';                         // models and pictures: a lesson
}

/** Whether a browser takes gzip, from what it says it accepts. */
const takesGzip = (accepts = '') => /(^|,)\s*gzip\s*(;\s*q=(?!0(\.0*)?\s*(,|$))[\d.]+\s*)?(,|$)/i.test(accepts);

/** A function that answers a request with a file from a folder. Files are kept in memory once they have been asked for. */
export function serveFiles(root) {
  const kept = new Map();                // path -> { when, size, file: promise of { body, small, tag } }

  async function open(path) {
    const { mtimeMs: when, size } = await stat(path);
    const old = kept.get(path);
    if (old?.when === when && old.size === size) return old.file;
    const file = readFile(path).then(async (body) => {
      const small = SMALLER.has(extname(path)) ? await squeeze(body) : null;
      const tag = `W/"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"`;
      return { body, small: small && small.length < body.length ? small : null, tag };
    });
    kept.set(path, { when, size, file });
    file.catch(() => kept.delete(path));
    return file;
  }

  return async function serve(request, response) {
    try {
      const { pathname } = new URL(request.url, 'http://town');
      const path = resolve(root, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
      if (!path.startsWith(root + sep)) throw new Error('outside the page');
      const { body, small, tag } = await open(path);
      const headers = { 'cache-control': keepFor(path.slice(root.length + 1).split(sep).join('/')), etag: tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
      if ((request.headers['if-none-match'] ?? '').split(/\s*,\s*/).includes(tag)) {
        response.writeHead(304, headers);
        response.end();
        return;
      }
      const sent = small && takesGzip(request.headers['accept-encoding']) ? small : body;
      response.writeHead(200, { ...headers, 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'content-length': sent.length, ...(sent === small && { 'content-encoding': 'gzip' }) });
      response.end(sent);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
      response.end('Not found');
    }
  };
}
