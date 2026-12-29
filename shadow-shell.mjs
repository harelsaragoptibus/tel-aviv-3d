import { packSkin } from './horizon-skin.mjs?v=141';
// Geometry for the 5.2 km shadow and distant skyline. Use separate
// meshes to share the geometry. A tile can be evicted while the
// sun can still cast its shadow into a visible street. No facade attributes,
// decoration, streaming dependencies or second elevation lookup are needed.
//
// All coordinates are relative to the centre of the 900 m building tile.
// A 1/16 m grid is much finer than the wide map's 1.7 m texels.
export const UNITS = 16;
export function shadowShell(buildings, centre, T) {
  const { cx, cy } = centre;
  const shells = [];
  let count = 0, indices = 0, extent = 0;
  for (const [number,b] of buildings.entries()) {
    if (b.hidden) continue;
    const lift = b.lift || 0;
    for (const v of b.volumes) {
      const ring = v.pts, top = v.p1 || ring, n = ring.length;
      if (n < 3 || top.length !== n || !(v.y1 > v.y0)) continue;
      const outline = new Array(n);
      for (let i=0; i<n; i++) {
        outline[i] = new T.Vector2(top[i][0],top[i][1]);
        extent = Math.max(extent,Math.abs(top[i][0]-cx),Math.abs(top[i][1]-cy),
          Math.abs(ring[i][0]-cx),Math.abs(ring[i][1]-cy));
      }
      const bottom = v.y0 + lift, roof = v.y1 + lift;
      extent = Math.max(extent,Math.abs(bottom),Math.abs(roof));
      const faces = T.ShapeUtils.triangulateShape(outline, []);
      shells.push({ ring, top, bottom, roof, faces, number, volume:v });
      count += 2*n;
      indices += n*6 + faces.length*3;
    }
  }
  // Unusually large outlying footprints retain full precision.
  const Position = extent * UNITS < 32767 ? Int16Array : Float32Array;
  const Index = count < 65536 ? Uint16Array : Uint32Array;
  const shadowPositions = new Position(count*3), shadowIndices = new Index(indices);
  let offset=0, next=0;
  const point = (q,h) => {
    shadowPositions[offset++] = Math.round((q[0]-cx)*UNITS);
    shadowPositions[offset++] = Math.round(h*UNITS);
    shadowPositions[offset++] = Math.round((cy-q[1])*UNITS);
  };
  const triangle = (a,b,c) => {
    shadowIndices[next++] = a;
    shadowIndices[next++] = b;
    shadowIndices[next++] = c;
  };
  for (const { ring, top, bottom, roof, faces } of shells) {
    const base = offset/3;
    for (let i=0; i<ring.length; i++) {
      point(ring[i],bottom);
      point(top[i],roof);
      const a = base+2*i, b = base+2*((i+1)%ring.length);
      triangle(a,b,b+1);
      triangle(a,b+1,a+1);
    }
    for (const [a,b,c] of faces) triangle(base+2*a+1,base+2*b+1,base+2*c+1);
  }
  return { shadowPositions, shadowIndices, ...packSkin(buildings, shells, count) };
}
