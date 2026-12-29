import {includesBall,includesBox} from './elevation-range.mjs?v=143';
import * as THREE from 'three';
import { hillBall, hillBox } from './hill.js?v=143';

// Project the complete camera frustum into the directional light's texture.
// Its convex hull covers every visible receiver at every height. Include
// the normal offset and PCF neighbours before clipping to the map.
function hull(points) {
  const edge = (a, b, c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
  function chain(rows) {
    const result = [];
    for (const p of rows) {
      while (result.length >= 2 && edge(result.at(-2), result.at(-1), p) <= 0) result.pop();
      result.push(p);
    }
    result.pop();
    return result;
  }
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  return chain(points).concat(chain(points.reverse()));
}

function clip(poly, axis, limit, sign) {
  const out = [];
  let a = poly.at(-1);
  for (const b of poly) {
    const da = sign * (a[axis] - limit), db = sign * (b[axis] - limit);
    if ((da < 0) !== (db < 0)) out.push(a.clone().lerp(b, da / (da - db)));
    if (db >= 0) out.push(b);
    a = b;
  }
  return out;
}

// slack: metres to spare, for a map that has to last while the camera turns.
export function shadowRegion(camera, shadow, slack = 0) {
  const light = shadow.camera;
  const width = light.right - light.left, height = light.top - light.bottom;
  const sx = shadow.mapSize.x, sy = shadow.mapSize.y;
  const pad = Math.abs(shadow.normalBias) + 4 * Math.max(width / sx, height / sy) + slack;
  const points = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const p = new THREE.Vector3(x, y, z).unproject(camera).applyMatrix4(shadow.matrix);
    points.push(new THREE.Vector2(p.x, p.y));
  }
  const edges = hull(points);
  let poly = edges;
  for (const [axis, d] of [['x', pad / width], ['y', pad / height]]) {
    poly = clip(poly, axis, -d, 1);
    poly = clip(poly, axis, 1+d, -1);
  }
  if (!poly.length) return null;
  const box = new THREE.Box2().setFromPoints(poly).expandByVector(new THREE.Vector2(pad / width, pad / height));
  const x0 = Math.max(0, Math.floor(box.min.x * sx)), x1 = Math.min(sx, Math.ceil(box.max.x * sx));
  const y0 = Math.max(0, Math.floor(box.min.y * sy)), y1 = Math.min(sy, Math.ceil(box.max.y * sy));
  if (x0 >= x1 || y0 >= y1) return null;

  // Extend each edge of the projected hull along the sun rays. A caster
  // outside one of these planes cannot reach the visible part of the map.
  const planes = [], e = shadow.matrix.elements;
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i], b = edges[(i + 1) % edges.length];
    const u = a.y - b.y, v = b.x - a.x;
    if (!u && !v) continue;
    const plane = new THREE.Plane().setComponents(
      u*e[0] + v*e[1], u*e[4] + v*e[5], u*e[8] + v*e[9],
      u*(e[12] - a.x) + v*(e[13] - a.y)).normalize();
    // Keep a guard band for geometry near a clipped edge.
    plane.constant += pad + 6;
    planes.push(plane);
  }
  const full = shadow.getFrustum();
  return {
    rect: new THREE.Vector4(x0, y0, x1-x0, y1-y0),
    intersectsBox(flat) {
      const box = hillBox(flat);
      if (!includesBox(full,box)) return false;
      for (const p of planes) {
        const { x, y, z } = p.normal;
        if (x*(x > 0 ? box.max.x : box.min.x) + y*(y > 0 ? box.max.y : box.min.y) +
            z*(z > 0 ? box.max.z : box.min.z) + p.constant < 0) return false;
      }
      return true;
    },
    intersectsSphere(flat) {
      const sphere = hillBall(flat);
      if (!includesBall(full,sphere)) return false;
      for (const p of planes) if (p.distanceToPoint(sphere.center) < -sphere.radius) return false;
      return true;
    },
  };
}
