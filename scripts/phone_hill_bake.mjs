// node scripts/phone_hill_bake.mjs : phone/hill.bin, the height of the ground on a net of 20 m, taken from hill.js of the full map.
// After gunzip: int32 x0, y0, step, columns, rows; then the heights in centimetres as differences along each row, low bytes first and then high bytes.
import { registerHooks } from 'node:module'; import { gzipSync } from 'node:zlib'; import { writeFileSync } from 'node:fs';
registerHooks({ resolve: (s, c, n) => n(s === 'three' ? new URL('../node_modules/three/build/three.module.js', import.meta.url).href : s, c) });
const { hillAt } = await import('../hill.js?v=142'), S = 20; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, top = 0;
for (let y = -9000; y <= 9200; y += S) for (let x = -7000; x <= 9000; x += S) { const h = hillAt(x, y); if (h > .02) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); top = Math.max(top, h); } }
x0 -= S; y0 -= S; x1 += S; y1 += S; const w = (x1 - x0) / S + 1, h = (y1 - y0) / S + 1, n = w * h, b = Buffer.alloc(20 + 2 * n); [x0, y0, S, w, h].forEach((v, i) => b.writeInt32LE(v, i * 4));
for (let j = 0, k = 0; j < h; j++) for (let i = 0, p = 0; i < w; i++, k++) { const v = Math.round(hillAt(x0 + i * S, y0 + j * S) * 100) * (i && j && i < w - 1 && j < h - 1 ? 1 : 0), d = v - p, z = (d << 1) ^ (d >> 31); p = v; b[20 + k] = z & 255; b[20 + n + k] = z >> 8; }
const gz = gzipSync(b, { level: 9 }); writeFileSync('phone/hill.bin', gz); console.log({ x0, y0, x1, y1, w, h, top, gz: gz.length });
