import {bridgeFinish} from './projected-detail.mjs?v=142';
import { bridgeArrays } from './mesh-arrays.mjs?v=142';
import * as THREE from 'three';
import { Column } from './packed-columns.mjs?v=142';

// Store each corner once and each colour once per quad. Recreate the original
// six vertices so non-planar quads keep both of their flat face normals.
export class BridgeTile {
  constructor(m, near) {
    this.m = m;
    this.near = near;
    this.points = new Column(Float32Array);
    this.colors = new Column(Uint8Array);
    this.flat = /asphalt|ballast|soil|verge|pavers/.test(m);
  }

  quad(a, b, c, d, color) {
    for (const q of [a, b, c, d]) this.points.push(q[0], q[2], -q[1]);
    if (color) this.colors.push(Math.round(color[0] * 255), Math.round(color[1] * 255), Math.round(color[2] * 255));
  }

  seal() {
    this.points = this.points.finish();
    this.colors = this.colors.finish();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.points, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    this.bounds = g.boundingBox;
    this.sphere = g.boundingSphere;
  }

  *expand() {
    return this.finish(yield* bridgeArrays(this));
  }
  finish({ pos, rgb, normal }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (rgb) g.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.boundingSphere = this.sphere;
    return this.m==='solid'&&!this.near?bridgeFinish(g):g;
  }
}
