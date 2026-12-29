// The soft light of each place. Round the viewer lies a box of 144 x 28 x 144 m, one point every 1.5 m. From 48 sides of the sky the houses,
// trees, awnings and balconies are drawn as seen from there, one side per picture; a point that is hidden from a side gets no sky from it, but
// what the wall or the ground in that direction throws back, more if the sun is on it. After the last side the sums go to three volume
// pictures that every material reads (gfAt in gfx.js). The box is made anew when the viewer has gone 14 m or the sun has turned.
import { drawCasters } from './casters.mjs?v=143';
import * as THREE from 'three';
import { placeU } from './gfx.js?v=143';
import { hillAt } from './hill.js?v=143';
export const extras = []; // more maps of the sun's kind, drawn right after the sun's own: { l: light, still: without what moves }
const N = 96, NY = 20, CELL = 1.5, SIDE = N * CELL, HIGH = NY * 1.4, COLS = 5, ROWS = NY / COLS, DIRS = 48, REACH = 104;
export function createPlace(renderer, { sun, focus, ready }) { // focus(): { x, z, on }: where the viewer looks; sun: the light of the sun
  const mk = (px) => { const l = new THREE.DirectionalLight(); l.castShadow = true; l.shadow.mapSize.set(px, px); l.shadow.autoUpdate = true; l.shadow.radius = 1; const c = l.shadow.camera; c.left = c.bottom = -REACH; c.right = c.top = REACH; c.near = 1; c.far = 600; c.updateProjectionMatrix(); return l; };
  const side = mk(1024), sunL = mk(1024), topL = mk(1024), DIR = [];
  for (let i = 0; i < DIRS; i++) { const y = (i + 0.5) / DIRS, a = i * 2.39996323, r = Math.sqrt(1 - y * y); DIR.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); } // even over the half of the sky above
  const order = [...DIR.keys()].sort((a, b) => (a * 17) % DIRS - (b * 17) % DIRS), aim = (l, d) => { l.target.position.set(C.x, 6 + rise, C.z); l.position.copy(l.target.position).addScaledVector(d, 300); l.updateMatrixWorld(); l.target.updateMatrixWorld(); };
  let rise = 0; const C = new THREE.Vector3(), sumRT = new THREE.WebGLMultipleRenderTargets(N * COLS, N * ROWS, 3, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const vol = [0, 1, 2].map(() => { const t = new THREE.WebGL3DRenderTarget(N, N, NY, { depthBuffer: false }); Object.assign(t.texture, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); return t; }); // x and z lie in the layers, the height goes from layer to layer
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad); const vs = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const cellPos = `vec3 cellAt(vec2 px){ vec2 t = floor(px / ${N}.0), c = px - t * ${N}.0; return vec3(uO.x + c.x * ${CELL}, uO.y + (t.x + t.y * ${COLS}.0 + 0.5) * 1.4, uO.z + c.y * ${CELL}); }`, uRise = { value: 0 };
  const T = () => ({ value: null }), M = () => ({ value: new THREE.Matrix4() }), O = { value: new THREE.Vector4() };
  const add = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false, vertexShader: vs,
    uniforms: { uRise, uO: O, uD: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, tD: T(), tS: T(), tT: T(), mD: M(), mS: M(), mT: M() }, fragmentShader: `#include <packing>
      layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; uniform vec4 uO; uniform float uRise; uniform vec3 uD, uSun; uniform sampler2D tD, tS, tT; uniform mat4 mD, mS, mT; ${cellPos}
      float open(sampler2D t, mat4 m, vec3 p, float b){ vec4 q = m * vec4(p, 1.0); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0; vec2 s = vec2(1.0 / 1024.0); float a = 0.0; for (int i = 0; i < 4; i++) a += step(q.z - b, unpackRGBAToDepth(texture(t, q.xy + s * vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0)))); return a * 0.25; }
      float top(vec2 xz){ vec4 q = mT * vec4(xz.x, 0.0, xz.y, 1.0); return 306.0 + uRise - 1.0 - unpackRGBAToDepth(texture(tT, q.xy)) * 599.0; } // how high the roofs and crowns stand
      void main(){ vec3 p = cellAt(gl_FragCoord.xy); float up = hillAt(p.xz), p0 = p.y; p.y += up; float v = open(tD, mD, p, 0.0006); vec3 sunlit = vec3(0.0), wall = vec3(0.60, 0.545, 0.47), soil = vec3(0.27, 0.255, 0.235); vec2 dh = normalize(uD.xz);
        if (v < 0.99) { float a = 0.0; vec3 h = p; bool hit = false; for (int i = 0; i < 14; i++) { a += 0.9 + float(i) * 0.45; h = p + uD * a; if (h.y - up > ${HIGH.toFixed(1)}) break; if (top(h.xz) > h.y) { hit = true; h -= uD * 0.9; break; } } // the wall that stands in the way: is the sun on it?
          vec3 w = hit ? wall * max(0.0, dot(vec3(-dh.x, 0.0, -dh.y), uSun)) * open(tS, mS, h + vec3(-dh.x, 0.0, -dh.y) * 0.8, 0.002) : wall * 0.12; sunlit += w * (1.0 - v); }
        o0 = vec4(v, v * uD) * 0.5; // the upper half of all directions
        vec3 g = vec3(p.x + uD.x * p0 / uD.y, 0.0, p.z + uD.z * p0 / uD.y); g.y = hillAt(g.xz); float far = length(g.xz - p.xz); vec3 low = soil * uSun.y * open(tS, mS, g + vec3(0.0, 0.35, 0.0), 0.002) * mix(1.0, 0.35 + 0.65 * v, smoothstep(2.0, 12.0, far)); // the same direction turned down: the ground it meets
        o1 = vec4((sunlit + low) * 0.5, 0.0); float lu = dot(sunlit, vec3(0.333)), lg = dot(low, vec3(0.333)); o2 = vec4((lu * uD + lg * vec3(uD.x, -uD.y, uD.z)) * 0.5, 0.0); }` });
  const fin = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: vs, uniforms: { t0: T(), t1: T(), tN: T(), uY: { value: 0 }, uWhich: { value: 0 } }, fragmentShader: `
      out vec4 o; uniform highp sampler2D t0, tN; uniform float uY; uniform int uWhich;
      ivec2 at(ivec2 c, int y){ return ivec2(c.x + (y % ${COLS}) * ${N}, c.y + (y / ${COLS}) * ${N}); }
      void main(){ ivec2 c = ivec2(gl_FragCoord.xy); int y = int(uY); vec4 s = vec4(0.0); float w = 0.0; // a point inside a house knows nothing: it takes over from the ones beside it
        for (int k = 0; k < 7; k++) { ivec2 q = c + (k == 1 ? ivec2(1, 0) : k == 2 ? ivec2(-1, 0) : k == 3 ? ivec2(0, 1) : k == 4 ? ivec2(0, -1) : ivec2(0)); int yy = y + (k == 5 ? 1 : k == 6 ? -1 : 0); if (q.x < 0 || q.y < 0 || q.x >= ${N} || q.y >= ${N} || yy < 0 || yy >= ${NY}) continue; ivec2 a = at(q, yy); float seen = texelFetch(t0, a, 0).x / ${DIRS}.0, k1 = smoothstep(0.004, 0.03, seen) * (k == 0 ? 1.0 : 0.06) + 1e-4; s += texelFetch(tN, a, 0) / ${DIRS}.0 * k1; w += k1; }
        if (uWhich == 1) { o = vec4(s.rgb, w); } else o = s; }` });
  placeU.gfS.value = vol[0].texture; placeU.gfB.value = vol[1].texture; placeU.gfD.value = vol[2].texture; placeU.gfK.value.set(HIGH, 0, 0, 0);
  const sunAt = new THREE.Vector3(), sunD = new THREE.Vector3(), clear = new THREE.Color(0), S = renderer.shadowMap, own = S.render; let k = -1, done = 0, runs = 0, first = 0, turn = 0, go = false; // first: the two maps a new box needs before its sides, one picture each
  let tracker;
  S.render = function (lights, scene, cam) {
    // Match Three's early exits before visiting any city geometry. A
    // fullscreen pass or a frozen reflection must not take the next
    // scene's queued maps or mark the sun matrix as ready.
    if (!lights.length || this.enabled === false ||
        (this.autoUpdate === false && this.needsUpdate === false)) return;
    // On a cached-sun frame Three can still have renderer state to update.
    // Keep its call and the extra maps, but skip swapping caster geometry.
    if (lights.some(l => l.shadow?.autoUpdate !== false || l.shadow.needsUpdate !== false))
      drawCasters('sun', () => own.call(this, lights, scene, cam));
    else own.call(this, lights, scene, cam);
    if (extras.length && scene.isScene) {
      const queued = extras.splice(0), auto = this.autoUpdate;
      this.autoUpdate = true;
      try {
        const near = queued.filter(e => !e.still).map(e => e.l);
        const local = queued.filter(e => e.still && !e.scene).map(e => e.l);
        if (near.length) drawCasters('near', () => own.call(this, near, scene, cam));
        if (local.length) {
          const moving = tracker ? tracker.moving().filter(m => m.castShadow) : [];
          for (const m of moving) m.castShadow = false;
          try { drawCasters('still', () => own.call(this, local, scene, cam)); }
          finally { for (const m of moving) m.castShadow = true; }
        }
        for (const e of queued) if (e.scene) own.call(this, [e.l], e.scene, cam);
      } finally { this.autoUpdate = auto; }
    }
    if (P.drawn) P.drawn();
  };
  const pic = (m, to, layer) => { quad.material = m; renderer.setRenderTarget(to, layer); renderer.render(qs, qc); };
  function begin(f) { C.set(Math.round(f.x / CELL) * CELL, 0, Math.round(f.z / CELL) * CELL); O.value.set(C.x - SIDE / 2, -0.4, C.z - SIDE / 2, SIDE); sunAt.copy(sunD); k = 0; rise = uRise.value = hillAt(C.x, -C.z); ball = new THREE.Sphere(new THREE.Vector3(C.x, 10 + rise, C.z), REACH * 1.45); }
  let ball = null; // everything that can stand between the box and the sky
  const P = { get done() { return done; }, runs: () => runs, k: () => k, every: 1, /* a side of the sky in each picture, or in every second or third (pace.js) */ stop() { placeU.gfK.value.y = 0; k = -1; done = 0; ball = null; }, casters: () => (k >= 0 ? ball : null), redo() { if (k < 0) done = 0; }, all: false,
    plan() { go = ++turn % P.every === 0; if (!ready()) return; const f = focus(); sunD.copy(sun.position).sub(sun.target.position).normalize(); if (!f.on) { if (done || k >= 0) P.stop(); return; }
      if (k < 0 && (!done || Math.hypot(f.x - C.x, f.z - C.z) > 14 || sunD.dot(sunAt) < 0.9992)) { begin(f); first = 2; go = true; } },
    before(track) { tracker = track; if (placeU.gfK.value.y > 0) placeU.gfK.value.y = Math.min(1, placeU.gfK.value.y + 0.04); /* the first light of a place comes up softly */ if (k < 0 || !go) return;
      if (first === 2) { aim(sunL, sunAt); extras.push({ l: sunL, still: true }); return; } if (first === 1) { aim(topL, new THREE.Vector3(0.0005, 1, 0.0005).normalize()); extras.push({ l: topL, still: true }); return; } aim(side, DIR[order[k]]); extras.push({ l: side, still: true }); },
    after() { if (k < 0 || !go || extras.length) return; if (first) { first--; return; } if (!side.shadow.map) return; const su = S.autoUpdate, ac = renderer.autoClear, u = add.uniforms; S.autoUpdate = false; renderer.autoClear = false;
      if (k === 0) { const c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha(); renderer.setRenderTarget(sumRT); renderer.setClearColor(clear, 0); renderer.clear(true, false, false); renderer.setClearColor(c0, a0); }
      u.uD.value.copy(DIR[order[k]]); u.uSun.value.copy(sunAt); u.tD.value = side.shadow.map.texture; u.tS.value = sunL.shadow.map.texture; u.tT.value = topL.shadow.map.texture; u.mD.value.copy(side.shadow.matrix); u.mS.value.copy(sunL.shadow.matrix); u.mT.value.copy(topL.shadow.matrix); pic(add, sumRT);
      if (++k >= DIRS) { for (let w = 0; w < 3; w++) for (let y = 0; y < NY; y++) { fin.uniforms.t0.value = sumRT.texture[0]; fin.uniforms.tN.value = sumRT.texture[w]; fin.uniforms.uWhich.value = w; fin.uniforms.uY.value = y; pic(fin, vol[w], y); } placeU.gfO.value.copy(O.value); placeU.gfK.value.y ||= 0.01; k = -1; done++; runs++; }
      S.autoUpdate = su; renderer.autoClear = ac; } };
  // Standalone fullscreen passes. Neither shader uses the city's lights.
  P.prewarm = [add, fin];
  return P;
}
