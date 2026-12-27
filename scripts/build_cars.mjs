// Offline only. The static site reads the same packed records as the other vehicles.
import { writeFile } from 'node:fs/promises';
import { MeshoptSimplifier as opt } from 'meshoptimizer';
import { chromium } from 'playwright';
import { reviewCar, fleet } from '../israeli-cars.js?v=6';
await opt.ready;
const chunks = [],
  palette = [],
  models = [];
let offset = 0;
function append(a) {
  const padded = Buffer.alloc(Math.ceil(a.byteLength / 4) * 4);
  Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(padded);
  chunks.push(padded);
  offset += padded.length;
}

function pack(group, far) {
  const positions = [],
    normals = [],
    uv = [],
    indices = [];
  for (const part of group.children) {
    const {
      geometry: g,
      userData: { kind, paint },
      material: m,
    } = part;
    const { position: p, normal: n } = g.attributes;
    const { min, max } = g.boundingBox;
    const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    // The shader supplies the cabin. A second transparent lens would hide
    // the projector in the opaque instanced material.
    if (part.userData.inner && far) continue;
    if (m.transparent && kind !== 1) continue;
    if (extent < (far ? 0.121 : 0.026) && kind !== 2 && kind !== 3 && max.y < 1.46) continue;
    if (kind === 3 && extent < .025) continue;
    const tube = g.type === 'TubeGeometry';
    if (tube && g.parameters.radius < (far ? 0.013 : 0.0035) && kind !== 2) continue;
    const color = paint ? 'paint' : m.color.getHexString();
    if (!palette.includes(color)) palette.push(color);
    const tile = palette.indexOf(color);
    const src = new Uint32Array(g.index.array);
    if (far && kind === 3 && g.type === 'BufferGeometry' && m.color.getHexString() === '080a0e') continue;
    const wheel = kind === 3 && (extent > 0.29 || g.type === 'BufferGeometry');
    const target = Math.max(4, Math.round(extent * (far ? 10 : 36)));
    const keepShape = extent > 1.3 && g.type === 'BufferGeometry';
    // Thin running lights and body seams otherwise collapse to a line.
    const strip = !far && tube && kind !== 3 && extent > 0.16;
    const body = !far && g.type === 'BufferGeometry' && (paint || kind === 1 || extent > 0.38);
    const error = strip ? 0.003 : body ? 0.0017 : keepShape ? (far ? 0.012 : 0.005) : far ? 0.09 : 0.036;
    // Keep a smooth normal field across broad panels, including the
    // bonnet where a small tangent error produces a large reflection kink.
    const [ix] = kind === -1 ? [src] : part.userData.shell
      ? opt.simplifyWithAttributes(src,p.array,3,n.array,3,[.035,.035,.035],null,
          far ? 900 : 3300,far ? .009 : .0012)
      : wheel || g.type === 'CircleGeometry'
      ? [src]
      : opt.simplify(src, p.array, 3, Math.min(src.length, target * 3), error);
    const used = new Map();
    for (const id of ix) {
      if (!used.has(id)) {
        used.set(id, positions.length / 3);
        for (let j = 0; j < 3; j++) {
          positions.push(Math.round(4000 * p.getComponent(id, j)));
          normals.push(Math.round(127 * n.getComponent(id, j)));
        }
        normals.push(kind);
        // Glass needs no atlas colour. Store the cabin envelope in its
        // existing UV pair to scale the interior without another attribute.
        if (kind === -1) {
          const lens=g.attributes.uv;
          uv.push(Math.round(lens.getX(id)*65535), Math.round(lens.getY(id)*65535));
        } else if (kind === 1) uv.push(...group.userData.cabin);
        else uv.push(Math.round(((tile % 8) + 0.5) * 8192), Math.round((Math.floor(tile / 8) + 0.5) * 8192));
      }
      indices.push(used.get(id));
    }
  }
  // End caps may lose a few millimetres during simplification. Correct
  // only the bumper extremities, outside the rolling wheel envelopes.
  const xs = positions.filter((_, i) => i % 3 === 0);
  const end = Math.round(group.userData.mm * 2);
  const tip = [-Math.min(...xs), Math.max(...xs)];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      outer = tip[+(x > 0)];
    const t = Math.max(0, (Math.abs(x) - outer + 600) / 600);
    positions[i] += Math.round(Math.sign(x) * (end - outer) * t);
  }
  const row = { v: positions.length / 3, i: indices.length, o: offset };
  if (row.v > 65535 || palette.length > 64) throw Error(JSON.stringify(row));
  append(new Int16Array(positions));
  append(new Int8Array(normals));
  append(new Uint16Array(uv));
  append(new Uint16Array(indices));
  return row;
}
for (const [id, [l, w, h, wb, weight]] of Object.entries(fleet)) {
  const lod = ['near', 'far'].map((level) => {
    const group = reviewCar(id, level);
    group.userData.mm = l;
    group.userData.cabin = [w*32, h*32];
    return pack(group, level === 'far');
  });
  models.push({ n: id, len: l / 1000, w: w / 1000, h: h / 1000, wb: wb / 1000, weight, lod });
  console.log(
    id,
    lod.map(({ v, i }) => [v, i / 3]),
  );
}
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const url = await page.evaluate((colors) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    colors.forEach((color, i) => {
      ctx.fillStyle = color === 'paint' ? '#f5f5f5' : '#' + color + '80';
      ctx.fillRect((i % 8) * 32, Math.floor(i / 8) * 32, 32, 32);
    });
    // Reserve the lower half for front and side upholstery, sampled
    // through the windows. The palette occupies the rows above it.
    if (colors.length > 32) throw Error('Car palette overlaps seat artwork');
    ctx.translate(0,128);
    const pad = (x,y,w,h,r,colors) => {
      const gradient=ctx.createLinearGradient(x,y,x+w,y);
      colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c));
      ctx.fillStyle=gradient;
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      ctx.fill();
    };
    const leather=['#242226','#595350','#3b3838','#363537','#242327'];
    const bolster=['#29292b','#625d56','#494548','#29292c'];
    for (const x of [47,78,184,198]) pad(x,37,3,19,1,['#313234','#868589','#39393a']);
    pad(16,48,96,93,24,leather);
    pad(34,6,60,35,11,leather);
    pad(38,8,52,29,9,['#474344','#5f5a56','#4b4848','#38363a']);
    pad(31,53,66,83,16,['#323032','#514d49','#454240','#2d2d30']);
    for (const x of [16,89]) pad(x,57,23,84,11,bolster);
    for (const y of [72,82,92,102,112]) pad(42,y,44,1,0,['#323133','#3d393a']);
    ctx.save();
    ctx.translate(192,48);
    ctx.transform(1,0,.19,1,0,0);
    pad(-21,0,40,101,15,leather);
    pad(-4,7,23,92,11,bolster);
    pad(-20,-41,35,34,10,leather);
    ctx.restore();
    ctx.setLineDash([2,2]);
    ctx.strokeStyle='#847b70';
    for(const x of [36,92,196]) {
      ctx.beginPath();
      ctx.moveTo(x,65);
      ctx.lineTo(x,127);
      ctx.stroke();
    }
    return c.toDataURL('image/webp', 1);
  }, palette);
  await writeFile('mdl/cars.webp', Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
await writeFile('mdl/cars.bin', Buffer.concat(chunks));
await writeFile('mdl/cars.json', JSON.stringify(models, null, 2) + '\n');
