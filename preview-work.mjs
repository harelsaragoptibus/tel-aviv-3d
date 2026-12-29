// Give the requested map tile a short head start. If its manifest
// stalls, release the survey downloads anyway. Geometry setup waits
// for the interactive scene, with a separate fallback on failure.
export function beginPreview(start, warn, timeout = 1500, headStart = 120) {
  let release, timer;
  const requested = new Promise(resolve => {
    const alarm = setTimeout(resolve, headStart);
    release = () => { clearTimeout(alarm); resolve(); };
  });
  const fallback = new Promise(resolve => { timer = setTimeout(resolve, timeout); });
  const ready = Promise.race([Promise.resolve().then(() => start(release)).catch(warn), fallback])
    .finally(() => { clearTimeout(timer); release(); });
  return { requested, ready };
}

// Exact upper bounds. A repeated corner can leave unused space at
// the end, so expose only the part that was written. Bays and floors
// are integers. The fourth colour byte controls the width of glazing.
export function previewGeometry(data, q, c) {
  let vertices = 0, indices = 0;
  for (const b of data.buildings) {
    vertices += b[2].length / 2 * 5;
    indices += b[2].length * 3 + b[3].length;
  }
  for (const r of data.roads) {
    const n = Math.max(0, r[1].length / 2 - 1);
    vertices += n * 8; indices += n * 12;
  }
  const pos = new Float32Array(vertices * 3), uv = new Int16Array(vertices * 2);
  const color = new Uint8ClampedArray(vertices * 4);
  const ids = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const streets = [];
  let n = 0, m = 0;
  function point(x, y, z, u = -1, v = -1, glazing = 0) {
    pos[3*n] = x; pos[3*n+1] = z; pos[3*n+2] = -y;
    uv[2*n] = u; uv[2*n+1] = v;
    color[4*n] = c.r * 255; color[4*n+1] = c.g * 255; color[4*n+2] = c.b * 255; color[4*n+3] = glazing;
    ++n;
  }
  function quad() {
    ids[m++] = n-4; ids[m++] = n-3; ids[m++] = n-2;
    ids[m++] = n-4; ids[m++] = n-2; ids[m++] = n-1;
  }
  for (const [height, roof, ring, faces] of data.buildings) {
    const h = height / 10, start = n;
    c.setHex(roof);
    for (let i = 0; i < ring.length; i += 2) point(ring[i] / q, ring[i+1] / q, h);
    for (const j of faces) ids[m++] = start + j;
    const variety = ((ring[0]*13 ^ ring[1]*31) & 255) / 255;
    const tall = h > 34, glazing = tall ? 218 + variety * 37 : 60 * variety;
    const floors = Math.max(1, Math.round(h / 3.2));
    const paint = tall ? (variety < .65 ? 0xf1f0e9 : 0xd4dedf) :
      (variety < .22 ? 0xe3d0b7 : variety < .56 ? 0xeee5d5 : 0xf8f5ec);
    c.setHex(paint);
    const red = c.r, green = c.g, blue = c.b;
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, x = ring[i] / q, y = ring[i+1] / q;
      const X = ring[j] / q, Y = ring[j+1] / q, len = Math.hypot(X - x, Y - y);
      if (!len) continue;
      // Survey rings run counterclockwise in east/north coordinates.
      // A southwest sun lights the south and west fronts, with cool
      // skylight on the opposite sides.
      const direct = Math.max(0, ((X - x) * .78 - (Y - y) * .625) / len);
      c.r = red * (.405 + .65 * direct);
      c.g = green * (.448 + .58 * direct);
      c.b = blue * (.517 + .46 * direct);
      const bays = Math.max(1, Math.round(len / (tall ? 3.25 : 3)));
      point(x, y, 0, 0, 0, glazing); point(X, Y, 0, bays, 0, glazing);
      point(X, Y, h, bays, floors, glazing); point(x, y, h, 0, floors, glazing);
      quad();
    }
  }
  for (const [width, path, name] of data.roads) {
    let longest = 0, label;
    for (let i = 2; i < path.length; i += 2) {
      const x = path[i-2] / q, y = path[i-1] / q, X = path[i] / q, Y = path[i+1] / q;
      const len = Math.hypot(X - x, Y - y);
      if (!len) continue;
      const dx = (y - Y) / len, dy = (X - x) / len;
      for (let edge = 2; edge >= 0; edge -= 2) {
        const w = width / 8 + edge, z = edge ? .05 : .1;
        c.setHex(edge ? 0xd5ccbb : 0x676d72);
        point(x + w*dx, y + w*dy, z); point(X + w*dx, Y + w*dy, z);
        point(X - w*dx, Y - w*dy, z); point(x - w*dx, y - w*dy, z);
        quad();
      }
      if (name && len > longest) {
        longest = len;
        label = { x:(x+X)/2, y:(y+Y)/2, name, weight:width * len };
      }
    }
    if (label) streets.push(label);
  }
  return { pos:pos.subarray(0,3*n), uv:uv.subarray(0,2*n), color:color.subarray(0,4*n), ids:ids.subarray(0,m), streets };
}
