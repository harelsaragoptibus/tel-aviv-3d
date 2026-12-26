import { cadence } from './cadence.mjs';
import { gpuTiming } from './gpu-timing.mjs';
import { trackGPU } from './gpu-lifetime.mjs';
// Run from the repository root. Only the generated snapshot has diagnostics.
import { createServer } from 'node:http';
import { appendFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { sweepCamera } from './endurance-path.mjs';
import { instrument } from './phone-hooks.mjs';

const ip = process.argv[2] || '127.0.0.1';
if (!/^(127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(ip)) {
  throw Error('Supply the Wi-Fi interface’s private IPv4 address');
}
const port = Number(process.argv[3] ?? 8766);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid preview port');
const host = ip + ':' + port;
const origin = 'http://' + host;
const base = '/' + randomBytes(16).toString('hex') + '/';
const log = '.bench/phone/' + Date.now() + '.jsonl';
mkdirSync('.bench/phone', { recursive: true });
const files = new Map();
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.css':'text/css', '.txt':'text/plain',
  '.bin':'application/octet-stream', '.png':'image/png', '.webp':'image/webp' };
function add(name, path = name) {
  const type = types[extname(name)];
  if (!type) return;
  let data = readFileSync(path);
  if (name === 'phone-probe.js') data = Buffer.from(cadence.toString() + '\n' + gpuTiming.toString() + '\n' + trackGPU.toString() + '\n' + sweepCamera.toString() + '\n' + data);
  if (['index.html','app.js','preview.js','gpu-warmup.mjs','geometry-pool.js'].includes(name)) {
    data = Buffer.from(instrument(name, data.toString()));
  }
  files.set(base + name, { type, data, zip: type.startsWith('image/') ? null : gzipSync(data, { level: 2 }) });
}
for (const dir of ['', 'districts/', 'preview/', 'tex/', 'mdl/', 'gnd/']) {
  for (const f of readdirSync(dir || '.', { withFileTypes: true })) {
    if (f.isFile() && !f.name.startsWith('.') && !f.name.startsWith('package') &&
        (extname(f.name) !== '.html' || f.name === 'index.html')) add(dir + f.name);
  }
}
for (const f of ['build/three.module.js','examples/jsm/controls/MapControls.js',
  'examples/jsm/controls/OrbitControls.js','examples/jsm/geometries/RoundedBoxGeometry.js','examples/jsm/utils/BufferGeometryUtils.js']) add(f, 'node_modules/three/' + f);
add('phone-probe.js', 'bench/phone-probe.js');
files.set(base, files.get(base + 'index.html'));

const counts = [...Object.keys(cadence().stats), ...Object.keys(gpuTiming().stats), ...Object.keys(trackGPU({})), 'hits','misses','early','uploads','predicted','runtimeJobs','runtimeHits','runtimeLate','runtimeDropped','runtimeFailed','evicted','cancelled','readyBytes','resident','ratio100','sweepP95Ms','closeMs','closeFrames','seq','ms','workers','busy','jobs','fallback','bufferCalls','uploadBytes',
  ...['simulation','stream','roads','surfaces','prefetch','render'].flatMap(name => [name+'MaxMs',name+'AtWorstMs',name+'AtOutMs',name+'WindowMs']),
  'outFrames','outMs','outSlow','outWorstMs','outP95Ms','lap','lapWorstMs','lapStreamMs','lapSlow','lapAtMs',
  'sweepMs','sweepFrames','sweepSlow','sweepWorstMs','textureCalls','geometryBytes','buffers','sampledMs','geometries','textures'];
let remaining = 20000;
async function record(req, res) {
  if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return res.writeHead(403).end();
  if (!remaining) return res.writeHead(429).end();
  let body = '';
  for await (const chunk of req) {
    if (body.length + chunk.length > 3072) return res.writeHead(413).end();
    body += chunk;
  }
  let entry;
  try { entry = JSON.parse(body); } catch { return res.writeHead(400).end(); }
  if (typeof entry?.run !== 'string' || !/^[a-f0-9]{16}$/.test(entry.run) ||
      ![entry.stage, entry.event].every(s => typeof s === 'string' && /^[a-z0-9-]{1,32}$/.test(s)) ||
      !counts.every(k => Number.isSafeInteger(entry[k]) && entry[k] >= 0) ||
      Object.keys(entry).length !== counts.length + 3) return res.writeHead(400).end();
  remaining--;
  const phone = /iPhone/.test(req.headers['user-agent'] || '');
  // One complete record on disk before acknowledging. No IP, UA, URL, cookies or location.
  appendFileSync(log, JSON.stringify({ received: new Date().toISOString(), phone, ...entry }) + '\n', { mode: 0o600 });
  res.writeHead(204).end();
}
const server = createServer((req, res) => {
  if (req.headers.host !== host) return res.writeHead(404).end();
  if (req.method === 'POST' && req.url === base + 'checkpoint') {
    return record(req, res).catch(() => res.writeHead(500).end());
  }
  const f = files.get(req.url.split('?')[0]);
  if (!f || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  const zip = f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = zip ? f.zip : f.data;
  if (zip) res.setHeader('Content-Encoding', 'gzip');
  res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': body.length, Vary:'Accept-Encoding',
    'Cache-Control':'private, no-cache', 'Referrer-Policy':'same-origin', 'X-Frame-Options':'DENY' });
  res.end(req.method === 'HEAD' ? undefined : body);
});
server.listen(port, ip, () => {
  const ttl = 4 * 3600000;
  console.log(origin + base + '#t=day&l=en', log, process.pid, new Date(Date.now() + ttl).toString());
  setTimeout(() => process.exit(0), ttl);
});
