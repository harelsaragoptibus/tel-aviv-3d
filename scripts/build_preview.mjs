import { encodePreview } from './encode_preview.mjs';
// Rebuild the first, navigable level of detail from the same surveys as app.js.
// Work in quarter metres until rendering. Gzip bytes explicitly for static hosts.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readPreview } from '../preview-tile.mjs';
import { ShapeUtils, Vector2 } from 'three';

const json = name => JSON.parse(readFileSync(name + '.json', 'utf8'));
const layer = name => Buffer.from(readFileSync(name + '.b64.txt', 'utf8'), 'base64');
const meta = json('meta'), roofs = readFileSync('roofs.bin');
const size = 2000, [cx, cy] = meta.places[0].p;
const tiles = new Map();
function tile(x, y) {
  const key = Math.round((x / meta.q - cx) / size) + '_' + Math.round((y / meta.q - cy) / size);
  if (!tiles.has(key)) tiles.set(key, { buildings: [], roads: [], trees: [] });
  return tiles.get(key);
}
function records(name, countOffset, visit) {
  const data = layer(name), n = data.readUInt32LE(0);
  let pos = 8 + 12 * n;
  for (let i = 0; i < n; i++) {
    const o = 8 + 12 * i, count = data.readUInt16LE(o + countOffset);
    const points = Array.from({ length: count * 2 }, (_, j) => data.readInt16LE(pos + j * 2));
    pos += count * 4;
    visit(data, o, i, points);
  }
}
const fixes = json('fixes'), drop = new Set(fixes.drop);
const patched = new Map(fixes.fix.map(row => [row[0], row]));
records('buildings', 4, (data, o, i, points) => {
  const fix = patched.get(i);
  if (drop.has(i) || points.length < 6) return;
  const height = fix?.[2] ?? data.readUInt16LE(o);
  if (height < 24) return;
  const roof = fix?.[5]?.c || roofs.subarray(4 * i, 4 * i + 4);
  if (fix?.[5]?.p?.length === points.length) points = fix[5].p.map(x => Math.round(x * meta.q));
  const ring = [];
  for (let j = 0; j < points.length; j += 2) ring.push(new Vector2(points[j], points[j + 1]));
  if (ShapeUtils.isClockWise(ring)) ring.reverse();
  const indices = ShapeUtils.triangulateShape(ring, []).flat();
  const color = roof[3] === 255 ? 0xcac4b8 : (roof[0] << 16) + (roof[1] << 8) + roof[2];
  tile(points[0], points[1]).buildings.push([height, color, ring.flatMap(p => [p.x, p.y]), indices]);
});
const roads = [], changes = json('roadfix');
records('roads', 8, (data, o, i, points) => {
  roads.push({ type: meta.roadClasses[data[o]], name: data.readUInt16LE(o + 6),
    width: data[o + 1], points: data.readUInt16LE(o + 4) & 4 ? [] : points });
});
if (changes.n !== roads.length) throw Error('Road corrections are out of date');
for (const [id, width, points] of changes.fix) Object.assign(roads[id], { width, points });
for (const [id, width, points] of changes.more) roads.push({ ...roads[id], width, points });
for (const { type, name, width, points } of roads) {
  if (points.length < 4 || /footway|cycleway|path|steps|construction|corridor|track/.test(type)) continue;
  const label = width >= 26 && name ? [meta.streetsEn[name - 1], meta.streets[name - 1]] : null;
  tile(points[0], points[1]).roads.push([width, points, label]);
}
const trees = layer('trees');
for (let i = 4; i < trees.length; i += 8) {
  const x = trees.readInt16LE(i), y = trees.readInt16LE(i + 2);
  if (trees[i + 6] >= 22) tile(x, y).trees.push(x, y, trees[i + 6]);
}
const check = process.argv.includes('--check');
if (!check) mkdirSync('preview', { recursive: true });
for (const [key, data] of tiles) {
  const path = 'preview/' + key + '.bin';
  if (check) {
    const actual = readPreview(gunzipSync(readFileSync(path)));
    if (JSON.stringify(actual) !== JSON.stringify(data)) throw Error('Rebuild ' + path);
  } else writeFileSync(path, gzipSync(encodePreview(data), { level: 9 }));
}
const manifest = JSON.stringify({ size, q: meta.q, places: meta.places, keys: [...tiles.keys()].sort() }) + '\n';
if (!check) writeFileSync('preview/index.json', manifest);
else if (readFileSync('preview/index.json', 'utf8') !== manifest) throw Error('Rebuild preview index');
