import { streetArrays, patterns } from './mesh-arrays.mjs?v=143';
import * as THREE from 'three';
import { Column } from './packed-columns.mjs?v=143';

// One position per corner for the station, fence and park tiles. The deck
// pass adjusts these points before expansion. Normals are calculated on
// the original double-precision triangles, before adjusting their height.
export class StreetSolids {
  constructor() {
    this.points = new Column(Float32Array, 10);
    this.normals = new Column(Float32Array, 10);
    this.colors = new Column(Float32Array, 10);
    this.counts = [];
    this.triangles = 0;
  }
  add(points, count, color) {
    this.counts.push(count);
    this.triangles += count;
    this.colors.push(color.r, color.g, color.b);
    for (const point of points) this.points.push(point[0], point[1], point[2]);
    const order = patterns[count];
    for (let i = 0; i < order.length; i += 3) {
      const a = points[order[i]], b = points[order[i+1]], d = points[order[i+2]];
      const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
      const vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2];
      const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
      const l = Math.hypot(x,y,z) || 1;
      this.normals.push(x/l, y/l, z/l);
    }
  }
  tri(a,b,c,color) { this.add([a,b,c], 1, color); }
  quad(a,b,c,d,color) { this.add([a,b,c,d], 2, color); }
  box(x, y, z0, z1, len, wid, a, color, slope = 0, lift = 0) {
    const ca = Math.cos(a), sa = Math.sin(a), L = len/2, W = wid/2;
    const p = (u,v,z) => [x + ca*u - sa*v, z, -(y + sa*u + ca*v)];
    this.add([
      p(-L,-W,z0), p(L,-W,z0), p(L,W,z0+lift), p(-L,W,z0+lift),
      p(-L,-W,z1), p(L,-W,z1), p(L,W,z1+slope), p(-L,W,z1+slope),
    ], z0 > .4 ? 12 : 10, color.isColor ? color : new THREE.Color(color));
  }
  seal() {
    this.counts = new Uint8Array(this.counts);
    this.normals = this.normals.finish();
    this.colors = this.colors.finish();
    this.points = this.points.finish();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.points, 3));
    g.computeBoundingSphere();
    return g;
  }
  // Market bins can also contain a time-dependent visibility callback.
  input() {
    const { triangles, points, counts, normals, colors } = this;
    return { triangles, points, counts, normals, colors };
  }
  *expand(sphere) {
    return this.finish(yield* streetArrays(this), sphere);
  }
  finish({ pos, normal, rgb }, sphere) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.boundingSphere = sphere;
    return g;
  }
}
