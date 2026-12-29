// Near detail of the phone edition: the street in front of the viewer as the full map draws it. Squares of 128 m, baked from the full map
// (scripts/phone_bake.mjs, phone_shell.mjs, phone_pack.mjs), are fetched and built by phone-near-worker.js and kept only around the view.
// Walls are the full map's own wall geometry under the full map's own wall shader; everything small is one mesh per square.
// Heights are metres above the sea; three.js (x, height, -y). A mesh of a square counts in centimetres from the middle of the square.
import { createNearLife } from './phone-near-life.js?v=143';
import { wallShader, groundShader, SOLID, SHEER, DEPTH } from './phone-near-skin.js?v=143';

const T = 128, V = '?v=3', // raise V after every bake: kits and squares belong together
  STEP = .01, FALL = .02; // metres: the square, a step of a mesh, a step of the heights

export async function createNear(ctx) {
  const { THREE, scene, camera, renderer, light } = ctx, { U, lit } = light, url = (f) => new URL(f, import.meta.url).href;
  const worker = new Worker(url('phone-near-worker.js' + V), { type: 'module' }), cells = new Map(), waiting = new Map(), failed = new Map(), todo = [];
  let level = ctx.level || 0, dead = false, known = null, view = { x: 1e9, y: 0, dist: 1e9 }, bytes = 0, on = false, answer;

  // ---- what all squares share
  const first = new Promise((ok, no) => { answer = [ok, no]; });
  worker.onerror = (e) => { answer[1](Error(e.message || 'near worker')); }; worker.postMessage({ shared: url('phone/near.bin' + V), base: url('phone/n/'), tail: '.bin' + V });
  const picture = async (f) => { for (let i = 0; ; i++) try { const r = await fetch(url(f)); if (!r.ok) throw Error(f + ' ' + r.status); return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 600 * 2 ** i)); } };
  worker.onmessage = ({ data }) => { if ('shared' in data) return data.shared ? answer[0](data.shared) : answer[1](Error(data.error)); arrived(data); };
  const layersOf = async (f) => { const im = await picture(f), S = im.width, n = im.height / S, cv = document.createElement('canvas'); cv.width = S; cv.height = im.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); im.close(); const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, S, S * n).data.buffer), S, S, n); cv.width = cv.height = 0; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = level ? 1 : 4; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t; };
  let share, matC, matN; const SCANS = { uSC: { value: null }, uSN: { value: null }, uScan: { value: 0 } }; try { [share, matC, matN] = await Promise.all([first, layersOf('phone/near_c.webp' + V), layersOf('phone/near_n.webp' + V)]); } catch (e) { worker.terminate(); throw e; }
  known = new Set(share.cells.split(' ')); const table = (a, [w, h], f) => { const t = new THREE.DataTexture(a, w, h, f); t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const none = table(new Uint8Array([128, 128, 128, 255]), [1, 1], THREE.RGBAFormat), W = { uTw: { value: table(share.tw, share.sz.tw, THREE.RGBAFormat) }, uFront: { value: table(share.front, share.sz.front, THREE.RedFormat) }, uMC: { value: matC }, uMN: { value: matN }, uMOn: { value: 1 }, uSn: { value: new THREE.Vector4() }, uAll: light.uMap || { value: none }, uFSky: { value: new THREE.Color() }, uPhMap: { value: none }, ...SCANS };
  { const one = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); one.needsUpdate = true; SCANS.uSC.value = SCANS.uSN.value = one; if (!level) (async () => { try { const [c, n] = [await layersOf('phone/scan_c.jpg?v=1'), await layersOf('phone/scan_n.jpg?v=1')]; if (dead) return; SCANS.uSC.value = c; SCANS.uSN.value = n; SCANS.uScan.value = 1; ctx.invalidate(); } catch (e) { console.warn('near: scans', e); } })(); } // the street stands first, its skin sharpens a moment later
  const mats = { wall: new THREE.ShaderMaterial({ ...wallShader(share.glsl, light), lights: true, side: THREE.DoubleSide, uniforms: lit(W) }), solid: new THREE.ShaderMaterial({ ...SOLID(light), lights: true, side: THREE.DoubleSide, uniforms: lit(W) }), sheer: new THREE.ShaderMaterial({ ...SHEER(light), lights: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: lit(W) }) };
  const under = { ...groundShader(light), lights: true, uniforms: lit(W) }; mats.ground = new THREE.ShaderMaterial({ ...under, depthWrite: false });
  const veil = new THREE.ShaderMaterial({ ...DEPTH, colorWrite: false }); // on a hill: hides what stands behind it, once all the ground is painted
  const depth = new THREE.ShaderMaterial({ ...DEPTH, side: THREE.DoubleSide }), group = new THREE.Group(); group.name = 'near'; group.matrixAutoUpdate = false; scene.add(group);
  const life = await createNearLife(ctx, { group, share, W, url, picture, cells, version: V }); const sunny = () => { W.uSn.value.set(U.uSun.value.x, U.uSun.value.y, U.uSun.value.z, 0); W.uFSky.value.copy(U.uHor.value).multiplyScalar(.6); }; sunny();

  function land(q, X, Y) { const m = solid(q, mats.ground, X, Y, false); m.renderOrder = -16.5; if (q.steep) { const v = new THREE.Mesh(m.geometry, veil); v.renderOrder = -15; m.add(v); } return m; } // painted from far to near without depth: paint, kerbs and paving cannot flicker
  function solid(q, mat, X, Y, cast) {
    const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(q.P, 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('aE', new THREE.InterleavedBufferAttribute(ib, 1, 3)); g.setAttribute('aC', new THREE.BufferAttribute(q.C, 4, true)); g.setIndex(new THREE.BufferAttribute(q.I, 1)); return meshOf(g, mat, X, Y, cast, q.P.byteLength + q.C.byteLength + q.I.byteLength, q.ball);
  }
  function walls(q, X, Y) {
    const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(q.P, 4), b = new THREE.InterleavedBuffer(q.B, 16); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('aE', new THREE.InterleavedBufferAttribute(ib, 1, 3)); g.setAttribute('aW', new THREE.BufferAttribute(q.W, 4)); g.setAttribute('aInfo', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aNr', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('aDoor', new THREE.InterleavedBufferAttribute(b, 4, 8)); g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(b, 4, 12, true)); g.setIndex(new THREE.BufferAttribute(q.I, 1)); return meshOf(g, mats.wall, X, Y, true, q.P.byteLength + q.W.byteLength + q.B.byteLength + q.I.byteLength, q.ball);
  }
  function meshOf(g, mat, X, Y, cast, n, [cx, cy, cz, r]) { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r); const m = new THREE.Mesh(g, mat); m.position.set(X, 0, -Y); m.scale.setScalar(STEP); m.castShadow = cast; m.receiveShadow = true; m.customDepthMaterial = depth; m.userData.bytes = n; free(g); return m; } // big: how much of the index is drawn from afar
  const free = (g) => { const drop = function () { this.array = null; }; for (const k in g.attributes) { const a = g.attributes[k], b = a.isInterleavedBufferAttribute ? a.data : a; b.onUpload(drop); } g.index.onUpload(drop); }; // the card has its copy; the page keeps none

  // ---- squares come and go
  function arrived(o) {
    if (dead) return; waiting.delete(o.key); if (o.error) { failed.set(o.key, { n: (failed.get(o.key)?.n || 0) + 1, at: performance.now() }); return; } failed.delete(o.key); if (!wanted(o.key, 60)) return;
    const [i, j] = o.key.split('_').map(Number), X = (i + .5) * T, Y = (j + .5) * T, c = { key: o.key, x: X, y: Y, parts: {}, bytes: 0, ready: false, trees: o.trees, cars: o.cars, lamps: o.lamps, names: o.names, walks: o.walks, heights: o.heights }; cells.set(o.key, c);
    if (o.ground) todo.push([c, 'ground', () => land(o.ground, X, Y)]); if (o.walls) todo.push([c, 'walls', () => walls(o.walls, X, Y)]);
    if (o.solid) todo.push([c, 'solid', () => { const m = solid(o.solid, mats.solid, X, Y, true); m.userData.big = o.solid.big; m.userData.far = o.solid.far; return m; }]); todo.push([c, 'whole', null]); if (o.fine) todo.push([c, 'fine', () => solid(o.fine, mats.solid, X, Y, false)]); if (o.sheer) todo.push([c, 'sheer', () => { const m = solid(o.sheer, mats.sheer, X, Y, false); m.renderOrder = 4; return m; }]);
  }
  function drop(c) { for (const m of Object.values(c.parts)) { group.remove(m); m.geometry.dispose(); } bytes -= c.bytes; cells.delete(c.key); for (let i = todo.length; i--;) if (todo[i][0] === c) todo.splice(i, 1); }
  const gap = (k) => { const [i, j] = k.split('_').map(Number), dx = Math.max(0, Math.abs((i + .5) * T - view.x) - T / 2), dy = Math.max(0, Math.abs((j + .5) * T - view.y) - T / 2); return Math.hypot(dx, dy); };
  const reach = () => (level > 1 ? 0 : (level ? 120 : 170) * (1 - .3 * (ctx.thrift?.() || 0))), slack = () => 60 - 35 * (ctx.thrift?.() || 0), wanted = (k, more = 0) => on && gap(k) < reach() + more;
  const box = new THREE.Box3(), frustum = new THREE.Frustum(), mat4 = new THREE.Matrix4();
  function choose() {
    for (const c of [...cells.values()]) if (!wanted(c.key, slack())) { drop(c); life.stale(); } if (!on) return; frustum.setFromProjectionMatrix(mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const L = [], R = reach(), a = Math.floor((view.x - R) / T), b = Math.floor((view.x + R) / T), c = Math.floor((view.y - R) / T), d = Math.floor((view.y + R) / T), now = performance.now();
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = i + '_' + j; if (!known.has(k) || cells.has(k) || waiting.has(k) || !wanted(k)) continue; const f = failed.get(k); if (f && now - f.at < 1000 * 2 ** Math.min(5, f.n)) continue; box.min.set(i * T, 0, -(j + 1) * T); box.max.set((i + 1) * T, 30, -j * T); L.push([gap(k) + (frustum.intersectsBox(box) ? 0 : 400), k]); }
    L.sort((p, q) => p[0] - q[0]); while (waiting.size < 3 && L.length) { const k = L.shift()[1]; waiting.set(k, now); worker.postMessage({ key: k }); }
  }
  let sent = 0; function tick(dt, now) {
    if (dead) return; if (now - sent > 120) { sent = now; if (waiting.size < 3) choose(); }
    if (todo.length && (!ctx.busy?.() || now % 3 < 1.5)) { const [c, name, make] = todo.shift(); if (name === 'whole') { c.ready = true; life.stale(); } else { const m = make(); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); c.parts[name] = m; c.bytes += m.userData.bytes; bytes += m.userData.bytes; group.add(m); shown(c); } ctx.invalidate(); }
    life.tick(dt, now, on);
  }
  const shown = (c) => { const p = camera.position, d = Math.hypot(Math.max(0, Math.abs(p.x - c.x) - T / 2), Math.max(0, Math.abs(-p.z - c.y) - T / 2), p.y * .7), k = 1 - .5 * (ctx.thrift?.() || 0), f = c.parts.fine, s = c.parts.sheer; if (f) f.visible = d < (level ? 45 : 85) * k; if (c.parts.solid) c.parts.solid.geometry.setDrawRange(0, d < (level ? 60 : 95) * k ? Infinity : k < .75 && d > 170 ? c.parts.solid.userData.far : c.parts.solid.userData.big); if (s) s.visible = d < (level ? 110 : 230) * k; if (c.parts.ground) c.parts.ground.renderOrder = -16.2 - Math.min(.7, Math.hypot(p.x - c.x, -p.z - c.y) / 1000); const near = Math.hypot(Math.max(0, Math.abs(view.x - c.x) - T / 2), Math.max(0, Math.abs(view.y - c.y) - T / 2)) < 70; if (c.parts.solid) c.parts.solid.castShadow = near; };
  const off = [ctx.on('tick', tick), ctx.on('light', sunny), ctx.on('drop', (l) => { level = l; choose(); life.level(l); })]; life.level(level);
  const api = {
    tileSize: T, x0: 0, y0: 0, group, mats,
    update(x, y, dist) { view = { x, y, dist }; const was = on; on = level < 2 && dist < (on ? 480 : 420); if (was !== on || waiting.size < 3) choose(); for (const c of cells.values()) shown(c); life.look(x, y, dist); },
    hides: (k) => cells.get(k)?.ready || false,
    height(x, y) { const c = cells.get(Math.floor(x / T) + '_' + Math.floor(y / T)), H = c?.heights; if (!H) return 0; const u = Math.min(15.999, (x - c.x + T / 2) / 8), v = Math.min(15.999, (y - c.y + T / 2) / 8), a = Math.floor(u), b = Math.floor(v), e = u - a, f = v - b, q = b * 17 + a; return ((H[q] * (1 - e) + H[q + 1] * e) * (1 - f) + (H[q + 17] * (1 - e) + H[q + 18] * e) * f) * FALL; },
    stats() { let missing = 0; if (on && known) { const R = reach(); for (let i = Math.floor((view.x - R) / T); i <= Math.floor((view.x + R) / T); i++) for (let j = Math.floor((view.y - R) / T); j <= Math.floor((view.y + R) / T); j++) { const k = i + '_' + j; if (known.has(k) && wanted(k) && !cells.get(k)?.ready && (failed.get(k)?.n || 0) < 3) missing++; } } return { ready: !missing && !life.busy, cells: cells.size, missing, todo: todo.length, bytes: bytes + life.bytes + 9e6, life: life.stats() }; },
    dispose() { if (dead) return; dead = true; for (const f of off) f?.(); worker.terminate(); for (const c of [...cells.values()]) drop(c); life.dispose(); scene.remove(group); for (const m of Object.values(mats)) m.dispose(); depth.dispose(); veil.dispose(); for (const t of [matC, matN, none, W.uTw.value, W.uFront.value]) t.dispose(); } };
  if (renderer.compileAsync) { const g = [], tri = () => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); return b; }; for (const m of Object.values(mats)) { const q = new THREE.Mesh(tri(), m); q.receiveShadow = true; g.push(q); group.add(q); } await renderer.compileAsync(group, camera, scene).catch(() => {}); for (const q of g) { group.remove(q); q.geometry.dispose(); } }
  return api;
}
