import * as THREE from 'three';

import { normalArray } from './mesh-arrays.mjs?v=142';

export function* flatNormals(g, upward = false) {
  const out = yield* normalArray(g.attributes.position.array, upward);
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

export function* positionBox(pos) {
  const box = new THREE.Box3();
  const { min, max } = box;
  for (let i = 0; i < pos.length; i += 3) {
    if (i && i % 6144 === 0) yield;
    const x = pos[i], y = pos[i+1], z = pos[i+2];
    min.x = Math.min(x,min.x); max.x = Math.max(x,max.x);
    min.y = Math.min(y,min.y); max.y = Math.max(y,max.y);
    min.z = Math.min(z,min.z); max.z = Math.max(z,max.z);
  }
  return box;
}

// Compute the same sort center and culling radius as Three, before the first draw.
export function* finishBounds(g) {
  const p = g.attributes.position.array;
  const box = g.boundingBox || (yield* positionBox(p));
  const sphere = new THREE.Sphere();
  const center = box.getCenter(sphere.center);
  let radiusSq = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (i && i % 6144 === 0) yield;
    const x = p[i]-center.x, y = p[i+1]-center.y, z = p[i+2]-center.z;
    radiusSq = Math.max(radiusSq, x*x+y*y+z*z);
  }
  sphere.radius = Math.sqrt(radiusSq);
  g.boundingSphere = sphere;
  return g;
}
