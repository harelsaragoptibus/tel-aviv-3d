// Where a place lies in its street: how far along, how far from the middle, how far from the kerb. A small picture round the viewer names,
// for every two metres of ground, the piece of street it belongs to; the pieces themselves stand in the rows below it. The road's skin
// (surf.js) reads it, so that wheel tracks, repairs, joints, oil and drains lie along the street, and every street wears in its own way.
import * as THREE from 'three';
const S = 192, CELL = 2, PER = 64, ROWS = 40, MAX = PER * ROWS, WIN = 8;
const data = new Float32Array(S * (S + ROWS) * 4), tex = new THREE.DataTexture(data, S, S + ROWS, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
export const laneU = { uLane: { value: tex }, uLaneO: { value: new THREE.Vector3(0, 0, 0) } }; // the picture; x, z of its corner and 1 when it is filled
const hs = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };
export function createLanes({ list, use, line, kerb, wide }) { // the streets; which of them; a street as a line; its kerb reading (a multiple of 5 cm beyond the drawn edge, 255 unknown); wide(r): lanes across
  const G = new Map(), C = 96; for (const r of list) { if (!r.pts || r.pts.length < 2 || (r.flags & 4) || !use(r)) continue; const seen = new Set(), P = r.pts; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = Math.ceil(l / 40) || 1; for (let t = 0; t <= n; t++) { const k = Math.floor((P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t / n) / C) * 100003 + Math.floor((P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t / n) / C); if (!seen.has(k)) { seen.add(k); (G.get(k) || G.set(k, []).get(k)).push(r); } } } }
  const D = new Float32Array(S*S), second = new Float32Array(S*S), spare = new Int32Array(S*S); let lx = 1e9, ly = 1e9;
  return { tick(x, y) { if (Math.hypot(x - lx, y - ly) < 36) return; lx = x; ly = y; const x0 = (Math.floor(x / CELL) - S / 2) * CELL, y0 = (Math.floor(y / CELL) - S / 2) * CELL, H = S * CELL, near = new Set(); D.fill(1e9); second.fill(1e9); spare.fill(0);
      for (let q = 0; q < S * S; q++) { data[q * 4] = -1; data[q * 4+3]=0; }
      for (let i = Math.floor((x0 - 40) / C); i <= Math.floor((x0 + H + 40) / C); i++) for (let j = Math.floor((y0 - 40) / C); j <= Math.floor((y0 + H + 40) / C); j++) for (const r of G.get(i * 100003 + j) || []) near.add(r);
      let n = 0; for (const r of near) { const L = line(r), P = r.pts, hw = r.w / 2, seed = Math.floor(hs(r.name || 5000 + r.i, 11) * 4096), K = kerb(r), R0 = hw + 9;
        for (let i = 1; i < P.length && n < MAX; i++) { const ax = P[i - 1][0], ay = P[i - 1][1], bx = P[i][0], by = P[i][1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); if (l < 0.05 || Math.max(ax, bx) < x0 - R0 || Math.min(ax, bx) > x0 + H + R0 || Math.max(ay, by) < y0 - R0 || Math.min(ay, by) > y0 + H + R0) continue;
          const o = (S * S + Math.floor(n / PER) * S + (n % PER) * 3) * 4; data.set([ax - x0, ay - y0, dx / l, dy / l, L.s[i - 1], L.L, hw, seed, wide(r), r.flags & 1, l, 0], o); let any = 0;
          for (let a = Math.max(0, Math.floor((Math.min(ax, bx) - R0 - x0) / CELL)); a <= Math.min(S - 1, (Math.max(ax, bx) + R0 - x0) / CELL); a++) for (let b = Math.max(0, Math.floor((Math.min(ay, by) - R0 - y0) / CELL)); b <= Math.min(S - 1, (Math.max(ay, by) + R0 - y0) / CELL); b++) {
            const u=x0+(a+.5)*CELL-ax, v=y0+(b+.5)*CELL-ay;
            const t=Math.max(0,Math.min(l,(u*dx+v*dy)/l));
            const side=dx*v-dy*u>0, q=b*S+a, j=q*4;
            let kl=255,kr=255;
            if(K){
              const w=Math.max(0,Math.min(K.m-1,Math.floor((L.s[i-1]+t)/WIN)));
              kl=K.l[w];kr=K.r[w];
            }
            // Rank by the outside of the surveyed shoulder, not the nominal
            // lane width. Where two carriageways meet, keep both equations.
            const edge=side?kl:kr;
            const d=Math.hypot(u-dx/l*t,v-dy/l*t)-hw-(edge===255?0:edge/20);
            if(d>9 || d>=second[q])continue;
            // One exact 20-bit integer fits in the unused channel. Zero
            // means the cell has no second road within reach.
            const encoded=(n+1)*256+edge;
            if(d<D[q]){
              second[q]=D[q]; data[j+3]=spare[q]; spare[q]=encoded;
              D[q]=d; data[j]=n;
              data[j+1]=kl===255?-1:kl/20;
              data[j+2]=kr===255?-1:kr/20;
            }else{
              second[q]=d;data[j+3]=encoded;
            }
            any=1;
          }
          if (any) n++; } }
      laneU.uLaneO.value.set(x0, y0, 1); tex.needsUpdate = true; } };
}
export const LANE_GLSL = `
uniform highp sampler2D uLane; uniform highp vec3 uLaneO;
struct Lane { bool on; vec2 p; float hw, ed, len, seed, n; bool one, kerb; vec2 o; }; // o: the way out of the street on this side, x and z; p: metres along the street and to its left; ed: to the kerb; n: lanes
Lane pLane(highp vec2 w){ Lane L; L.on = false; L.p = vec2(w.x, w.y); L.hw = 3.0; L.ed = 9.0; L.len = 99.0; L.seed = 0.5; L.n = 2.0; L.one = false; L.kerb = false; L.o = vec2(0.0); if (uLaneO.z < 0.5) return L; highp vec2 q = vec2(w.x, -w.y) - uLaneO.xy; ivec2 c = ivec2(floor(q / ${CELL.toFixed(1)})); if (c.x < 0 || c.y < 0 || c.x >= ${S} || c.y >= ${S}) return L;
  highp vec4 a = texelFetch(uLane, c, 0); if (a.x < 0.0) return L; int i = int(a.x + 0.5); ivec2 o = ivec2((i % ${PER}) * 3, ${S} + i / ${PER}); highp vec4 s = texelFetch(uLane, o, 0), t = texelFetch(uLane, o + ivec2(1, 0), 0), u = texelFetch(uLane, o + ivec2(2, 0), 0);
  highp vec2 d = q - s.xy; L.on = true; L.p = vec2(t.x + dot(d, s.zw), s.z * d.y - s.w * d.x); L.len = t.y; L.hw = t.z; L.seed = t.w / 4096.0; L.n = u.x; L.one = u.y > 0.5; float k = L.p.y > 0.0 ? a.y : a.z; L.o = vec2(-s.w, -s.z) * (L.p.y > 0.0 ? 1.0 : -1.0); L.kerb = k >= 0.0; float along=clamp(dot(d,s.zw),0.,u.z);
  L.ed = L.hw + max(k, 0.0) - length(d-s.zw*along);
  // A two-metre texel must not draw a square step in the dust or
  // ironwork. Test the alternative strip at the actual surface point.
  if(a.w>0. && L.ed<1.6){
    int v=int(a.w+.5), j=(v>>8)-1;
    ivec2 o2=ivec2((j % ${PER})*3,${S}+j/${PER});
    highp vec4 seg=texelFetch(uLane,o2,0);
    highp vec2 p=q-seg.xy;
    float len=texelFetch(uLane,o2+ivec2(2,0),0).z;
    float other=texelFetch(uLane,o2+ivec2(1,0),0).z;
    float shoulder=(v&255)==255 ? 0. : float(v&255)*.05;
    float r=other+shoulder-length(p-seg.zw*clamp(dot(p,seg.zw),0.,len));
    if(r>L.ed){
      L.kerb=(v&255)!=255;
      L.o=vec2(-seg.w,-seg.z)*(seg.z*p.y-seg.w*p.x>0.?1.:-1.);
    }
    L.ed=max(L.ed,r);
  }
  return L;
}
float pH1(float s, float k){ return fract(sin(s * 91.7 + k * 47.3) * 4375.85); }
`;
