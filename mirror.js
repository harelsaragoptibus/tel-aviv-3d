// What glass, lacquer and still water mirror: the real street.
// 1 near the viewer (within some 70 m): six pictures of the city taken from the viewer's place, one every second picture, each with the distance to
//   what it shows. A mirrored ray is followed through these distances until it meets a wall, so that a pane shows the house that really
//   stands opposite, at its right place and size, with its trees, signs and lamps. New ones
//   are taken only when the viewer has walked on or the light has changed: a glass that is looked at from one place stands still.
// 2 beyond that, and from the air: a map of how high everything stands (3 m a point, 3 km across). The ray is followed over the roofs;
//   the walls it meets get the colour, floors and lit windows of a house or a tower, simply drawn.
// What meets nothing sees the sky with its clouds. All of it lies in one picture array, so a material needs a single slot for it.
// For others: gfMirror(point, direction, roughness) in any lit material made with `mirror: true` in userData (rgb: light, a: 1 where known).
import * as THREE from 'three';
import { TRAFFIC_GLSL, vehicleField } from './reflected-traffic.mjs?v=143';
export const fleetMirror=vehicleField();
const S = 512, FN = 1024, CELL = 3, BLOCK = 16;
const V4 = () => ({ value: new THREE.Vector4() }), V3 = () => ({ value: new THREE.Vector3() });
const blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
export const mirU = { ...fleetMirror.uniforms, mrT: { value: blank() }, mrA: V4(), mrB: V4(), mrS: V4(), mrF: V4(), mrD: V3(), mrSu: V3(), mrSk: V3() }; // A, B: the two places and whether each is there; S: how far B has come over A, field there, night, on; F: corner x, z, time, near reach; sun, its light, the sky's
export const MIRROR_GLSL = `
uniform highp sampler2DArray mrT; uniform vec4 mrA, mrB, mrS, mrF; uniform vec3 mrD, mrSu, mrSk;
${TRAFFIC_GLSL}
float mrH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 mrFace(vec3 d, out float m){ vec3 a = abs(d); if (a.x >= a.y && a.x >= a.z) { m = a.x; return vec3(vec2(d.x > 0.0 ? d.z : -d.z, d.y) / m * 0.5 + 0.5, d.x > 0.0 ? 0.0 : 1.0); } if (a.y >= a.z) { m = a.y; return vec3(vec2(d.y > 0.0 ? -d.x : d.x, -d.z) / m * 0.5 + 0.5, d.y > 0.0 ? 2.0 : 3.0); } m = a.z; return vec3(vec2(d.z > 0.0 ? -d.x : d.x, d.y) / m * 0.5 + 0.5, d.z > 0.0 ? 4.0 : 5.0); }
float mrDep(vec3 d, float L, out float m){ vec3 f = mrFace(d, m); return texelFetch(mrT, ivec3(clamp(ivec2(f.xy * ${S}.0), 0, ${S - 1}), int(f.z + L)), 0).a; }
vec4 mrCol(vec3 d, float L){ float m; vec3 f = mrFace(d, m); return textureLod(mrT, vec3(clamp(f.xy, ${(.5 / S).toFixed(6)}, ${(1 - .5 / S).toFixed(6)}), f.z + L), 0.0); }
// the near pictures: a = 1 found, 0 not known
vec4 mrNear(vec3 P, vec3 R, vec3 C, float L, float n, inout float wall){
  float t0 = 0.0, t = 0.35 * (1.0 + 0.25 * n), m, s; vec3 o = P - C; bool hid = false; vec3 alt = R;
  #ifdef GF_SHORE
    // The observer can look over a parasol while a lower probe cannot.
    // A ray starting behind an occluder has no valid near crossing.
    float start = mrDep(o, L, m);
    if (start > 0. && m > start + max(.24, .006*m)) return vec4(0.);
  #endif
  for (int i = 0; i < 10; i++) { s = mrDep(o + R * t, L, m); if (s > 0.0 && m > s + 0.03) { float a = t0, b = t; for (int k = 0; k < 6; k++) { float c = (a + b) * 0.5, s1 = mrDep(o + R * c, L, m); if (s1 > 0.0 && m > s1 + 0.03) b = c; else a = c; } s = mrDep(o + R * b, L, m); if (m - s < 0.5 + 0.10 * m) {
      #ifdef GF_SHORE
        // Reject the water's own depth and grazing hits at its origin.
        if (b < .45 || R.y * b < .045) return vec4(0.);
      #endif
      wall=b;
      return vec4(mrCol(o + R * b, L).rgb, 1.0);
    } if (!hid) alt = o + R * b; hid = true; } else hid = false; t0 = t; t *= 1.75; }
  #ifdef GF_SHORE
    // A missing depth is open sky. Keep the continuously evaluated sky
    // instead of projecting a previous cube face across the water.
    return vec4(0.);
  #else
  if (hid) return vec4(mrCol(alt, L).rgb, 1.0); vec3 q = o + R * 400.0; s = mrDep(q, L, m); return s > 55.0 ? vec4(mrCol(q, L).rgb, 1.0) : vec4(mrCol(q, L).rgb, 0.3);
  #endif
} // nothing near in the way: what lies far off in that direction, or the map of heights, or the sky
vec4 mrAt(ivec2 c){ return texelFetch(mrT, ivec3(c & 511, 12 + (c.x >> 9) + 2 * (c.y >> 9)), 0); }
// the map of heights: x height, y how bright from above, z how green, w the highest of its block of ${BLOCK}
vec4 mrFar(vec3 P, vec3 R, float px, inout float wall){
  vec3 o = vec3((P.x - mrF.x) / ${CELL}.0, P.y, (P.z - mrF.y) / ${CELL}.0), d = vec3(R.x / ${CELL}.0, R.y, R.z / ${CELL}.0); d.xz += vec2(abs(d.x) < 1e-5 ? 1e-5 : 0.0, abs(d.z) < 1e-5 ? 1e-5 : 0.0); float t = 5.0; vec4 f = vec4(0.0); bool hit = false; vec3 p = o + d * t;
  for (int i = 0; i < 56; i++) { p = o + d * t; if (p.x < 1.0 || p.z < 1.0 || p.x > ${FN - 2}.0 || p.z > ${FN - 2}.0 || p.y > 290.0) return vec4(0.0); if (p.y < 0.0 && R.y < -.0001) { wall = min(wall,t); f = mrAt(ivec2(p.xz)); return vec4((f.z > 0.03 ? vec3(0.07, 0.085, 0.04) : vec3(0.16, 0.155, 0.145)) * (mrSu * max(mrD.y, 0.0) * 0.45 + mrSk), 1.0); }
    f = mrAt(ivec2(p.xz)); if (f.x > 0.0 && p.y < f.x) { hit = true; break; } float k = p.y > f.w + 1.0 ? ${BLOCK}.0 : 1.0; vec2 c = floor(p.xz / k), e = ((c + step(vec2(0.0), d.xz)) * k - p.xz) / d.xz; t += min(e.x, e.y) + 0.12; }
  if (!hit) return vec4(0.0); wall=min(wall,t); vec3 H = P + R * t; ivec2 c = ivec2(p.xz); vec2 g = vec2(step(H.y, mrAt(c - ivec2(1, 0)).x) - step(H.y, mrAt(c + ivec2(1, 0)).x), step(H.y, mrAt(c - ivec2(0, 1)).x) - step(H.y, mrAt(c + ivec2(0, 1)).x)) - R.xz * 0.35; vec3 N = vec3(normalize(g + vec2(1e-4, 0.0)), 0.0).xzy;
  float lit = max(0.0, dot(N, mrD)), id = mrH(floor(p.xz / 9.0)); if (f.z > 0.03 && f.x < 24.0) return vec4(vec3(0.045, 0.068, 0.028) * (0.7 + 0.6 * id) * (mrSu * lit + mrSk * 1.6), 1.0);
  float al = dot(H.xz, vec2(-N.z, N.x)), tall = smoothstep(42.0, 60.0, f.x); vec3 tone = mix(vec3(0.42, 0.37, 0.29), vec3(0.62, 0.60, 0.55), id) * mix(0.75, 1.1, clamp(f.y, 0.0, 1.0)); vec2 cl = tall > 0.5 ? vec2(1.5, 3.6) : vec2(3.3, 3.1), q = vec2(al, H.y) / cl, fr = fract(q); float fine = 1.0 - smoothstep(0.25, 0.9, px * t * 2.0);
  float win = tall > 0.5 ? step(0.18, fr.y) : step(0.2, fr.x) * step(fr.x, 0.8) * step(0.3, fr.y) * step(fr.y, 0.8); float cov = tall > 0.5 ? 0.82 : 0.3; win = mix(cov, win, fine); vec3 c0 = mix(tone, tall > 0.5 ? vec3(0.06, 0.075, 0.09) : vec3(0.04), win) * (mrSu * lit * 0.9 + mrSk * 1.2) + (tall > 0.5 ? mrSk * vec3(0.32, 0.38, 0.45) * win : vec3(0.0));
  float on = step(mrH(floor(q) + 3.0), 0.28); c0 += vec3(1.0, 0.72, 0.42) * mrS.z * mix(0.28 * cov, on * win, fine) * 0.55; return vec4(c0, 1.0); }
vec4 gfTrace(vec3 P,vec3 R,float rough,bool cityGrid){
  if (mrS.w < 0.5) return vec4(0.0); float n = gfNoise(), n2 = fract(n * 7.31 + 0.37), px = length(fwidth(P)) / max(length(P - cameraPosition), 1.0); { float k = rough * rough * 0.55 + 0.0008, a = n * 6.2832; vec3 u = normalize(abs(R.y) < 0.9 ? cross(R, vec3(0.0, 1.0, 0.0)) : vec3(1.0, 0.0, 0.0)), w = cross(R, u); R = normalize(R + (u * cos(a) + w * sin(a)) * sqrt(n2) * k); }
  float wall=1000.; vec4 r = vec4(0.0); bool B = n2 < mrS.x; vec4 C = B ? mrB : mrA; if (C.w > 0.5) { float far = length(P - C.xyz); if (far < mrF.w * (0.95 + 0.05 * n)) r = mrNear(P, R, C.xyz, B ? 6.0 : 0.0, n, wall); }
  if (cityGrid && r.a < 0.5) { vec4 q = mrS.y > 0.5 ? mrFar(P, R, px, wall) : vec4(0.0); if (q.a > 0.5) r = q; else if (r.a > 0.1) r.a = 1.0; }
  if(mrCount>0 && rough<.41 && distance(P,cameraPosition)<57.)mrBody(P,R,wall,r);
  return r; }
vec4 gfMirror(vec3 P,vec3 R,float rough){return gfTrace(P,R,rough,true);}
`;
export function createMirror(renderer, scene, { camera, eyeLift=()=>0, sun, hemi, focus, ready, hide, town, wood }){ // town(x, y, half), wood(...): rings with height and brightness, trees with radius and height
  const HF = THREE.HalfFloatType, one = new THREE.WebGLMultipleRenderTargets(S, S, 2, { type: HF, stencilBuffer: true, depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) }), /* the same kind of target as the city's own picture (gfx.js): the card needs no second set of programs, whose making would stop the first walk */ arr = new THREE.WebGLArrayRenderTarget(S, S, 16, { depthBuffer: false }); Object.assign(arr.texture, { type: HF, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad); const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', T = () => ({ value: null });
  const pass = (frag, uniforms) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: vs, fragmentShader: frag });
  const NEAR = .25, FAR = 260, cam = new THREE.PerspectiveCamera(90, 1, NEAR, FAR), DIR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], eye = new THREE.Vector3(1e9, 0, 0), at = new THREE.Vector3();
  const keep = pass(`varying vec2 vUv; uniform sampler2D tC; uniform highp sampler2D tD; void main(){ float d = texture2D(tD, vUv).x; gl_FragColor = vec4(min(texture2D(tC, vUv).rgb, vec3(60.0)), d >= 1.0 ? 0.0 : ${(NEAR * FAR).toFixed(1)} / (${FAR}.0 - d * ${(FAR - NEAR).toFixed(2)})); }`, { tC: T(), tD: T() });
  // the map of heights, worked out from the list of houses and trees in steps of about a millisecond; two bytes height, one how bright, one how green
  const half = FN * CELL / 2, hiRT = new THREE.WebGLRenderTarget(FN, FN, { type: HF, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), blRT = new THREE.WebGLRenderTarget(FN / BLOCK, FN / BLOCK, { type: HF, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); let sheet = null, survey = null; const goal = new THREE.Vector3();
  function* chart(ox, oz) { sheet ||= Object.assign(new THREE.DataTexture(new Uint8Array(FN * FN * 4), FN, FN), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const A = sheet.image.data; for (let i = 0; i < A.length; i += 262144) { A.fill(0, i, i + 262144); yield; } let n = 0;
    const set = (i, j, h, l, g) => { if (i < 0 || j < 0 || i >= FN || j >= FN) return; const k = (j * FN + i) * 4, v = Math.min(65535, Math.round(h * 128)); if (A[k] * 256 + A[k + 1] >= v) return; A[k] = v >> 8; A[k + 1] = v & 255; A[k + 2] = l * 255; A[k + 3] = g; };
    for (const [ring, h, l] of town(ox + half, -(oz + half), half)) { let y0 = 1e9, y1 = -1e9; const P = ring.map((p) => { const x = (p[0] - ox) / CELL - .5, y = (-p[1] - oz) / CELL - .5; y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; }); if (n++ % 24 === 0) yield;
      for (let j = Math.max(0, Math.ceil(y0)); j <= Math.min(FN - 1, y1); j++) { const X = []; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const a = P[k], b = P[i]; if ((a[1] > j) !== (b[1] > j)) X.push(a[0] + (j - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let c = Math.ceil(X[i]); c <= X[i + 1]; c++) set(c, j, h, l, 0); } }
    for (const [x, y, r, h] of wood(ox + half, -(oz + half), half)) { const cx = (x - ox) / CELL - .5, cy = (-y - oz) / CELL - .5, q = r / CELL; if (n++ % 200 === 0) yield; for (let j = Math.ceil(cy - q); j <= cy + q; j++) for (let i = Math.ceil(cx - q); i <= cx + q; i++) if (Math.hypot(i - cx, j - cy) <= q) set(i, j, h, .3, 255); } }
  const fA = pass(`uniform highp sampler2D tC; void main(){ vec4 q = texelFetch(tC, ivec2(gl_FragCoord.xy), 0) * 255.0; gl_FragColor = vec4((q.x * 256.0 + q.y) / 128.0, q.z / 255.0, q.w / 255.0, 1.0); }`, { tC: T() });
  const fB = pass(`uniform highp sampler2D tC; void main(){ ivec2 c = ivec2(gl_FragCoord.xy) * ${BLOCK}; float m = 0.0; for (int i = 0; i < ${BLOCK}; i++) for (int j = 0; j < ${BLOCK}; j++) m = max(m, texelFetch(tC, c + ivec2(i, j), 0).x); gl_FragColor = vec4(m); }`, { tC: T() });
  const fC = pass(`uniform highp sampler2D tC, tM; uniform vec2 uO; void main(){ ivec2 c = ivec2(gl_FragCoord.xy) + ivec2(uO); vec4 a = texelFetch(tC, c, 0); gl_FragColor = vec4(a.xyz, texelFetch(tM, c / ${BLOCK}, 0).x); }`, { tC: T(), tM: T(), uO: { value: new THREE.Vector2() } });
  const draw = (m, to, layer) => { quad.material = m; renderer.setRenderTarget(to, layer); renderer.render(qs, qc); };
  let face = -1, buf = 0, has = [false, false], fade = 1, born = 0, field = false, last = 0, f = 0; const fAt = new THREE.Vector3(1e9, 0, 1e9), tone = new THREE.Color();
  // What a pane seldom shows but costs much: far trees, whatever throws no shadow, big sets of small parts. And whatever moves: a car caught
  // once in a while would stand still in the glass and then jump, so the glass shows only what stands
  const reaches = (m, r) => { const A = m.instanceMatrix?.array; if (!A) return false; for (let i = 0; i < m.count; i++) if (Math.hypot(A[i * 16 + 12] - camera.position.x, A[i * 16 + 14] - camera.position.z) > r) return true; return false; }; // sets that are drawn whole: not at all when none of their pieces stands before this face
  const beside = (m, c, d) => { const A = m.instanceMatrix.array, x = c.position.x, y = c.position.y, z = c.position.z; for (let i = 0; i < m.count; i++) { const k = i * 16, a = A[k + 12] - x, b = A[k + 13] - y, e = A[k + 14] - z, f = a * d[0] + b * d[1] + e * d[2] + 14; if (f > 0 && Math.max(Math.abs(d[0] ? 0 : a), Math.abs(d[1] ? 0 : b), Math.abs(d[2] ? 0 : e)) < f + 14) return false; } return true; };
  let hv = [], sets = [], most = new WeakMap(); const heavy = (c) => { if (face <= 0) { hv = []; sets = []; scene.traverse((m) => { if (!m.isMesh && !m.isPoints && !m.isLine) return; const k = m.userData.kind; if (m.userData.mirrored === -1) { hv.push(m); return; } if (m.isInstancedMesh && !m.frustumCulled && m.count && m.count < 1500) sets.push(m); if (m.userData.mirrored) return; if (m.userData.ride) { hv.push(m);return; } if (k === 'building' || k === 'road' || k === 'area' || !m.material || m.material.isShaderMaterial) return; if (k === 'tree' || m.isLine || m.userData.ride || m.isInstancedMesh && !m.castShadow) { hv.push(m); return; } const g = m.geometry; if (!g) return; const t = Math.max(most.get(m) || 0, (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (m.isInstancedMesh ? m.count : 1)); most.set(m, t); /* once too big, always left out: nothing comes and goes in the glass */ if (k === 'tree-near') { if (m.userData.farOnly && reaches(m, 170)) hv.push(m); return; } if (k === 'deco' && t > 45000) { hv.push(m); return; } /* trees drawn simply for afar, markings of the whole town */ if (t > 140000 || t > 40000 && m.isInstancedMesh && m.count > 40) hv.push(m); }); } const d = DIR[Math.max(0, face)]; return [...hv, ...sets.filter((m) => beside(m, c, d))]; };
  const shoot = (c, to) => { const off = [...hide(), ...heavy(c)].filter((m) => m && m.visible); for (const m of off) m.visible = false; const w = mirU.mrS.value.w, su = renderer.shadowMap.autoUpdate; mirU.mrS.value.w = 0; renderer.shadowMap.autoUpdate = false; try { renderer.setRenderTarget(to); renderer.render(scene, c); } finally { mirU.mrS.value.w = w; renderer.shadowMap.autoUpdate = su; for (const m of off) m.visible = true; } };
  const lightNow = new THREE.Vector4(), lightThen = new THREE.Vector4(9, 9, 9, 9); let seen = -1; const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z, a.w - b.w);
  const M = { every: 3, reach: 85, far: 1.6, pause: false, faces: 0, fields: 0, on: 1, clear() { has = [false, false]; face = -1; field = false; fAt.x = 1e9; mirU.mrS.value.set(0, 0, 0, 0); }, get state() { return { face, buf, has, fade, field, vehicles: mirU.mrCount.value, faces: M.faces, fields: M.fields }; },
    // before the picture, while every list is whole. night: 0 to 1; show(): lets the town behind the viewer be drawn too; version: how often something was added to the town
    step(night, show, version = 0, busy = false) { const U = mirU, s = U.mrS.value; if (!M.on || !ready()) { s.w = 0; return false; } f++; let shown = false; const fo = focus(), now = performance.now(), ac = renderer.autoClear, rt = renderer.getRenderTarget(), low = camera.position.y < 24 && fo.d < 300;
      // the light the drawn walls stand in
      U.mrD.value.copy(sun.position).sub(sun.target.position).normalize(); tone.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); U.mrSu.value.set(tone.r, tone.g, tone.b); tone.copy(hemi.color).multiplyScalar(hemi.intensity * .62 / Math.PI * 2); U.mrSk.value.set(tone.r, tone.g, tone.b); s.z = night; lightNow.set(U.mrD.value.x, U.mrD.value.y, U.mrD.value.z, sun.intensity * .2 + night);
      renderer.autoClear = true; let job = false;
      if (!survey && fo.d < 5200 && Math.hypot(fo.x - fAt.x, fo.z - fAt.z) > 420) { goal.set(Math.round(fo.x / CELL) * CELL, 0, Math.round(fo.z / CELL) * CELL); survey = chart(goal.x - half, goal.z - half); }
      if (survey) { const t = performance.now(); let end = false; while (!(end = survey.next().done) && performance.now() - t < 1.2); if (end) { job = true; survey = null; sheet.needsUpdate = true; fA.uniforms.tC.value = sheet; draw(fA, hiRT); fB.uniforms.tC.value = hiRT.texture; draw(fB, blRT); fC.uniforms.tC.value = hiRT.texture; fC.uniforms.tM.value = blRT.texture;
        for (let i = 0; i < 4; i++) { fC.uniforms.uO.value.set((i & 1) * S, (i >> 1) * S); draw(fC, arr, 12 + i); } fAt.copy(goal); field = true; M.fields++; U.mrF.value.x = fAt.x - half; U.mrF.value.y = fAt.z - half; } }
      if (!low) { has = [false, false]; face = -1; } else if (!job && !busy && !M.pause) { const gone = camera.position.distanceTo(eye);
        if (face < 0 && fade >= 1 && (!has[buf] || gone > M.far || apart(lightNow, lightThen) > .04 || version !== seen && now - last > 2500)) { face = 0; seen = version; lightThen.copy(lightNow); eye.copy(camera.position); at.copy(camera.position); at.y = eyeLift()+Math.max(2.4, Math.min(9, camera.position.y + .8)); }
        if (face >= 0 && f % (gone > M.far || !has[buf] ? M.every : M.every + 1) === 0) { const b = has[buf] ? buf ^ 1 : buf, d = DIR[face]; show(); shown = true; cam.position.copy(at); cam.up.set(0, d[1] ? 0 : 1, d[1] ? -1 : 0); cam.lookAt(at.x + d[0], at.y + d[1], at.z + d[2]); cam.layers.mask = camera.layers.mask; cam.updateMatrixWorld(); shoot(cam, one); keep.uniforms.tC.value = one.texture[0]; keep.uniforms.tD.value = one.depthTexture; draw(keep, arr, b * 6 + face); M.faces++; face++;
          if (face === 6) { face = -1; (b ? U.mrB : U.mrA).value.set(at.x, at.y, at.z, 1); fade = has[buf] ? 0 : 1; buf = b; has[b] = true; born = last = now; } } }
      if (fade < 1) fade = Math.min(1, (now - born) / 320); s.x = buf ? fade : 1 - fade; if (!has[0]) U.mrA.value.w = 0; if (!has[1]) U.mrB.value.w = 0; if (!(has[0] && has[1])) s.x = buf ? 1 : 0; s.y = field ? 1 : 0; s.w = field || has[buf] ? 1 : 0; U.mrF.value.w = M.reach; U.mrT.value = arr.texture;
      renderer.autoClear = ac; renderer.setRenderTarget(rt); return shown; } };
  M.prewarm = [keep];
  return M; }
