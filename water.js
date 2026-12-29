import { swimmingSurface } from './pool-finish.js?v=142';
// Pools, ponds, fountains and planted basins, each drawn as what the aerial photograph shows (pools.json), not as a blue patch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const inP = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
export function createWater(ctx) { // { world, Lit, lowq, areas, kinds: { index: [kind, dx, dy] } }
  const surf = { pool: [], fountain: [], pond: [], bed: [], dry: [] }, rims = [], pads = [], reeds = [], jets = [], flowers = [], log = {};
  const ring = (p, h, w, y0, c) => { // a coping stone of width w round the outline, its top at y0 + h
    const n = p.length, off = (d) => p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; let x1 = q[0] - a[0], y1 = q[1] - a[1], x2 = b[0] - q[0], y2 = b[1] - q[1]; const l1 = Math.hypot(x1, y1) || 1, l2 = Math.hypot(x2, y2) || 1; const nx = y1 / l1 + y2 / l2, ny = -x1 / l1 - x2 / l2, l = Math.hypot(nx, ny) || 1, m = Math.min(1.6, 2 / l); return [q[0] + (nx / l) * d * m, q[1] + (ny / l) * d * m]; });
    const I = p, O = off(w), pos = [], col = [], C = new THREE.Color(c); const quad = (a, b, d, e) => { for (const q of [a, b, d, a, d, e]) { pos.push(...q); col.push(C.r, C.g, C.b); } };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, t = y0 + h; quad([I[i][0], t, -I[i][1]], [O[i][0], t, -O[i][1]], [O[j][0], t, -O[j][1]], [I[j][0], t, -I[j][1]]); quad([O[i][0], 0, -O[i][1]], [O[j][0], 0, -O[j][1]], [O[j][0], t, -O[j][1]], [O[i][0], t, -O[i][1]]); quad([I[j][0], 0, -I[j][1]], [I[i][0], 0, -I[i][1]], [I[i][0], t, -I[i][1]], [I[j][0], t, -I[j][1]]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); rims.push(g);
  };
  const face = (p, y, list) => { let g; try { g = new THREE.ShapeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1])))); } catch { return; } g.deleteAttribute('uv'); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); list.push(g); };
  const scatter = (p, per, seed, f) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } const N = Math.min(900, Math.ceil((x1 - x0) * (y1 - y0) / per)); for (let i = 0; i < N; i++) { const x = x0 + rnd(seed + i * 2.3) * (x1 - x0), y = y0 + rnd(seed + i * 3.7 + 0.5) * (y1 - y0); if (inP(x, y, p)) f(x, y, i); } };
  for (const [idx, [kind, dx, dy]] of Object.entries(ctx.kinds)) {
    if(ctx.raised?.has(+idx))continue; // its owner draws the water on the terrace
    const a = ctx.areas[idx]; if (!a) continue; let p = []; for (let i = 0; i < a.r[0].length; i += 2) p.push([a.r[0][i] + dx, a.r[0][i + 1] + dy]); if (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05) p.pop(); if (p.length < 3) continue;
    let A = 0, cx = 0, cy = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; A += q[0] * r[1] - r[0] * q[1]; cx += q[0] / p.length; cy += q[1] / p.length; }); if (A < 0) p.reverse(); A = Math.abs(A) / 2; log[kind] = (log[kind] || 0) + 1;
    const shrink = (k) => p.map((q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k]), sd = +idx;
    if (kind === 'pool') { ring(p, 0.12, 1.3, 0, 0xd9d3c6); face(p, 0.1, surf.pool); }
    else if (kind === 'fountain') { ring(p, 0.45, 0.45, 0, 0xcfcabf); face(p, 0.34, surf.fountain); const R = Math.sqrt(A / Math.PI), k = Math.max(5, Math.min(18, Math.round(R * 2))); for (let i = 0; i < k; i++) jets.push([cx + Math.cos(i / k * 6.283) * R * 0.45, cy + Math.sin(i / k * 6.283) * R * 0.45, 0.7 + R * 0.09]); jets.push([cx, cy, 1.2 + R * 0.2]); }
    else if (kind === 'basin') { ring(p, 0.42, 0.95, 0, 0xc6bfb1); face(p, 0.3, surf.pond); scatter(p, 0.22, sd, (x, z, i) => { if (Math.hypot(x - cx, z - cy) > 0.8 && rnd(Math.floor(x / 1.7) * 7.1 + Math.floor(z / 1.7) * 3.3 + sd) < 0.72) { pads.push([x, 0.315, z, 0.14 + rnd(i) * 0.17]); if (rnd(i + 0.3) < 0.05) flowers.push([x, 0.35, z, 0.12]); } }); jets.push([cx, cy, 1.15]); } // a low round stone basin full of lily pads, one soft jet: Bialik Square, the Founders' pool
    else if (kind === 'kinetic') { const c = [-1819.2, -1056.2], q = Array.from({ length: 48 }, (_, i) => [c[0] + Math.cos(i * 0.1309) * 8.4, c[1] + Math.sin(i * 0.1309) * 8.4]); face(q, 0.36, surf.fountain); for (let i = 0; i < 20; i++) jets.push([c[0] + Math.cos(i * 0.31416) * 4.3, c[1] + Math.sin(i * 0.31416) * 4.3, 0.75 + 0.3 * rnd(i)]); } // Dizengoff Square: the drum itself stands in app.js
    else if (kind === 'lily' || kind === 'island' || kind === 'pond') {
      const built = p.length < 9 || A < 330; if (built) ring(p, 0.38, 0.42, 0, 0xbdb5a5); const y = built ? 0.26 : 0.09; face(p, y, surf.pond);
      if (kind === 'island') { const q = shrink(0.66); ring(q, y + 0.12, 0.08, 0, 0x6d6658); face(q, y + 0.1, surf.bed); scatter(q, 0.16, sd, (x, z, i) => reeds.push([x, y + 0.1, z, 0.35 + rnd(i) * 0.3])); scatter(p, 1.6, sd + 9, (x, z, i) => { if (!inP(x, z, q)) pads.push([x, y + 0.015, z, 0.16 + rnd(i) * 0.16]); }); }
      else if (kind === 'lily') scatter(p, 0.55, sd, (x, z, i) => { const c = rnd(Math.floor(x / 2.6) * 7.1 + Math.floor(z / 2.6) * 3.3 + sd); if (c < 0.55) { pads.push([x, y + 0.015, z, 0.15 + rnd(i) * 0.2]); if (rnd(i + 0.3) < 0.09) flowers.push([x, y + 0.05, z, 0.13]); } else if (c > 0.86) reeds.push([x, y, z, 0.6 + rnd(i) * 0.6]); });
    }
    else if (kind === 'bed') { ring(p, 0.3, 0.25, 0, 0xb7ae9c); face(p, 0.24, surf.bed); scatter(p, 0.2, sd, (x, z, i) => reeds.push([x, 0.22, z, 0.3 + rnd(i) * 0.4])); }
    else { ring(p, 0.06, 0.4, 0, 0xc6bfb0); face(p, 0.05, surf.dry); }
  }
  const time = { value: 0 };
  const wet = (mat,body) => swimmingSurface(mat,body,time,ctx.lowq);
  const near = 'float nr = 1.0 - smoothstep(60.0, 260.0, length(vWP - cameraPosition));';
  const P = ctx.lowq ? {} : { roughness: 0.07, metalness: 0 };
  const M = {
    pool: wet(new ctx.Lit({ color: new THREE.Color().setRGB(0.026, 0.249, 0.35, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, ...P }), `${near} diffuseColor.rgb *= 0.86 + 0.3 * wC(p * 0.9) * nr; vec2 g = abs(fract(p * 2.0) - 0.5); diffuseColor.rgb *= 1.0 - 0.10 * nr * smoothstep(0.46, 0.49, max(g.x, g.y));`),
    fountain: wet(new ctx.Lit({ color: new THREE.Color().setRGB(0.07, 0.30, 0.38, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, ...P }), `${near} diffuseColor.rgb *= 0.82 + 0.45 * wC(p * 1.4) * nr;`),
    pond: wet(new ctx.Lit({ color: new THREE.Color().setRGB(0.040, 0.062, 0.044, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, ...P }), 'diffuseColor.rgb *= 0.8 + 0.35 * sin(p.x * 0.7) * sin(p.y * 0.9 + 1.0);'),
    bed: new ctx.Lit({ color: new THREE.Color().setRGB(0.055, 0.075, 0.022, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }), dry: new ctx.Lit({ color: new THREE.Color().setRGB(0.36, 0.33, 0.28, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }),
  };
  const put = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.kind = 'area'; o.userData.noPhoto = true; ctx.world.add(o); return o; };
  for (const k in surf) if (surf[k].length) put(mergeGeometries(surf[k]), M[k]);
  if (rims.length) put(mergeGeometries(rims), new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }));
  const o = new THREE.Object3D(), many = (geo, mat, list, f) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => { o.rotation.set(0, rnd(i) * 6.28, 0); f(q, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; m.raycast = () => {}; m.userData.noPhoto = true; m.computeBoundingSphere(); ctx.world.add(m); return m; };
  const pad = new THREE.CircleGeometry(1, 9, 0.25, 5.8); pad.rotateX(-Math.PI / 2);
  many(pad, new ctx.Lit({ color: new THREE.Color().setRGB(0.075, 0.15, 0.035, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }), pads, ([x, y, z, s], i) => { o.position.set(x, y + (i % 5) * 0.002, -z); o.scale.setScalar(s); });
  const blade = (a, t) => { const g = new THREE.BufferGeometry(), c = Math.cos(a), s = Math.sin(a); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.05 * c, 0, -0.05 * s, 0.05 * c, 0, 0.05 * s, t * s, 1, -t * c], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g; };
  many(mergeGeometries([0, 1, 2, 3, 4, 5, 6].map((i) => blade(i * 0.9, 0.12 + 0.07 * i))), new ctx.Lit({ color: new THREE.Color().setRGB(0.09, 0.155, 0.04, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }), reeds, ([x, y, z, h]) => { o.position.set(x, y, -z); o.scale.set(h * 0.9 + 0.35, h, h * 0.9 + 0.35); });
  many(new THREE.IcosahedronGeometry(1, 0), new ctx.Lit({ color: 0xf3dbe6 }), flowers, ([x, y, z, s]) => { o.position.set(x, y, -z); o.scale.set(s, s * 0.6, s); });
  const jet = many(new THREE.CylinderGeometry(0.02, 0.11, 1, 6, 1, true).translate(0, 0.5, 0), new ctx.Lit({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), jets, ([x, y, h]) => { o.position.set(x, 0.33, -y); o.scale.set(1, h, 1); });
  return { log, poolFinish:M.pool, basinFinish:M.pond, tick(t) { time.value = t; if (jet) jet.material.opacity = 0.5 + 0.08 * Math.sin(t * 9); } };
}
