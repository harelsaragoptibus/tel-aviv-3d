export function* landSteps({ r }, THREE) {
  const rings = r.map((flat, ring) => {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) {
      const p = new THREE.Vector2(flat[i], flat[i+1]);
      if (!points.length || !p.equals(points[points.length-1])) points.push(p);
    }
    if (THREE.ShapeUtils.isClockWise(points) !== (ring === 0)) points.reverse();
    return points;
  });
  if (rings[0].length < 3) return null;
  if (rings[0].length >= 128) yield;
  const faces = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
  if (faces.length >= 128) yield;
  const count = rings.reduce((n, points) => n + points.length, 0);
  const pos = new Float32Array(count*3);
  let cursor = 0;
  for (const points of rings) for (const p of points) {
    pos[cursor++] = p.x;
    pos[cursor++] = p.y;
    cursor++;
  }

  // Self-touching outlines can span open water or streets. Restrict the
  // ray test to edges in the centroid's latitude band on large outlines.
  const outline = r[0];
  const bands = Array.from({ length: Math.min(64, Math.ceil(outline.length/128)) }, () => []);
  let min = Infinity, max = -Infinity;
  for (let i = 1; i < outline.length; i += 2) {
    min = Math.min(min, outline[i]);
    max = Math.max(max, outline[i]);
  }
  const scale = bands.length/(max-min || 1);
  const band = y => Math.max(0, Math.min(bands.length-1, Math.floor((y-min)*scale)));
  for (let i = 0; i < outline.length; i += 2) {
    const a = band(outline[i+1]), b = band(outline[i ? i-1 : outline.length-1]);
    for (let k = Math.min(a,b); k <= Math.max(a,b); k++) bands[k].push(i);
  }
  const index = count > 65535 ? new Uint32Array(3*faces.length) : new Uint16Array(3*faces.length);
  let length = 0;
  let tested = 0;
  for (const [a,b,c] of faces) {
    if (++tested % 256 === 0) yield;
    const x = (pos[3*a]+pos[3*b]+pos[3*c])/3;
    const y = (pos[3*a+1]+pos[3*b+1]+pos[3*c+1])/3;
    let inside = false;
    for (const i of bands[band(y)]) {
      const j = i ? i-2 : outline.length-2;
      const xi = outline[i], yi = outline[i+1], xj = outline[j], yj = outline[j+1];
      if ((yi > y) !== (yj > y) && x < ((xj-xi)*(y-yi))/(yj-yi)+xi) inside = !inside;
    }
    if (inside) {
      index[length++] = a;
      index[length++] = b;
      index[length++] = c;
    }
  }
  return { pos, idx:index.subarray(0, length) };
}

export function* landArrays(rows, THREE) {
  const parts = [], runs = [];
  let count = 0, length = 0;
  for (const { polygon, order } of rows) {
    const part = yield* landSteps(polygon, THREE);
    if (!part?.idx.length) continue;
    parts.push(part);
    runs.push({ order, start:length, end:length+part.idx.length });
    count += part.pos.length/3;
    length += part.idx.length;
    if (parts.length % 4 === 0) yield;
  }
  if (!length) return null;
  const pos = new Float32Array(count*3);
  const idx = count > 65535 ? new Uint32Array(length) : new Uint16Array(length);
  let offset = 0, cursor = 0;
  for (const part of parts) {
    pos.set(part.pos, offset*3);
    for (const i of part.idx) {
      idx[cursor++] = i + offset;
      if (cursor % 4096 === 0) yield;
    }
    offset += part.pos.length/3;
  }
  const rotation = new THREE.Matrix4().makeRotationX(-Math.PI/2);
  for (let i = 0; i < pos.length; i += 3072) {
    if (i) yield;
    new THREE.BufferAttribute(pos.subarray(i, i+3072), 3).applyMatrix4(rotation);
  }
  return { pos, idx, n:count, runs };
}
