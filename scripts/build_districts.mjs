// The app is the source of truth for street widths, realignment and deck
// clipping. Run the full, untiled recipe on loopback, stopping after clipping.
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { mobileServer } from '../bench/mobile-server.mjs';

const check = process.argv.includes('--check');
await mkdir('districts', { recursive: true });
async function emit(name, data) {
  const path = 'districts/' + name + '.bin';
  if (check) {
    if (!gunzipSync(await readFile(path)).equals(data)) throw Error('Rebuild ' + path);
  } else await writeFile(path, gzipSync(data, { level: 9 }));
}

// A road that loses a triangle to a ramp, tunnel or channel stays in the
// global pass. Record the full footprint, including end discs and kerbs.
function instrument(path, body) {
  if (path === 'app.js') {
    const app = body.toString().replace('loadDistricts(dataRelease)', 'null')
      .replace('await loadPacked(k, dataRelease)', 'null')
      .replace('const D = await loadSurvey(streets);', 'const D = await loadSurvey(streets); window.pages = new Map();')
      .replace('await BR.split(strips, tick);', `await BR.split(strips, tick);
        window.surveyResult = { size:R.list.length, pages:[...window.pages] };
        await new Promise(() => {});`);
    if (app.includes('loadDistricts(dataRelease)') || app.includes('await loadPacked(k, dataRelease)') ||
        !app.includes('window.surveyResult') || !app.includes('window.pages =')) throw Error('Street build hooks changed');
    return app;
  }
  if (path !== 'bridges.js') return;
  const src = body.toString().replace('S.seal();', `S.seal();
    const before = S.idx.slice(), owners = S.own;
    for (let i = 0; i < S.n; i++) {
      const id = owners[i];
      if (typeof id !== 'number') continue;
      let p = window.pages.get(id);
      if (!p) window.pages.set(id, p = [Infinity, Infinity, -Infinity, -Infinity, 0]);
      const x = S.pos[i*3], z = S.pos[i*3+2];
      p[0] = Math.min(p[0],x); p[1] = Math.min(p[1],z);
      p[2] = Math.max(p[2],x); p[3] = Math.max(p[3],z);
    }`).replace('S.idx = I.subarray(0, kept);', `
    for (let i=0,j=0; i<before.length; i+=3) {
      if (j<kept && before[i]===I[j] && before[i+1]===I[j+1] && before[i+2]===I[j+2]) j+=3;
      else {
        const id=owners[before[i]];
        if (typeof id==='number') window.pages.get(id)[4]=1;
      }
    }
    S.idx = I.subarray(0, kept);`);
  if (!src.includes('window.pages.get(id)[4]')) throw Error('Missing deck hook');
  return src;
}

async function survey() {
  const srv = await mobileServer({root:process.cwd(), network:null, transfers:[], instrument, fail:console.error});
  const browser = await chromium.launch({ channel:'chrome', args:['--enable-gpu'] });
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
    await page.route('https://**/*', r => r.abort());
    page.on('pageerror', e => { console.error(e); page.close().catch(() => {}); });
    await page.goto(srv.origin + '/#t=day&l=en', {waitUntil:'commit'});
    return await (await page.waitForFunction(()=>window.surveyResult, null, {timeout:90000})).jsonValue();
  } finally { await browser.close(); srv.close(); }
}
const { size, pages } = await survey();
const sectors = new Map(), special = new Set();
for (const [id, [x0,z0,x1,z1,clipped]] of pages) {
  const x = Math.floor((x0+x1)/1200), z = Math.floor((z0+z1)/1200);
  // Give long connectors their own bounds rather than inflating an entire cell.
  const key = x1-x0 > 700 || z1-z0 > 700 ? 'long'+id : x + '_' + z;
  let sector = sectors.get(key);
  if (!sector) {
    sector = { x, z, box:[Infinity, Infinity, -Infinity, -Infinity], ids:[] };
    sectors.set(key, sector);
  }
  const b = sector.box;
  b[0] = Math.min(b[0], Math.floor(x0));
  b[1] = Math.min(b[1], Math.floor(z0));
  b[2] = Math.max(b[2], Math.ceil(x1));
  b[3] = Math.max(b[3], Math.ceil(z1));
  sector.ids.push(id);
  if (clipped) special.add(id);
}
const eligible = pages.length - special.size;
if (size > 65535 || eligible < size * .5 || !special.size) throw Error('Check road ownership');
console.log(eligible, 'independent roads,', special.size, 'clipped,', size, 'total in', sectors.size, 'cells');

const roadBytes = Buffer.from(await readFile('roads.b64.txt','utf8'),'base64');
const count = roadBytes.readUInt32LE(0);
const offsets = new Uint32Array(count+1);
offsets[0] = 8+12*count;
for (let i = 0; i < count; i++) offsets[i+1] = offsets[i] + 4*roadBytes.readUInt16LE(16+i*12);
if (offsets[count] !== roadBytes.length) throw Error('Road survey length');

// Keep the city-wide records without visible surfaces in part zero. Some
// visible roads are added by roadfix.json and have no source record.
const districts = Array.from({length:4}, () => ({ cells:[], roads:[] }));
const owners = new Uint8Array(count);
for (const cell of sectors.values()) {
  const part = (cell.x >= -2 ? 1 : 0) + (cell.z >= 2 ? 2 : 0);
  cell.ids.sort((a,b) => a-b);
  districts[part].cells.push([cell.box,cell.ids]);
  for (const i of cell.ids) if (i < count) owners[i] = part;
}
for (let i = 0; i < count; i++) districts[owners[i]].roads.push(i);

for (const [part, { cells, roads }] of districts.entries()) {
  const data = Buffer.alloc(roadBytes.length + roads.length*2 + cells.length*12 + size*4 + 32);
  let p = 0;
  function word(n) { data.writeUInt16LE(n & 65535, p); p += 2; }
  for (const n of [2, size, count, cells.length, roads.length]) word(n);
  for (const [box, ids] of cells) {
    for (const v of box) {
      if (!Number.isInteger(v) || v < -32768 || v > 32767) throw Error('District extent overflow');
      word(v);
    }
    word(ids.length);
    for (const id of ids) word(id);
    const clipped = ids.filter(id => special.has(id));
    word(clipped.length);
    for (const id of clipped) word(id);
  }
  for (const i of roads) {
    word(i);
    roadBytes.copy(data, p, 8+i*12, 20+i*12);
    p += 12;
    let x = 0, y = 0;
    for (let q = offsets[i]; q < offsets[i+1]; q += 4) {
      const a = roadBytes.readInt16LE(q), b = roadBytes.readInt16LE(q+2);
      word(a-x);
      word(b-y);
      x = a;
      y = b;
    }
  }
  await emit('roads-'+part, data.subarray(0,p));
}
