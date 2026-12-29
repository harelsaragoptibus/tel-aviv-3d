import { shadowRegion } from './shadow-region.mjs?v=141';
import { uploadSpan } from './dynamic-buffers.mjs?v=141';
import * as THREE from 'three';
import { hillBall } from './hill.js?v=141';

// A moving camera can leave the visible instances unchanged. Only rewrite
// rows whose values changed, even when a simulation rebuilt its source batch.
function pack(target, source, rows, count) {
  if (!target || target.count < source.count) { // or the list has grown (near.js)
    // The initial bufferData sends the complete array and leaves queued
    // update ranges intact, so start tracking changes on the next draw.
    target = source.clone();
    for (let row = 0; row < count; row++) target.copyAt(row, source, rows[row]);
    return target;
  }
  const { array, itemSize } = target;
  let first = count, end = 0;
  for (let row = 0; row < count; row++) {
    const src = rows[row] * itemSize, dst = row * itemSize;
    for (let k = 0; k < itemSize; k++) {
      if (array[dst + k] === source.array[src + k]) continue;
      target.copyAt(row, source, rows[row]);
      first = Math.min(first, row);
      end = row + 1;
      break;
    }
  }
  uploadSpan(target, first, end);
  return target;
}

// Reuse a packed static tile while every point in its bounding sphere
// can move at most the guard distance toward the inside of each plane.
// For a point c+v, |v| <= r, the change is at most delta(c) + r*|dn|.
function covers(saved, planes, tile, guard) {
  if (saved.length !== planes.length) return false;
  for (let i = 0; i < planes.length; i++) {
    const a = saved[i], b = planes[i];
    const slack = guard + a.distanceToPoint(tile.center) - b.distanceToPoint(tile.center);
    if (slack < 0 || slack*slack < tile.radius*tile.radius*a.normal.distanceToSquared(b.normal)) return false;
  }
  return true;
}

function save(saved, planes) {
  for (let i = 0; i < planes.length; i++) (saved[i] ??= new THREE.Plane()).copy(planes[i]);
  saved.length = planes.length;
}

// The ball round each copy, worked out again only when the list changes.
const transform = new THREE.Matrix4(), one = new THREE.Sphere();
function spheres(batch, geometry, matrix, count, heightAt) {
  if (batch.balls && batch.ballsOf === matrix && batch.ballsAt === matrix.version && batch.ballsFor === geometry.boundingSphere && batch.ballsTo >= count) return batch.balls;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere;
  // The near shader moves leaves by at most .012 and .010 times
  // height on the two horizontal axes, before instance scaling.
  const pad = batch.near ? .016 * Math.max(0, sphere.center.y + sphere.radius) +
    Math.hypot(sphere.center.x, sphere.center.z) : 0;
  if (!batch.balls || batch.balls.length < 4 * count) batch.balls = new Float32Array(4 * Math.min(matrix.count, Math.ceil(count * 1.25)));
  const { balls } = batch;
  for (let i = 0; i < count; i++) {
    one.copy(sphere);
    one.radius += pad;
    transform.fromArray(matrix.array,16*i);
    // The same rigid lift used by the vertex shader is encoded in the
    // unused fourth row. Strip it before the Euclidean sphere transform.
    const lift=transform.elements[3]*1e6;
    transform.elements[3]=0;
    one.applyMatrix4(transform);
    one.center.y+=lift || (heightAt ? heightAt(one.center.x,-one.center.z) : 0);
    if(heightAt && !lift)one.radius+=Math.min(.6,one.radius*.06);
    one.center.toArray(balls, 4 * i);
    balls[4 * i + 3] = one.radius;
  }
  batch.ballsOf = matrix;
  batch.ballsAt = matrix.version;
  batch.ballsFor = sphere;
  batch.ballsTo = count;
  return balls;
}

// Compact only rigid, world-space batches with matrix and colour inputs,
// plus trees with a conservative wind margin. Restore every attribute and
// index before picking, distance-based model swaps or simulation updates.
// rigid: every batch without a bound of its own stands still in world space
export function closeVisibility(world, camera, sun, layers = [], fixtures = [], rigid = false, heightAt = null) {
  const heavy = g => (g.index?.count ?? g.attributes.position?.count ?? 0) > 2400;
  const batches = [];
  // The shadow maps come first and draw every row, the picture its own.
  const cameraOnly = batch => function(...a) {
    batch.mesh.count = batch.colorCount;
    batch.originalBefore.apply(batch.mesh, a);
  };
  function register(mesh) {
    const batch = { mesh, near: mesh.userData.kind === 'tree-near' };
    batch.cameraOnly = cameraOnly(batch);
    batches.push(batch);
  }
  const cached = fixtures.slice();
  world.traverse(m => {
    if (m.isInstancedMesh && m.userData.kind === 'tree' && m.frustumCulled && m.boundingSphere) {
      m.matrixAutoUpdate = false;
      cached.push(m);
      return;
    }
    if (m.isInstancedMesh && (m.userData.compact || (rigid && !m.frustumCulled && !m.userData.ride && !m.material.isShaderMaterial) || ['tree', 'tree-near', 'furniture', 'grounds', 'entrance'].includes(m.userData.kind))
        && !Object.values(m.geometry.attributes).some(a => a.isInstancedBufferAttribute)) register(m);
  });
  // Static world-space batches can span several city blocks. Their
  // instance IDs are also used for picking, so only change draw-time data.
  const fixed = [];
  for (const mesh of cached) {
    if (!mesh.isInstancedMesh || !mesh.frustumCulled || !mesh.count || mesh.material.isShaderMaterial ||
        Object.values(mesh.geometry.attributes).some(a => a.isInstancedBufferAttribute)) continue;
    if (mesh.boundingSphere === null) mesh.computeBoundingSphere();
    hillBall(mesh.boundingSphere, true);
    // Spread cache invalidations across frames on a steady pan or zoom.
    const batch = { mesh, fixed:true, view:[], shadow:[], guard:mesh.userData.kind === 'tree' ? 14 + fixed.length % 8 : 32 + fixed.length % 17 };
    batch.cameraOnly = cameraOnly(batch);
    fixed.push(batch);
    batches.push(batch);
  }
  const view = new THREE.Frustum(), vp = new THREE.Matrix4(), last = new THREE.Matrix4();
  const lastShadow = new THREE.Matrix4(), ball = new THREE.Sphere();
  const changed = [], saved = new THREE.Vector4();
  let wasStaticOnly = false, wasAlso = null, region, rows = new Uint32Array(0), casters = new Uint32Array(0);
  function prepare(staticOnly, firstFrame) {
    camera.updateMatrixWorld();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);

    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(vp);
    // More maps than the sun's may need casters: render.also is a ball round
    // what they cover. Its owner replaces the object when it moves the ball.
    const also = render.also;
    const moved = also !== wasAlso || staticOnly !== wasStaticOnly || !last.equals(vp) || !lastShadow.equals(sun.shadow.matrix);
    wasStaticOnly = staticOnly;
    wasAlso = also;
    if (moved) region = staticOnly ? null : shadowRegion(camera, sun.shadow, render.slack);
    const shadow = region ?? sun.shadow.getFrustum();
    for (const layer of layers) {
      if (moved) layer.prepare(view, shadow);
      layer.apply();
    }
    last.copy(vp);
    lastShadow.copy(sun.shadow.matrix);
    const fixedShadow = sun.shadow.getFrustum();
    // Use already warmed full buffers at handoff, then limit new packed
    // allocations. A deferred tile renders in full with its original rows.
    let newRows = firstFrame ? 0 : 4096;
    for (const batch of staticOnly ? fixed : batches) {
      const light = batch.fixed ? fixedShadow : shadow;
      const m = batch.mesh;
      // Far tiles already have a world-space bound. Let Three reject a
      // whole tile when neither pass needs it, without visiting each tree.
      const tile = m.frustumCulled && m.boundingSphere;
      if (!m.visible || (!batch.fixed && (m.count < (m.userData.grown || heavy(m.geometry) ? 1 : 8) || !m.instanceColor)) ||
          (tile && !view.intersectsSphere(tile) && !light.intersectsSphere(tile) && !also?.intersectsSphere(tile))) {
        batch.geometry = null;
        continue;
      }
      const { geometry, count, instanceMatrix, instanceColor } = m;
      const refresh = batch.fixed
        ? batch.also !== also || !covers(batch.view, view.planes, tile, batch.guard) || !covers(batch.shadow, fixedShadow.planes, tile, batch.guard)
        : moved;
      if (refresh || batch.geometry !== geometry || batch.count !== count ||
          batch.mv !== instanceMatrix.version || batch.cv !== instanceColor?.version) {
        if (batch.fixed) {
          if (!batch.matrices && newRows <= 0) {
            batch.geometry = null;
            continue;
          }
          save(batch.view, view.planes);
          save(batch.shadow, fixedShadow.planes);
        }
        batch.also = also;
        batch.geometry = geometry;
        batch.count = count;
        batch.mv = instanceMatrix.version;
        batch.cv = instanceColor?.version;
        const balls = spheres(batch, geometry, instanceMatrix, count, heightAt), extraRadius = (batch.guard ?? 0) + .05;
        if (rows.length < count) rows = new Uint32Array(Math.max(count, rows.length * 2));
        if (casters.length < count) casters = new Uint32Array(rows.length);
        let n = 0, extra = 0;
        for (let i = 0; i < count; ++i) {
          const x = balls[4*i], y = balls[4*i+1], z = balls[4*i+2], r = balls[4*i+3] + extraRadius;
          let seen = true;
          for (let k = 0; k < 6; k++) {
            const { normal, constant } = view.planes[k];
            if (normal.x*x + normal.y*y + normal.z*z + constant < -r) { seen = false; break; }
          }
          if (seen) { rows[n++] = i; continue; }
          if (!m.castShadow) continue;
          ball.center.set(x, y, z);
          ball.radius = r;
          if (m.castShadow && (light.intersectsSphere(ball) || also?.intersectsSphere(ball))) {
            casters[extra++] = i;
          }
        }
        // Three draws the depth pass first. Keep camera rows in original
        // order at the front, then append shadow-only rows for that pass.
        // Both passes share one upload. No shader uses these instance IDs.
        batch.colorCount = n;
        for (let i = 0; i < extra; ++i) rows[n++] = casters[i];
        batch.drawCount = n;
        if (n && batch.colorCount < count) {
          if (batch.fixed && !batch.matrices) newRows -= count;
          batch.matrices = pack(batch.matrices, instanceMatrix, rows, n);
          if (instanceColor) batch.colours = pack(batch.colours, instanceColor, rows, n);
        }
      }
      if (batch.colorCount === count) continue;
      changed.push(batch);
      m.userData.whole = batch; // for occlusion.mjs
      batch.originalMatrix = instanceMatrix;
      batch.originalColor = instanceColor;
      m.count = batch.drawCount;
      if (!m.count) m.visible = false;
      else {
        m.instanceMatrix = batch.matrices;
        if (instanceColor) m.instanceColor = batch.colours;
        if (batch.colorCount < batch.drawCount) {
          batch.originalBefore = m.onBeforeRender;
          m.onBeforeRender = batch.cameraOnly;
        }
      }
    }
  }
  function render(draw, staticOnly = false, firstFrame = false) {
    const map = sun.shadow.map, test = map?.scissorTest;
    if (map) saved.copy(map.scissor);
    try {
      prepare(staticOnly, firstFrame);
      if (map && region && !staticOnly) {
        map.scissor.copy(region.rect);
        map.scissorTest = true;
      }
      draw();
    } finally {
      if (map) {
        map.scissor.copy(saved);
        map.scissorTest = test;
      }
      for (const layer of layers) layer.restore();
      for (const b of changed) {
        if (b.originalBefore) {
          b.mesh.onBeforeRender = b.originalBefore;
          b.originalBefore = null;
        }
        b.mesh.visible = true;
        b.mesh.count = b.count;
        b.mesh.instanceMatrix = b.originalMatrix;
        b.mesh.instanceColor = b.originalColor;
        b.mesh.userData.whole = null;
      }
      changed.length = 0;
    }
  }
  render.also = null;
  render.slack = 0;
  render.register = register;
  return render;
}
