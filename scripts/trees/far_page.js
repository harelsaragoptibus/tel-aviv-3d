// Offline renderer for the matching fartrees.js cards. Share the desktop
// leaf sheet, species dimensions and middle-detail silhouettes with near.js.
import * as THREE from 'three';
import * as T from '../../trees.js?v=141';
import * as G from '../../grow.js?v=141';

export async function bakeFarTrees() {
  const scan = new Image();
  scan.src = '/tex/scan/leaf.webp?v=80';
  await scan.decode();
  const uLeaf = { value: T.leafSheet((x, size) => G.sprayCells(x, size, scan)) };
  const sheet = uLeaf.value.image;
  if (sheet.width !== 2048 || sheet.height !== 2048 || G.FORMS !== 4) {
    throw new Error('Incompatible leaf sheet or form count');
  }
  const R = new THREE.WebGLRenderer({ alpha: true });
  R.setClearColor(0, 0);
  const EL = [4, 30, 56, 84], FORMS = G.FORMS, CELL = 96, SS = 4, COLS = 21, N = T.KIND.length * FORMS * EL.length, ROWS = Math.ceil(N / COLS), big = CELL * SS;
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uLeaf, uWhat: { value: 0 } },
    vertexShader: `attribute vec3 color; varying vec2 vL; varying vec3 vC, vN; void main(){ vL = uv; vC = color; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vL; varying vec3 vC, vN; uniform sampler2D uLeaf; uniform float uWhat;
      void main(){ vec3 c = vC, n = normalize(vN); if (vL.x >= 0.0) { vec4 t = texture2D(uLeaf, vL); t.rgb /= max(t.a, 0.08); if (t.a < 0.42) discard; c *= pow(t.rgb * 1.22, vec3(1.7)); }
        gl_FragColor = uWhat < 0.5 ? vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0) : vec4(n * 0.5 + 0.5, 1.0); }` });
  const rt = new THREE.WebGLRenderTarget(big, big, { type: THREE.UnsignedByteType }), px = new Uint8Array(big * big * 4), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 200), w = COLS * CELL, h = ROWS * CELL, col = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), kinds = [];
  cam.position.z = 100; cam.updateMatrixWorld(); R.setRenderTarget(rt);
  for (let k = 0; k < T.KIND.length; k++) { const forms = []; for (let f = 0; f < FORMS; f++) { if (!G.grows(k)) { forms.push(f ? forms[0] : T.oldModel(k, 0.6)); continue; } let v; const it = G.growTree(k, f); for (;;) { const s = it.next(); if (s.done) { v = s.value; break; } } forms.push(v[1]); }
    let y1 = 0, y0 = 1e9, r = 0; for (const g of forms) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); y1 = Math.max(y1, y); y0 = Math.min(y0, y); r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); } } y0 = Math.max(y0, 0); const cy = (y0 + y1) / 2; let E = 0; for (const g of forms) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) E = Math.max(E, Math.hypot(p.getX(i), p.getY(i) - cy, p.getZ(i))); } E *= 1.01; kinds.push([E / T.KIND[k].R, E / T.KIND[k].H, cy / T.KIND[k].H].map((q) => +q.toFixed(4)));
    cam.left = cam.bottom = -E; cam.right = cam.top = E; cam.updateProjectionMatrix();
    for (let f = 0; f < FORMS; f++) for (let e = 0; e < EL.length; e++) { const id = (k * FORMS + f) * EL.length + e, X = (id % COLS) * CELL, Y = Math.floor(id / COLS) * CELL, m = new THREE.Mesh(forms[f], mat), tilt = new THREE.Group(); m.position.y = -cy; m.frustumCulled = false; tilt.add(m); tilt.rotation.x = EL[e] * Math.PI / 180; sc.clear(); sc.add(tilt); sc.updateMatrixWorld(true);
      for (const what of [0, 1]) { mat.uniforms.uWhat.value = what; R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, big, big, px); const out = what ? nor : col;
        for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { let a = 0, s = [0, 0, 0]; for (let q = 0; q < SS; q++) for (let p = 0; p < SS; p++) { const o = ((j * SS + q) * big + i * SS + p) * 4; if (!px[o + 3]) continue; a++; for (let c = 0; c < 3; c++) s[c] += what ? px[o + c] : px[o + c] * px[o + c]; } const o = ((Y + j) * w + X + i) * 4; for (let c = 0; c < 3; c++) out[o + c] = a ? (what ? s[c] / a : Math.sqrt(s[c] / a)) : 0; out[o + 3] = Math.round(a / (SS * SS) * 255); } } } }
  // Fail on a missing kind, a blank shader result or a lost context.
  for (let id = 0; id < N; id++) {
    const start = ((id % COLS) + Math.floor(id / COLS) * w) * CELL;
    let visible = 0;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const offset = (start + y * w + x) * 4 + 3;
      if (col[offset] !== nor[offset]) throw new Error('Mask mismatch at cell ' + id);
      visible += col[offset];
    }
    if (!visible || R.getContext().isContextLost()) throw new Error('Blank tree at cell ' + id);
  }
  R.setRenderTarget(null);
  rt.dispose(); mat.dispose(); uLeaf.value.dispose(); R.dispose();
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  return { cell: CELL, cols: COLS, rows: ROWS, w, h, el: EL, kinds, colour: b64(col), normal: b64(nor) };
}
