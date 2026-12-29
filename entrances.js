import { uploadInstances } from './dynamic-buffers.mjs?v=141';
import {queuePlot,paintPlots} from './plot-grade.mjs?v=141';
import { hillAt } from './hill.js?v=141';
import { turns } from './turns.mjs?v=141';
// How buildings meet the street: doors, number plates, open ground floors on pillars, front yards, fences and hedges.
// Doors stand on the wall that faces the address street (municipal address points, layer 527); yards end where the land
// plot ends (layer 524). The wall shader draws the lobby recess itself; this file adds what stands in front of the wall.
// Everything but the pillars exists only near the viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { domesticGlass } from './domestic-glass.js?v=141';
import { LISTED, buildListed } from './listed.js?v=141';
import { level } from './level.js?v=141';
import { readingFences } from './coastal-bridges.mjs?v=141';
import { barrierLayers, barrierGrade } from './mapped-barriers.mjs?v=141';
import { crossings, gardenSpans, gateAprons } from './yard-walls.mjs?v=141';
import { undercroftKits, wallBody, UCAP, UNEAR, stained, furnishOpen, marks, yardMarks } from './undercroft.js?v=141';

const fr = (x) => x - Math.floor(x), h1 = (n) => fr(Math.sin(n) * 43758.5453123), h2 = (a, b) => fr(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const CW = { 0: 3.4, 1: 3.0, 2: 4.4, 3: 3.4, 4: 3.4, 5: 3.9, 6: 1.6, 7: 5.0 };
export const FACT = { listed: 1, renewed: 2, fresh: 4, ramp: 8, racks: 16, school: 32, stone: 64 };
export const floorH = (b) => Math.min(4.8, Math.max(2.6, Math.max(2.2, b.h) / Math.max(1, b.floors)));
const nCells = (st, L) => (st === 6 ? Math.max(1, Math.floor(L / 3.2)) : Math.max(1, Math.floor(L / (CW[st] || 3.4) + 0.35)));
// the door opening of each era, in metres; the wall shader holds the same numbers
export function doorDims(st, cu, fh) { const top = fh - 0.3;
  if (st === 1) return { hw: Math.min(0.75, cu * 0.4), ht: Math.min(2.85, top), dp: 0.3 };
  if (st === 5) return { hw: Math.min(1.7, cu * 0.44), ht: Math.min(3.0, top), dp: 1.2 };
  if (st === 7) return { hw: Math.min(1.5, cu * 0.4), ht: Math.min(2.6, top), dp: 0.8 };
  return { hw: Math.min(0.95, cu * 0.4), ht: Math.min(2.4, top), dp: 0.9 }; }

// ---- reading: done before the walls are built, because the doors decide how the walls look
export function readPlots(dv, np = dv.getUint32(8, true), o = 16 + dv.getUint32(0,true)*8 + dv.getUint32(4,true)*12) {
  const plots = []; for (let i = 0; i < np; i++) { const x = dv.getInt16(o, true) / 4, y = dv.getInt16(o + 2, true) / 4, n = dv.getUint16(o + 4, true); o += 6; const p = [], t = []; for (let k = 0; k < n; k++, o += 6) { p.push([x + dv.getInt16(o, true) / 20, y + dv.getInt16(o + 2, true) / 20]); t.push(dv.getUint16(o + 4, true)); } plots.push({ i, p, t }); }
  return plots;
}

export async function readEntrances(buf, js, list, streets) {
  const raw = js.keys ? buf : await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(raw);
  const nf = dv.getUint32(0, true), nd = dv.getUint32(4, true), np = dv.getUint32(8, true); let o = 16, doors = 0;
  for (let i = 0; i < nf; i++, o += 8) { const b = list[dv.getUint32(o, true)]; if (!b) continue; b.facts = dv.getUint16(o + 4, true); const s = dv.getUint8(o + 6); if (s !== 255) b.style = s; b.redone = dv.getUint8(o + 7); }
  for (let i = 0; i < nd; i++, o += 12) { const b = list[dv.getUint32(o, true)]; if (!b) continue; const s = dv.getUint16(o + 10, true), k = dv.getUint8(o + 7);
    (b.doors || (b.doors = [])).push({ e: dv.getUint16(o + 4, true), c: dv.getUint8(o + 6), n: dv.getUint16(o + 8, true), k: k ? ' אבגדהוזחטיכלמנסעפצקרשת'[k] : '', st: s >= 30000 ? js.streets[s - 30000] : s ? streets[s - 1] : '' }); doors++; }
  for (const [a, h] of js.dups) if (list[a]) { list[a].dup = true; if (list[h] && !(list[a].flags & 16) && list[h].h < list[a].h * .55) { list[h].h = list[a].h; list[h].floors = list[a].floors; } if (list[h] && !list[h].name) list[h].name = list[a].name; } // an OpenStreetMap outline of a house the municipality already gives
  const plots = readPlots(dv, np, o);
  for (const [i, L] of Object.entries(LISTED)) { const b = list[i]; if (!b) continue; b.listed = L; if (L.paint) b.paint = L.paint; if (L.style != null) b.style = L.style; if (L.floors) b.floors = L.floors; if (L.h) b.h = L.h; if (L.wear) b.wear=L.wear; if (L.closed) b.flags &= ~1; if (L.open) b.flags |= 1; }
  for (const b of list) if (!b.paint && b.facts & FACT.renewed && !b.listed) b.paint = [[243, 240, 232], [236, 230, 218], [228, 224, 216]][b.i % 3];
  return { plots, doors, barriers: js.barriers, ramps: js.ramps };
}
// what the wall builder asks for: door cells + 1 on edge i, and the kind of wall (1 with a door, 2 part of a curve)
export { wallDoors, curvedEdges } from './geometry.mjs?v=141';
export const isOpenGround = (b, hasShop) => b.flags % 2 === 1 && !hasShop && !b.vols && !b.lm && b.floors >= 2 && b.h > 5.2 && b.style <= 5; // pillars in the record and no registered shop on the ground floor

const wallAt = (b, d) => { const P = b.arc ? b.arc.ring : b.pts, a = P[d.e], c = P[(d.e + 1) % P.length]; if (!a) return null; const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / L, ty = (c[1] - a[1]) / L, n = nCells(b.style, L), cu = L / n, u = Math.min(n - 1, d.c) * cu + cu / 2; return { x: a[0] + tx * u, y: a[1] + ty * u, tx, ty, nx: ty, ny: -tx, cu, L, u, a }; };
const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const segD = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
const edgeDist = (x, y, p) => { let m = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; m = Math.min(m, segD(x, y, a[0], a[1], c[0], c[1])); } return m; };

// ---- open ground floors: pillars every bay a little inside the walls, and the stair box behind the door
export function lobbyBox(b) { // centre, half sizes and direction of the stair box under an open building
  if (b.lobby !== undefined) return b.lobby; const P = b.pts, d = b.doors && b.doors[0]; let w = d && wallAt(b, d);
  if (!w) { let best = 0; for (let i = 0; i < P.length; i++) { const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - P[i][0], c[1] - P[i][1]); if (L > best) { best = L; w = wallAt(b, { e: i, c: Math.floor(nCells(b.style, L) / 2) }); } } }
  for (const [hw, hd, back] of [[1.9, 2.4, 3.2], [1.7, 2, 2.4], [1.5, 1.6, 1.6], [1.3, 1.2, .9]]) for (const s of [0, 1.2, -1.2, 2.6, -2.6]) { const cx = w.x + w.tx * s - w.nx * (back + hd), cy = w.y + w.ty * s - w.ny * (back + hd); let ok = true;
    for (const f of [-1, 1]) for (const g of [-1, 1]) { const x = cx + w.tx * hw * f + w.nx * hd * g, y = cy + w.ty * hw * f + w.ny * hd * g; if (!inPoly(x, y, P) || edgeDist(x, y, P) < .25) ok = false; }
    if (ok) return (b.lobby = { x: cx, y: cy, hw, hd, tx: w.tx, ty: w.ty, nx: w.nx, ny: w.ny }); }
  return (b.lobby = null); }
export function pillarsOf(b) { if (b.pillars) return b.pillars; const P = b.pts, out = [], K = lobbyBox(b), put = (x, y, a) => { if (!inPoly(x, y, P) || edgeDist(x, y, P) < .2) return; if (K) { const dx = x - K.x, dy = y - K.y; if (Math.abs(dx * K.tx + dy * K.ty) < K.hw + .3 && Math.abs(dx * K.nx + dy * K.ny) < K.hd + .3) return; } for (const q of out) if (Math.hypot(q[0] - x, q[1] - y) < 1.9) return; out.push([x, y, a]); };
  for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.4) continue; const tx = (c[0] - a[0]) / L, ty = (c[1] - a[1]) / L, n = Math.max(1, Math.round((L - 1) / 4.4)); for (let k = 0; k <= n; k++) { const u = .55 + (L - 1.1) * k / n; put(a[0] + tx * u - ty * .42, a[1] + ty * u + tx * .42, Math.atan2(ty, tx)); } }
  const [x0, y0, x1, y1] = b.bb; if ((x1 - x0) * (y1 - y0) > 150) { const a = P[0], c = P[1], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / L, ty = (c[1] - a[1]) / L, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2; for (let u = -r; u <= r; u += 4.6) for (let v = -r; v <= r; v += 4.6) { const x = mx + tx * u - ty * v, y = my + ty * u + tx * v; if (inPoly(x, y, P) && edgeDist(x, y, P) > 2.6) put(x, y, Math.atan2(ty, tx)); } }
  return (b.pillars = out); }

// ---- the kit: small solid things, one mesh each
const tone = (g, c) => { g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c) => tone(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
const cyl = (r0, r1, h, x, y, z, c, n = 10) => tone(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), c);
function leaves(n, W, H, D, seed, cols, size = .17) { // a clipped mass of leaves, W x H x D, standing on the ground
  const P = [], N = [], C = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = new THREE.Color();
  for (let i = 0; i < n; i++) { const f = h2(seed, i), a = h2(seed + 1, i), b = h2(seed + 2, i), top = f < .26, s = i % 2 ? 1 : -1, x = (a - .5) * W, y = top ? H * (.94 + .1 * b) : H * (.04 + .93 * b), z = top ? (h2(seed + 3, i) - .5) * D : s * D / 2 * (.88 + .22 * h2(seed + 3, i)), nx = 0, ny = top ? 1 : .35, nz = top ? 0 : s;
    e.set((h2(seed + 4, i) - .5) * 1.6 + (top ? -1.57 : 0), (h2(seed + 5, i) - .5) * 1.6, h2(seed + 6, i) * 6.28); q.setFromEuler(e); const z0 = size * (.7 + .7 * h2(seed + 7, i)); k.set(cols[i % cols.length]).multiplyScalar(.62 + .5 * y / H * (.7 + .5 * h2(seed + 8, i)));
    for (const [px, py] of [[-1, 0], [0, -.62], [1, 0], [-1, 0], [1, 0], [0, .62]]) { v.set(px * z0, py * z0, 0).applyQuaternion(q); P.push(x + v.x, Math.max(.01, y + v.y), z + v.z); N.push(nx, ny, nz); C.push(k.r, k.g, k.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; }
// after dark the street lamps warm the lower walls (the wall shader does this for the plaster); solid things on the walls take the same light
export const glowU = { value: 0 };
export function lampGlow(mat, k = .16) { const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : ''; mat.onBeforeCompile = (sh, r) => { if (was) was.call(mat, sh, r); sh.uniforms.uEnGlow = glowU; sh.vertexShader = 'varying float vEnY;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vEnY = (modelMatrix * q).y; }'); sh.fragmentShader = 'uniform float uEnGlow; varying float vEnY;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += sqrt(max(diffuseColor.rgb, vec3(0.0))) * vec3(1.0, .72, .42) * ${k.toFixed(3)} * uEnGlow * uEnGlow * exp(-max(vEnY, 0.0) / 4.5);`); }; mat.customProgramCacheKey = () => 'glow' + k + key; return mat; }
export function laundryGeometry() { // three lines on a rack under a window
  const cloth = [], cols = [0xf2f2f0, 0x6f8fb8, 0xb84a45, 0xf0ead8, 0x3f4a5c, 0xe8c65a, 0x8fb09a]; for (let r = 0; r < 3; r++) { cloth.push(box(1.7, .008, .008, 0, 0, .18 + r * .17, 0xd8d8d8)); let x = -.8; for (let i = 0; x < .7; i++) { const w = .2 + .22 * h2(r, i), h = .32 + .38 * h2(r + 5, i); if (h2(r + 9, i) > .25) cloth.push(tone(new THREE.BoxGeometry(w, h, .012).rotateX((h2(r + 2, i) - .5) * .12).translate(x + w / 2, -h / 2, .18 + r * .17), cols[(i * 3 + r * 2) % 7])); x += w + .04; } }
  cloth.push(box(.03, .03, .56, -.86, 0, .28, 0x9a9ea0), box(.03, .03, .56, .86, 0, .28, 0x9a9ea0)); return mergeGeometries(cloth); }
function bush(n, W, H, seed, cols, size) { // leaves around a rounded mass, on a dark inside of the same green
  const g0 = tone(new THREE.IcosahedronGeometry(.5, 1).scale(W * .8, H * .82, W * .8).translate(0, H * .47, 0), new THREE.Color(cols[0]).multiplyScalar(.45)), P = [], N = [], C = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = h2(seed, i) * 6.283, t = -.55 + 1.5 * h2(seed + 1, i), c = Math.sqrt(Math.max(0, 1 - Math.min(1, t * t))), rr = .9 + .2 * h2(seed + 2, i), x = Math.cos(a) * c * W / 2 * rr, z = Math.sin(a) * c * W / 2 * rr, y = H * (.48 + .5 * Math.min(1, t) * rr); e.set(h2(seed + 4, i) * 6, h2(seed + 5, i) * 6, h2(seed + 6, i) * 6); q.setFromEuler(e); const z0 = size * (.7 + .7 * h2(seed + 7, i)); k.set(cols[i % cols.length]).multiplyScalar(.6 + .5 * Math.max(0, y / H));
    for (const [px, py] of [[-1, 0], [0, -.62], [1, 0], [-1, 0], [1, 0], [0, .62]]) { v.set(px * z0, py * z0, 0).applyQuaternion(q); P.push(x + v.x, Math.max(.01, y + v.y), z + v.z); N.push(Math.cos(a) * c, Math.max(.2, t), Math.sin(a) * c); C.push(k.r, k.g, k.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return mergeGeometries([g0, g]); }
// The phone leaf sheet already has a broadleaf spray in its upper left
// cell. Mirror its dense centre over the hedge, keeping opaque shadowed
// leaves behind the cutouts. Only hedgeFar uses the soft kit on phones.
export function hedgeLeaves(mat, atlas) {
  if (!atlas) return mat;
  mat.map = atlas.value;
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 patchUV = abs(2.0 * fract(.5 * vMapUv) - 1.0);
      vec4 tips = texture2D(map, vec2(.05,.60) + patchUV * vec2(.15,.30));
      diffuseColor.rgb *= mix(vec3(.56,.64,.48), tips.rgb * 2.45, tips.a);
    `);
  };
  return mat;
}

// The phone kit keeps one opaque material and one instanced mesh. A worn
// outline and low crown soften the joints between clipped metre sections.
export function phoneHedge() {
  const g = new THREE.BufferGeometry(), p = [], n = [], c = [], idx = [], uv = [];
  const leaf = new THREE.Color(0x576f39);
  function vertex(x, y, z, nx, ny, nz, shade) {
    const l = Math.hypot(nx, ny, nz);
    p.push(x, y, z);
    n.push(nx / l, ny / l, nz / l);
    c.push(leaf.r * shade, leaf.g * shade, leaf.b * shade);
  }
  // The centre of each end meets its neighbour. Corners turn inwards and
  // the middle of each flank bows out, within the reserved planting width.
  const rim = [[-.392,.824,.331],[.046,.929,.377],[.405,.867,.307],[.50,.906,0],
    [.394,.838,-.323],[-.051,.913,-.369],[-.403,.871,-.316],[-.50,.922,0]];
  for (const [x, z, s] of [[-1,1,0],[1,1,2.3],[1,-1,4],[-1,-1,6.3],[-1,1,8]]) {
    vertex(.50*x, 0, .312*z, .48*x, .05, z, .56);
    uv.push(s, .14*s);
  }
  let s = 0;
  for (let i = 0; i <= 8; i++) {
    const [x,y,z] = rim[i%8];
    vertex(x, y, z, 1.85*x, .61 + 1.6*(y-.82), 2.65*z, .97 + 2.3*(y-.82));
    uv.push(s + .21*y, 2.85*y + .14*s);
    s += (i&2) ? .85 : 1.15;
  }
  for (let i = 0; i < 4; i++) {
    const j = 5 + 2*i;
    idx.push(i,i+1,j+1, i,j+1,j, j+1,i+1,j+2);
  }
  // Separate top UVs keep the leaf pattern in scale on the shallow crown.
  const crownUV = (x,z) => uv.push(2.3*x + .37*z + .2, 2.3*z - .37*x + .3);
  vertex(-.037, .975, .025, -.03, 1, .03, 1.32);
  crownUV(-.037,.025);
  for (let i = 0; i < 8; i++) {
    const corner = (5+i)*3;
    for (const a of [p,n,c]) a.push(a[corner],a[corner+1],a[corner+2]);
    crownUV(p[corner], p[corner+2]);
    idx.push(15+i, 15+(i+1)%8, 14);
  }
  g.setIndex(idx);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  for (const [k, a] of [['position', p], ['normal', n], ['color', c]])
    g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  return g;
}


function kits(P, low) { // P: leafy models of grow.js (desktops)
  const G = [0x566a3a, 0x677c45, 0x4a5c33, 0x7a8b52], rail = [box(1, .05, .04, 0, .97, 0, 0xffffff), box(1, .04, .03, 0, .08, 0, 0xffffff), box(.05, 1.02, .05, -.475, .51, 0, 0xffffff)]; for (let i = 1; i < 9; i++) rail.push(box(.016, .9, .016, -.475 + i * .1056, .52, 0, 0xffffff));
  const mail = [box(.96, .62, .16, 0, .31, .08, 0xb9bdbf)]; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { mail.push(box(.215, .175, .012, -.345 + i * .23, .11 + j * .2, .166, [0xd4d7d8, 0xc6cacc, 0xdcdedd][(i * 3 + j) % 3])); mail.push(box(.13, .018, .006, -.345 + i * .23, .16 + j * .2, .175, 0x25282a)); }
  const arch = [], AN = 9; for (let i = 0; i < AN; i++) { const a = Math.PI * (i + .5) / AN; arch.push(tone(new THREE.BoxGeometry(.245, .25, .1).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * .87, 2.1 + Math.sin(a) * .87, .05), i % 2 ? 0xffffff : 0xeae4d8)); } for (const s of [-1, 1]) for (let j = 0; j < 6; j++) arch.push(box(j % 2 ? .24 : .34, .33, .09, s * (j % 2 ? .87 : .92), .18 + j * .345, .045, j % 2 ? 0xf6f0e4 : 0xffffff));
  const leaf = (w, h, glass) => [box(w, .07, .06, 0, h - .035, .03, 0xffffff), box(.06, h, .06, -w / 2 + .03, h / 2, .03, 0xffffff), box(.06, h, .06, w / 2 - .03, h / 2, .03, 0xffffff), box(.05, h, .05, 0, h / 2, .03, 0xffffff), box(w - .1, h - .1, .012, 0, h / 2, .02, glass), box(.03, .5, .05, .1, 1.05, .08, 0xc9ccce)];
  const canR = (() => { const s = new THREE.Shape(); s.moveTo(-1.15, 0); s.lineTo(-1.15, .55); s.absarc(-.6, .55, .55, Math.PI, Math.PI / 2, true); s.lineTo(.6, 1.1); s.absarc(.6, .55, .55, Math.PI / 2, 0, true); s.lineTo(1.15, 0); s.closePath(); return tone(new THREE.ExtrudeGeometry(s, { depth: .13, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).scale(1, 1, 1).translate(0, .13, 0), 0xffffff); })();
  const bike = () => { const p = []; for (const x of [-.52, .52]) p.push(tone(new THREE.TorusGeometry(.33, .022, 5, 18).translate(x, .34, 0), 0x1d1f20)); const bar = (x0, y0, x1, y1, c) => { const L = Math.hypot(x1 - x0, y1 - y0); p.push(tone(new THREE.CylinderGeometry(.018, .018, L, 5).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), c)); }; bar(-.52, .34, -.14, .34, 0xffffff); bar(-.14, .34, .38, .78, 0xffffff); bar(-.22, .78, .38, .8, 0xffffff); bar(-.14, .34, -.24, .92, 0xffffff); bar(-.52, .34, -.22, .76, 0xffffff); bar(.52, .34, .36, 1.02, 0xffffff); p.push(box(.24, .05, .1, -.25, .95, 0, 0x1a1a1a), box(.05, .03, .5, .35, 1.03, 0, 0x2a2a2a)); return p; };
  const hoop = [tone(new THREE.TorusGeometry(.3, .024, 6, 12, Math.PI).translate(0, .55, 0), 0xa8adb0), cyl(.024, .024, .55, -.3, .275, 0, 0xa8adb0, 6), cyl(.024, .024, .55, .3, .275, 0, 0xa8adb0, 6)];
  const perg = []; for (const x of [-1.9, 1.9]) for (const z of [-1.2, 1.2]) perg.push(box(.12, 2.4, .12, x, 1.2, z, 0xffffff)); for (const z of [-1.2, 1.2]) perg.push(box(4.4, .16, .09, 0, 2.45, z, 0xffffff)); for (let i = 0; i < 11; i++) perg.push(box(.06, .12, 3, -2 + i * .4, 2.58, 0, 0xffffff));
  const dish = [tone(new THREE.SphereGeometry(.45, 14, 5, 0, 6.2832, 0, .75).rotateX(-2.2).translate(0, 1.0, .2), 0xe4e4e0), cyl(.025, .025, .9, 0, .45, 0, 0x8a8e90, 6), box(.02, .02, .5, 0, 1.0, .3, 0x8a8e90)];
  const mast = [cyl(.02, .03, 3.4, 0, 1.7, 0, 0x8f9396, 5)]; for (let i = 0; i < 5; i++) mast.push(box(.9 - i * .12, .014, .014, 0, 2.5 + i * .19, 0, 0xa6aaac));
  return {
    ...(low ? {wall:wallBody(true)} : {}),
    cube: tone(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), 0xffffff), rail: mergeGeometries(rail), hedge: P || low ? null : leaves(240, 1.02, 1, .9, 3.1, G, .108), hedgeFar: P ? null : phoneHedge(), shrubFar: tone(new THREE.IcosahedronGeometry(.5, 1).scale(.95, .85, .95).translate(0, .42, 0), 0x5a6d3c),
    shrub: bush(130, .98, .9, 8.3, [0x5b7040, 0x71854b, 0x4f6137, 0x83935a], .12), flower: bush(110, .9, .75, 4.4, [0x55693a, 0x657c45, 0xb8507a, 0x5c7240, 0x6d8248, 0xc87a3c], .105),
    mail: mergeGeometries(mail), arch: mergeGeometries(arch), leaf: mergeGeometries(leaf(1.9, 2.35, 0x8b9aa2)), canopyR: canR, bike: mergeGeometries(bike()), hoop: mergeGeometries(hoop), pergola: mergeGeometries(perg), dish: mergeGeometries(dish), mast: mergeGeometries(mast),
    bin: mergeGeometries([box(.58, .9, .66, 0, .53, 0, 0xffffff), box(.62, .07, .74, 0, 1.02, .02, 0xd6d6d6), cyl(.09, .09, .06, -.24, .09, -.3, 0x1c1c1c, 8).rotateX(0), box(.5, .04, .05, 0, .98, -.4, 0xb0b0b0)]),
    gas: mergeGeometries([cyl(.185, .185, 1.05, -.21, .56, .22, 0x9fa3a5, 12), cyl(.185, .185, 1.05, .21, .56, .22, 0x9fa3a5, 12), cyl(.06, .1, .12, -.21, 1.14, .22, 0x5a5d5f, 8), cyl(.06, .1, .12, .21, 1.14, .22, 0x5a5d5f, 8), box(.7, .03, .03, 0, .9, .42, 0x6b6f71)]),
    gastank: mergeGeometries([tone(new THREE.CapsuleGeometry(.55, 1.6, 5, 12).rotateZ(Math.PI / 2).translate(0, .9, 0), 0xf0f0ec), box(.12, .5, .7, -.7, .2, 0, 0x8a8c8c), box(.12, .5, .7, .7, .2, 0, 0x8a8c8c), cyl(.18, .18, .2, 0, 1.5, 0, 0xb8bcbc, 10)]),
    com: mergeGeometries([box(.13, .24, .035, 0, 0, .018, 0x9a9fa2), box(.09, .05, .01, 0, .07, .04, 0x1c1f22), box(.09, .11, .008, 0, -.04, .039, 0x3a3f43)]),
    gate: mergeGeometries([box(1, .05, .04, 0, .97, 0, 0xffffff), box(1, .05, .04, 0, .05, 0, 0xffffff), box(.05, 1, .04, -.475, .5, 0, 0xffffff), box(.05, 1, .04, .475, .5, 0, 0xffffff), box(.92, .9, .012, 0, .5, 0, 0xe8e8e8)]),
    ...(P && { hedge: P.hedge, hedgeFar: P.hedgeFar, shrub: P.shrub, shrubFar: P.shrubFar, flower: P.flower(0xb8507a) }),
  };
}
const lin = (a) => a.map((v) => v * v); // screen tones to light, as the wall shader does
const IRON = [[.12, .13, .14], [.70, .70, .68], [.10, .17, .13], [.10, .14, .22]], STONE = [[.80, .72, .58], [.76, .68, .55], [.84, .78, .66]];

// The kerb survey includes the parking strip omitted by the centre-line
// road width. Leave a walking line beyond the outer leaves at both ends
// and the middle of each new section, including on a corner bevel.
export function frontGreenFits(pave, x, y, tx, ty, length, depth) {
  if (!pave) return true;
  const margin = 1.2 + .5 * depth, dx = tx * length * .5, dy = ty * length * .5;
  return pave(x, y, margin) && pave(x - dx, y - dy, margin) && pave(x + dx, y + dy, margin);
}

// Only the established 1.5 by 1 metre beds of non-lawn plots can cover
// the yard finish. Preserve their dimensions, alignment and two faces.
export function gardenBed(x, y, tx, ty) {
  const vertex = (u, v) => [x + tx*u - ty*v, 0, -(y + ty*u + tx*v)];
  const a = vertex(-.75, -.5), b = vertex(.75, -.5);
  const c = vertex(.75, .5), d = vertex(-.75, .5);
  return [...a, ...b, ...c, ...a, ...c, ...d];
}

// Zero means that a covered tile hasn't supplied usable ground yet.
// Outside the survey, the underlying plot still supplies its own garden.
// Keep these decisions separate from permanently cached plot geometry.
export function plotRoots(ground, loadedTiles) {
  const known = new WeakMap(), pending = [];
  let version;
  const soil = k => k === 6 || k === 7 || k === 11;
  function support(x, y, radius, bed) {
    const k = ground?.(x, y);
    if (k == null) return bed ? 'bed' : 'soil';
    if (!k) return 'wait';
    if (soil(k)) {
      // A lone soft sample can be surrounded by pavement. Reject those
      // specks and any overlap with the carriageway or a cycle lane.
      const r = .55 * radius;
      let count = 0;
      for (const a of [ground(x-r,y), ground(x+r,y), ground(x,y-r), ground(x,y+r)]) {
        if (a === 0) return 'wait';
        if (a === 1 || a === 10) return 'skip';
        if (soil(a)) count++;
      }
      return count >= 2 ? 'soil' : 'skip';
    }
    if (k !== 9 || !bed) return 'skip';
    // The centre, all four corners and all four edge midpoints must
    // belong to the same yard. Do not cover the adjoining pavement.
    for (const [a,b] of [[0,3], [3,6], [6,15], [15,0]]) {
      for (const v of [ground(bed[a], -bed[a+2]),
        ground((bed[a]+bed[b])*.5, -(bed[a+2]+bed[b+2])*.5)]) {
        if (v === 0) return 'wait';
        if (v !== 9) return 'skip';
      }
    }
    return 'bed';
  }
  function resolve(matrix, x, y, bed) {
    if (known.has(matrix)) return known.get(matrix);
    const outcome = support(x, y, .67 * Math.hypot(matrix[0], matrix[2]), bed);
    if (outcome !== 'wait') known.set(matrix, outcome);
    return outcome;
  }
  return {
    // A distant tile may load every few frames. A stationary camera
    // only needs fresh instance buffers if a visible plant now has soil.
    changed() {
      if (!pending.length) return false;
      const current = loadedTiles?.();
      if (current === version) return false;
      version = current;
      for (let i = pending.length - 1; i >= 0; i--) {
        const outcome = resolve(...pending[i]);
        if (outcome === 'wait') continue;
        if (outcome !== 'skip') return true;
        pending[i] = pending[pending.length - 1];
        pending.pop();
      }
      return false;
    },
    begin() { pending.length = 0; version = loadedTiles?.(); },
    at(matrix, x, y, bed) {
      const outcome = resolve(matrix, x, y, bed);
      if (outcome === 'wait') pending.push([matrix, x, y, bed]);
      return outcome;
    }
  };
}

// ctx: { world, Lit, grain(mat), surface(mat, kind), flat(mesh, y), lowq, data, cells(x, y, r), wall(b) -> plaster colour, plants, leafMat, leafDepth: near.js, desktops, inside(x, y), gap(x, y), wet(x, y), rail(x, y), tree(x, y, r), stop(x, y, r), green(x, y), shopAt(x, y, r) }
export function createEntrances(ctx) {
  const low = ctx.lowq, R = low ? 60 : 135, CAP = low ? { cube: 1500, wall: 720, gate: 48, rail: 300, hedgeFar: 500, leaf: 60, canopyR: 60, arch: 60, mail: 60 } : { cube: 14000, rail: 3800, hedge: 340, hedgeFar: 3000, shrub: 160, shrubFar: 1100, flower: 90, mail: 260, arch: 160, leaf: 260, canopyR: 260, bike: 160, hoop: 300, pergola: 220, dish: 240, mast: 200, bin: 320, gas: 240, gastank: 70, com: 420, gate: 320 };
  if (!low) Object.assign(CAP, UCAP); const NEAR = { ...(low ? {} : UNEAR), com: 45, mail: 90, hoop: 80, bike: 90, gas: 90, bin: 110 }, K = Object.assign(kits(ctx.plants, low), low ? {} : undercroftKits()), M = {}, hard = lampGlow(ctx.grain(new ctx.Lit({ vertexColors: true }))), metal = lampGlow(new ctx.Lit({ vertexColors: true, roughness: .55 })), soft = lampGlow(hedgeLeaves(new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), low && ctx.leafMat?.userData.leafAtlas), .022);
  for (const k in K) { if (!CAP[k]) continue; const m = new THREE.InstancedMesh(K[k], k === 'cube' || k === 'arch' || k === 'canopyR' ? hard : /hedge|shrub|flower|dish/.test(k) ? soft : metal, CAP[k]); m.count = 0; m.castShadow = /cube|Far|canopyR|pergola|bin|gate|arch/.test(k); m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.userData.kind = 'entrance'; ctx.world.add(m); M[k] = m; }
  for (const k of ['hedgeFar', 'shrubFar']) if (M[k]) M[k].material = soft;
  if(low)M.wall.material=hard;
  else if (M.wall) { M.wall.material = stained(lampGlow(ctx.grain(new ctx.Lit({ vertexColors: true })))); M.band.material = hard; M.wall.castShadow = M.vest.castShadow = true; M.vestG.material = new ctx.Lit({ color: 0xa9bcc0, transparent: true, opacity: .26, roughness: .08, depthWrite: false }); M.vestG.renderOrder = 2; }
  const mk = low ? null : marks(ctx, 900);
  if (ctx.plants) for (const k of ['hedge', 'hedgeFar', 'shrub', 'shrubFar', 'flower']) { const m = M[k]; m.material = ctx.leafMat; m.customDepthMaterial = ctx.leafDepth; m.castShadow = true; m.userData.compact = true; }
  const listed = buildListed(ctx.list, hard, ctx.world,
    domesticGlass(ctx.Lit,glowU), low);
  // lamps: a bowl under the canopy, lit after dark
  const lampMat = new ctx.Lit({ color: 0xf4efe2, emissive: 0xffc98a, emissiveIntensity: 0 }), lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .09, .09, 10), lampMat, low ? 60 : 320); lamps.count = 0; lamps.frustumCulled = false; lamps.raycast = () => {}; ctx.world.add(lamps);
  const paneMat = new ctx.Lit({ color: 0x5d6a70, emissive: 0xffc890, emissiveIntensity: 0, roughness: .2 }), panes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.76, 2.2, .012).translate(0, 1.15, .028), paneMat, low ? 40 : 200); // the glass of a stair door under an open house or a tower: lit from inside at night
  const cvP = document.createElement('canvas'); cvP.width = cvP.height = 64; { const g = cvP.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgb(255,205,140)'); q.addColorStop(.3, 'rgb(120,92,58)'); q.addColorStop(.6, 'rgb(38,28,17)'); q.addColorStop(.85, 'rgb(8,6,3)'); q.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cvP), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false }), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, low ? 40 : 240); for (const m of [panes, pools]) { m.count = 0; m.frustumCulled = false; m.raycast = () => {}; ctx.world.add(m); } pools.visible = false; pools.renderOrder = 1;
  // Broad plot fills lie below the street map. Only verified yard beds
  // draw over that map, still underneath every roadway and marked path.
  const ground = {}; for (const [k, kind, y, hex, cap] of [['garden', 4, .0585, 0x8f9a62, 9000], ['pave', 7, .0595, 0xd6cfc0, 9000], ['drive', 1, .0605, 0x7a7977, 6000], ['apron', 7, .0865, 0xc8c0b3, 1800], ['bed', 4, .086, 0x6f7f46, 6000], ['walk', 2, .0605, 0x9f998e, 9000], ['path', 7, .0625, 0xe2dac8, 9000], ['brick', 2, .0635, 0xb89a84, 6000]]) {
    const g = new THREE.BufferGeometry(), n = new Float32Array(96 * 9); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(96 * 9), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setDrawRange(0, 0);
    const c = new THREE.Color(hex); if (!low && kind === 4) c.multiply(new THREE.Color().setRGB(.45, .46, .42, THREE.LinearSRGBColorSpace)); const m = new THREE.Mesh(g, ctx.surface(new ctx.Lit({ color: c, side: THREE.DoubleSide }), kind)); m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.userData.kind = 'area'; ctx.flat(m, y); m.renderOrder = -1000 + y * 1000; ctx.world.add(m); ground[k] = { m, cap: cap * 3, n: 0, parts: [] }; }

  // ---- plates: the small blue number square, and the cream street-and-number box beside older doors
  const sheet = (cols, rows, w, h, plane, cap, em) => { const cv = document.createElement('canvas'); cv.width = cols * w; cv.height = rows * h; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const mat = new ctx.Lit({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, roughness: .45 });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n { vec2 q = vec2((uv.x + aCell.x) / ${cols}.0, 1.0 - (aCell.y + 1.0 - uv.y) / ${rows}.0); vMapUv = q; vEmissiveMapUv = q; }`); }; mat.customProgramCacheKey = () => 'plate' + cols + '_' + rows;
    const geo = new THREE.BoxGeometry(plane[0], plane[1], plane[2]), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) if (i < 16 || i > 19) u.setXY(i, .02, .5); const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); geo.setAttribute('aCell', at); const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}; ctx.world.add(m);
    return { g, tex, mat, m, at, cols, w, h, cap, slot: new Map(), free: Array.from({ length: cols * rows }, (_, i) => i), em }; };
  const numS = sheet(16, 16, 64, 64, [.27, .27, .02], low ? 60 : 256, .5), boxS = low ? null : sheet(4, 32, 256, 48, [.66, .124, .07], 128, .9);
  const drawNum = (S, i, t) => { const x = (i % S.cols) * S.w, y = Math.floor(i / S.cols) * S.h, g = S.g; g.save(); g.beginPath(); g.rect(x, y, S.w, S.h); g.clip(); g.fillStyle = '#e9eef4'; g.fillRect(x, y, S.w, S.h); g.fillStyle = '#17468f'; g.fillRect(x + 3, y + 3, S.w - 6, S.h - 6); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.font = '700 38px Heebo, Arial, sans-serif'; const w = g.measureText(t).width; g.translate(x + S.w / 2, y + S.h / 2 + 3); g.scale(Math.min(1, 50 / w), Math.min(1, Math.max(.72, 50 / w))); g.fillText(t, 0, 0); g.restore(); };
  const drawBox = (S, i, t) => { const x = (i % S.cols) * S.w, y = Math.floor(i / S.cols) * S.h, g = S.g; g.save(); g.beginPath(); g.rect(x, y, S.w, S.h); g.clip(); g.fillStyle = '#8f8a7c'; g.fillRect(x, y, S.w, S.h); g.fillStyle = '#efe8d2'; g.fillRect(x + 4, y + 4, S.w - 8, S.h - 8); g.fillStyle = '#1d1c1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.font = '700 27px Heebo, Arial, sans-serif'; const w = g.measureText(t).width; g.translate(x + S.w / 2, y + S.h / 2 + 2); g.scale(Math.min(1, (S.w - 26) / w), 1); g.fillText(t, 0, 0); g.restore(); };
  const showPlates = (S, L, x, y, draw) => { L = L.map((p) => [Math.hypot(p.x - x, p.y - y), p]).filter((p) => p[0] < 90).sort((a, b) => a[0] - b[0]).slice(0, S.cap); const keep = new Set(L.map((p) => p[1].t)); for (const [t, i] of S.slot) if (!keep.has(t)) { S.slot.delete(t); S.free.push(i); } let dirty = false, n = 0; for (const [, p] of L) { let i = S.slot.get(p.t); if (i == null) { if (!S.free.length) continue; i = S.free.pop(); S.slot.set(p.t, i); draw(S, i, p.t); dirty = true; } S.at.setXY(n, i % S.cols, Math.floor(i / S.cols)); S.m.instanceMatrix.array.set(p.m, n * 16); n++; } S.m.count = n; uploadInstances(S.m, S.at); if (dirty) S.tex.needsUpdate = true; };

  // ---- helpers for building one house or one plot
  const o = new THREE.Object3D();
  // Plot lines were drawn before the kerbs were measured: some reach over the parking lane. Nothing low may stand there.
  const onStreet = (x, y, yaw, l) => ctx.pave && [0, -.5, .5].some((k) => !ctx.pave(x + Math.cos(yaw) * l * k, y + Math.sin(yaw) * l * k, .25));
  const maker = () => { const items = [], tris = { garden: [], pave: [], drive: [], bed: [], path: [], brick: [], walk: [] }, nums = [], boxes = [], lights = [], glass = [], blobs = [];
    const mat = (x, y, z, yaw, sx, sy, sz) => { const lv = level(x, y); o.position.set(x, lv < 0 && lv > -3 ? z + lv : z, -y); /* on the sand and the quays things stand on the lower ground */ o.rotation.set(0, yaw, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); return new Float32Array(o.matrix.elements); };
    return { items, tris, nums, boxes, lights, glass, blobs, mat, add: (k, x, y, z, yaw, sx, sy, sz, c = [1, 1, 1]) => { if (z < 1.1 && onStreet(x, y, yaw, sx)) return; if (M[k] || k === 'hedge') items.push([k, x, y, mat(x, y, z, yaw, sx, sy, sz), c]); }, quad: (k, a, b, c, d) => tris[k].push(a[0], 0, -a[1], b[0], 0, -b[1], c[0], 0, -c[1], a[0], 0, -a[1], c[0], 0, -c[1], d[0], 0, -d[1]) }; };
  const SW = 3.25; // the drawn pavement reaches this far from the asphalt
  const free = (x, y) => !ctx.inside(x, y) && !ctx.wet(x, y) && ctx.rail(x, y) > 2.4;
  function walkOut(x, y, nx, ny, max) { // how far a straight path runs from the door until it meets the pavement; reached = it does
    let s = .4; for (; s < max; s += .4) { const px = x + nx * s, py = y + ny * s; if (ctx.gap(px, py) < SW) return { s, reached: true }; if (!free(px, py) || ctx.green(px, py) && s > 6) return { s: Math.max(0, s - .4), reached: false }; } return { s: max, reached: false }; }

  // the cars under a house belong to its plot; the plot may not be known yet when the house is
  const openCars = (b) => { const p = (pgrid.get(Math.floor(b.cx / PC) * 100003 + Math.floor(b.cy / PC)) || []).find((q) => inPoly(b.cx, b.cy, q.p)); b.ownPlot = p; const H = p && plots.get(p); return H ? H.cars.filter((c) => inPoly(c[0], c[1], b.pts)) : []; };
  // ---- one building: doors, plates, paths, undercroft floor and cars, roof terrace things
  const houses = new Map();
  let short = false; const T = turns(), none = () => ({ ...maker(), paths: [], cars: [] }), house = T.limited(houses, house0, none), plot = (p) => plotted(p); // what a visit has no time for comes with the next one
  function house0(b) { let H = houses.get(b); if (H) return H; H = maker(); H.paths = []; houses.set(b, H); if (b.onRoad || b.hidden || !b.pts) return H;
    const st = b.style, f = b.facts || 0, sd = (b.seed || 0) / 255, fh = floorH(b), wc = ctx.wall(b), L = b.listed || {}, open = b.openG, light = wc.map((v) => Math.min(1, v * 1.12)), solidB = !b.vols || b.vols[0] && (b.vols[0].pts === b.pts || b.arc) && b.vols[0].y0 === 0, inn = b.arc ? (x, y) => ctx.inside(x, y) && !(inPoly(x, y, b.pts) && !inPoly(x, y, b.arc.ring)) : ctx.inside;
    if (open || b.arc) { // the floor under the house
      let T = []; try { T = THREE.ShapeUtils.triangulateShape(b.pts.map((q) => new THREE.Vector2(q[0], q[1])), []); } catch { T = []; } for (const t of T) for (const i of t) H.tris.pave.push(b.pts[i][0], 0, -b.pts[i][1]); }
    if (st <= 7 && !ctx.owned(b)) { // no plot of its own in the land register's usable part (campuses, big sites): paving from the walls to the pavement, 6 m at most
      const P = b.pts; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1.2) continue; const nx = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l, m = Math.max(1, Math.round(l / 5)); for (let j = 0; j < m; j++) { const p = [a[0] + (c[0] - a[0]) * j / m, a[1] + (c[1] - a[1]) * j / m], q = [a[0] + (c[0] - a[0]) * (j + 1) / m, a[1] + (c[1] - a[1]) * (j + 1) / m], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (ctx.green(mx + nx * 2, my + ny * 2) || ctx.inside(mx + nx * .4, my + ny * .4)) continue; const D = Math.min(b.style >= 5 || b.shop ? 6 : 2.5, walkOut(mx, my, nx, ny, 6).s + .3); H.quad('pave', p, q, [q[0] + nx * D, q[1] + ny * D], [p[0] + nx * D, p[1] + ny * D]); } } }
    const R0 = b.roofY, wide = Math.min(b.bb[2] - b.bb[0], b.bb[3] - b.bb[1]); // on the roof: a pergola behind the front parapet, aerials, dishes
    if (!low && !b.vols && R0 && b.h > 5 && b.h < 45 && st >= 1 && st <= 5 && wide > 8 && !(ctx.tiled && ctx.tiled(b))) { const rid = b.i * 2.31, P = b.pts, spot = (e, t, back) => { const a = P[e], c = P[(e + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / l, ty = (c[1] - a[1]) / l; return [a[0] + tx * l * t - ty * back, a[1] + ty * l * t + tx * back, Math.atan2(ty, tx), l, tx, ty]; }, e0 = b.doors ? b.doors[0].e : 0;
      if (h1(rid) < (st === 2 ? .4 : st === 5 || f & FACT.renewed ? .5 : .1)) { const [x, y, a, l, tx, ty] = spot(e0, .3 + .4 * h1(rid + 1), 3.1); if (l > 6 && [[-2.3, -1.6], [2.3, -1.6], [2.3, 1.6], [-2.3, 1.6]].every(([u, v]) => { const px = x + tx * u - ty * v, py = y + ty * u + tx * v; return inPoly(px, py, P) && edgeDist(px, py, P) > .5; }) && Math.hypot(x - b.cx, y - b.cy) > 4.2 && !(b.hot || []).some((q) => Math.hypot(q[0] - x, q[1] - y) < 2.9)) H.add('pergola', x, y, R0, a, 1, 1, 1, h1(rid + 2) < .5 ? lin([.55, .42, .32]) : lin([.88, .87, .84])); }
      const nd = st >= 2 && st <= 4 ? 1 + Math.floor(h1(rid + 3) * 2.6) : h1(rid + 3) < .5 ? 1 : 0; for (let k = 0; k < nd; k++) { const [x, y] = spot(Math.floor(h1(rid + 4 + k) * P.length), .2 + .6 * h1(rid + 9 + k), 1); if (inPoly(x, y, P) && edgeDist(x, y, P) > .55) H.add('dish', x, y, R0, 2.4 + (h1(rid + k) - .5) * .3, 1, 1, 1); } // dishes look south
      if (st >= 2 && st <= 4 && h1(rid + 13) < .45) { const [x, y] = spot(Math.floor(h1(rid + 14) * P.length), .5, 1.4); if (inPoly(x, y, P) && edgeDist(x, y, P) > .6) H.add('mast', x, y, R0, h1(rid + 15) * 3, 1, 1, 1); } }
    if (!b.doors || !solidB || st > 7) return H;
    b.doors.forEach((d, di) => { const w = wallAt(b, d); if (!w) return; const id = b.i * 3.17 + di * 7.7, yaw = Math.atan2(w.nx, -w.ny), D = doorDims(st, w.cu, fh), at = (u, z) => [w.x + w.tx * u + w.nx * z, w.y + w.ty * u + w.ny * z], K = open && di === 0 ? lobbyBox(b) : null;
      const cube = (u, z, y, sx, sy, sz, c) => { const [x, yy] = at(u, z); H.add('cube', x, yy, y, yaw, sx, sy, sz, c); }, put = (k, u, z, y, sx, sy, sz, c) => { const [x, yy] = at(u, z); H.add(k, x, yy, y, yaw, sx, sy, sz, c); };
      const plate = (u, y, z = .012) => { if (d.n) { const [x, yy] = at(u, z); H.nums.push({ x, y: yy, t: d.n + d.k, m: H.mat(x, yy, y, yaw, 1, 1, 1) }); } }, name = (u, y) => { if (d.n && d.st && !/^[0-9]+$/.test(d.st)) { const [x, yy] = at(u, .036); H.boxes.push({ x, y: yy, t: `${d.st} ${d.n}${d.k}`, m: H.mat(x, yy, y, yaw, 1, 1, 1) }); } }, lamp = (u, z, y) => { const [x, yy] = at(u, z); H.lights.push([x, yy, H.mat(x, yy, y, yaw, 1, 1, 1), H.mat(x, yy, .045, yaw, 4.6, 1, 4.6)]); }, pane = (u, z, sy = 1) => { const [x, yy] = at(u, z); H.glass.push([x, yy, H.mat(x, yy, 0, yaw, 1, sy, 1)]); };
      if (ctx.gap(w.x + w.nx * .3, w.y + w.ny * .3) < .2 || !ctx.pave(w.x + w.nx * .3, w.y + w.ny * .3, .05)) { plate(0, 2.75); return; } // the wall stands at the edge of the asphalt: nothing may project
      const clear = (z) => [-.8, 0, .8].every((u) => { const [x, y] = at(u, z); return !inn(x, y) && ctx.gap(x, y) > .5 && ctx.pave(x, y, .3); }), room3 = (z, hw) => [-hw, -hw / 2, 0, hw / 2, hw].every((u) => { const [x, y] = at(u, z); return !inn(x, y) && ctx.gap(x, y) > .5 && ctx.pave(x, y, .45); }), reach = clear(1.15) ? 1.1 : clear(.7) ? .65 : 0, iron = lin(IRON[Math.floor(h1(id * 3) * 4)]);
      // ground in front: a path to the pavement
      const shop = b.shop, W = st === 7 ? 1.7 : st === 5 ? 1.2 : st === 6 ? 2.5 : st <= 1 ? .7 : .85, P = walkOut(w.x + w.nx * .1, w.y + w.ny * .1, w.nx, w.ny, 46), len = P.reached ? P.s + .3 : Math.min(P.s, 3.2); if (len > .7 && !b.arc) { const g = st === 5 || st === 6 || h1(id * 5) < .55 ? 'path' : 'brick', a = at(-W, 0), c = at(W, 0), e = at(W, len), q = at(-W, len); H.quad(g, a, c, e, q); H.paths.push([w.x, w.y, w.x + w.nx * len, w.y + w.ny * len, W, P.reached]); }
      if (K) { // under an open house: the glazed stair box, its boxes and lamp. The number hangs on the front, over the way in
        const kz = -((w.x - K.x) * w.nx + (w.y - K.y) * w.ny) + K.hd, ku = (K.x - w.x) * w.tx + (K.y - w.y) * w.ty; H.open = () => { const hall = low ? false : furnishOpen(b, { H, K, pil: pillarsOf(b), P: b.pts, inPoly, edge: (x, y) => edgeDist(x, y, b.pts), fh, id, cars: openCars(b), blob: (x, y, s, k) => H.blobs.push([x, y, s, k]), lamp: (x, y, z) => H.lights.push([x, y, H.mat(x, y, z, 0, 1, 1, 1), H.mat(x, y, .045, 0, 4.2, 1, 4.2)]) }); if (hall) pane(ku - (K.hw - 1.0) * .6, kz - .06); else { put('leaf', ku - (K.hw - 1.0) * .6, kz + .005, .02, 1, Math.min(1, (fh - .35) / 2.35), 1, iron[0] < .1 ? [.16, .17, .18] : iron); pane(ku - (K.hw - 1.0) * .6, kz, Math.min(1, (fh - .35) / 2.35)); if (K.hw > 1.6) put('mail', ku + K.hw - .52, kz, 1.05, .85, 1, 1); } put('com', ku + .15 + (K.hw > 1.6 ? .1 : .6), hall ? kz + 1.47 : kz, 1.4, 1, 1, 1); }; if (low) { H.open(); H.open = null; } lamp(ku, kz + .7, fh - .1); H.quad('path', at(-W, kz), at(W, kz), at(W, .1), at(-W, .1));
        plate(Math.min(w.cu * .5, 1.5), fh + .32); if (h1(id * 9) < .6) name(0, fh + .3); return; }
      if (b.gate) { plate(Math.min(3.6, w.cu * .5 + .3), 2.7); return; } // the main entrance is built in fronts.js
      // steps and threshold
      if (st === 6) { // tower: a deep glass lobby, its canopy and doors
        if (reach) { const hy = Math.min(4.6, b.h * .3), dz = [3.2, 2.4, 1.7, 1.1].find((z) => room3(z, 3.5) && room3(z * .6, 3.5)) || 0; /* as deep as the pavement allows */ if (dz) cube(0, dz / 2, hy, 7, .22, dz, lin([.86, .87, .88])); if (dz > 2) for (const u of [-2.9, 2.9]) cube(u, dz - .5, 0, .16, hy, .16, lin([.62, .64, .66])); put('leaf', -1.05, .02, .02, 1.05, 1.18, 1, lin([.75, .77, .79])); put('leaf', 1.05, .02, .02, 1.05, 1.18, 1, lin([.75, .77, .79])); pane(-1.05, .015, 1.18); pane(1.05, .015, 1.18); lamp(-1.6, 1.4, hy - .06); lamp(1.6, 1.4, hy - .06); } plate(3.6, 2.7); return; }
      if (reach) { cube(0, .32, 0, D.hw * 2 + .5, .1, .64, lin([.66, .64, .60])); if (st !== 1 && !shop && h1(id * 11) < .5 && reach > 1) cube(0, .72, 0, D.hw * 2 + .5, .05, .5, lin([.60, .58, .54])); }
      if (st === 1) { // early houses and Jaffa: a cut-stone or plaster arch around a two-leaf door
        const c = f & FACT.stone ? lin(STONE[Math.floor(h1(id) * 3)]) : light; put('arch', 0, .0, 0, 1, D.ht / 2.85, 1, c); plate(1.45, 2.35); if (reach && h1(id * 13) < .6) lamp(-1.3, .12, 2.5); if (h1(id * 7) < .5) put('com', 1.3, 0, 1.4, 1, 1, 1); return; }
      const jc = st === 5 ? lin([.34, .34, .35]) : st === 2 ? light : h1(id * 17) < .4 ? lin([.72, .69, .63]) : light;
      cube(-D.hw - .07, .05, 0, .14, D.ht + .1, .1, jc); cube(D.hw + .07, .05, 0, .14, D.ht + .1, .1, jc); if (st !== 2) cube(0, .05, D.ht, D.hw * 2 + .28, .16, .1, jc);
      if (reach) { const cy = Math.min(fh - .22, D.ht + .1);
        if (st === 2) put('canopyR', 0, 0, cy, (D.hw + .32) / 1.15, 1, reach > 1 ? 1 : .6, light);
        else if (st === 5) { cube(0, reach * .55, cy, D.hw * 2 + .5, .1, reach * 1.1, lin([.42, .43, .45])); }
        else if (st === 7) { const r7 = room3(reach * 1.5, D.hw + .6) ? reach * 1.5 : reach; cube(0, r7 / 2, cy, D.hw * 2 + 1.2, .18, r7, lin([.78, .76, .72])); }
        else cube(0, reach * .5, cy, D.hw * 2 + .5, .12, reach, h1(id * 19) < .5 ? light : lin([.70, .68, .64]));
        lamp(0, reach * .5, cy - .05); }
      const side = d.c > 0 || w.u > w.L / 2 ? -1 : 1, us = side * (D.hw + .3); put('com', us, 0, 1.4, 1, 1, 1);
      const room = w.cu / 2 - D.hw; if (st !== 5 && st !== 7 && !shop && room > .35 && h1(id * 23) < .5) put('mail', -side * (D.hw + .62), 0, 1.0, 1, 1, 1);
      plate(side * (D.hw + .36), Math.min(fh - .3, 2.75)); if (st !== 5 && st !== 7 && h1(id * 29) < .55 && !shop) name(-side * (D.hw + .5), 2.12);
    });
    return H; }

  const shrink = (P, d) => P.map((p, i) => { const n = P.length, a = P[(i + n - 1) % n], c = P[(i + 1) % n], l0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l1 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, nx = -(p[1] - a[1]) / l0 - (c[1] - p[1]) / l1, ny = (p[0] - a[0]) / l0 + (c[0] - p[0]) / l1, l = Math.max(.6, nx * nx + ny * ny); return [p[0] + nx * d * 2 / l, p[1] + ny * d * 2 / l]; });
  function openGround(P, own) { // the plot without the houses on it, as triangles: ground nobody can see is not drawn
    const V = (q) => new THREE.Vector2(q[0], q[1]), holes = []; for (const b of own) { if (b.openG || b.pts.length > 60) continue; const h = shrink(b.pts, .3); if (h.every(([x, y]) => inPoly(x, y, P) && edgeDist(x, y, P) > .05)) holes.push(h); }
    for (const H of [holes, []]) { let T; try { T = THREE.ShapeUtils.triangulateShape(P.map(V), H.map((h) => h.map(V))); } catch { continue; } const all = [...P, ...H.flat()]; let a = 0, want = 0; const ar = (q) => { let s = 0; for (let i = 0; i < q.length; i++) { const u = q[i], v = q[(i + 1) % q.length]; s += u[0] * v[1] - v[0] * u[1]; } return Math.abs(s) / 2; }; for (const t of T) a += ar(t.map((i) => all[i])); want = ar(P) - H.reduce((s, h) => s + ar(h), 0); if (Math.abs(a - want) < want * .04 + 1) return T.flat().map((i) => all[i]); } return []; }

  // ---- one plot: its ground, what stands on its edge, and the things people keep in a yard
  const plots = new Map(), PC = 60, pgrid = new Map();
  function indexPlots() { for (const p of ctx.data.plots) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of p.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } p.bb = [x0, y0, x1, y1]; for (let i = Math.floor(x0 / PC); i <= Math.floor(x1 / PC); i++) for (let j = Math.floor(y0 / PC); j <= Math.floor(y1 / PC); j++) { const k = i * 100003 + j; let a = pgrid.get(k); if (!a) pgrid.set(k, (a = [])); a.push(p); } }
  }
  const ramps = new Map(); for (const [x, y] of ctx.data.ramps) { const k = Math.floor(x / 30) * 100003 + Math.floor(y / 30); let a = ramps.get(k); if (!a) ramps.set(k, (a = [])); a.push([x, y]); }
  const rampNear = (x, y, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of ramps.get((Math.floor(x / 30) + i) * 100003 + Math.floor(y / 30) + j) || []) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; };
  const ownedC = new Map(); ctx.owned = (b) => { let v = ownedC.get(b); if (v === undefined) { v = (pgrid.get(Math.floor(b.cx / PC) * 100003 + Math.floor(b.cy / PC)) || []).some((p) => inPoly(b.cx, b.cy, p.p)); ownedC.set(b, v); } return v; };
  const plotted = T.limited(plots, plot0, none);
  function plot0(p) { let H = plots.get(p); if (H) return H; H = maker(); H.cars = []; plots.set(p, H); const P = p.p, n = P.length, id = p.i * 1.37 + 5, [bx0, by0, bx1, by1] = p.bb, mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2;
    const own = ctx.cells(mx, my, Math.max(bx1 - bx0, by1 - by0) / 2 + 12).filter((b) => b.pts && !b.onRoad && b.style <= 7 && b.h > 2.6 && inPoly(b.cx, b.cy, P)), main = own.slice().sort((a, b) => (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]) * b.h - (a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1]) * a.h)[0]; if (!main) return H;
    const st = main.style, f = main.facts || 0, wc = ctx.wall(main), school = own.some((b) => (b.facts || 0) & FACT.school) || st === 7 && f & FACT.school, shop = own.some((b) => b.shop), paths = []; for (const b of own) paths.push(...house(b).paths);
    let A = 0, F = 0; for (let i = 0; i < n; i++) { const q = P[(i + 1) % n]; A += P[i][0] * q[1] - q[0] * P[i][1]; } A = Math.abs(A) / 2; for (const b of own) { let a = 0; for (let i = 0; i < b.pts.length; i++) { const u = b.pts[i], v = b.pts[(i + 1) % b.pts.length]; a += u[0] * v[1] - v[0] * u[1]; } F += Math.abs(a) / 2; }
    const lawn = !shop && !school && st !== 6 && (st === 3 || st === 4 || st === 0 || h1(id) < .45) && F / A < .52; if (!ctx.green(mx, my)) for (const q of openGround(P, own)) H.tris[lawn ? 'garden' : 'pave'].push(q[0], 0, -q[1]);
    const onPath = (x, y, m) => paths.some((q) => segD(x, y, q[0], q[1], q[2], q[3]) < q[4] + m), drives = [], onDrive = (x, y, m) => drives.some((q) => segD(x, y, q[0], q[1], q[2], q[3]) < q[4] + m), clear = (x, y, m = .35) => free(x, y) && free(x + m, y) && free(x - m, y) && free(x, y + m) && free(x, y - m);
    if (lawn) for (const b of own) for (let i = 0; i < b.pts.length; i++) { const a = b.pts[i], c = b.pts[(i + 1) % b.pts.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1.5) continue; const nx = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l, m = [(a[0] + c[0]) / 2 + nx * .6, (a[1] + c[1]) / 2 + ny * .6]; if (!inPoly(m[0], m[1], P)) continue; H.quad('pave', a, c, [c[0] + nx, c[1] + ny], [a[0] + nx, a[1] + ny]); const d = b.pts[(i + 2) % b.pts.length], l2 = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, mx = (d[1] - c[1]) / l2, my = -(d[0] - c[0]) / l2; if (nx * my - ny * mx > .1) { const k = 2 / Math.max(.8, (nx + mx) ** 2 + (ny + my) ** 2); H.quad('pave', c, [c[0] + mx, c[1] + my], [c[0] + (nx + mx) * k, c[1] + (ny + my) * k], [c[0] + nx, c[1] + ny]); } } // the strip of paving along the walls
    // front edges, with the depth of the yard behind each
    const E = []; for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1.2) continue; const tx = (c[0] - a[0]) / l, ty = (c[1] - a[1]) / l, ix = -ty, iy = tx; let dep = 30; for (const k of [.12, .3, .5, .7, .88]) for (let s = .1; s < dep; s += .35) if (ctx.inside(a[0] + tx * l * k + ix * s, a[1] + ty * l * k + iy * s)) { dep = s; break; } E.push({ a, l, tx, ty, ix, iy, dep, t: p.t[i], i }); }
    const front = E.filter((e) => e.t === 1).sort((a, b) => b.l - a.l), F0 = front[0];
    // the drawn pavement is a fixed width; the real one reaches the plot line, so the strip between them is paved alike
    for (const e of front) { const m = Math.max(1, Math.round(e.l / 2.5)), D = []; for (let j = 0; j <= m; j++) { const x = e.a[0] + e.tx * e.l * j / m, y = e.a[1] + e.ty * e.l * j / m; let s = 0; while (s < 6 && ctx.gap(x - e.ix * s, y - e.iy * s) > SW) { s += .4; if (ctx.green(x - e.ix * s, y - e.iy * s) || ctx.wet(x - e.ix * s, y - e.iy * s) || ctx.rail(x - e.ix * s, y - e.iy * s) < 2.4) { s = 9; break; } } D.push(s < 6 ? s + (s ? .4 : 0) : -1); } for (let j = 0; j < m; j++) { const a = D[j], b = D[j + 1]; if (a < 0 || b < 0 || a + b < .3) continue; const at = (k, d) => [e.a[0] + e.tx * e.l * k / m - e.ix * d, e.a[1] + e.ty * e.l * k / m - e.iy * d]; H.quad('walk', at(j, 0), at(j + 1, 0), at(j + 1, b), at(j, a)); } }
    // a drive: to the pillars, to a mapped or permitted garage, or to the basement of a new house
    if (F0 && F0.l > 8 && F0.dep > 1.2 && !school) { const garage = f & FACT.ramp || rampNear(mx, my, 26) || (st === 5 && main.floors >= 5 && !shop && h1(id * 3) < .7), under = main.openG && h1(id * 5) < .75; if (garage || under) { const w = garage ? 1.6 : 1.5;
        for (const u of [F0.l - w - .6, w + .6, F0.l * .75, F0.l * .25]) { const x = F0.a[0] + F0.tx * u, y = F0.a[1] + F0.ty * u; let ok = true, len = 0; for (const s of [-w, 0, w]) if (paths.some((q) => segD(x + F0.tx * s, y + F0.ty * s, q[0], q[1], q[2], q[3]) < q[4] + .2)) ok = false; if (!ok || ctx.stop(x, y, 9) || ctx.tree(x, y, 1.2) < 1.2) continue;
          let hit = null; for (let s = 0; s < 16; s += .3) if (ctx.inside(x + F0.ix * s, y + F0.iy * s)) { hit = s; break; } if (hit == null) continue; let out = 0; while (out < 6 && ctx.gap(x - F0.ix * out, y - F0.iy * out) > SW) out += .3; if (out >= 6) continue; len = hit + (under && !garage ? 5.2 : 0);
          const q0 = [x - F0.ix * out, y - F0.iy * out], q1 = [x + F0.ix * len, y + F0.iy * len]; H.quad('drive', [q0[0] - F0.tx * w, q0[1] - F0.ty * w], [q0[0] + F0.tx * w, q0[1] + F0.ty * w], [q1[0] + F0.tx * w, q1[1] + F0.ty * w], [q1[0] - F0.tx * w, q1[1] - F0.ty * w]); drives.push([q0[0], q0[1], q1[0], q1[1], w]);
          const yaw = Math.atan2(-F0.ix, F0.iy), gx = x + F0.ix * (hit - .06), gy = y + F0.iy * (hit - .06); if (garage && !main.openG) { H.add('cube', gx, gy, 0, yaw, w * 2, 2.3, .1, lin([.60, .61, .62])); for (let k = 1; k < 8; k++) H.add('cube', gx - F0.ix * .055, gy - F0.iy * .055, k * .285, yaw, w * 2, .02, .02, lin([.40, .41, .42])); H.add('cube', gx, gy, 2.3, yaw, w * 2 + .3, .18, .16, lin([.30, .31, .32])); }
          break; } } }
    const AJ = p.p[0][0] < -3700 && p.p[0][1] < -4050 && p.p[0][1] > -4620, FL = st === 5 || f & FACT.fresh ? 'new' : st === 1 || f & FACT.stone ? 'old' : 'mid', pick = h1(id * 7), QF = main.qk && main.qk.fence, qf = () => { let q = pick, k = 'none'; for (const [n, w] of QF) { k = n; if ((q -= w) < 0) break; } return k; }, kind = school ? 'school' : shop ? 'none' : QF ? qf() : FL === 'new' ? (pick < .5 ? 'planter' : pick < .8 ? 'low' : 'none') : FL === 'old' ? (pick < (AJ ? .68 : .4) ? 'stone' : pick < (AJ ? .92 : .65) ? 'wallrail' : 'none') : pick < .5 ? 'hedgewall' : pick < .62 ? 'hedge' : pick < .76 ? 'low' : pick < .9 ? 'wallrail' : 'none';
    const pl = f & FACT.stone ? lin(STONE[p.i % 3]) : h1(id * 11) < .5 ? wc.map((v) => v * .92) : lin([.70, .67, .61]), iron = lin(IRON[Math.floor(h1(id * 13) * 4)]), hh = 1.15 + .9 * h1(id * 17), low0 = .45 + .4 * h1(id * 19), gn = [.8 + .4 * h1(id * 23), .85 + .3 * h1(id * 29), .7 + .4 * h1(id * 31)];
    // The plaster shader is shared with the mapped walls. The phone
    // uses baked vertex colours on the same spans and gets real caps.
    const vine=h1(id*67), hVar=h1(id*37);
    function masonry(k) {
      const wall=(h,d,c,cap=.04,top=c.map(v=>v*.92),post=h+.12)=>({h,d,c,cap,top,post});
      if(k==='white')return wall(1.55+.4*hVar,.2,lin([.86,.84,.79]),.045,lin([.72,.70,.66]),1.75+.4*hVar);
      if(k==='block')return wall(1.3+.6*hVar,.2,lin(h1(id*39)<.5?[.60,.59,.56]:[.70,.66,.58]),.06,lin([.52,.51,.49]));
      if(k==='low')return wall(low0,.2,pl,.05,pl.map(v=>v*1.08));
      if(k==='hedgewall')return wall(low0*.8,.2,pl);
      if(k==='wallrail')return wall(low0,.2,pl,.04,undefined,low0+.85);
      if(k==='stone')return wall(1.75,.30,pl,.10,undefined,1.98);
      if(k==='school')return wall(.50,.22,lin([.72,.70,.66]),.04,undefined,2.3);
      if(k==='side')return wall(1.05+.5*hVar,.16,pl.map(v=>v*.88));
    }
    function panel(x,y,yaw,L,s) {
      let base;
      barrierGrade(x,y,yaw,L,level,(X,Y,len,z,rise)=>{
        const n=H.items.length;
        H.add('wall',X,Y,0,yaw,len,s.h,s.d,s.c);
        if(H.items.length===n)return;
        base=H.items[n][3];
        base[13]=z-.02;
        base[5]=s.h+.02; // bury the toe without raising the cap
        base[1]=rise;
        // A narrow butt joint between copings avoids coincident ends.
        const topLength=s.pier ? len+.062 : Math.max(.002,len-.009);
        H.add('cube',X,Y,s.h,yaw,topLength,s.cap,s.d+.062,s.top);
        if(H.items.length>n+1) {
          const cap=H.items[n+1];
          cap[3][13]=z+s.h;
          cap[3][1]=rise;
          cap[7]=base;
        }
      });
      return base;
    }
    const seg = (e, u0, u1, off, k, s) => { const L = u1 - u0, u = (u0 + u1) / 2, x = e.a[0] + e.tx * u + e.ix * off, y = e.a[1] + e.ty * u + e.iy * off, yaw = Math.atan2(e.ty, e.tx), add = (kk, z, sx, sy, sz, c, d = 0) => H.add(kk, x + e.ix * d, y + e.iy * d, z, yaw, sx, sy, sz, c), rails = (z, hgt) => { const m = Math.max(1, Math.round(L)); for (let j = 0; j < m; j++) { const v = u0 + L * (j + .5) / m; H.add('rail', e.a[0] + e.tx * v + e.ix * off, e.a[1] + e.ty * v + e.iy * off, z, yaw, L / m, hgt, 1, iron); } }, green = (z, hgt, d, wd) => {
        const m = Math.max(1, Math.round(L / 1.05));
        for (let j = 0; j < m; j++) {
          const v = u0 + L * (j + .5) / m;
          const px = e.a[0] + e.tx * v + e.ix * (off + d), py = e.a[1] + e.ty * v + e.iy * (off + d);
          if (k !== 'sidehedge' && !frontGreenFits(ctx.pave, px, py, e.tx, e.ty, L / m, wd)) continue;
          H.add('hedge', px, py, z, yaw + (j % 2 ? Math.PI : 0), L / m, hgt * (.93 + .14 * h2(v, id)), wd, gn);
        }
      };
      if(s && !panel(x,y,yaw,L,s))return;
      if(k==='hedgewall')green(0,hh,.55,.8);
      else if(k==='hedge')green(0,hh,.35,.85);
      else if(k==='wallrail')rails(low0,.8);
      else if(k==='school')rails(.5,1.75);
      else if (k === 'wood') { add('cube', 0, L, .3, .16, pl); const c = lin([[.45, .31, .20], [.55, .42, .28], [.36, .30, .26]][Math.floor(h1(id * 41) * 3)]); for (let j = 0; j < 6; j++) add('cube', .34 + j * .23, L, .19, .04, c); add('cube', 0, .09, 1.75, .09, c); }
      else if (k === 'tin') { const c = lin([[.55, .57, .57], [.47, .52, .55], [.56, .50, .45], [.51, .54, .49]][Math.floor(h2(id, Math.round(u0 / 3)) * 4)]); add('cube', .05, L - .03, 1.75, .05, c); for (const s of [-.33, 0, .33]) add('cube', .05, .05, 1.78, .1, c.map((v) => v * .8), 0); } // the quarters of kinds.js
      else if(k==='stone') { if (AJ && h2(id + 11, Math.round(u0)) < .34) { const m = Math.max(1, Math.round(L / 1.3)); for (let j = 0; j < m; j++) { const v = u0 + L * (j + .5) / m; H.add('hedge', e.a[0] + e.tx * v + e.ix * (off + .1), e.a[1] + e.ty * v + e.iy * (off + .1), 1.05, yaw + (j % 2 ? Math.PI : 0), L / m * 1.1, .95 + .7 * h2(v, id), 1.15, h2(id, 3) < .8 ? [2.7, .42, 2.5] : [2.9, 1.3, .6]); } } } // bougainvillea over the garden walls of Ajami
      else if (k === 'planter') { add('cube', 0, L, .5, .12, lin([.80, .79, .77])); add('cube', 0, L, .5, .12, lin([.80, .79, .77]), .85); add('cube', 0, L, .44, .75, lin([.36, .29, .22]), .43); green(.4, .62, .43, .72); }
      else if(k==='side' && !low) { const z=s.h; if (vine > .72) { const m = Math.max(1, Math.round(L / 1.2)); for (let j = 0; j < m; j++) { const v = u0 + L * (j + .5) / m; if (h2(v, id + 2) < .62) H.add('hedge', e.a[0] + e.tx * v + e.ix * (off + .06), e.a[1] + e.ty * v + e.iy * (off + .06), z * (.25 + .3 * h2(id, v)), yaw + (j % 2 ? Math.PI : 0), L / m * 1.15, z * .85, .42, vine > .9 ? [2.7, .42, 2.5] : gn); } } } else if (k === 'sidehedge') green(0, 1.5, 0, .8); };
    function run(e,k,off0,need) {
      let off=off0;
      const n=Math.ceil(e.l/.5), yaw=Math.atan2(e.ty,e.tx);
      for(let j=0;j<=n;j++) {
        const u=e.l*j/n, g=ctx.gap(e.a[0]+e.tx*u,e.a[1]+e.ty*u);
        if(g<SW+.15)off=Math.max(off,SW+.15-g+off0);
      }
      if(off>Math.min(2.6,e.dep-.9))return;
      const s=masonry(k), gated=/school|stone|wallrail|white|wood|block|tin/.test(k);
      const open=gated ? crossings(e,off,paths) : [];
      const ok=(x,y)=>clear(x,y,.30) && ctx.gap(x,y)>=SW+.1 &&
        !onPath(x,y,.12) && !onDrive(x,y,.15) && ctx.tree(x,y,.8)>=.5 &&
        !ctx.stop(x,y,4) && !ctx.green(x,y) && (!ctx.pave || ctx.pave(x,y,.25));
      const fits=u=>{
        const x=e.a[0]+e.tx*u+e.ix*off,y=e.a[1]+e.ty*u+e.iy*off;
        return ok(x,y) && free(x+e.ix*need,y+e.iy*need) &&
          ctx.tree(x+e.ix*.5,y+e.iy*.5,.8)>=.5;
      };
      function terminal(u,sign,g) {
        if(!s && !g)return;
        const x=e.a[0]+e.tx*(u+.16*sign)+e.ix*off,y=e.a[1]+e.ty*(u+.16*sign)+e.iy*off;
        const c=s?.c || pl, h=s?.post || 1.86;
        const base=panel(x,y,yaw,.32,{h,d:.32,c,cap:.055,pier:true,top:c.map(v=>v*.86)});
        if(!base)return;
        const safe=(a,b)=>inPoly(a,b,P) && ok(a,b);
        if(g) {
          if(g.used)return;
          // An open leaf follows the walk into the plot. Hinge it to
          // this actual post instead of projecting every door to every edge.
          const a=x-.10*e.tx*sign+.14*e.ix,b=y-.10*e.ty*sign+.14*e.iy;
          const L=g.leaf;
          for(let j=0;j<=4;j++)if(!safe(a+g.dx*L*j/4,b+g.dy*L*j/4))return;
          const count=H.items.length;
          H.add('gate',a+g.dx*L*.5,b+g.dy*L*.5,.06,Math.atan2(g.dy,g.dx),L,h-.15,1,low?iron.map(v=>v+.052*(1-v)):iron);
          if(H.items.length>count) {
            H.items[count][7]=base;
            H.items[count][8]=g;
            g.used=true;
          }
        } else if(u>.1 && u<e.l-.1 && /^(side|low|stone|white|block)$/.test(k)) {
          // A tree or driveway can interrupt an inferred run. Turn the
          // last half-metre into the yard only if the whole return fits.
          for(const v of [.18,.43,.70])if(!safe(x+e.ix*v,y+e.iy*v))return;
          panel(x+e.ix*.42,y+e.iy*.42,yaw+Math.PI/2,.54,s);
        }
      }
      for(const {start,stop,left,right} of gardenSpans(e.l,fits,open,!!s||gated)) {
        const m=Math.max(1,Math.round((stop-start)/3));
        for(let j=0;j<m;j++)seg(e,start+(stop-start)*j/m,start+(stop-start)*(j+1)/m,off,k,s);
        terminal(start,1,left);
        terminal(stop,-1,right);
      }
    }
    if (kind !== 'none') for (const e of front) if (e.dep > (kind === 'planter' || kind === 'hedgewall' ? 1.9 : 1.1)) run(e, kind, .12, kind === 'hedgewall' || kind === 'planter' ? 1.1 : .5);
    for (const e of E) if (e.t === 0 && e.l > 4 && h1(id * 41 + e.i) < .75 && ![0, .5, 1].every((k) => ctx.gap(e.a[0] + e.tx * e.l * k, e.a[1] + e.ty * e.l * k) < 7)) { if (Math.atan2(e.iy, e.ix) >= 0) run(e, school ? 'school' : lawn && h1(id * 43 + e.i) < .35 ? 'sidehedge' : 'side', 0, .2); } // each shared line is drawn from one side only
    if (low) return H;
    // bins in a small enclosure by the street, bike racks where the record has them, gas, shrubs
    const taken = [], spot = (e, u, v, r) => { const x = e.a[0] + e.tx * u + e.ix * v, y = e.a[1] + e.ty * u + e.iy * v; if (!inPoly(x, y, P) || onPath(x, y, r) || onDrive(x, y, r) || ctx.gap(x, y) < SW + r || ctx.tree(x, y, r) < Math.min(r, .7) || ctx.green(x, y) || taken.some((q) => Math.hypot(q[0] - x, q[1] - y) < q[2] + r)) return null; for (let k = 0; k < 8; k++) if (!free(x + Math.cos(k * .785) * r, y + Math.sin(k * .785) * r)) return null; return [x, y]; };
    if (F0 && F0.dep > 3.2 && st >= 2 && st <= 5) { const yaw = Math.atan2(F0.ty, F0.tx); if (h1(id * 47) < .7) for (const u of [2, F0.l - 2, F0.l * .3, F0.l * .7]) { const q = spot(F0, u, 2.2, 1.35); if (!q) continue; taken.push([...q, 1.5]); const rel = (a, c) => [q[0] + F0.tx * a + F0.ix * c, q[1] + F0.ty * a + F0.iy * c], c = h1(id * 53) < .5 ? lin([.78, .72, .56]) : pl; let r = rel(0, -.75); H.add('cube', r[0], r[1], 0, yaw, 2.3, 1.3, .14, c); for (const s of [-1, 1]) { r = rel(s * 1.08, -.1); H.add('cube', r[0], r[1], 0, yaw, .14, 1.3, 1.2, c); } r = rel(-.45, -.1); H.add('bin', r[0], r[1], 0, yaw + Math.PI, 1, 1, 1, lin([.20, .36, .22])); r = rel(.4, -.1); H.add('bin', r[0], r[1], 0, yaw + Math.PI, 1, 1, 1, h1(id * 59) < .5 ? lin([.20, .36, .22]) : lin([.78, .42, .12])); break; }
      if (f & FACT.racks) for (const u of [F0.l * .62, F0.l * .38, F0.l * .8, F0.l * .2]) for (const v of [2, 3.2]) { const q = spot(F0, u, v, 1.3); if (!q || taken.some((t) => t[3])) continue; taken.push([...q, 1.4, 1]); H.quad('pave', [q[0] - F0.tx * 1.4 - F0.ix, q[1] - F0.ty * 1.4 - F0.iy], [q[0] + F0.tx * 1.4 - F0.ix, q[1] + F0.ty * 1.4 - F0.iy], [q[0] + F0.tx * 1.4 + F0.ix, q[1] + F0.ty * 1.4 + F0.iy], [q[0] - F0.tx * 1.4 + F0.ix, q[1] - F0.ty * 1.4 + F0.iy]); for (let k = -1; k <= 1; k++) { const x = q[0] + F0.tx * k * .8, y = q[1] + F0.ty * k * .8, a = Math.atan2(F0.iy, F0.ix); H.add('hoop', x, y, 0, a, 1, 1, 1); if (h2(id, k) < .7) H.add('bike', x + F0.tx * .14, y + F0.ty * .14, 0, a, 1, 1, 1, lin([[.12, .12, .13], [.62, .12, .10], [.16, .28, .46], [.72, .72, .70]][Math.floor(h2(id + 2, k) * 4)])); } } }
    // Keep the original seeded candidates and exclusion order. The
    // ground under a plot can arrive after the plot is first visited.
    for (const e of E) if (e.dep > 1.6 && (lawn || e.t === 1) &&
        !shop && !school && st <= 5 && !main.nohome && A < 2600 && F / A > .12) {
      const m = Math.min(14, Math.floor(e.l / (lawn ? 2.4 : 3.4)));
      for (let k = 0; k < m; k++) {
        if (h2(id + 3, k + e.i) >= .62) continue;
        const q = spot(e, e.l * (k + .3 + .4 * h2(id + e.i, k)) / m,
          1 + (Math.min(e.dep, 7) - 1.5) * h2(id + 7, k + e.i * 3), .5);
        if (!q) continue;
        const [x, y] = q, z = h2(id + 5, k), width = .75 + z * .7;
        taken.push([x, y, .4]);
        const fits = (r, setback) => ctx.gap(x,y) >= SW + r &&
          (!ctx.pave || ctx.pave(x,y,setback + r)) &&
          (!ctx.plotWalkFree || ctx.plotWalkFree(x,y,r)) &&
          !onPath(x,y,r) && !onDrive(x,y,r) && edgeDist(x,y,P) >= r;
        // Include the outermost twigs in the lightest shrub model.
        const r = .67 * width;
        if (!free(x,y) || !fits(r, 1.2) || ctx.tree(x,y,r) < r) continue;
        const start = H.items.length;
        H.add(z < .16 ? 'flower' : 'shrub', x, y, -.18 * (.7 + z * .8),
          z * 40, width, .7 + z * .8, width, gn);
        if (lawn || H.items.length === start) continue;
        const extent = Math.hypot(.75, .5);
        if (!fits(extent, 2) || taken.some((a,j) => j < taken.length - 1 &&
            Math.hypot(x-a[0], y-a[1]) < a[2] + extent)) continue;
        const bed = gardenBed(x, y, e.tx, e.ty);
        if ([0,3,6,15].every(i => free(bed[i], -bed[i+2]))) {
          H.items[start].push(bed);
          taken[taken.length - 1][2] = extent;
        }
      }
    }
    if (!main.openG && main.pts && st >= 1 && st <= 4 && !shop && h1(id * 61) < .55) { const B = main.pts; for (let i = 0; i < B.length; i++) { const a = B[i], c = B[(i + 1) % B.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 4 || main.doors && main.doors.some((d) => d.e === i)) continue; const tx = (c[0] - a[0]) / l, ty = (c[1] - a[1]) / l, x = a[0] + tx * 1.3 + ty * .08, y = a[1] + ty * 1.3 - tx * .08, ox = x + ty * .5, oy = y - tx * .5; if (!inPoly(ox, oy, P) || !free(ox, oy) || !free(x + ty * .15, y - tx * .15) || onPath(ox, oy, .4) || onDrive(ox, oy, .4) || ctx.gap(ox, oy) < SW) continue; H.add('gas', x, y, 0, Math.atan2(ty, tx), 1, 1, 1); break; } }
    // cars stand under the pillars, nose to the street, between the pillars and clear of the way in
    if (main.openG && F0) { const K = lobbyBox(main), pil = pillarsOf(main), Bp = main.pts, a = Bp.map((q) => [(q[0] - F0.a[0]) * F0.tx + (q[1] - F0.a[1]) * F0.ty, 0]), u0 = Math.min(...a.map((q) => q[0])), u1 = Math.max(...a.map((q) => q[0])); for (let u = u0 + 1.7; u < u1 - 1.5; u += 2.55) { if (h2(id, u) > .62) continue; for (const back of [3.1, 3.9]) { const x = F0.a[0] + F0.tx * u + F0.ix * (F0.dep + back), y = F0.a[1] + F0.ty * u + F0.iy * (F0.dep + back); let ok = true; for (const l of [-2.3, -1.1, 0, 1.1, 2.3]) for (const w of [-1, 1]) if (!inPoly(x + F0.ix * l + F0.tx * w, y + F0.iy * l + F0.ty * w, Bp)) ok = false; if (!ok || onPath(x, y, 1.1) || paths.some((q) => Math.abs((q[0] - x) * F0.tx + (q[1] - y) * F0.ty) < q[4] + 1.05)) continue; if (pil.some((q) => Math.abs((q[0] - x) * F0.tx + (q[1] - y) * F0.ty) < 1.15 && Math.abs((q[0] - x) * F0.ix + (q[1] - y) * F0.iy) < 2.5)) continue; if (K && Math.abs((K.x - x) * F0.tx + (K.y - y) * F0.ty) < K.hw + 1.2 && Math.abs((K.x - x) * F0.ix + (K.y - y) * F0.iy) < K.hd + 2.4) continue; H.cars.push([x, y, Math.atan2(-F0.iy, -F0.ix), p.i + u]); break; } } }
    return H; }

  // ---- fences, walls and hedges that people mapped (OpenStreetMap)
  const barGrid = new Map();
  const barrierSet = barrierLayers(ctx.world);
  function indexBarriers(rows) {
    for (const [i, line] of rows) for (const q of readingFences(i, line)) {
      const w = { q, i }, shared = barrierSet.detail(line); for (let k = 2; k + 3 < w.q.length; k += 2) { const L = Math.hypot(w.q[k + 2] - w.q[k], w.q[k + 3] - w.q[k + 1]); for (let s = 0; s < L; s += 2.5) { const u = Math.min(L, s + 2.5), a = (s + u) / 2 / L, x = w.q[k] + (w.q[k + 2] - w.q[k]) * a, y = w.q[k + 1] + (w.q[k + 3] - w.q[k + 1]) * a, key = Math.floor(x / PC) * 100003 + Math.floor(y / PC); let g = barGrid.get(key); if (!g) barGrid.set(key, (g = [])); g.push([x, y, Math.atan2(w.q[k + 3] - w.q[k + 1], w.q[k + 2] - w.q[k]), u - s, w.q[0], w.q[1], w.i, shared]); } }
    }
  }
  indexPlots();
  indexBarriers(ctx.data.barriers.entries());
  const barDone = new Map();
  function barCell(k) {
    let H = barDone.get(k);
    if (H) return H;
    H = maker();
    barDone.set(k,H);
    for (const [x,y,yaw,L,t,hgt,i,shared] of barGrid.get(k) || []) {
      if (ctx.gap(x,y)<.3 || ctx.inside(x,y) || ctx.wet(x,y) || ctx.rail(x,y)<1.9 || ctx.stop(x,y,3)) continue;
      const rail = t===0, count = rail || t===2 ? Math.max(1,Math.round(L)) : 1;
      const h = hgt || shared?.height || (rail ? 1.5 : t===3 ? .9 : t===4 ? .8 : 1.4);
      const kind = rail ? 'rail' : low || t===4 ? 'cube' : 'wall';
      const c = rail ? lin(IRON[i%4]) : lin(shared?.kind===3 ? [.73,.72,.69] : [.74,.70,.62]);
      for (let j=0; j<count; j++) {
        const s=L*((j+.5)/count-.5), px=x+Math.cos(yaw)*s, py=y+Math.sin(yaw)*s;
        if (t===2) {
          H.add('hedge',px,py,0,yaw,L/count,hgt||1.3,.9,[.95,1,.9]);
          continue;
        }
        barrierGrade(px,py,yaw,L/count,level,(X,Y,len,z,rise)=>{
          const n=H.items.length;
          H.add(kind,X,Y,0,yaw,len,h,rail ? 1 : t===4 ? .08 : .24,c);
          if (H.items.length===n) return;
          const item=H.items[n];
          // Shared linework retains exactly the distant layer's datum
          // and survey height. Only inferred yard walls have a buried toe.
          item[3][13]=z;
          item[3][1]=rise;
          if (shared) item[6]=shared;
          if (kind==='wall') {
            H.add('cube',X,Y,h,yaw,len,.045,.30,lin([.62,.59,.53]));
            if (H.items.length>n+1) {
              const cap=H.items[n+1][3];
              cap[13]=z+h;
              cap[1]=rise;
              H.items[n+1][7]=item[3]; // a cap requires its base in this refresh
            }
          }
        });
      }
    }
    return H;
  }

  // a house on the hill of Jaffa: what belongs to it has its height; where the ground before a door lies lower, steps lead up to it
  function seat(b, H) { if (!b.hl || H.seated) return H; H.seated = true; const h = b.hl * 1e-6; for (const q of H.items) q[3][3] = h; for (const q of [...H.nums, ...H.boxes]) q.m[3] = h; for (const q of [...H.lights, ...H.glass]) q[2][3] = h;
    for (const d of b.doors || []) {
      if (d.plazaEntry) continue; // modeled at pavement level, with its own access
      const w = wallAt(b, d); if (!w || !M.cube) continue; const at = (u, z) => [w.x + w.tx * u + w.nx * z, w.y + w.ty * u + w.ny * z], yaw = Math.atan2(w.nx, -w.ny), g0 = hillAt(...at(0, .9)), fall = b.hl - g0; if (fall < .1 || ctx.gap(...at(0, .5)) < .3) continue; const n = Math.min(14, Math.ceil(fall / .18)), hw = doorDims(b.style, w.cu, floorH(b)).hw + .35, c = lin(STONE[b.i % 3]).map((v) => v * .9);
      const put = (u, z, top, sx, sz) => { const [x, y] = at(u, z), low = b.hl - hillAt(x, y) + .5, m = H.mat(x, y, -low, yaw, sx, low + top, sz); m[3] = h; H.items.push(['cube', x, y, m, c]); };
      if (n <= 4 && ctx.gap(...at(0, .6 + n * .3)) > .3) { put(0, .35, -.02, hw * 2, .7); for (let k = 1; k < n; k++) put(0, .7 + (k - .5) * .3, -k * fall / n, hw * 2, .3); } // few: straight down
      else { const s = hillAt(...at(3, .6)) > hillAt(...at(-3, .6)) ? 1 : -1; put(0, .5, -.02, hw * 2, 1); for (let k = 1; k < n; k++) { const u = s * (hw + (k - .5) * .3); if (b.hl - k * fall / n < hillAt(...at(u, .5))) break; put(u, .5, -k * fall / n, .3, 1); } } } // many: along the wall, towards the higher ground
    return H; }
  // is there a garden wall, a hedge or a railing at this point? squares of 25 cm, worked out with each plot
  const wallsOf = (H) => { if (H.walls) return H.walls; const S = (H.walls = new Set()); for (const [k, , , m] of H.items) { if (!/^(cube|wall|hedge|rail|gate|bin|gas)$/.test(k) || m[13] > .9) continue; const L = Math.hypot(m[0], m[2]), D = k === 'rail' || k === 'gate' ? .06 : Math.hypot(m[8], m[10]), hgt = m[5]; if (hgt < .25 || L > 60) continue; const n = Math.ceil(L / .2), q = Math.ceil(D / .2), ax = m[0] / L, az = m[2] / L; for (let i = 0; i <= n; i++) for (let j = 0; j <= q; j++) { const u = (i / n - .5) * L, v = (j / (q || 1) - .5) * D; S.add(Math.floor((m[12] + ax * u - az * v) * 4) * 1000003 + Math.floor(-(m[14] + az * u + ax * v) * 4)); } } return S; };
  const fence = (x, y) => { const k = Math.floor(x / PC) * 100003 + Math.floor(y / PC), L = pgrid.get(k), hit = (S) => { for (const [a, b] of [[0, 0], [.22, 0], [-.22, 0], [0, .22], [0, -.22]]) if (S.has(Math.floor((x + a) * 4) * 1000003 + Math.floor((y + b) * 4))) return true; return false; }; if (L) for (const p of L) if (x > p.bb[0] - 1 && x < p.bb[2] + 1 && y > p.bb[1] - 1 && y < p.bb[3] + 1 && hit(wallsOf(plot(p)))) return true; return barGrid.has(k) && hit(wallsOf(barCell(k))); };

  const aprons=gateAprons(ctx);
  const roots = plotRoots(ctx.plotGround, ctx.loadedTiles);
  let fx = 1e9, fy = 1e9, was = true, cars = [], survey = 0; // survey: which plots are known
  function refresh(x, y, show) { roots.begin(); aprons.begin(); barrierSet.begin(); for (const k in M) M[k].count = 0; for (const k in ground) ground[k].n = 0; lamps.count = pools.count = panes.count = 0; mk?.begin(); const nums = [], boxes = []; cars = [];
    if (show) { const L = []; const seen = new Set(); for (let i = Math.floor((x - R) / PC); i <= Math.floor((x + R) / PC); i++) for (let j = Math.floor((y - R) / PC); j <= Math.floor((y + R) / PC); j++) { const k = i * 100003 + j; if (barGrid.has(k)) L.push([Math.hypot((i + .5) * PC - x, (j + .5) * PC - y), barCell(k)]); for (const p of pgrid.get(k) || []) if (!seen.has(p)) { seen.add(p); const cx = (p.bb[0] + p.bb[2]) / 2, cy = (p.bb[1] + p.bb[3]) / 2, d = Math.hypot(cx - x, cy - y); if (d < R + 10) L.push([d, plot(p)]); } } for (const b of ctx.cells(x, y, R)) L.push([Math.hypot(b.cx - x, b.cy - y), house(b), b]);
      for (const [, H] of L) if (H.open) { const f = H.open; H.open = null; f(); } // once the cars of the plot are known
      for (const [, H, b] of L) if (b) seat(b, H);
      L.sort((a, b) => a[0] - b[0]);
      for (const [, H] of L) {
        let lastWall;
        for (let [k, px, py, m, c, bed, shared, support, gate] of H.items) {
        if (support && support!==lastWall) continue;
        const d = Math.hypot(px - x, py - y);
        if (d > (NEAR[k] || R)) continue;
        if (k === 'hedge') {
          if (d < 40 && M.hedge && M.hedge.count < CAP.hedge) {
            const q = M.hedge;
            q.instanceMatrix.array.set(m, q.count * 16);
            q.instanceColor.array.set(c, q.count * 3);
            q.count++;
            if (ctx.plants) continue; // has its own inside
            m = m.slice();
            for (const j of [4, 5, 6]) m[j] *= .95;
            c = c.map(v => v * .55);
          }
          k = 'hedgeFar';
        } else if (k === 'shrub' || k === 'flower') {
          const base = roots.at(m, px, py, bed);
          if (base === 'skip' || base === 'wait') continue;
          if (base !== 'bed') bed = null;
          if (d > 42 || !M[k] || M[k].count >= CAP[k]) k = 'shrubFar';
        }
        const t = M[k];
        if (!t || t.count >= CAP[k]) continue;
        if(gate){
          const strip=aprons.apron(gate);
          if(strip){
            const before=ground.apron.n;
            queuePlot(ground.apron,strip);
            if(ground.apron.n>before)aprons.floor.show(strip);
          }
        }
        if (bed) queuePlot(ground.bed, bed);
        if (shared) barrierSet.show(shared,m);
        if (k==='wall') lastWall=m;
        t.instanceMatrix.array.set(m, t.count * 16);
        t.instanceColor.array.set(c, t.count * 3);
        t.count++;
      }
        for (const k in H.tris) queuePlot(ground[k],H.tris[k]);
        for (const [lx, ly, m, q] of H.lights) if (Math.hypot(lx - x, ly - y) < R && lamps.count < lamps.instanceMatrix.count) { lamps.instanceMatrix.array.set(m, 16 * lamps.count++); if (pools.count < pools.instanceMatrix.count) pools.instanceMatrix.array.set(q, 16 * pools.count++); }
        for (const [lx, ly, m] of H.glass) if (Math.hypot(lx - x, ly - y) < R && panes.count < panes.instanceMatrix.count) panes.instanceMatrix.array.set(m, 16 * panes.count++);
        if (mk) for (const q of H.blobs) if (Math.hypot(q[0] - x, q[1] - y) < 50) mk.put(q[3], q[0], q[1], .07, q[0], q[2]); nums.push(...H.nums); boxes.push(...H.boxes); if (H.cars) cars.push(...H.cars); }
      if (houses.size > 2500) houses.clear(); if (plots.size > 2400) { plots.clear(); survey++; } }
    if (mk) { if (show && ctx.cls) yardMarks({ put: mk.put, cls: ctx.cls, inside: ctx.inside, gap: ctx.gap, near: (px, py) => ctx.inside(px + 1.9, py) || ctx.inside(px - 1.9, py) || ctx.inside(px, py + 1.9) || ctx.inside(px, py - 1.9), wall: ctx.wallNear }, x, y); mk.m.visible = mk.m.count > 0; uploadInstances(mk.m, mk.at); }
    for (const k in M) uploadInstances(M[k]);
    uploadInstances(lamps); uploadInstances(pools); uploadInstances(panes);
    for (const k in ground) paintPlots(ground[k]);
    barrierSet.end();
    aprons.floor.end();
    showPlates(numS, nums, x, y, drawNum); if (boxS) showPlates(boxS, boxes, x, y, drawBox); }
  function replaceDetails(data) {
    plots.clear();
    houses.clear();
    ownedC.clear();
    barDone.clear();
    pgrid.clear();
    barGrid.clear();
    ctx.data.plots = data.plots;
    indexPlots();
    indexBarriers(data.barriers);
    survey++;
    fx = 1e9;
  }
  return { gateFloor:aprons.floor, listed, house, plot, fence, survey: () => survey, replaceDetails, get plots() { return ctx.data.plots; }, cars: () => cars, counts: () => ({ ...Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.count])), lamps: lamps.count, nums: numS.m.count, boxes: boxS ? boxS.m.count : 0, cars: cars.length, ground: Object.fromEntries(Object.entries(ground).map(([k, g]) => [k, g.n])) }), reset() { fx = 1e9; },
    night(v) { glowU.value = v; paneMat.emissiveIntensity = v * .55; poolMat.opacity = v * .5; pools.visible = v > .02; lampMat.emissiveIntensity = v * 2.2; numS.mat.emissiveIntensity = v * .28; if (boxS) boxS.mat.emissiveIntensity = v * .75; },
    tick(x, y, show) { const far = Math.hypot(x - fx, y - fy); if (show === was && far < 14 && !short && !roots.changed() && !aprons.changed()) return; short = false; const jump = far > 60 && far < 1e8; fx = x; fy = y; was = show; if (!T.visit(jump ? 24 : 6, () => refresh(x, y, show))) short = true; } };
}
