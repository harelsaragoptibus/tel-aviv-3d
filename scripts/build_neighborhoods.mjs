import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { coverage, plotRecord } from '../neighborhood.mjs';

const check = process.argv.includes('--check');
async function emit(name, source) {
  const path = 'districts/' + name + '.bin';
  const bytes = Buffer.isBuffer(source) ? source : Buffer.from(JSON.stringify(source));
  if (check) {
    if (!gunzipSync(await readFile(path)).equals(bytes)) throw Error('Rebuild ' + path);
  } else await writeFile(path, gzipSync(bytes, {level:9}));
}

const raw = gunzipSync(await readFile('entrances.bin'));
const count = raw.readUInt32LE(8);
let offset = 16 + raw.readUInt32LE(0)*8 + raw.readUInt32LE(4)*12;
const core = Buffer.from(raw.subarray(0, offset));
core.writeUInt32LE(0,8);
core.writeUInt32LE(0,12);
const tiles = new Map();
function add(layer, row, points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  for (const key of coverage(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys))) {
    if (!tiles.has(key)) tiles.set(key, { plots:[], barriers:[] });
    tiles.get(key)[layer].push(row);
  }
}
for (let i = 0; i < count; i++) {
  const x = raw.readInt16LE(offset), y = raw.readInt16LE(offset+2), n = raw.readUInt16LE(offset+4);
  offset += 6;
  const points = [];
  for (let j = 0; j < n; j++, offset += 6) {
    points.push(raw.readInt16LE(offset), raw.readInt16LE(offset+2), raw.readUInt16LE(offset+4));
  }
  add('plots', [i,x,y,points], plotRecord(i,x,y,points).p);
}
if (offset !== raw.length) throw Error('Unexpected plot layout');
const { barriers, ...info } = JSON.parse(await readFile('entrances.json'));
for (const [i,q] of barriers.entries()) {
  const points = [];
  for (let k = 2; k < q.length; k += 2) points.push([q[k],q[k+1]]);
  add('barriers', [i,q], points);
}
for (const [key, tile] of tiles) await emit('near-'+key, tile);
await emit('entry-core',core);
await emit('entry-index',{...info, barriers:[], keys:[...tiles.keys()].sort()});
console.log(count,'plots and',barriers.length,'street barriers in',tiles.size,'neighborhoods');
