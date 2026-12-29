import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { surveys, expandAsset } from '../packed-assets.mjs';

function pack(src, blocks) {
  const header = 8 + blocks.length * 16;
  const data = Buffer.alloc(header + src.length);
  data.writeUInt32LE(src.length, 0);
  data.writeUInt32LE(blocks.length, 4);
  src.copy(data, header);
  let offset = 8;
  for (const [start, count, stride, step = 0] of blocks) {
    for (const x of [start, count, stride, step]) {
      data.writeUInt32LE(x, offset);
      offset += 4;
    }
    for (let col = 0; col < stride; col += 2) {
      let p = header + start + col * count;
      for (let row = 0; row < count; row++, p++) {
        const j = start + row*stride + col;
        let x = src.readUInt16LE(j);
        if (step && row >= step) {
          const d = (x - src.readUInt16LE(j - step*stride)) << 16 >> 16;
          x = (d << 1) ^ (d >> 15);
        }
        data[p] = x;
        data[p+count] = x >>> 8;
      }
    }
  }
  return data;
}

const model = async name => JSON.parse(await readFile('mdl/' + name + '.json'));
const people = await model('people');
function columns(key, src, meta) {
  const n = src.readUInt32LE(0), m = src.readUInt32LE(4);
  switch (key) {
    case 'buildings': return [[8,n,12], [8+n*12,m,4,1]];
    case 'graph': return [[8,n,4,1], [8+n*4,m,12,1]];
    case 'trees':
    case 'groundTrees': return [[4,n,8]];
    case 'people': return people.flatMap(({o,v,i}) => [[o,v*16,8,v], [o+128*v,v,4], [o+132*v,i,2,1]]);
    case 'poses': return meta.map((poses, i) => {
      const frames = Object.values(poses), v = people[i].v;
      return [frames[0].o, v*frames.length,8,v];
    });
    case 'cars': return meta.flatMap(car => [...car.lod, car.cabin, car.pane].filter(Boolean).flatMap(({o,v,i}) => {
      const norm = o + Math.ceil(v*6/4)*4;
      return [[o,v,6,1], [norm,v,4], [norm+4*v,v,4], [norm+8*v,i,2,1]];
    }));
    default: return [];
  }
}

await mkdir('districts', { recursive: true });
const files = { ...surveys, people:'mdl/people.bin', poses:'mdl/poses.bin', cars:'mdl/cars.bin' };
for (const [key, file] of Object.entries(files)) {
  const src = file.endsWith('.txt') ? Buffer.from(await readFile(file,'utf8'),'base64') : await readFile(file);
  const blocks = columns(key, src, file.startsWith('mdl/') && await model(key));
  const path = 'districts/' + key + '.bin';
  const packed = process.argv.includes('--check') ? await readFile(path) : gzipSync(pack(src, blocks), { level:9 });
  const raw = gunzipSync(packed);
  if (!Buffer.from(expandAsset(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))).equals(src)) {
    throw Error('Rebuild ' + path);
  }
  if (!process.argv.includes('--check')) await writeFile(path, packed);
  console.log(key, src.length, packed.length);
}

const { parkingLayout } = await import('../vehicle-layout.mjs');
const layout = parkingLayout(await model('cars'));
const cars = await readFile('mdl/cars.bin');
const parking = Buffer.concat(layout.map(({ source, length }) => cars.subarray(source, source + length)));
const path = 'districts/cars-parked.bin';
const encoded = pack(parking, columns('cars', parking, [{ lod:layout }]));
if (process.argv.includes('--check')) {
  const raw = gunzipSync(await readFile(path));
  if (!raw.equals(encoded)) throw Error('Rebuild ' + path);
} else await writeFile(path, gzipSync(encoded, { level:9 }));
