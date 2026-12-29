import { uploadInstances } from './dynamic-buffers.mjs?v=143';
import { seatCopies } from './hill.js?v=143';
// Real shop names over real shop fronts: the city's business licence register, street level only (shops.json), and shops
// mapped in OpenStreetMap that the register lacks (fronts.json). fronts.js gives each name its bay. The nearest signs share one text atlas, so the city's five thousand names cost one small texture.
import * as THREE from 'three';
const COLS = 5, ROWS = 32, W = 384, H = 64, SIZE = 2048;
const LOOK = { food: [['#7a1f1c', '#fff4e2'], ['#1d1c1a', '#f3d9a2'], ['#f3ead9', '#5a2a18'], ['#20423a', '#f5efe0']], market: [['#0f6b3a', '#ffffff'], ['#f4f4ef', '#b3221c'], ['#c8281f', '#ffffff'], ['#f2c230', '#1d1d1d']], hair: [['#161618', '#f4f4f4'], ['#f4f1ee', '#2b2b2b'], ['#6b4a63', '#ffffff']], shop: [['#f5f5f2', '#1d2b4a'], ['#23324f', '#ffffff'], ['#2a2a2c', '#f4f4f0'], ['#e9e4da', '#6b2a22'], ['#1f5a73', '#ffffff']] };
const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
export function createShops(ctx) { // { world, Lit, lowq, placed }
  const placed = ctx.placed; for (const s of placed) { const L = LOOK[s.kind] || LOOK.shop; s.c = L[hash(s.name) % L.length]; }
  const cells = new Map(), C = 60; for (const s of placed) { const k = Math.floor(s.x / C) + ',' + Math.floor(s.y / C); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new ctx.Lit({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, roughness: 0.5 });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n { vec2 q = (uv * vec2(${W}.0, ${H}.0) + vec2(aCell.x * ${W}.0, ${SIZE}.0 - (aCell.y + 1.0) * ${H}.0)) / ${SIZE}.0; vMapUv = q; vEmissiveMapUv = q; }`); };
  const CAP = ctx.lowq ? 60 : COLS * ROWS, R = ctx.lowq ? 90 : 170, geo = new THREE.BoxGeometry(1, 1, 0.12), at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2); geo.setAttribute('aCell', at);
  { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) if (i < 16 || i > 19) u.setXY(i, 0.012, 0.5); } // only the front carries the lettering; edges take the board's colour
  const mesh = new THREE.InstancedMesh(geo, mat, CAP); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.raycast = () => {}; ctx.world.add(mesh);
  const slot = new Map(), free = Array.from({ length: CAP }, (_, i) => i), o = new THREE.Object3D(); let lx = 1e9, ly = 1e9;
  const draw = (s, i) => { const x0 = (i % COLS) * W, y0 = Math.floor(i / COLS) * H, k = (W / H) / (s.w / 0.56); g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.fillStyle = s.c[0]; g.fillRect(x0, y0, W, H); g.fillStyle = s.c[1]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = /[\u0590-\u05ff]/.test(s.name) ? 'rtl' : 'ltr'; g.font = '700 40px Heebo, Arial, sans-serif'; const w = g.measureText(s.name).width * k, f = Math.min(1, (W - 34) / w); g.translate(x0 + W / 2, y0 + H / 2 + 3); g.scale(k * f, Math.max(f, 0.62)); g.fillText(s.name, 0, 0); g.restore(); };
  return {
    count: placed.length, placed, shown: () => mesh.count, reset() { lx = 1e9; },
    night(v) { mat.emissiveIntensity = v * 0.55; },
    tick(x, y, on) {
      mesh.visible = on; if (!on || Math.hypot(x - lx, y - ly) < 10) return; lx = x; ly = y; const near = [];
      const r = Math.ceil(R / C), cx = Math.floor(x / C), cy = Math.floor(y / C); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const s of cells.get((cx + i) + ',' + (cy + j)) || []) { const d = Math.hypot(s.x - x, s.y - y); if (d < R) near.push([d, s]); }
      near.sort((a, b) => a[0] - b[0]); near.length = Math.min(near.length, CAP); const keep = new Set(near.map((q) => q[1])); for (const [s, i] of slot) if (!keep.has(s)) { slot.delete(s); free.push(i); }
      let dirty = false; near.forEach(([, s], k) => { let i = slot.get(s); if (i == null) { i = free.pop(); slot.set(s, i); draw(s, i); dirty = true; } at.setXY(k, i % COLS, Math.floor(i / COLS)); o.position.set(s.x, s.v, -s.y); o.rotation.set(0, Math.atan2(s.nx, -s.ny), 0); o.scale.set(s.w, 0.56, 1); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); });
      mesh.count = near.length; seatCopies(mesh); uploadInstances(mesh, at); if (dirty) tex.needsUpdate = true;
    },
  };
}
