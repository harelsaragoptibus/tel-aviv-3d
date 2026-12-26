// The simulation and address lookup need all centre lines. Restore their
// original offsets and IDs, but keep surface construction indexed by cell.
export function decodeDistricts(parts) {
  const cells = [], sources = [];
  let n, size, cellFor, clipped, points = 0;
  for (const part of parts) {
    const data = new DataView(part);
    let p = 0;
    const word = () => { const v = data.getUint16(p, true); p += 2; return v; };
    const signed = () => (word() << 16) >> 16;
    if (word() !== 2) throw Error('District format');
    const rows = word(), roads = word(), groups = word(), records = word();
    if (!cellFor) {
      size = rows;
      n = roads;
      clipped = new Uint8Array(size);
      cellFor = new Int32Array(size).fill(-1);
    }
    if (n !== roads || size !== rows || !n || n > size) throw Error('District survey mismatch');
    for (let i = 0; i < groups; i++) {
      const box = [signed(), signed(), signed(), signed()];
      const ids = new Uint16Array(word());
      for (let j = 0; j < ids.length; j++) {
        const id = word();
        if (id >= size || cellFor[id] !== -1) throw Error('Invalid road ownership');
        ids[j] = id;
        cellFor[id] = cells.length;
      }
      for (let j = word(); j; j--) {
        const id = word();
        if (cellFor[id] !== cells.length || clipped[id]) throw Error('Invalid deck owner');
        clipped[id] = 1;
      }
      cells.push({ box, ids, ends: [] });
    }
    const bytes = new Uint8Array(part);
    for (let i = 0; i < records; i++) {
      const id = word(), count = data.getUint16(p + 8, true);
      if (id >= n || sources[id]) throw Error('Duplicate road');
      sources[id] = { data, bytes, p, count };
      p += 12 + 4 * count;
      points += count;
    }
    if (p !== part.byteLength) throw Error('District length');
  }
  const roads = new ArrayBuffer(8 + 12*n + 4*points);
  const bytes = new Uint8Array(roads), view = new DataView(roads);
  view.setUint32(0, n, true);
  view.setUint32(4, points, true);
  let offset = 8 + 12*n;
  for (let i = 0; i < n; i++) {
    if (!sources[i]) throw Error('Missing road');
    const { data, bytes: source, p, count } = sources[i];
    bytes.set(source.subarray(p, p+12), 8+i*12);
    let x = 0, y = 0;
    for (let j = 0, q = p+12; j < count; j++, q+=4, offset+=4) {
      x += data.getInt16(q, true);
      y += data.getInt16(q+2, true);
      view.setInt16(offset, x, true);
      view.setInt16(offset+2, y, true);
    }
  }
  return { roads, cells, cellFor, clipped };
}

export async function loadDistricts(release) {
  try {
    const parts = await Promise.all([0,1,2,3].map(async i => {
      const r = await fetch('districts/roads-' + i + '.bin?v=' + release);
      if (!r.ok) throw Error('Missing district');
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }));
    return decodeDistricts(parts);
  } catch (error) {
    console.warn('Using original road survey', error);
    return null;
  }
}
