// The open ground floor of a house on pillars as people really use it: a glazed hall with a tiled floor before the stair box, letter
// boxes, meters, pipes under the ceiling, wheeled bins, bicycles, washing on a rack, striped posts beside the cars. And the garden
// walls of the yards: plaster that the rain has run down, a cap on top, a pier where a wall ends.
import * as THREE from 'three';
import { bx, cy, sp, ln, tb, tor, mg, tone } from './furniture-kits.js?v=142';
import { TYPICAL, rackGeo } from './typical.js?v=142';
const fr = (x) => x - Math.floor(x), h = (a, b = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + 3.1) * 43758.5453), AL = 0x7d8386, lin = (a) => a.map((v) => v * v);
const V = { w: 1, d: 1.5, h: 2.32 }; // the hall: a metre wide (stretched), a metre and a half deep
// Mortar flares by roughly 25 mm at grade. Share the phone's two
// vertical segments with the desktop wall, and keep end joints straight.
export function wallBody(low=false) {
  const g=tone(new THREE.BoxGeometry(1,1,1,1,2,1).translate(0,.5,0),0xffffff);
  const p=g.attributes.position,c=g.attributes.color;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y===0){
      p.setZ(i,p.getZ(i)*1.29);
      c.setXYZ(i,.60,.54,.46);
    } else if(y===.5){
      p.setY(i,.065);
      if(low)c.setXYZ(i,.87,.84,.79);
    } else if(low)c.setXYZ(i,.96,.95,.92);
  }
  g.computeVertexNormals();
  return g;
}

export function undercroftKits() {
  const tile = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) tile.push(bx(.244, .02, .29, -.375 + i * .25, .0, .15 + j * .3, (i + j) % 2 ? 0xb9b2a4 : 0xc6c0b3));
  return {
    vest: mg([tile, bx(1, .10, V.d, 0, V.h, V.d / 2, 0xd9d5ca), bx(1, V.h, .02, 0, 0, .012, 0xd3c9b4), ...[-.49, .49].flatMap((x) => [bx(.024, V.h, .05, x, 0, V.d - .03, AL), bx(.024, V.h, .05, x, 0, .04, AL), bx(.024, .06, V.d, x, V.h - .06, V.d / 2, AL), bx(.024, .06, V.d, x, 0, V.d / 2, AL)]), ...[-.16, .16].map((x) => bx(.016, V.h, .05, x, 0, V.d - .03, AL)), bx(1, .06, .05, 0, V.h - .06, V.d - .03, AL), bx(.32, .05, .05, 0, 2.02, V.d - .03, AL), bx(.33, .07, .05, -.325, 0, V.d - .03, AL), bx(.012, .42, .05, -.12, .85, V.d + .012, 0x8a8e90), bx(.24, 2.05, .012, .30, 0, .028, 0x7a5f45), bx(.02, .10, .03, .21, 1.0, .04, 0xb9a05a), bx(.17, .52, .10, -.30, 1.05, .06, 0xa4a8aa), ...[0, 1, 2, 3].map((i) => bx(.16, .11, .006, -.30, 1.07 + i * .125, .113, i % 2 ? 0xc0c4c5 : 0xd0d3d4)), TYPICAL.planter[0]().scale(.24, .82, .82).translate(-.38, .02, .60), cy(.10, .10, .03, .02, V.h - .035, .75, 0xf4efdf, 16)]),
    vestG: mg([bx(.98, V.h - .1, .008, 0, .05, V.d - .03, 0xffffff), ...[-.49, .49].map((x) => bx(.008, V.h - .1, V.d - .08, x, .05, V.d / 2, 0xffffff))]),
    pipe: mg([ln([0, 0, 0], [1, 0, 0], .055, 0xb5afa2, 12), ...[.02, .5, .98].map((x) => ln([x - .02, 0, 0], [x + .02, 0, 0], .064, 0x9a958a, 12)), ...[.25, .75].map((x) => bx(.02, .16, .02, x, .05, 0, 0x7d7f7f))]), // one metre along x, under the ceiling
    fall: mg([ln([0, 0, 0], [0, 1, 0], .052, 0xb0aa9d, 12), ln([0, .0, 0], [0, .06, 0], .064, 0x96918a, 12), ln([0, .48, 0], [0, .52, 0], .062, 0x96918a, 12)]), // a drain down a post, stretched
    rack: rackGeo(), chairW: TYPICAL.chairW[0](), cartons: TYPICAL.cartons[0](), meters: TYPICAL.meters[0](), planterU: TYPICAL.planter[0](), bin240: TYPICAL.bin240[0](), frog: TYPICAL.frog[0](),
    wall: wallBody(), band: bx(1, 1, 1, 0, 0, 0, 0xffffff) };
}
export const UCAP = { vest: 70, vestG: 70, pipe: 420, fall: 260, rack: 60, chairW: 70, cartons: 60, meters: 90, planterU: 60, bin240: 160, frog: 60, wall: 7000, band: 2600 }, UNEAR = { rack: 80, chairW: 70, cartons: 75, meters: 80, planterU: 90, bin240: 95, frog: 110, fall: 90, pipe: 95, band: 90, vest: 125, vestG: 125 };
// plaster of a garden wall: streaks from the cap down, earth splashed up at the foot, hair cracks; coursed stone where the wall is of stone (a warm colour)
export function stained(mat) { const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (sh, r) => { was.call(mat, sh, r); sh.vertexShader = 'varying vec4 vWl;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    { mat4 q = instanceMatrix; float L = length(q[0].xyz), H = length(q[1].xyz); vec3 wc = (modelMatrix * q * vec4(transformed, 1.0)).xyz; vWl = vec4(dot(wc.xz, normalize(q[0].xz)), transformed.y * H, H, abs(normal.y)); }
    #endif`); sh.fragmentShader = `varying vec4 vWl; float bH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float bN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bH(i), bH(i + vec2(1,0)), f.x), mix(bH(i + vec2(0,1)), bH(i + vec2(1,1)), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if (vWl.z > 0.3) { float u = vWl.x, y = vWl.y, top = vWl.z - y, warm = smoothstep(0.06, 0.16, diffuseColor.r - diffuseColor.b), far = 1.0 - smoothstep(30.0, 90.0, length(vViewPosition));
      if (warm > 0.4 && vWl.z > 1.2) { float r = floor(y / 0.31), x = u / 0.62 + 0.37 * bH(vec2(r, 3.0)) + 0.5 * mod(r, 2.0); vec2 f = vec2(fract(x) * 0.62, fract(y / 0.31) * 0.31), e = min(f, vec2(0.62, 0.31) - f); float j = 1.0 - smoothstep(0.006, 0.022, min(e.x, e.y) + 0.010 * (bN(vec2(u, y) * 22.0) - 0.5)); diffuseColor.rgb *= mix(1.0, 0.80 + 0.38 * bH(vec2(floor(x), r)), far) * (1.0 - 0.42 * j * far); }
      float run = smoothstep(0.42, 0.85, bN(vec2(u * 5.5, y * 0.35)) * 0.65 + bN(vec2(u * 17.0, y * 0.8)) * 0.35 + 0.18 * exp(-top * 3.0)) * exp(-top * (0.7 + 1.6 * bN(vec2(u * 2.1, 7.0))));
      float foot = 1.0 - smoothstep(0.0, 0.55, y - 0.28 * bN(vec2(u * 3.0, 1.0)));
      float blot = smoothstep(0.60, 0.78, bN(vec2(u, y) * 1.3 + 4.0) * 0.7 + bN(vec2(u, y) * 6.0) * 0.3);
      // Sparse hairlines fade between patches of weathered plaster.
      // The old threshold traced whole closed contours across the piers.
      float crackNoise = bN(vec2(u * 1.42, y * 1.9) + .19 * bN(vec2(u, y) * 13.0));
      float crack = (1.0 - smoothstep(.001, .012, abs(crackNoise - .5))) *
        smoothstep(.55, .84, bN(vec2(u * 1.4, y * 1.6 + 9.0)));
      vec3 c = diffuseColor.rgb; c *= 1.0 - 0.50 * run * far; c = mix(c, vec3(0.24, 0.20, 0.145), foot * 0.42); c *= 1.0 - 0.24 * blot; c *= 1.0 - 0.15 * crack * far; if (vWl.w > 0.5) c *= 0.78; diffuseColor.rgb = c; }`); }; mat.customProgramCacheKey = () => 'stained' + key; return mat; }

// everything under one house. e: { H, K (stair box), pil, P (outline), inPoly, edge(x, y), fh, id, cars, blob }
export function furnishOpen(b, e) {
  const { H, K, pil, P, fh, id } = e, r = (n) => h(id, n), at = (u, v) => [K.x + K.tx * u + K.nx * v, K.y + K.ty * u + K.ny * v], yaw = Math.atan2(K.nx, -K.ny), ok = (x, y, m = .3) => e.inPoly(x, y, P) && e.edge(x, y) > m, clear = (x, y, m) => ok(x, y, .35) && !pil.some((q) => Math.hypot(q[0] - x, q[1] - y) < m + .3) && !busy.some((q) => Math.hypot(q[0] - x, q[1] - y) < q[2] + m), busy = [];
  const y0 = .062, add = (k, u, v, z, turn = 0, c = [1, 1, 1], sx = 1, sy = 1, sz = 1) => { const [x, y] = at(u, v); H.add(k, x, y, z, yaw + turn, sx, sy, sz, c); };
  // the hall
  let hall = false; if (r(1) < .82 && fh > 2.35) { const w = K.hw * 2 + .1; hall = [[-w / 2, 0], [w / 2, 0], [-w / 2, 1.55], [w / 2, 1.55], [0, 1.55]].every(([u, v]) => { const [x, y] = at(u, K.hd + v); return ok(x, y, .25); }) && !pil.some((q) => { const u = (q[0] - K.x) * K.tx + (q[1] - K.y) * K.ty, v = (q[0] - K.x) * K.nx + (q[1] - K.y) * K.ny; return Math.abs(u) < w / 2 + .3 && v > K.hd - .1 && v < K.hd + 1.9; }); if (hall) { const s = Math.min(1, (fh - .06) / 2.44); add('vest', 0, K.hd, .055, 0, [1, 1, 1], w, s, 1); add('vestG', 0, K.hd, .055, 0, [1, 1, 1], w, s, 1); } }
  busy.push([K.x, K.y, Math.max(K.hw, K.hd) + .2]); { const q = at(0, K.hd + 1.2); busy.push([q[0], q[1], K.hw + .3]); }
  // meters and drains on the stair box
  { const s = r(2) < .5 ? 1 : -1; if (K.hd > 1) add('meters', s * (K.hw + .01), -.2, y0, s * Math.PI / 2); if (K.hd > 1.5) add('fall', -s * (K.hw + .07), .4, y0, 0, [1, 1, 1], 1, fh - .1, 1); }
  // pipes under the ceiling: from the stair box to the drains at two posts
  const run = (a, c, z) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .5) return; const n = Math.ceil(L / 1.5), w = Math.atan2(c[1] - a[1], c[0] - a[0]); for (let i = 0; i < n; i++) H.add('pipe', a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n, z, w, L / n, 1, 1); };
  const near = pil.map((q) => [Math.hypot(q[0] - K.x, q[1] - K.y), q]).sort((a, c) => a[0] - c[0]).slice(0, 9); let laid = 0; for (const [d, q] of near) { if (laid > 2 || d < K.hd + 1.4 || h(id + d, 5) < .35) continue; const x = q[0] + Math.cos(q[2]) * .27, y = q[1] + Math.sin(q[2]) * .27; if (!ok(x, y, .1)) continue; const z = fh - .17 - laid * .13, a = [K.x + (x - K.x) * (Math.max(K.hw, K.hd) * .9) / d, K.y + (y - K.y) * (Math.max(K.hw, K.hd) * .9) / d]; run(a, [x, y], z); H.add('fall', x, y, y0, 0, 1, z - y0 + .05, 1); laid++; }
  // posts: a dark skirting, a soft shade where they meet the floor, stripes where cars pass
  const wide = b.i % 3 ? [.34, .34] : [.62, .24], cars = e.cars; for (const q of pil) { H.add('band', q[0], q[1], .05, q[2], wide[0] + .02, .13, wide[1] + .02, [.10, .095, .088]); e.blob(q[0], q[1], .95 + wide[0] * .6, 0); if (cars && r(6) < .4) for (let k = 0; k < 5; k++) H.add('band', q[0], q[1], .35 + k * .15, q[2], wide[0] + .012, .15, wide[1] + .012, k % 2 ? [.02, .02, .022] : [.62, .42, .03]); }
  // things people keep here, against the stair box or beside a post
  const spots = []; for (const s of [1, -1]) for (let v = -K.hd + .6; v < K.hd - .3; v += 1.25) spots.push([s * (K.hw + .5), v, s * Math.PI / 2]); for (let u = -K.hw + .6; u < K.hw; u += 1.25) spots.push([u, -K.hd - .5, Math.PI]);
  let n = 0; for (const [u, v, t] of spots) { const [x, y] = at(u, v), q = h(id + n * 3.3, 8); n++; if (n === 2 || !clear(x, y, .1) && false || !ok(x, y, .45) || pil.some((p) => Math.hypot(p[0] - x, p[1] - y) < .75)) continue; if (q < .22) add('bike', u, v, y0, t, lin([[.12, .12, .13], [.62, .12, .10], [.16, .28, .46], [.72, .72, .70]][Math.floor(h(n, id) * 4)])); else if (q < .42) { add('bin240', u, v, y0, t - Math.PI / 2, [.10, .17, .11]); } else if (q < .52) add('cartons', u, v, y0, t); else if (q < .62) add('chairW', u, v, y0, t + .3); else if (q < .74) add('rack', u + (t === Math.PI ? 0 : Math.sign(u) * .2), v - (t === Math.PI ? .2 : 0), y0, t); else if (q < .84) add('planterU', u, v, y0, 0); }
  for (let k = 0; k < Math.min(5, P.length); k++) { const a = pil[Math.floor(h(id, 40 + k) * pil.length)]; if (!a || h(id, 50 + k) > .6) continue; const s = h(id, 60 + k) < .5 ? 1 : -1, x = a[0] - Math.sin(a[2]) * .62 * s, y = a[1] + Math.cos(a[2]) * .62 * s; if (!ok(x, y, .55) || busy.some((q) => Math.hypot(q[0] - x, q[1] - y) < q[2] + .4) || cars && cars.some((c) => Math.hypot(c[0] - x, c[1] - y) < 2.9)) continue; const kind = Math.floor(h(id, 70 + k) * 4); if (kind === 0) H.add('planterU', x, y, y0, 0, 1, 1, 1); else if (kind === 1) H.add('bike', x, y, y0, a[2], 1, 1, 1, [.03, .05, .08]); else if (kind === 2) H.add('rack', x, y, y0, a[2], 1, 1, 1); else H.add('bin240', x, y, y0, a[2], 1, 1, 1, [.10, .17, .11]); busy.push([x, y, .8]); }
  // round lamps on the ceiling
  for (let k = 0; k < near.length; k += 2) { const q = near[k][1], x = (q[0] + K.x) / 2, y = (q[1] + K.y) / 2; if (Math.hypot(x - K.x, y - K.y) > K.hd + .5 && ok(x, y, .6)) e.lamp(x, y, fh - .08); }
  if (cars) for (const c of cars) e.blob(c[0] + Math.cos(c[2]) * 1.1, c[1] + Math.sin(c[2]) * 1.1, 1.0 + h(c[0]) * .5, 1);
  return hall; }

// a sheet of flat marks for the ground: 0 soft shade, 1 oil, 2 crack with weeds, 3 drain, 4 cover, 5 fallen leaves, 6 mended square, 7 damp stain
export function marks(ctx, cap) {
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2; const g = cv.getContext('2d'); let sd = 1; const rnd = () => fr(Math.sin(++sd * 91.7) * 43758.5453), cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * S, Math.floor(i / 4) * S, S, S); g.clip(); g.translate(i % 4 * S, Math.floor(i / 4) * S); f(); g.restore(); }, soft = (x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(.6, `rgba(${c},${a * .55})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  cell(0, () => { soft(128, 128, 124, '16,14,12', .85); });
  cell(1, () => { for (let i = 0; i < 26; i++) soft(128 + (rnd() - .5) * 110, 128 + (rnd() - .5) * 110, 10 + rnd() * 34, '22,19,17', .16 + rnd() * .2); for (let i = 0; i < 50; i++) soft(128 + (rnd() - .5) * 200, 128 + (rnd() - .5) * 200, 2 + rnd() * 5, '18,16,14', .5); });
  cell(2, () => { const line = (x, y, a, n, w) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9; g.strokeStyle = 'rgba(28,24,19,.85)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); g.strokeStyle = 'rgba(225,215,195,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(nx + 2, ny + 2); g.stroke(); if (rnd() < .13) for (let k = 0; k < 5; k++) { g.strokeStyle = ['rgba(66,88,34,.95)', 'rgba(92,108,48,.95)', 'rgba(120,116,62,.9)'][Math.floor(rnd() * 3)]; g.lineWidth = 1.6; const b = rnd() * 6.28, l = 3 + rnd() * 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); } x = nx; y = ny; a += (rnd() - .5) * 1.1; w = Math.max(.8, w * .97); if (rnd() < .10 && n > 8) line(x, y, a + (rnd() < .5 ? 1 : -1), Math.floor(n * .4), w * .7); if (x < 8 || y < 8 || x > 248 || y > 248) return; } }; line(20, 90, .4, 34, 3); line(150, 20, 1.4, 22, 2); });
  cell(3, () => { g.fillStyle = '#7d7a73'; g.fillRect(48, 48, 160, 160); g.fillStyle = '#3a3a3a'; g.fillRect(58, 58, 140, 140); g.fillStyle = '#6b6d6e'; for (let i = 0; i < 9; i++) g.fillRect(62, 63 + i * 15, 132, 7); g.fillRect(122, 60, 10, 136); for (let i = 0; i < 14; i++) soft(30 + rnd() * 196, 30 + rnd() * 196, 20 + rnd() * 20, '40,34,26', .14); });
  cell(4, () => { g.fillStyle = '#87837a'; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill(); g.fillStyle = '#4b4b4a'; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill(); g.fillStyle = '#626261'; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (i * i + j * j < 26 && (i + j) % 2 === 0) g.fillRect(122 + i * 16, 122 + j * 16, 12, 12); g.strokeStyle = '#333'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke(); });
  cell(5, () => { for (let i = 0; i < 190; i++) { const y = 128 + (rnd() - .5) * 110 * (.4 + rnd()), x = 8 + rnd() * 240; g.save(); g.translate(x, y); g.rotate(rnd() * 6.3); g.fillStyle = ['#7a5a30', '#94743e', '#5f4a28', '#a58a4e', '#6a6a34', '#4d3a22'][Math.floor(rnd() * 6)]; g.beginPath(); g.ellipse(0, 0, 4 + rnd() * 4, 1.8 + rnd() * 2, 0, 0, 7); g.fill(); g.restore(); } });
  cell(6, () => { g.fillStyle = 'rgba(96,94,90,.62)'; g.fillRect(30, 44, 196, 160); g.strokeStyle = 'rgba(38,35,31,.7)'; g.lineWidth = 3; g.strokeRect(30, 44, 196, 160); for (let i = 0; i < 400; i++) { g.fillStyle = rnd() < .5 ? 'rgba(60,57,52,.35)' : 'rgba(170,165,155,.3)'; g.fillRect(32 + rnd() * 190, 46 + rnd() * 155, 3, 3); } });
  cell(7, () => { for (let i = 0; i < 34; i++) { const a = rnd() * 6.3, r = rnd() * 70; soft(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 18 + rnd() * 34, '52,44,33', .11 + rnd() * .10); } });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const mat = new ctx.Lit({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: .9 }); mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 aCell; varying float vFa;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((uv.x * 0.98 + 0.01 + aCell.x) / 4.0, 1.0 - (1.0 - uv.y * 0.98 - 0.01 + aCell.y) / 2.0);').replace('#include <project_vertex>', '#include <project_vertex>\n vFa = 1.0 - smoothstep(34.0, 52.0, length(mvPosition.xyz));'); sh.fragmentShader = 'varying float vFa;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vFa;'); }; mat.customProgramCacheKey = () => 'marks';
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); geo.setAttribute('aCell', at); const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}; m.renderOrder = 1; ctx.world.add(m); const o = new THREE.Object3D();
  return { m, at, begin() { m.count = 0; }, put(k, x, y, z, a, s) { if (m.count >= cap) return; o.position.set(x, z, -y); o.rotation.set(0, a, 0); o.scale.set(s, 1, s); o.updateMatrix(); at.setXY(m.count, k % 4, Math.floor(k / 4)); m.setMatrixAt(m.count++, o.matrix); } }; }
// what lies on the bare ground of yards round the viewer: a mark in every third square of three metres
export function yardMarks(k, x, y) { const G = 3.1, R = 40, n = Math.ceil(R / G), i0 = Math.floor(x / G), j0 = Math.floor(y / G); for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const r = h(i, j); if (r > .62) continue; const px = (i + .2 + .6 * h(j, i)) * G, py = (j + .2 + .6 * h(i + 7, j)) * G; if (Math.hypot(px - x, py - y) > R || k.cls(px, py) !== 9 || k.inside(px, py) || k.gap(px, py) < .8) continue; const q = r / .62; let wall = null; if (k.near(px, py)) wall = k.wall(px, py, 2.2); if (wall && q < .65) { k.put(q < .4 ? 5 : 7, wall.x + wall.nx * .5, wall.y + wall.ny * .5, .075, Math.atan2(wall.nx, -wall.ny), 1.0 + q); continue; } const t = q < .42 ? 2 : q < .60 ? 1 : q < .76 ? 6 : q < .84 ? 4 : q < .92 ? 3 : 7; k.put(t, px, py, .075, h(i, j + 5) * 6.28, t === 2 ? 2.4 + r * 2 : t === 4 ? .85 : t === 3 ? .75 : 1.4 + r); } }
