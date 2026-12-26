// Use a real loopback transport for touch input tests. Sending multi-MB
// responses over the automation pipe can delay the very input we measure.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const compress = promisify(gzip);
const types = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html',
  '.json': 'application/json', '.css': 'text/css', '.txt': 'text/plain',
  '.webp': 'image/webp', '.png': 'image/png', '.bin': 'application/octet-stream',
};
const three = new Set(['build/three.module.js', 'examples/jsm/controls/MapControls.js',
  'examples/jsm/controls/OrbitControls.js', 'examples/jsm/geometries/RoundedBoxGeometry.js', 'examples/jsm/utils/BufferGeometryUtils.js']);

// Divide the available bytes among concurrent responses. Request latency
// overlaps, but adding simultaneous downloads never multiplies bandwidth.
export function share(queue, budget) {
  while (queue.length && budget > 0) {
    const slice = Math.max(1, Math.floor(budget / queue.length));
    for (let i = queue.length - 1; i >= 0 && budget > 0; i--) {
      const item = queue[i];
      const count = Math.min(budget, slice, item.body.length - item.offset);
      item.res.write(item.body.subarray(item.offset, item.offset + count));
      budget -= count;
      item.offset += count;
      if (item.offset === item.body.length || item.res.destroyed) {
        item.res.end();
        queue.splice(i, 1);
      }
    }
  }
}

export async function mobileServer({ root, network, transfers, instrument, fail }) {
  const queue = [];
  let last, timer, origin, closed = false;
  function pump() {
    const now = performance.now();
    share(queue, Math.floor((now - last) * network.mbps * 125));
    last = now;
    if (queue.length) timer = setTimeout(pump, 5);
  }
  const server = createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0].slice(1) || 'index.html';
      if (path === 'favicon.ico') return res.writeHead(204).end();
      const type = types[extname(path)];
      if (req.method !== 'GET' || 'http://' + req.headers.host !== origin ||
          !type || !/^(?:(?:preview|tex|mdl|gnd|districts)\/)?[\w.-]+$/.test(path) && !three.has(path)) {
        res.writeHead(404).end();
        return;
      }
      const file = join(three.has(path) ? 'node_modules/three' : root, path);
      let body = await readFile(file);
      if (path === 'index.html') body = Buffer.from(body.toString().replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/', '/'));
      const text = type.startsWith('text/') || type === 'application/json';
      // Charge the uninstrumented production payload to the link.
      const encoded = text ? await compress(body) : body;
      const replacement = instrument(path, body);
      if (replacement === null) return res.writeHead(204).end();
      const payload = replacement ? await compress(replacement) : encoded;
      if (network) await delay(network.latencyMs);
      if (closed || res.destroyed) return;
      transfers.push({ path, bytes: encoded.length });
      res.writeHead(200, { 'content-type': type, 'content-length': payload.length,
        'cache-control': 'private, max-age=3600', ...(text ? { 'content-encoding': 'gzip' } : {}) });
      if (!network) return res.end(payload);
      if (!queue.length) {
        last = performance.now();
        timer = setTimeout(pump, 5);
      }
      queue.push({ res, body: payload, offset: 0 });
    } catch (e) {
      res.writeHead(500).end();
      if (!closed) fail(e.message);
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  return { origin, close() {
    closed = true;
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  } };
}
