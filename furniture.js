import { SARONA } from './kirya_data.js?v=141';
import { timberZones } from './timber-play.mjs?v=141';
import {parkWalks, seatPadScale, playFootprint, cloreCourts as RUBBER, cloreOutline} from './park-seating.mjs?v=141';
import {craftFloor, craftLamp, craftYaw} from './binyamin-row.mjs?v=141';
import { canMark } from './bay-paint.mjs?v=141';
import { lampChecks } from './tree-plan.mjs?v=141';
import { fitsWheels } from './wheel-space.mjs?v=141';
import { uploadInstances } from './dynamic-buffers.mjs?v=141';
// Street furniture for the whole city. The lamp posts are the municipality's own 52,458 poles, by type; hydrants, notice
// boards, recycling points, drinking fountains, playgrounds, sculptures and the rest stand where the records put them.
// What no record covers (bollards, most litter bins, utility boxes, name-sign poles) follows a rule, see furniture notes in README.
// Lamps are placed when the page loads because the light on the ground needs them; everything else is worked out one
// 48 m cell at a time, only where the viewer is.
import { LampSum, POOL } from './night.js?v=141';
import {lampGlass,apertures,lampBase} from './lamp-optics.mjs?v=141';
import { level } from './level.js?v=141';
import * as THREE from 'three';
import { KITS as KITS0, PLAY } from './furniture-kits.js?v=141';
import { PLAYKITS } from './playkit.js?v=141';
import { fixtureView, fixtureCells, stageFixtures } from './fixture-view.mjs?v=141';
import { kits as cycleKits, parkedCycle, seatFixture } from './parked-cycles.mjs?v=141';
import { fitFixture } from './fixture-finish.mjs?v=141';
import { TYPICAL, furnishCell, weather, rubber } from './typical.js?v=141';
const KITS = { ...KITS0, ...PLAYKITS, ...TYPICAL };
import { buildSculptures } from './sculptures.js?v=141';
import { createHuts } from './huts.js?v=141';
const fr = (x) => x - Math.floor(x), h1 = (a, b = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453);
const K = ['hydrant', 'hydrantT', 'hydrantUnder', 'board', 'glass', 'pack', 'textile', 'solar', 'elec', 'carton', 'blue', 'orange', 'battery', 'sunken', 'fountain', 'moto', 'scooter', 'bikeshare', 'taxi', 'junction', 'loading', 'camera', 'wc', 'repair', 'tennis', 'compost', 'cats', 'charge', 'volley', 'gym', 'play', 'bench', 'bin', 'rack', 'post', 'ticket', 'stop', 'yield', 'picnic', 'flag', 'dogbin', 'bookcase', 'bollard', 'vending', 'dogpark', 'garden', 'pitchT', 'pitchB', 'pitchF', 'toilet', 'column', 'cage', 'kiosk'];
const SQUARE = 0, DECOR = 1, CONE = 2, WALL = 3, IRON = 4, IWOOD = 5, WOOD = 6, OCT = 7, CONC = 8, HIGH = 9;

export function parseFurniture(buf) {
  const dv = new DataView(buf), n = [4, 8, 12, 16].map((o) => dv.getUint32(o, true)); let o = 20; const pad = () => { o += (4 - (o & 3)) & 3; };
  const F = { poles: { n: n[0], xy: new Int16Array(buf, o, n[0] * 2) } }; o += n[0] * 4; F.poles.t = new Uint8Array(buf, o, n[0]); o += n[0]; pad();
  F.wires = new Uint16Array(buf, o, n[1] * 2); o += n[1] * 4;
  F.items = { n: n[2], xy: new Int16Array(buf, o, n[2] * 2) }; o += n[2] * 4; F.items.k = new Uint8Array(buf, o, n[2]); o += n[2]; F.items.v = new Uint8Array(buf, o, n[2]); o += n[2]; pad();
  F.play = { n: n[3], xy: new Int16Array(buf, o, n[3] * 2) }; o += n[3] * 4; F.play.m = new Uint16Array(buf, o, n[3]); return F;
}
// the asphalt edge nearest to a point: gap in metres, the way to the road, the way along it, the road's half width
function roadAt(ctx, x, y, all) {
  let g = 99, b = null; const C = ctx.ACELL, cx = Math.floor(x / C), cy = Math.floor(y / C);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of ctx.agrid.get((cx + i) * 100003 + cy + j) || []) { const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / L2)), ex = s[0] + dx * t - x, ey = s[1] + dy * t - y, d = Math.hypot(ex, ey) - s[4]; if (all) all.push(ex, ey, d); if (d < g) { g = d; b = [s, ex, ey, dx, dy, L2]; } }
  if (!b) return null; const l = Math.hypot(b[1], b[2]), L = Math.sqrt(b[5]), ux = b[3] / L, uy = b[4] / L; return { gap: g, dx: l > .05 ? b[1] / l : -uy, dy: l > .05 ? b[2] / l : ux, ux, uy, hw: b[0][4], seg: b[0] };
}
function wallAt(ctx, x, y, r) { // the nearest wall: a point on it and the way out
  let bd = r, best = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of ctx.fgrid.get((Math.floor(x / ctx.BCELL) + i) * 100003 + Math.floor(y / ctx.BCELL) + j) || []) { if (x < b.bb[0] - r || x > b.bb[2] + r || y < b.bb[1] - r || y > b.bb[3] + r) continue; const p = b.pts;
    for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], dx = c[0] - a[0], dy = c[1] - a[1], L2 = dx * dx + dy * dy; if (L2 < .3) continue; const t = Math.max(.05, Math.min(.95, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)), px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(px - x, py - y); if (d < bd) { const L = Math.sqrt(L2); for (const s of [1, -1]) { const nx = dy / L * s, ny = -dx / L * s; if (!ctx.inFootprint(px + nx * .15, py + ny * .15) && !ctx.inFootprint(px + nx * .6, py + ny * .6)) { bd = d; best = { x: px, y: py, nx, ny, h: b.h }; break; } } } } }
  return best;
}
const l_h = (list) => list[list.length - 1][5];
const ZONES = [['swan', -2060, 900, -1440, 1660], ['old', -4250, -4250, -3560, -3380], ['old', -3010, -3260, -2440, -2740], ['old', -800, -1960, -330, -1480]]; // the port's deck; old Jaffa, Neve Tzedek and Sarona keep lanterns
const zone = (x, y) => { for (const z of ZONES) if (x > z[1] && x < z[3] && y > z[2] && y < z[4]) return z[0]; return ''; };

// every pole of the register: where it may stand, how high, which way its heads look. Returns what the page's lights need.
// quick answers to "is a signal or a shelter near": the page's own lists are searched end to end otherwise
function nearLists(ctx) { if (ctx.sigNear) return; const G = 8, grid = (L) => { const m = new Map(); for (const q of L) { const k = Math.floor(q.x / G) * 100003 + Math.floor(q.y / G); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(q); } return m; }, S = grid(ctx.signals), T = grid(ctx.stops), any = (m, x, y, f) => { const i = Math.floor(x / G), j = Math.floor(y / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of m.get((i + a) * 100003 + j + b) || []) if (f(q)) return true; return false; };
  ctx.sigNear = (x, y, r) => any(S, x, y, (q) => Math.abs(q.x - x) < r && Math.abs(q.y - y) < r); ctx.shelterAt = (x, y, pad) => any(T, x, y, () => true) && ctx.inShelter(x, y, pad); }
// what another module already draws (Sarona and the Landmark square, kirya.js): ours stays away within 4 m
function theirs(ctx, kind, x, y, d = 4) { for (const q of (ctx.info.theirs || {})[kind] || []) if (Math.abs(q[0] - x) < d && Math.abs(q[1] - y) < d && Math.hypot(q[0] - x, q[1] - y) < d) return true; return false; }
export async function placeLamps(ctx, tick, clearance, record) {
  nearLists(ctx);
  const T0 = performance.now();
  const around = [], P = ctx.data.poles, list = [], pos = [], size = [], st = { records: P.n, poles: 0, lit: 0, heads: 0, movedFromRoad: 0, moved: 0, dropped: 0, onWall: 0, inGround: 0, water: 0 }, at = new Int32Array(P.n).fill(-1);
  // Test candidates in survey order, including every relocation attempt.
  // A plan stores the result of the static tree/kerb/obstacle test only.
  const first=[];
  const wallLamp=(x,y)=>ctx.roadGap(x,y)>=.32 && !ctx.inFootprint(x,y) && !ctx.shelterAt(x,y,.22) &&
    !ctx.groundKind(x,y) && ctx.railGap(x,y)>1.7 && !ctx.sigNear(x,y,.9);
  const survey = (x, y) => ctx.roadGap(x, y) >= .38 && !ctx.inFootprint(x, y) && ctx.railGap(x, y) >= 1.6 && ctx.treeNear(x, y, .5) >= .3 && !ctx.sigNear(x, y, .9) && !ctx.shelterAt(x, y, .25) && !ctx.groundKind(x, y) && craftLamp(x,y,ctx.treeNear);
  const { ok, valid } = lampChecks(clearance, survey, record);
  for (let i = 0; i < P.n; i++) {
    if (i % 500 === 0) await tick();
    let x = P.xy[i * 2] / 5, y = P.xy[i * 2 + 1] / 5, kind = P.t[i] & 15, heads = P.t[i] >> 4;
    if (kind === 10) kind = CONC; if (kind !== WALL && theirs(ctx, 'lamp', x, y)) { st.theirs = (st.theirs || 0) + 1; continue; } if (kind === WALL) { const w = heads < 15 ? wallAt(ctx, x, y, 4.5) : null, e = [0, 0, 0, WALL, 1, 0, 'ground'];
      if (w && wallLamp(w.x+w.nx*.13,w.y+w.ny*.13)) { e[0] = w.x + w.nx * .13; e[1] = w.y + w.ny * .13; e[2] = Math.atan2(w.ny, w.nx); e[5] = Math.min(3.6, Math.max(2, w.h - .5)); e[6] = 'wall'; st.onWall++; }
      else { if (!ok(x, y)) { st.dropped++; continue; } e[0] = x; e[1] = y; st.inGround++; }
      first.push(size.length); list.push(e); at[i] = list.length - 1; st.poles++; st.lit++; st.heads++; pos.push(e[0] + Math.cos(e[2]) * .4, Math.max(.25, e[5]), -(e[1] + Math.sin(e[2]) * .4)); size.push(e[6] === 'wall' ? 5 : 2.2); continue; }
    if (!ok(x, y)) { const g0 = ctx.roadGap(x, y); let f = null;
      if (g0 < .38) { const r = roadAt(ctx, x, y); if (r) for (const s of [1, -1]) for (const e of [.45, .8, 1.3]) { if (f) break; const m = (e - r.gap) * -1, ax = s > 0 ? x + r.dx * m : x + r.dx * (2 * (r.gap + r.hw) + e - r.gap), ay = s > 0 ? y + r.dy * m : y + r.dy * (2 * (r.gap + r.hw) + e - r.gap); if (Math.hypot(ax - x, ay - y) < 9 && ok(ax, ay)) f = [ax, ay]; } } // out of the carriageway to the kerb, on its own side first
      for (let r = .6; r <= 7 && !f; r += .6) for (let k = 0; k < 14 && !f; k++) { const a = k * .4488 + r, ax = x + Math.cos(a) * r, ay = y + Math.sin(a) * r; if (ok(ax, ay)) f = [ax, ay]; }
      if (!f) { st.dropped++; if (ctx.groundKind(x, y) === 'water') st.water++; continue; } if (g0 < .3) st.movedFromRoad++; else st.moved++; [x, y] = f; }
    around.length = 0; const r = roadAt(ctx, x, y, around), near = r && r.gap < 11, z = zone(x, y); let mode = '', h = 6.5, rot = near ? Math.atan2(r.dy, r.dx) : h1(i) * 6.283;
    // a pole with carriageway on both sides stands in a median: its two heads look both ways
    let both = false; if (near && r.gap < 7) { for (let q = 0; q < around.length && !both; q += 3) if (around[q + 2] < 8 && around[q] * r.dx + around[q + 1] * r.dy < -.6 * Math.hypot(around[q], around[q + 1])) both = true; }
    const wide = near ? r.hw : 0; h = both ? (wide > 4.5 ? 12 : 9.5) : wide > 6 ? 11.5 : wide > 4.2 ? 9 : near ? 7 : 5.5;
    if (kind === DECOR) { h = near && x < -1500 - y * -.31 && x < -2000 ? 5.5 : 4.5; mode = z === 'swan' ? 'swan' : z === 'old' ? 'old' : heads >= 3 ? 'globes' : 'disc'; if (z === 'old') h = 3.9; if (z === 'swan') h = 4.2;
      if (craftFloor(x,y) && heads===3) {mode='dome';h=3.86;rot=craftYaw(y);} }
    else if (kind === OCT) h = both || wide > 6 ? 14 : 10; else if (kind === CONE) h = Math.min(12, h + .8); else if (kind === WOOD) h = 6; else if (kind === HIGH) { h = z === 'old' ? 8 : heads >= 7 ? 25 : heads > 3 ? 17 : 12; if (z === 'old') mode = 'spots'; } else if (kind === IRON || kind === IWOOD || kind === CONC) h = 9;
    if (kind === SQUARE && heads >= 4) h = Math.max(h, 14);
    first.push(size.length); list.push([x, y, rot, kind, heads, h, mode || (both ? 'both' : ''), i]); at[i] = list.length - 1; st.poles++;
    if (heads) { st.lit++; const H = headsOf(list[list.length - 1]); st.heads += H.length; let k = 0; for (const [ox, oh] of H) { if (k++ > 3) break; pos.push(x + Math.cos(ox[1]) * ox[0], oh, -(y + Math.sin(ox[1]) * ox[0])); size.push(kind === HIGH ? (l_h(list) > 12 ? 26 : 12) : Math.max(4.5, Math.min(15, oh * 1.25))); } } }
  st.msRecords = Math.round(performance.now() - T0);
  // beyond the register (the neighbouring towns, the Ayalon): a plain pole every 32 m on alternating sides, by rule
  const LC = 80, has = new Set(); for (let i = 0; i < P.n; i++) has.add(Math.floor(P.xy[i * 2] / 5 / LC) * 100003 + Math.floor(P.xy[i * 2 + 1] / 5 / LC)); const covered = (x, y) => { const a = Math.floor(x / LC), b = Math.floor(y / LC); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (has.has((a + i) * 100003 + b + j)) return true; return false; }; st.byRule = 0;
  for (const r of ctx.roads) { if (r.i % 1500 === 0) await tick(); if (!r.pts || !ctx.lit(r)) continue; let carry = 0; const off = r.w / 2 + 1.2; for (let i = 0; i < r.pts.length - 1; i++) { const [x0, y0] = r.pts[i], [x1, y1] = r.pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0); if (L < .1) continue; const ax = (x1 - x0) / L, ay = (y1 - y0) / L; let s = carry;
      while (s < L) { const sd = Math.floor(s / 30) % 2 ? 1 : -1, x = x0 + ax * s - ay * off * sd, y = y0 + ay * s + ax * off * sd; s += 32; if (covered(x, y) || ctx.sigNear(x, y, .9) || !ok(x, y)) continue; const l = [x, y, Math.atan2(-ax * sd, ay * sd), CONE, 1, r.w > 9 ? 11 : 8, '', -1]; first.push(size.length); list.push(l); st.byRule++; for (const [o, h] of headsOf(l)) { pos.push(x + Math.cos(o[1]) * o[0], h, -(y + Math.sin(o[1]) * o[0])); size.push(Math.min(15, h * 1.25)); } } carry = s - L; } }
  // stretches of lit streets that no recorded lamp reaches (the register has gaps, and lamps on walls and cables are often missing): a plain pole where 20 m and more stay dark
  { const RE = POOL.reach, N0 = size.length, LX = new Float32Array(N0), LY = new Float32Array(N0), LR = new Float32Array(N0); for (let k = 0; k < N0; k++) { LX[k] = pos[k * 3]; LY[k] = -pos[k * 3 + 2]; LR[k] = size[k] * RE; } const S = new LampSum(LX, LY, LR); st.filled = 0; st.filledAt = {};
    for (const r of ctx.roads) { if (r.i % 1500 === 0) await tick(); const ped = ctx.ped && ctx.ped(r); if (!r.pts || !(ctx.lit(r) || ped)) continue; let run = 0, tot = 0, miss = 0; const Q = []; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < .1) continue; for (let s = 2; s < L; s += 4) Q.push([x0 + (x1 - x0) * s / L, y0 + (y1 - y0) * s / L, (x1 - x0) / L, (y1 - y0) / L]); tot += L; } if (tot < 24) continue;
      for (let i = 0; i < Q.length; i++) { if (S.at(Q[i][0], Q[i][1]) > .1) { run = 0; continue; } if (++run < 4 && i < Q.length - 1) continue; if (miss > 8) break; let put = false; for (const b of [0, 1]) { const q = Q[i + b - (run > 3 ? 1 : 0)]; if (put || !q) continue; for (const sd of (st.filled % 2 ? [1, -1] : [-1, 1])) { for (const e of ped ? [-.7, -1.4, .5] : [1.0, .6, 1.6, 2.4, 3.2, 4.2, 5.4, 6.8]) { const off = r.w / 2 + e, x = q[0] - q[3] * off * sd, y = q[1] + q[2] * off * sd; if (put || off < .4 || ctx.groundKind(x, y) || !ok(x, y)) continue; const h = ped ? 4.6 : r.w > 9 ? 9 : 7, l = [x, y, Math.atan2(-q[2] * sd, q[3] * sd), ped ? DECOR : CONE, 1, h, ped ? 'disc' : '', -1]; first.push(size.length); list.push(l); for (const [o, hh] of headsOf(l)) { const X = x + Math.cos(o[1]) * o[0], Y = y + Math.sin(o[1]) * o[0], z = Math.max(ped ? 5.5 : 7, Math.min(15, hh * 1.25)); pos.push(X, hh, -Y); size.push(z); S.add(X, Y, z * RE); } put = true; st.filled++; const k = Math.round(x / 1000) + ',' + Math.round(y / 1000); st.filledAt[k] = (st.filledAt[k] || 0) + 1; } if (put) break; } } run = put ? 0 : 1; miss = put ? 0 : miss + 1; } } }
  if (!valid()) return placeLamps(ctx, tick);
  st.cached = !!clearance;
  st.ms = Math.round(performance.now() - T0); // A record has zero to four glow sprites. Later shore and bridge poles
  // have one each. Always move all heads by the displacement of their pole.
  const n=list.length, head=size.length;
  const begin=i=>i<n?first[i]:head+i-n;
  const move=(i,x,y)=>{
    const l=list[i];
    for(let j=begin(i);j<begin(i+1);j++){pos[3*j]+=x-l[0];pos[3*j+2]-=y-l[1]}
    l[0]=x;l[1]=y;
  };
  return { list, pos, size, stats: st, at, covered, begin, move };
}
// the light heads of a pole: [[reach, direction], height, arm kit, scale]
export function headsOf(l) {
  const [, , rot, kind, n, h, mode] = l, out = []; if (!n) return out; const P = Math.PI;
  if (kind === WALL) return [[[.38, rot], h, mode === 'wall' ? 'aWall' : 'aGround', 1]];
  if (kind === DECOR) return [[[mode === 'swan' ? 2.5 : 0, rot], h + (mode === 'swan' ? 3 : .35), { dome: 'aDome', swan: 'aSwan', old: 'aLantern', globes: 'aGlobes' }[mode] || 'aDisc', 1]];
  if (kind === HIGH) return [[[0, rot], h, mode === 'spots' ? 'aSpots' : 'aCrown', 1]];
  const arm = kind === SQUARE || kind === WOOD ? 'aFlat' : 'aCobra', low = kind === IRON || kind === IWOOD || kind === CONC, s = h > 11 ? 1.35 : h < 6.2 ? .7 : 1, y = low ? h - 1.6 : h - .05, a = (d, k = arm, yy = y, sc = s) => out.push([[(k === 'aLow' ? .72 : 1.6) * sc, rot + d], yy, k, sc]);
  if (n >= 4) for (let k = 0; k < Math.min(n, 6); k++) a(k * 2 * P / Math.min(n, 6), arm, y, Math.min(s, .8)); else if (n === 1) a(0); else if (mode === 'both') { a(0); a(P); if (n === 3) a(P / 2, 'aLow', h * .55, 1); } else { a(0); a(P, 'aLow', Math.min(4.6, h * .58), 1); if (n === 3) a(.5); }
  return out;
}
const POST = { [SQUARE]: 'lSquare', [DECOR]: 'lRound', [CONE]: 'lCone', [IRON]: 'lIron', [IWOOD]: 'lWood', [WOOD]: 'lWood', [OCT]: 'lOct', [CONC]: 'lConc', [HIGH]: 'lOct' };

// a sheet of drawn plates (street names, traffic signs): one texture, one draw
function plates(ctx, W, H, cols, rows, geo, emissive, draw) {
  const cv = document.createElement('canvas'); cv.width = W * cols; cv.height = H * rows; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new ctx.Lit({ map: tex, alphaTest: .5, roughness: .5, side: THREE.FrontSide, ...(emissive ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 } : {}) });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n { vec2 q = vec2((uv.x + aCell.x) / ${cols}.0, 1.0 - (1.0 - uv.y + aCell.y) / ${rows}.0); vMapUv = q; ${emissive ? 'vEmissiveMapUv = q;' : ''} }`); };
  const CAP = ctx.lowq ? 60 : 260, at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2); geo.setAttribute('aCell', at); const m = new THREE.InstancedMesh(geo, mat, CAP); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}; ctx.world.add(m);
  const slot = new Map(), free = Array.from({ length: cols * rows }, (_, i) => i);
  return { m, mat, CAP, show(list) { // [[key, matrix], ...] nearest first
      const keys = [...new Set(list.map((l) => l[0]))].slice(0, cols * rows), keep = new Set(keys); for (const [k, i] of slot) if (!keep.has(k)) { slot.delete(k); free.push(i); } let dirty = false, n = 0;
      for (const k of keys) if (!slot.has(k)) { const i = free.pop(); slot.set(k, i); const x0 = (i % cols) * W, y0 = Math.floor(i / cols) * H; g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.clearRect(x0, y0, W, H); g.translate(x0, y0); draw(g, k, W, H); g.restore(); dirty = true; }
      for (const [k, M] of list) { if (n >= CAP) break; const i = slot.get(k); if (i == null) continue; at.setXY(n, i % cols, Math.floor(i / cols)); m.setMatrixAt(n++, M); } m.count = n; m.visible = n > 0; uploadInstances(m, at); if (dirty) tex.needsUpdate = true; } };
}
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const HAS_TYPE = /^(שדרות|שד'|שדרה|כיכר|ככר|דרך|סמטת|סמטה|מבוא|גשר|טיילת|רחבת|מעלה|גן|פארק|מחלף|נתיבי|איילון|כביש|רחוב|רח')/;
function drawName(g, key, W, H) { // a white light box with rounded corners and black letters, as they stand on the corners: Hebrew, Arabic where the name is known, English
  const [he, ar, en] = key.split('|'); g.fillStyle = '#c9ccca'; rrect(g, 1, 1, W - 2, H - 2, 26); g.fill(); g.fillStyle = '#f7f7f2'; rrect(g, 8, 8, W - 16, H - 16, 20); g.fill(); g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const line = (t, y, px, dir, font) => { g.direction = dir; g.font = `${font} ${px}px ${dir === 'rtl' ? 'Heebo, Arial' : '"Arial Narrow", Arial'}, sans-serif`; const w = g.measureText(t).width, f = Math.min(1, (W - 44) / w); g.save(); g.translate(W / 2, y); g.scale(f, 1); g.fillText(t, 0, 0); g.restore(); };
  if (ar) { line(he, H * .27, H * .31, 'rtl', '700'); line(ar, H * .54, H * .2, 'rtl', '600'); line(en, H * .79, H * .2, 'ltr', '700'); } else { line(he, H * .36, H * .36, 'rtl', '700'); if (en) line(en, H * .74, H * .24, 'ltr', '700'); }
}
function drawSign(g, k, W) { // Israeli traffic signs, simplified
  const c = W / 2, disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); }, poly = (P, f) => { g.fillStyle = f; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * W) : g.moveTo(x * W, y * W))); g.closePath(); g.fill(); };
  if (k === 'cross') { g.fillStyle = '#1c5fae'; rrect(g, 4, 4, W - 8, W - 8, 10); g.fill(); poly([[.5, .12], [.9, .86], [.1, .86]], '#fff'); g.strokeStyle = '#111'; g.lineWidth = W * .06; g.lineCap = 'round'; const L = (P) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * W) : g.moveTo(x * W, y * W))); g.stroke(); }; for (let i = 0; i < 4; i++) poly([[.24 + i * .145, .84], [.30 + i * .145, .84], [.315 + i * .135, .765], [.265 + i * .135, .765]], '#111'); g.fillStyle = '#111'; g.beginPath(); g.arc(.525 * W, .315 * W, W * .042, 0, 7); g.fill(); poly([[.47, .385], [.55, .385], [.555, .56], [.465, .56]], '#111'); g.lineWidth = W * .05; L([[.49, .555], [.455, .65], [.385, .745]]); L([[.53, .555], [.565, .645], [.6, .745]]); g.lineWidth = W * .032; L([[.475, .4], [.41, .47], [.425, .545]]); L([[.545, .4], [.605, .475], [.655, .465]]); } // a person in mid-stride on the stripes
  else if (k === 'stop') { const o = (r, f) => poly(Array.from({ length: 8 }, (_, i) => [.5 + r * Math.cos(i * .7854 + .3927), .5 + r * Math.sin(i * .7854 + .3927)]), f); o(.5, '#fff'); o(.46, '#c4161c'); g.fillStyle = '#fff'; rrect(g, W * .37, W * .44, W * .27, W * .32, W * .08); g.fill(); for (let i = 0; i < 4; i++) { rrect(g, W * (.37 + i * .07), W * (.24 + [.05, .01, 0, .04][i]), W * .058, W * .3, W * .028); g.fill(); } g.save(); g.translate(W * .64, W * .6); g.rotate(.6); rrect(g, -W * .03, -W * .17, W * .065, W * .2, W * .03); g.fill(); g.restore(); } // the open hand of the Israeli stop sign
  else if (k === 'yield') { poly([[.02, .1], [.98, .1], [.5, .94]], '#c4161c'); poly([[.17, .19], [.83, .19], [.5, .77]], '#fff'); }
  else if (k === 'noentry') { disc(W * .49, '#fff'); disc(W * .46, '#c4161c'); g.fillStyle = '#fff'; g.fillRect(W * .18, W * .42, W * .64, W * .16); }
  else if (k === 'nopark') { disc(W * .49, '#c4161c'); disc(W * .38, '#1c5fae'); g.save(); g.translate(c, c); g.rotate(.785); g.fillStyle = '#c4161c'; g.fillRect(-W * .42, -W * .05, W * .84, W * .1); g.restore(); }
  else if (k === 'plate') { g.fillStyle = '#c9ccca'; rrect(g, 2, W * .16, W - 4, W * .68, 8); g.fill(); g.fillStyle = '#fbfbf7'; rrect(g, 6, W * .19, W - 12, W * .62, 6); g.fill(); g.fillStyle = '#1a1a1a'; [[.62, .27], [.5, .4], [.66, .53], [.42, .66]].forEach(([w, y]) => g.fillRect(W * (.5 - w / 2), W * y, W * w, W * .055)); }
  else if (k === 'taxi') { g.fillStyle = '#1c5fae'; rrect(g, 4, 4, W - 8, W - 8, 10); g.fill(); g.fillStyle = '#fff'; g.fillRect(W * .14, W * .16, W * .72, W * .68); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.font = `700 ${W * .26}px Heebo, Arial`; g.fillText('מוניות', c, W * .38, W * .66); g.direction = 'ltr'; g.font = `700 ${W * .22}px Arial`; g.fillText('TAXI', c, W * .66); }
  else if (k === 'dog') { g.fillStyle = '#2f6b3c'; rrect(g, 4, 4, W - 8, W - 8, 10); g.fill(); g.fillStyle = '#fff'; g.fillRect(W * .25, W * .42, W * .42, W * .17); g.fillRect(W * .27, W * .5, W * .06, W * .27); g.fillRect(W * .58, W * .5, W * .06, W * .27); g.fillRect(W * .62, W * .28, W * .15, W * .16); g.fillRect(W * .74, W * .34, W * .09, W * .08); g.fillRect(W * .19, W * .3, W * .05, W * .17); }
}

export async function createFurniture(ctx, yieldBatch) { // world, Lit, lowq, data, info, lamps, agrid, ACELL, fgrid, BCELL, roads, street(r), streets, streetsEn, signals, stops, crossings, areas, onGreen, inFootprint, roadGap, groundKind, railGap, treeNear, inShelter
  ctx.wallNear = (x, y, r) => wallAt(ctx, x, y, r);
  const wheelSpace = (x,y,r) => ctx.openPaving(x,y,r) && ctx.roadGap(x,y) > r &&
    !ctx.groundKind(x,y) && !ctx.inFootprint(x,y) && !ctx.solid?.(x,y) && !ctx.allenby?.fixed(x,y,r);
  const T0 = performance.now(), low = ctx.lowq, C = 48, cells = new Map(), key = (i, j) => i * 100003 + j, bucket = (L, x, y, v) => { const k = key(Math.floor(x / C), Math.floor(y / C)); let a = L.get(k); if (!a) L.set(k, (a = [])); a.push(v); };
  const gLamp = new Map(), gItem = new Map(), gPlay = new Map(), gJunc = new Map(), gCross = new Map(), gStop = new Map(), gWire = new Map(), gBox = new Map(), gSeat = new Map(), F = ctx.data, st = { kept: {}, moved: {}, dropped: {}, typical: {} }, add1 = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
  ctx.lamps.list.forEach((l) => bucket(gLamp, l[0], l[1], l));
  for (let i = 0; i < F.items.n; i++) bucket(gItem, F.items.xy[i * 2] / 5, F.items.xy[i * 2 + 1] / 5, i);
  { const q = ctx.info.seats || []; for (let i = 0; i < q.length; i += 3) bucket(gSeat, q[i] / 10, q[i + 1] / 10, [q[i] / 10, q[i + 1] / 10, q[i + 2] * Math.PI / 180]); }
  for (let i = 0; i < F.play.n; i++) bucket(gPlay, F.play.xy[i * 2] / 5, F.play.xy[i * 2 + 1] / 5, i);
  for (let i = 0; i < F.wires.length; i += 2) { const a = ctx.lamps.list[ctx.lamps.at[F.wires[i]]], b = ctx.lamps.list[ctx.lamps.at[F.wires[i + 1]]]; if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 52) bucket(gWire, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, [a, b]); }
  ctx.crossings.forEach((p) => p.w >= 5 && bucket(gCross, p.x, p.y, p)); ctx.stops.forEach((s) => bucket(gStop, s.x, s.y, s));
  await yieldBatch();
  // ---- junctions of named streets, from the drawn road lines
  const J = []; { const V = new Map(); for (const r of ctx.roads) { if (r.i % 3000 === 0) await yieldBatch(); if (!r.name || !ctx.street(r) || (r.flags & 4) || !r.pts) continue; for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i], k = (Math.round(p[0] * 4) + 40000) * 100000 + Math.round(p[1] * 4) + 40000; let a = V.get(k); if (!a) V.set(k, (a = [])); a.push(r, i); } }
    let junctions = 0;
    const seen = new Map(); for (const a of V.values()) { if (++junctions % 5000 === 0) await yieldBatch(); if (a.length < 4) continue; const names = new Set(); for (let i = 0; i < a.length; i += 2) names.add(a[i].name); const arms = []; let p = null;
      for (let i = 0; i < a.length; i += 2) { const r = a[i], n = a[i + 1]; p = r.pts[n]; for (const s of [-1, 1]) { let q = r.pts[n + s]; if (!q) continue; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 6 && r.pts[n + 2 * s]) q = r.pts[n + 2 * s]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < .5) continue; arms.push({ a: Math.atan2(q[1] - p[1], q[0] - p[0]), name: r.name, hw: r.w / 2, exit: !!(r.flags & 1) && s < 0, one: !!(r.flags & 1), L }); } }
      if (arms.length < 3) continue; arms.sort((u, v) => u.a - v.a); const L = [...names], names2 = new Set(); for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const id = Math.min(L[a], L[b]) + '_' + Math.max(L[a], L[b]), S = seen.get(id) || []; if (S.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 90)) continue; S.push(p); seen.set(id, S); names2.add(id); } // a crossing of two streets is many points on the map (each carriageway its own): one of them carries the sign
      const j = { x: p[0], y: p[1], arms, named: names2.size ? names2 : null, main: Math.max(...arms.map((q) => q.hw)) }; J.push(j); bucket(gJunc, j.x, j.y, j); } }
  await yieldBatch();
  // ---- utility boxes: one for about every 110 m of street, at the back of the pavement
  for (const r of ctx.roads) { if (!ctx.street(r) || (r.flags & 4) || !r.pts || r.w > 11) continue; let s = 40 + h1(r.i) * 60; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (s < L) { const sd = h1(r.i, s) < .5 ? 1 : -1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, x = a[0] + ux * s - uy * sd * (r.w / 2 + 2.75), y = a[1] + uy * s + ux * sd * (r.w / 2 + 2.75); bucket(gBox, x, y, [x, y, uy * sd, -ux * sd, h1(x, y)]); s += 80 + 70 * h1(x, y); } s -= L; } }

  const SB = ctx.info.stopBins || { yes: [], no: [] }, binYes = new Set(SB.yes), binNo = new Set(SB.no);
  // ---- what already stands where: nothing is put on top of another thing
  const occ = new Map(), OC = 4, taken0 = (x, y, r, span=1) => { const i = Math.floor(x / OC), j = Math.floor(y / OC); for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) for (const o of occ.get(key(i + a, j + b)) || []) if (Math.hypot(o[0] - x, o[1] - y) < r + o[2]) return true; return false; }, take = (x, y, r) => { const k = key(Math.floor(x / OC), Math.floor(y / OC)); let a = occ.get(k); if (!a) occ.set(k, (a = [])); a.push([x, y, Math.min(r, 3.6)]); };
  // The five timber playgrounds on Sarona's aerial are built separately.
  // Reserve their actual footprints before nearby municipal placements.
  const timber=SARONA.play.filter(([x,y])=>!ctx.inFootprint(x,y) && ctx.roadGap(x,y)>.8);
  const rubberZones=new Map();
  for(const [x,y,a] of timber){
    const tone=h1(x,y)<.5?0x46746e:0x49667e;
    for(const [u,v,r] of timberZones(x,y,a)){
      take(u,v,r);
      bucket(rubberZones,u,v,[u,v,r,tone]);
    }
  }
  for(const s of SARONA.sails)if(s.masts.some(([x,y])=>timber.some(
    ([u,v])=>Math.hypot(u-x,v-y)<12))){
    for(const [x,y] of s.masts)if(!ctx.inFootprint(x,y))take(x,y,.22);
  }
  const namePoles = [], D8 = Array.from({ length: 8 }, (_, k) => [Math.cos(k * .7854), Math.sin(k * .7854)]);
  function free(x, y, r, gap = .3, o = {}) { if (ctx.roadGap(x, y) < gap + r || ctx.inFootprint(x, y) || ctx.allenby?.fixed(x,y,r) || (ctx.solid && ctx.solid(x, y)) || ctx.railGap(x, y) < 1.9 + r || ctx.shelterAt(x, y, r + .15) || taken0(x, y, r, o.play ? 2 : 1) || ctx.treeNear(x, y, Math.min(7.9, r + .3)) < r + .25) return false; if (!o.pitch && ctx.groundKind(x, y)) return false; if (r > .25) for (const [a, b] of D8) if (ctx.inFootprint(x + a * (r + .1), y + b * (r + .1)) || (!o.pitch && ctx.groundKind(x + a * r, y + b * r))) return false; return !ctx.sigNear(x, y, r + .35); }
  function settle(kind, x, y, r, max = 5, gap = .3, o) { if (free(x, y, r, gap, o)) { take(x, y, r); add1(st.kept, kind); return [x, y]; }
    const R = roadAt(ctx, x, y); if (R && R.gap < gap + r) { const d = gap + r + .03 - R.gap, ax = x - R.dx * d, ay = y - R.dy * d; if (d < max && free(ax, ay, r, gap, o)) { take(ax, ay, r); add1(st.moved, kind); return [ax, ay]; } }
    for (let q = .5; q <= max; q += .5) for (let k = 0; k < 12; k++) { const a = k * .5236 + q, ax = x + Math.cos(a) * q, ay = y + Math.sin(a) * q; if (free(ax, ay, r, gap, o)) { take(ax, ay, r); add1(st.moved, kind); return [ax, ay]; } } add1(st.dropped, kind); return null; }
  const o3 = new THREE.Object3D(), WHITE = new THREE.Color(1, 1, 1);
  const face = (dx, dy) => Math.atan2(dx, -dy);
  // Collision queries (including the city-wide parking pass) can create
  // cells far from the camera. Keep scalar placements there. The renderer
  // can assemble a matrix in scratch space once the item is within reach.
  function matrix(row) {
    const [, x, y, yaw, h, sx, sy, sz, , ox = x, oy = y] = row;
    o3.position.set(ox, h, -oy);
    o3.rotation.set(0, yaw, 0);
    o3.scale.set(sx, sy, sz);
    o3.updateMatrix();
    return o3.matrix;
  }
  function build(i, j) {
    const k0 = key(i, j);
    let cell = cells.get(k0);
    if (cell) return cell;
    cell = {
      placements: [], names: [], signs: [], cats: [], x: (i + .5) * C, y: (j + .5) * C,
      get it() {
        return this.placements.map(r => [r[0], r[1], r[2], new Float32Array(matrix(r).elements),
          r[8] == null ? null : new THREE.Color(r[8])]);
      },
    };
    cells.set(k0, cell);
    // The pavement is the zero plane. The sink pass lowers roads and
    // their paint separately. Only raised plinths add to this datum.
    const put = (kit, x, y, yaw = 0, h = 0, sx = 1, sy = 1, sz = 1, c = null) => {
      if ((kit==='kick'||kit==='moped'||kit==='bike'||kit==='rack') &&
          (ctx.centralReserve?.(x,y)||!fitsWheels(kit,x,y,yaw,roadAt(ctx,x,y),wheelSpace))) return;
      cell.placements.push([kit, x, y, yaw, h, sx, sy, sz, c]);
    };
    const plate = (sign, x, y, yaw, h, s = .6) => {
      cell.signs.push([sign, x, y, yaw, h, s, s, 1, null, x + Math.sin(yaw)*.045, y - Math.cos(yaw)*.045]);
    };
    const signPost = (sign, x, y, yaw, second) => { put('signP', x, y, yaw); plate(sign, x, y, yaw, 2.5); if (second) plate(second, x, y, yaw, 1.98, .5); };
    // ---- lamps
    for (const l of gLamp.get(k0) || []) { if (l.gone) continue; const [x, y, rot, kind, n, h, mode] = l; take(x, y, .16); if (kind !== WALL) { put(POST[kind], x, y, rot, 0, 1, h, 1); if (kind === SQUARE || kind === OCT || kind === CONE) put('lBase', x, y, rot);
        else if ((kind===DECOR||kind===WOOD) && ctx.onGreen(x,y))put('lBase',x,y,rot,0,1.42,.47,1.42);
        if (kind === IRON || kind === IWOOD || kind === CONC) { const w = wireDir.get(l); put('aIec', x, y, w == null ? rot + Math.PI / 2 : w, h); } }
      for (const [o, hy, kit, s] of headsOf(l)) put(kit, x, y, o[1], lampBase(kit,h,hy), kit === 'aGround' ? 1 : s, 1, 1); }
    for (const [a, b] of gWire.get(k0) || []) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      cell.placements.push(['wire', (a[0]+b[0])/2, (a[1]+b[1])/2, Math.atan2(dy,dx),
        Math.min(a[5],b[5])-.22, L, Math.max(.25,L*L*.00042), 1, null, a[0], a[1]]);
    }
    // ---- records
    for (const q of gItem.get(k0) || []) record(K[F.items.k[q]], F.items.xy[q * 2] / 5, F.items.xy[q * 2 + 1] / 5, F.items.v[q], q);
    for(const [u,v,r,tone] of rubberZones.get(k0)||[])put('pad',u,v,0,.002,r,1,r,tone);
    for (const q of gBare.get(k0) || []) play(q[0], q[1], q[2], q[3], q[4]);
    for (const q of gPlay.get(k0) || []) play(F.play.xy[q * 2] / 5, F.play.xy[q * 2 + 1] / 5, F.play.m[q], q);
    if (ctx.lamps.covered(cell.x, cell.y)) for (const q of gSeat.get(k0) || []) if (!RUBBER.some((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) < r[2] + .8) && !theirs(ctx, 'bench', q[0], q[1]) && free(q[0], q[1], .92, .6)) { take(q[0], q[1], .92); parkBench('bench', q[0], q[1], q[2], nearPath(q[0],q[1])); add1(st.typical, 'benchRow'); } // rows along the boulevards and round the squares
    if(low && ctx.lamps.covered(cell.x,cell.y))
      for(const l of gLamp.get(k0)||[])lampSeat(l,h1(l[0],l[1]));
    if (!low && ctx.lamps.covered(cell.x, cell.y)) { rules(); add1(st.typical, 'side street', furnishCell({ ctx, x0: i * C, y0: j * C, size: C, cats: cell.cats, taken: taken0, take, wall: (x, y, r) => wallAt(ctx, x, y, r), free: (x, y, r, wall) => !taken0(x, y, r) && ctx.roadGap(x, y) > .3 + r && !ctx.groundKind(x, y) && !ctx.shelterAt(x, y, .3) && ctx.railGap(x, y) > 2 && ctx.treeNear(x, y, 1.2) > .55 && !ctx.sigNear(x, y, .7) && !ctx.allenby?.fixed(x,y,r) && !(ctx.solid && ctx.solid(x, y)) && (wall || !ctx.inFootprint(x, y)), put: (kit, x, y, yaw, tint) => put(kit, x, y, yaw, 0, 1, 1, 1, tint ?? null) })); } return cell; // the typical things are Tel Aviv's own: none beyond its lamps

    function row(kind, kits, x, y, n, step, r, gap, spin, tint) { // things side by side along the kerb, each on free pavement
      const R = roadAt(ctx, x, y), ux = R ? R.ux : 1, uy = R ? R.uy : 0; let made = 0; const base = R && R.gap < gap + r ? gap + r + .03 - R.gap : 0, bx0 = R ? x - R.dx * base : x, by0 = R ? y - R.dy * base : y;
      for (let q = 0; q < n * 2 && made < n; q++) { const s = (q % 2 ? 1 : -1) * Math.ceil(q / 2) * step, ax = bx0 + ux * s, ay = by0 + uy * s; if (!free(ax, ay, r, gap)) continue; take(ax, ay, r); const yaw = Math.atan2(uy, ux) + spin + (h1(ax, ay) - .5) * .12; kits.forEach((kit) => put(kit, ax, ay, yaw, 0, 1, 1, 1, tint ? tint(h1(ax * 3, ay)) : null)); made++; }
      add1(made ? st.kept : st.dropped, kind); return made; }
    function off(x, y) { for (const [a, b, r] of RUBBER) { const d = Math.hypot(x - a, y - b); if (d < r) { const k = (r + 1.1) / (d || 1); return [a + (x - a) * k, b + (y - b) * k]; } } return [x, y]; }
    function parkBench(kit,x,y,yaw,path) {
      const depth=seatPadScale(yaw,path);
      if(depth && ctx.roadGap(x,y)>1.85 && ctx.onGreen(x,y) &&
          ctx.treeNear(x,y,2)>1.35 && !ctx.onRide?.(x,y,1.35) &&
          !ctx.allenby?.fixed(x,y,Math.hypot(1.188,.85*depth)))
        put('benchPad',x,y,yaw,0,.90,1,depth);
      // Feet bolt through the slab to grade. If the slab is out of
      // range or its batch fills, the bench still stands on the ground.
      put(kit,x,y,yaw);
    }
    function seat(k,kit,x,y) {
      [x,y]=off(x,y);
      if(!ctx.onGreen(x,y)||ctx.roadGap(x,y)<3)return one(k,kit,x,y,.8,4,.3,false);
      const p=settle(k,x,y,.95,4,.3);
      if(!p)return null;
      const path=nearPath(...p);
      const yaw=path ? face(path.dx,path.dy) : h1(...p)*6.28;
      parkBench(kit,p[0],p[1],yaw,path);
      return p;
    }
    function lampSeat(l,h) {
      if(l.gone || !(h>.2&&h<.55) || !(l[3]===DECOR||l[3]===WOOD||l[3]===SQUARE) ||
          ctx.roadGap(l[0],l[1])<=2.2 || !ctx.onGreen(l[0],l[1]))return;
      const a=h1(l[1],l[0])*6.28,x=l[0]+Math.cos(a)*1.7,y=l[1]+Math.sin(a)*1.7;
      if(RUBBER.some(r=>Math.hypot(x-r[0],y-r[1])<r[2]+1) ||
          !free(x,y,.95,.8) || theirs(ctx,'bench',x,y))return;
      const path=nearPath(x,y);
      if(path && path.gap<.56)return;
      const yaw=path ? face(path.dx,path.dy) : a;
      take(x,y,.95);
      parkBench('bench',x,y,yaw,path);
      add1(st.typical,'bench');
      if(!low && h<.3) {
        const bx=l[0]-Math.cos(a)*.6,by=l[1]-Math.sin(a)*.6;
        if(free(bx,by,.27,.5) && !theirs(ctx,'bin',bx,by)){
          take(bx,by,.27);put('binWood',bx,by,0);add1(st.typical,'bin');
        }
      }
    }
    function one(kind, kit, x, y, r, max, gap, back) { const p = settle(kind, x, y, r, max, gap); if (!p) return null; const R = roadAt(ctx, p[0], p[1]), near = R && R.gap < 9, yaw = near ? face(back ? -R.dx : R.dx, back ? -R.dy : R.dy) : h1(p[0], p[1]) * 6.28; if (kit) put(kit, p[0], p[1], yaw); return [p[0], p[1], yaw, R]; }
    function record(k, x, y, v, id) {
      switch (k) {
        case 'hydrant': case 'hydrantT': one(k, k, x, y, .2, 6, .3); break; case 'hydrantUnder': if (!ctx.inFootprint(x, y) && ctx.roadGap(x, y) > .3 && !ctx.groundKind(x, y)) put('hydrantLid', x, y, h1(x) * 3); break;
        case 'board': one(k, 'board', x, y, .9, 6, .35); break;
        case 'glass': case 'pack': case 'textile': case 'solar': case 'elec': case 'carton': case 'battery': one(k, k, x, y, { glass: .85, pack: .9, textile: .75, solar: .48, elec: .7, carton: 1.05, battery: .2 }[k], 7, .3); break;
        case 'blue': case 'orange': one(k, k === 'blue' ? 'bigBlue' : 'bigOrange', x, y, .85, 7, .3); break;
        case 'sunken': one(k, 'sunken', x, y, 1.15, 7, .25); break;
        case 'fountain': one(k, v ? 'fountain' : 'fountainOld', x, y, .32, 6, .4, true); break;
        case 'moto': break; // life.js parks the scooters of the municipal bays
        case 'scooter': { const L = ((v >> 1) & 15) / 2 || 2.5, W = (v >> 5) / 2 || 1.5; if (v & 1) { if (ctx.roadGap(x, y) > .3 && !free(x, y, .4, .2)) { add1(st.dropped, k); break; } const R = roadAt(ctx, x, y); if (!R || ctx.inFootprint(x, y) || (R.gap < 0 && -R.gap > 2.6)) { add1(st.dropped, k); break; } add1(st.kept, k); put('frameS', x, y, Math.atan2(R.uy, R.ux), .004, L, 1, W); break; } // a bay painted in the carriageway: only the paint, nothing that stands
          const p = settle(k, x, y, Math.min(1.3, L / 2), 4, .25); if (!p) break; const R = roadAt(ctx, p[0], p[1]), a = R ? Math.atan2(R.uy, R.ux) : 0; put('frameS', p[0], p[1], a, .004, L, 1, W); const n = Math.floor(h1(id) * 4.4); for (let q = 0; q < n; q++) { const s = (q - (n - 1) / 2) * .5; put('kick', p[0] + Math.cos(a) * s, p[1] + Math.sin(a) * s, a + 1.2 + h1(id, q) * .3, 0, 1, 1, 1, [0xffffff, 0xbfe86a, 0xffb066][Math.floor(h1(id, 7) * 3)]); } break; }
        case 'bikeshare': if (h1(id) < .8) row(k, ['bike'], x, y, 1 + Math.floor(h1(id, 2) * 4), .62, .3, .75, 1.25, () => 0x55b948); else add1(st.kept, k); break;
        case 'rack': { const n = Math.max(1, Math.round(v / 2)), R = roadAt(ctx, x, y); row(k, h1(id) < .75 ? ['rack', 'bike'] : ['rack'], x, y, Math.min(10, n), .9, .32, .55, R && R.gap < 4 ? 1.35 : 1.57, (h) => [0x23272b, 0x8d2a25, 0x2d5a86, 0xd8d9d6, 0x3c6b4a, 0x6b6f73][Math.floor(h * 6)]); break; }
        case 'taxi': { const p = settle(k, x, y, .1, 7, .35); if (p) { const R = roadAt(ctx, p[0], p[1]); signPost('taxi', p[0], p[1], R ? face(R.ux, R.uy) : 0); } break; }
        case 'loading': { const p = settle(k, x, y, .1, 5, .35); if (p) { const R = roadAt(ctx, p[0], p[1]); let yaw = 0; if (R) { const s = -R.dx * R.uy + R.dy * R.ux > 0 ? 1 : -1; yaw = face(-R.ux * s, -R.uy * s); } signPost('nopark', p[0], p[1], yaw, 'plate'); } break; }
        case 'stop': case 'yield': { const R = roadAt(ctx, x, y); if (!R) break; const j = nearJunction(x, y); let ux = R.ux, uy = R.uy; if (j && (j.x - x) * ux + (j.y - y) * uy < 0) { ux = -ux; uy = -uy; } const d = R.hw + .55, cx = x + R.dx * (R.gap + R.hw), cy = y + R.dy * (R.gap + R.hw), p = settle(k, cx + uy * d, cy - ux * d, .1, 4, .35); if (p) signPost(k, p[0], p[1], face(-ux, -uy)); break; } // on the right of the driver, facing him
        case 'junction': { let b = null, bd = 60; for (const q of ctx.signals) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = q; } } if (b) { const R = roadAt(ctx, b.x, b.y); one(k, 'controller', b.x + (R ? R.ux * 2.2 - R.dx * 1.4 : 2), b.y + (R ? R.uy * 2.2 - R.dy * 1.4 : 0), .5, 7, .5); } else one(k, 'controller', x, y, .5, 12, .5); break; }
        case 'camera': if (!v) one(k, 'cam', x, y, .15, 6, .35); break;
        case 'repair': one(k, 'repair', x, y, .5, 5, .4); break; case 'tennis': for (let q = 0; q < Math.min(4, v); q++) one(k, 'tennisT', x + q * 3.4, y, 1.5, 7, .6); break; case 'compost': one(k, 'composter', x, y, .8, 7, .5); break; case 'cats': one(k, 'catHouse', x, y, .5, 6, .4); break;
        case 'volley': { if (level(x, y) < 0) break; /* coast.js draws the courts on the sand */ const p = settle(k, x, y, .5, 6, 1, { pitch: true }); if (p) put('volley', p[0], p[1], .28); break; }
        case 'gym': { const n = 4 + Math.floor(h1(id) * 2), kits = ['gBike', 'gWalk', 'gPull', 'gBars', 'gWalk', 'gBike']; let made = 0; for (let q = 0; q < n * 3 && made < n; q++) { const a = q * 2.4 + h1(id) * 6, d = 1.2 + 1.15 * Math.sqrt(q) * 1.5, kit = kits[made], r = kit === 'gBars' ? 2.1 : .85, ax = x + Math.cos(a) * d, ay = y + Math.sin(a) * d; if (!free(ax, ay, r, .8, { pitch: ctx.groundKind(x, y) === 'pitch' })) continue; take(ax, ay, r); put('pad', ax, ay, 0, .002, r + .5, 1, r + .5, 0x8a4a38); put(kit, ax, ay, 0, .014); made++; } add1(made ? st.kept : st.dropped, k); break; }
        case 'bench': if (theirs(ctx, 'bench', x, y)) { add1(st.dropped, 'theirs'); break; } seat(k, v === 1 ? 'benchFlat' : v === 2 ? 'benchYellow' : 'bench', x, y); break;
        case 'bin': if (theirs(ctx, 'bin', x, y)) { add1(st.dropped, 'theirs'); break; } one(k, h1(id) < .7 ? 'bin' : 'binWood', x, y, .28, 4, .3); break; case 'post': one(k, 'postbox', x, y, .32, 5, .35); break; case 'ticket': one(k, 'ticket', x, y, .24, 5, .35, true); break; case 'picnic': one(k, 'picnic', x, y, 1.05, 5, .5); break; case 'flag': one(k, 'flag', x, y, .2, 5, .5); break; case 'dogbin': one(k, 'dogbin', x, y, .2, 5, .4); break; case 'bookcase': one(k, 'bookcase', x, y, .55, 5, .4); break;
        case 'dogpark': { const p = settle(k, x, y, .2, 9, .5); if (p) { put('dogbin', p[0], p[1], h1(id) * 6); plate('dog', p[0], p[1], h1(id) * 6, 1.62, .32); } break; }
        case 'garden': { let made = 0; for (let q = 0; q < 14 && made < 5; q++) { const ax = x + (q % 4 - 1.5) * 2.9, ay = y + (Math.floor(q / 4) - 1.5) * 1.9; if (free(ax, ay, .95, .8)) { take(ax, ay, .95); put('bed', ax, ay, 0); made++; } } add1(made ? st.kept : st.dropped, k); break; }
        case 'bollard': { if (theirs(ctx, 'bollard', x, y)) break; const p = settle(k, x, y, .08, 3, .2); if (p) put(style(p[0], p[1]), p[0], p[1], 0); break; }
        case 'toilet': one(k, 'toilet', x, y, 1.5, 9, .35); break; case 'column': one(k, h1(id) < .5 ? 'column' : 'columnB', x, y, .75, 6, .3); break; case 'cage': one(k, 'cage', x, y, .95, 6, .3); break; case 'kiosk': if (!ctx.inFootprint(x, y)) one(k, 'kiosk', x, y, 1.9, 7, .6); break;
        case 'pitchT': case 'pitchB': case 'pitchF': pitch(k, x, y); break;
        default: }
    }
    function nearJunction(x, y) { let b = null, bd = 40; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of gJunc.get(key(i + a, j + c)) || []) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = q; } } return b; }
    function style(x, y) { return Math.hypot(x + 1330, y + 1680) < 150 ? 'bollardW' : x > -3050 && x < -1150 && y > -3300 && y < 250 ? 'bollard' : 'bollardG'; }
    function pitch(k, x, y) { // nets and goals on the real pitch outline nearest to the record
      let b = null, bd = 45; for (const p of pitches) { const d = p.has(x, y) ? 0 : Math.hypot(p.cx - x, p.cy - y) - 12; if (d < bd && !p.used) { bd = d; b = p; } } if (!b || b.L > 125) { add1(st.dropped, k); return; } b.used = true; add1(st.kept, k); const { cx, cy, ux, uy, L, W } = b, yaw = Math.atan2(uy, ux);
      if (k === 'pitchT') { const n = Math.max(1, Math.round(W / 17)); if (L < 60) for (let q = 0; q < n; q++) { const s = (q - (n - 1) / 2) * W / n; put('tnet', cx - uy * s, cy + ux * s, yaw + Math.PI / 2, 0, Math.min(1, W / n / 13)); } return; }
      const big = L > 45; for (const s of [1, -1]) { const d = L / 2 - (big ? 1.5 : 1.2), gx = cx + ux * d * s, gy = cy + uy * d * s, f = face(-ux * s, -uy * s); if (k === 'pitchB') { if (big) continue; put('hoop', gx - ux * s * .2, gy - uy * s * .2, f); if (L > 22) put('goal', gx + ux * s * .35, gy + uy * s * .35, f, 0, .95); } else put('goal', gx, gy, f, 0, big ? 2.3 : 1, big ? 1.2 : 1, big ? 1.4 : 1); } }
    function play(x, y, m, id, court=null) { // the real list of equipment, laid out inside the mapped playground, each piece on its own rubber
      if (!m) return; let pg = null, bd = 28; if(!court) for (const p of grounds) { const d = p.has(x, y) ? 0 : Math.hypot(p.cx - x, p.cy - y) - Math.min(p.L, p.W) / 2; if (d < bd) { bd = d; pg = p; } } if (pg && !pg.has(x, y)) { x = pg.cx; y = pg.cy; } const tone = [0x3a5f7c, 0x5a7350, 0x8a5244, 0x44707a, 0x8f7b55][Math.floor(h1(id) * 5)], list = PLAY.map((p, b) => [p, b]).filter(([, b]) => m >> b & 1).sort((a, b) => b[0][1] - a[0][1]); let ok = 0;
      for (const [[kit,r]] of list) {
        let done=false;
        for(let q=0;q<70&&!done;q++) {
          const a=q*2.4+h1(id)*6.28,d=1.05*Math.sqrt(q)*1.55;
          const ax=x+Math.cos(a)*d, ay=y+Math.sin(a)*d;
          const fp=playFootprint(kit,ax,r);
          if(court && Math.hypot(fp.x-court[0],ay-court[1])+fp.radius+.2>court[2])continue;
          if(pg && q<55 && !pg.has(fp.x,ay))continue;
          if(!free(fp.x,ay,fp.radius,1.2,{play:true}))continue;
          const path=nearPath(fp.x,ay);
          if((path && path.gap<fp.radius+.12) || ctx.onRide?.(fp.x,ay,fp.radius))continue;
          take(fp.x,ay,fp.radius);
          const rim=RUBBER.find(([u,v,R])=>Math.hypot(fp.x-u,ay-v)+fp.radius<=R);
          const base=.002+ok*.00055;
          // Charles Clore already has a surveyed continuous rubber surface.
          if(!rim)put('pad',fp.x,ay,0,base,fp.pad,1,fp.pad,tone);
          put(kit,ax,ay,fp.tower?0:h1(id,r)*3,rim ? .02 : base+.012);
          done=true;
        }
        done?ok++:add1(st.dropped,'playPiece');
      }
      add1(st.kept, 'playPiece', ok); add1(ok ? st.kept : st.dropped, 'playground'); }
    function rules() { // ---- typical things, by rule
      for (const s of gStop.get(k0) || []) { if (binNo.has(s.code)) continue; const c = Math.cos(s.rot), sn = Math.sin(s.rot); for (const lx of [-2.75, 3.3]) { const x = s.x + lx * c + .1 * sn, y = s.y + lx * sn - .1 * c; if (free(x, y, .28, .35)) { take(x, y, .28); put('bin', x, y, 0); add1(binYes.has(s.code) ? st.kept : st.typical, binYes.has(s.code) ? 'binAtStop' : 'bin'); break; } } } // a bin at a shelter: where OpenStreetMap records one, and where nothing is known; none where it says there is none
      for (const l of gLamp.get(k0) || []) { if (l[3] === WALL || l[3] === HIGH) continue; const h = h1(l[0], l[1]); const R = roadAt(ctx, l[0], l[1]);
        if (h < .2 && R && R.gap < 3) { const x = l[0] + R.ux * .55, y = l[1] + R.uy * .55; if (free(x, y, .27, .3) && !theirs(ctx, 'bin', x, y)) { take(x, y, .27); put(h < .05 ? 'binWood' : 'bin', x, y, 0); add1(st.typical, 'bin'); } } // and beside one street lamp in five
        else lampSeat(l,h);
      }
      for (const q of gBox.get(k0) || []) { const [x, y, dx, dy, h] = q; if (free(x, y, h < .4 ? .56 : .36, 1.6)) { take(x, y, .5); put(h < .4 ? 'cabinet' : 'cabinetS', x, y, face(dx, dy)); add1(st.typical, 'cabinet'); } }
      for (const p of gCross.get(k0) || []) crossing(p); for (const q of gJunc.get(k0) || []) junction(q); }
    function crossing(p) { const ux = Math.cos(p.a), uy = Math.sin(p.a), nx = -uy, ny = ux, sig = ctx.signals.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 24), kit = style(p.x, p.y), dense = h1(p.x, p.y) < .72;
      for (const s of [1, -1]) { let d = p.w / 2 + .42, k = 0; while (ctx.roadGap(p.x + nx * d * s, p.y + ny * d * s) < .4 && k++ < 14) d += .35; if (k > 13) continue; if (ctx.roadGap(p.x + nx * d * s, p.y + ny * d * s) > 1.6) continue;
        if (dense) for (const t of [-6.9, -5.4, -3.9, -2.4, 2.4, 3.9, 5.4, 6.9]) { const x = p.x + nx * d * s + ux * t, y = p.y + ny * d * s + uy * t, g = ctx.roadGap(x, y); if (g > .22 && g < 1.1 && free(x, y, .1, .15) && !theirs(ctx, 'bollard', x, y)) { take(x, y, .1); put(kit, x, y, 0); add1(st.typical, 'bollard'); } } // posts that keep cars off the pavement beside the crossing
        if (!sig) { const x = p.x + nx * (d + .12) * s - ux * 2.1 * -s, y = p.y + ny * (d + .12) * s - uy * 2.1 * -s; if (free(x, y, .08, .35)) { take(x, y, .1); signPost('cross', x, y, face(ux * s, uy * s)); add1(st.typical, 'crossingSign'); } } } } // the blue crossing sign on the right of each approach
    function junction(q) { const A = q.arms, n = A.length, P = Math.PI * 2; const corners = []; for (let a = 0; a < n; a++) { const u = A[a], v = A[(a + 1) % n], g = ((v.a - u.a) % P + P) % P || P; if (g < .55 || g > 2.7) continue; corners.push([u, v, u.a + g / 2, g]); }
      if (q.named) { const pid = (c) => Math.min(c[0].name, c[1].name) + '_' + Math.max(c[0].name, c[1].name), done = new Set(), pick = corners.filter((c) => c[0].name !== c[1].name && q.named.has(pid(c))).sort((a, b) => h1(q.x, a[2]) - h1(q.x, b[2])); for (const c of pick) { const [u, v, mid] = c; if (done.has(pid(c))) continue; // one pole for each pair of streets, on one corner
          let p = null; for (let d = 2.5; d < 24 && !p; d += .4) { const x = q.x + Math.cos(mid) * d, y = q.y + Math.sin(mid) * d; if (ctx.roadGap(x, y) >= .75) { if (free(x, y, .12, .5)) p = [x, y]; else if (d > 20) break; } } if (!p || namePoles.some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < 16)) continue; take(p[0], p[1], .14); done.add(pid(c)); namePoles.push(p); add1(st.typical, 'namePole'); put('nameP', p[0], p[1], 0);
          for (const [arm, hy] of [[u, 2.62], [v, 3.02]]) { const he0 = ctx.streets[arm.name - 1] || '', en0 = ctx.streetsEn[arm.name - 1] || '', ar0 = ctx.info.ar[he0] || ''; if (!he0) continue; const typed = HAS_TYPE.test(he0), he = typed ? he0 : `רח' ${he0}`, en = en0 && !/unknown|uknown/i.test(en0) ? (typed || /street|st\.|blvd|boulevard|avenue|square|road|sderot|kikar|derech|derekh/i.test(en0) ? en0 : `${en0} St.`).toUpperCase() : '', ar = ar0 ? (typed || /^(شارع|جادة|طريق|ميدان)/.test(ar0) ? ar0 : `ش. ${ar0}`) : '';
            cell.names.push([`${he}|${ar}|${en}`, p[0], p[1], arm.a, hy, 1, 1, 1, null,
              p[0]+Math.cos(arm.a)*.7, p[1]+Math.sin(arm.a)*.7]); } } }
      if (n >= 3) for (const u of A) { if (!u.exit || u.L < 12) continue; if (A.some((v) => v !== u && v.one && !v.exit && Math.cos(v.a - u.a) < -.8 && v.name === u.name) && n < 3) continue; let p = null; for (let d = 4; d < 20 && !p; d += .5) { const x = q.x + Math.cos(u.a) * d + Math.sin(u.a) * (u.hw + .55), y = q.y + Math.sin(u.a) * d - Math.cos(u.a) * (u.hw + .55); const g = ctx.roadGap(x, y); if (g > .4 && g < .75 && free(x, y, .08, .35)) p = [x, y]; } if (p) { take(p[0], p[1], .1); signPost('noentry', p[0], p[1], face(-Math.cos(u.a), -Math.sin(u.a))); add1(st.typical, 'noEntrySign'); } } } // a one-way street that ends here may not be entered
  }
  // ---- mapped outlines used by the pieces above
  const rect = (a) => { const r = a.r[0], n = r.length / 2; let A = 0, cx = 0, cy = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; A += c; cx += (r[i * 2] + r[j * 2]) * c; cy += (r[i * 2 + 1] + r[j * 2 + 1]) * c; } if (Math.abs(A) < 1) return null; cx /= 3 * A; cy /= 3 * A; let best = null; // the tightest box round it
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], L = Math.hypot(dx, dy); if (L < 2) continue; const ux = dx / L, uy = dy / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const s = r[k * 2] * ux + r[k * 2 + 1] * uy, t = -r[k * 2] * uy + r[k * 2 + 1] * ux; a0 = Math.min(a0, s); a1 = Math.max(a1, s); b0 = Math.min(b0, t); b1 = Math.max(b1, t); } const S = (a1 - a0) * (b1 - b0); if (!best || S < best.S) best = { S, ux, uy, L: a1 - a0, W: b1 - b0, cx: (a0 + a1) / 2 * ux - (b0 + b1) / 2 * uy, cy: (a0 + a1) / 2 * uy + (b0 + b1) / 2 * ux }; }
    if (!best) return null; if (best.W > best.L) { [best.L, best.W] = [best.W, best.L]; [best.ux, best.uy] = [-best.uy, best.ux]; } const x0 = best.cx - best.L, x1 = best.cx + best.L, y0 = best.cy - best.L, y1 = best.cy + best.L; best.has = (x, y) => { if (x < x0 || x > x1 || y < y0 || y > y1) return false; let c = false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > y) !== (by > y) && x < r[i * 2] + (r[j * 2] - r[i * 2]) * (y - ay) / (by - ay)) c = !c; } return c; }; return best; };
  const pitches = ctx.areas.filter((a) => a.k === 'pitch').map(rect).filter((p) => p && p.L > 12), grounds = ctx.areas.filter((a) => a.k === 'playground').map(rect).filter(Boolean);
  // playgrounds on the map that the municipal list says nothing about: a small typical set, and the rubber circles of Charles Clore
  const gBare = new Map(); { const listed = []; for (let i = 0; i < F.play.n; i++) listed.push([F.play.xy[i * 2] / 5, F.play.xy[i * 2 + 1] / 5]); for (const g of grounds) { if (cloreOutline(g) || timber.some(([x,y])=>g.has(x,y)) || listed.some((q) => Math.hypot(q[0] - g.cx, q[1] - g.cy) < Math.max(28, g.L * .7)) || g.L * g.W < 60) continue; const r = h1(g.cx, g.cy), big = g.L * g.W > 260; bucket(gBare, g.cx, g.cy, [g.cx, g.cy, (r < .5 ? 1 : 2) | 8 | (big ? 4 | 32 | (r < .4 ? 64 : 128) : r < .5 ? 32 : 1024), 9000 + Math.round(g.cx)]); } bucket(gBare, -3131.6, -2641.2, [-3131.6, -2641.2, 1 | 4 | 32 | 64 | 128, 9101, RUBBER[0]]); bucket(gBare, -3107.8, -2660.2, [-3107.8, -2660.2, 8 | 1024, 9102, RUBBER[1]]); }
  const nearPath=parkWalks(ctx.roads,ctx.path,C);
  const wireDir = new Map(); for (const a of gWire.values()) for (const [p, q] of a) { const d = Math.atan2(q[1] - p[1], q[0] - p[0]); if (!wireDir.has(p)) wireDir.set(p, d); if (!wireDir.has(q)) wireDir.set(q, d); }
  // ---- drawing
  const lenses=new ctx.Lit({vertexColors:true,side:THREE.DoubleSide});
  lampGlass(low?lenses:weather(lenses),ctx.lamps.power,THREE);
  const mat = low ? new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }) : weather(new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide })), crumb = low ? mat : rubber(new ctx.Lit({ vertexColors: true, roughness: .95 })), M = {}; for (const k in KITS) { const [, reach, cap, sh] = KITS[k]; const m = new THREE.InstancedMesh(undefined, k === 'pad' ? crumb : apertures[k] ? lenses : mat, low ? Math.ceil(cap / 3) : cap); m.count = 0; m.visible = false; m.castShadow = !!sh && !low; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, WHITE); m.userData = { kind: 'furniture', reach: low ? reach * .5 : reach }; ctx.world.add(m); M[k] = m; }
  const wheels = [], closeKits = new Map();
  function installCycles(geo) {
    if (low || closeKits.size) return;
    for (const [name, source] of Object.entries(cycleKits)) {
      const m = new THREE.InstancedMesh(parkedCycle(name, geo[source]), mat, 40);
      m.count = 0;
      m.visible = m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.raycast = () => {};
      m.setColorAt(0, WHITE);
      m.userData = { kind: 'furniture', reach: 46 };
      ctx.world.add(m);
      closeKits.set(name, m);
      M[name+'Close'] = m;
    }
    lx = 1e9;
  }
  const names = plates(ctx, 400, 176, 5, 11, new THREE.BoxGeometry(1.12, .49, .13), true, drawName), signs = plates(ctx, 128, 128, 4, 2, new THREE.PlaneGeometry(1, 1), false, drawSign); signs.mat.side = THREE.DoubleSide;
  { const u = names.m.geometry.attributes.uv; for (let i = 0; i < 16; i++) u.setXY(i, .5, .5 + .44); } // the edges of a light box take its white rim
  const art = buildSculptures({ ...ctx, take, free }); let lx = 1e9, ly = 1e9, shown = 0;
  let work=null, lastRise=0;
  function kitGeometry(name) {
    const m = M[name];
    if (!m.geometry.attributes.position) {
      m.geometry = seatFixture(KITS[name][0](), name);
      if (!low) fitFixture(m.geometry, name, THREE);
    }
  }
  const seatRows=new Set();
  function gather(x, y, rise, near) {
    seatRows.clear();
    const names2 = [], signs2 = [];
    for (const k in M) M[k].count = 0;
    shown = wheels.length = 0;
    for (const [d0, c] of near) {
      for (const row of c.placements) {
        const d = (row[1]-x)**2 + (row[2]-y)**2 + rise*rise;
        const detail = d < 46*46 ? closeKits.get(row[0]) : null;
        const m = detail && detail.count < detail.instanceMatrix.count ? detail : M[row[0]];
        if (m.count >= m.instanceMatrix.count || d > m.userData.reach**2) continue;
        if(row[0]==='benchPad'){
          const ground=ctx.groundClass?.(row[1],row[2]);
          if(ground && ground!==6 && ground!==7 && ground!==11)continue;
        }
        if (row[0]==='frameS'&&!canMark(row,ctx.groundClass,ctx.roadGap,ctx.onRide,ctx.onLanding)) continue;
        if (d < 42*42 && cycleKits[row[0]]) wheels.push(row);
        if (!m.geometry.attributes.position) kitGeometry(row[0]);
        // level.js also patches setMatrixAt. Write directly so each item
        // gets exactly one height correction at its placement midpoint.
        m.instanceMatrix.array.set(matrix(row).elements, m.count * 16);
        m.instanceMatrix.array[m.count*16+13] += level(row[1],row[2]);
        m.setColorAt(m.count++, row[8] == null ? WHITE : new THREE.Color(row[8]));
        if(row[0]==='bench'||row[0]==='benchPad')seatRows.add(row);
        shown++;
      }
      if (d0 < 200 && rise < (low ? 80 : 160)) {
        for (const s of c.names) names2.push([s[0], matrix(s).clone(), Math.hypot(s[1]-x, s[2]-y)]);
        for (const s of c.signs) signs2.push([s[0], matrix(s).clone(), Math.hypot(s[1]-x, s[2]-y)]);
      }
    }
    for (const k in M) { const m = M[k]; m.visible = m.count > 0; uploadInstances(m); } const by = (a, b) => a[2] - b[2], cut = low ? 80 : 160; names.show(names2.filter((s) => s[2] < cut).sort(by)); signs.show(signs2.filter((s) => s[2] < cut).sort(by)); }
  // ---- small structures and the tables round the kiosks (life.js seats people at them by the hour)
  const huts = createHuts({ world: ctx.world, Lit: ctx.Lit, lowq: low, inFootprint: ctx.inFootprint, gap: ctx.roadGap, level, roadAt: (x, y) => roadAt(ctx, x, y) }, ctx.huts || []), cafes = [];
  const sets = (x, y, spots, want, cols) => { let made = null; return { kind: 'food', x, y, get sets() { if (made) return made; made = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) build(Math.floor(x / C) + i, Math.floor(y / C) + j); for (const [a, b, yaw] of spots) { if (made.length >= want) break; if (!free(a, b, 1.12, .7)) continue; take(a, b, 1.12); made.push({ x: a, y: b, yaw, para: true, col: cols, ch: [.16, .08, .04], id: a * 1.3 + b * 2.1 }); } return made; } }; };
  for (const b of ctx.huts || []) if (b.kit === 'kiosk') { const rr = Math.max(...b.pts.map((p) => Math.hypot(p[0] - b.cx, p[1] - b.cy))), S = []; for (const d of [2.3, 4.6]) for (let k = 0; k < 12; k++) { const a = k * .5236 + d; S.push([b.cx + Math.cos(a) * (rr + d), b.cy + Math.sin(a) * (rr + d), a + 1.571]); } cafes.push(sets(b.cx, b.cy, S, b.kitLook ? 7 : 3, [.80, .76, .66])); }
  for (const q of ctx.info.terraces || []) cafes.push(sets(q.x, q.y, q.at, 99, q.col));
  let was = false; st.ms = Math.round(performance.now() - T0);
  return {
    cell: C, stats: st, wheels, installCycles,
    seatShown:row=>seatRows.has(row),
    yaw(row) {
      const e = matrix(row).elements;
      return Math.atan2(-Math.fround(e[2]), Math.fround(e[0]));
    }, lampStats: ctx.lamps.stats, sculptures: art.list, treesAtSculptures: art.trees, build, counts: () => ({ shown, cells: cells.size, kits: Object.fromEntries(Object.entries(M).filter(([, m]) => m.count).map(([k, m]) => [k, m.count])), names: names.m.count, signs: signs.m.count }),
    // Long blades can bend almost a metre past the patch centre. Read
    // the existing placements only, never build a cell for a tuft.
    tuftClear(x,y){return !taken0(x,y,1.42);},
    taken(x, y, r) { build(Math.floor(x / C), Math.floor(y / C)); return taken0(x, y, r); },
    huts, cafes, reset() { lx = 1e9; }, night(v) { names.mat.emissiveIntensity = v * .75; huts.night(v); },
    advance() { if (work?.(low ? .72 : 1.3)) work = null; },
    tick(x, y, on, camera, ground=0) {
      art.tick(x, y, on); huts.tick(x, y, on);
      const { rise, radius } = fixtureView(camera, ground, low);
      if (!on || !radius) {
        work = null;
        if (was) {
          seatRows.clear();
          wheels.length = 0;
          for (const k in M) { M[k].count = 0; M[k].visible = false; }
          names.show([]); signs.show([]); was = false; lx = 1e9;
        }
        return;
      }
      was = true;
      if (Math.hypot(x-lx, y-ly, rise-lastRise) < 12) return;
      lx = x; ly = y; lastRise = rise;
      const preload = cell => {
        for (const row of cell.placements) {
          const m = M[row[0]];
          if (m.geometry.attributes.position) continue;
          if ((row[1]-x)**2+(row[2]-y)**2+rise**2 <= m.userData.reach**2) kitGeometry(row[0]);
        }
      };
      work = stageFixtures(fixtureCells(x,y,radius,C), build, near=>gather(x,y,rise,near), preload);
      if (!camera) { work(Infinity); work = null; }
    },
    // every cell of the city, and every standing thing tested against walls, asphalt, water, rails and shelters
    audit() { const o = { things: 0, inBuilding: 0, onRoad: 0, inWater: 0, onRail: 0, inShelter: 0, ex: [] }, SKIP = new Set(['frameS', 'pad', 'wire', 'hydrantLid', 'lBase', 'tnet', 'hoop', 'goal', 'volley']); for (let i = -118; i <= 118; i++) for (let j = -132; j <= 132; j++) { const c = build(i, j); for (const [k, x, y] of c.it) { if (SKIP.has(k) || (k[0] === 'a' && k !== 'aWall')) continue; o.things++; const bad = (n) => { o[n]++; if (o.ex.length < 14) o.ex.push([n, k, Math.round(x), Math.round(y)]); }; if (ctx.inFootprint(x, y)) bad('inBuilding'); if (ctx.roadGap(x, y) < .15) bad('onRoad'); if (ctx.groundKind(x, y) === 'water') bad('inWater'); if (ctx.railGap(x, y) < 1.4) bad('onRail'); if (ctx.inShelter(x, y, 0)) bad('inShelter'); } } o.stats = st; o.lamps = ctx.lamps.stats; return o; },
  };
}
