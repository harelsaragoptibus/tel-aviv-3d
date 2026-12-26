// For unindexed triangle lists only. Preserve the Float32 rounding between
// cross product and normalization in BufferGeometry.computeVertexNormals.
export function* normalArray(p, upward = false) {
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 9) {
    if (i && i % (512*9) === 0) yield;
    const x = p[i+6]-p[i+3], y = p[i+7]-p[i+4], z = p[i+8]-p[i+5];
    const u = p[i]-p[i+3], v = p[i+1]-p[i+4], w = p[i+2]-p[i+5];
    const a = Math.fround(y*w-z*v), b = Math.fround(z*u-x*w), c = Math.fround(x*v-y*u);
    const scale = 1 / (Math.sqrt(a*a+b*b+c*c) || 1);
    const sign = upward && Math.fround(b*scale) < 0 ? -scale : scale;
    for (let j = i; j < i+9; j += 3) {
      out[j] = a*sign;
      out[j+1] = b*sign;
      out[j+2] = c*sign;
    }
  }
  return out;
}

export function* landmarkArrays({ pos, c }) {
  const color = new Float32Array(pos.length);
  for (let i = 0; i < c.length; i += 3) {
    if (i && i % 1536 === 0) yield;
    for (let j = 3*i; j < 3*i+9; j += 3) {
      color[j] = c[i];
      color[j+1] = c[i+1];
      color[j+2] = c[i+2];
    }
  }
  return { pos, color, normal:yield* normalArray(pos) };
}

const faces = [
  4,5,6, 4,6,7, 0,1,5, 0,5,4, 1,2,6, 1,6,5,
  2,3,7, 2,7,6, 3,0,4, 3,4,7, 3,2,1, 3,1,0,
];
const quad = [0,1,2, 0,2,3], triangle = [0,1,2];
export const patterns = { 1:triangle, 2:quad, 10:faces.slice(0,30), 12:faces };

export function* streetArrays({ triangles, points, counts, normals, colors }) {
  const pos = new Float32Array(triangles*9), normal = new Float32Array(pos.length);
  const rgb = new Float32Array(pos.length);
  let start = 0, j = 0, n = 0;
  for (let i = 0; i < counts.length; i++) {
    if (i && i % 64 === 0) yield;
    const count = counts[i], order = patterns[count];
    for (let k = 0; k < order.length; k++) {
      const p = start+order[k]*3;
      for (let axis = 0; axis < 3; axis++, j++) {
        pos[j] = points[p+axis];
        normal[j] = normals[n+axis];
        rgb[j] = colors[i*3+axis];
      }
      if (k%3 === 2) n += 3;
    }
    start += count === 1 ? 9 : count === 2 ? 12 : 24;
  }
  return { pos, normal, rgb };
}

export function* bridgeArrays({ points, colors, flat }) {
  const pos = new Float32Array(points.length / 12 * 18);
  const rgb = colors.length ? new Uint8Array(pos.length) : null;
  const order = [0, 3, 6, 0, 6, 9];
  for (let i = 0, j = 0, k = 0; i < points.length; i += 12, k += 3) {
    if (i && i % 3072 === 0) yield;
    for (let corner = 0; corner < 6; corner++) {
      const p = i + order[corner];
      for (let axis = 0; axis < 3; axis++, j++) {
        pos[j] = points[p + axis];
        if (rgb) rgb[j] = colors[k + axis];
      }
    }
  }
  return { pos, rgb, normal:yield* normalArray(pos, flat) };
}
