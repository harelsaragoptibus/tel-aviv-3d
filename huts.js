// The small detached structures of the city survey (under 45 m2): boulevard kiosks, transformer rooms, guard huts, park
// toilets and plain huts, each built on its own measured outline. What each one is comes from furniture.json (business
// register, OpenStreetMap); where nothing is recorded it is a plain hut with a door. Kiosks replace the survey's block;
// the others keep it as their body, so that they still stand there from afar, and get doors, louvres and a roof near by.
import * as THREE from 'three';
import { hillAt } from './hill.js?v=143';
import { tone, bx, cy, sp, ln, tor, ext } from './furniture-kits.js?v=143';
const hs = (i, k = 0) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r * a.length))];
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const WALL = { hut: [0xe6e1d4, 0xd8d2c2, 0xc9c6bd, 0xeae7df, 0xb9beb9, 0xd3c6a8], lean: [0xdcd6c8, 0xc9c4b6, 0xe6e2d8, 0xbdbab0], sub: [0xd9d2bf, 0xc8c3b4, 0xe1dccf], guard: [0xeceae4, 0xdfe2e2, 0xe9e4d6], toilet: [0xd6c7a6, 0xe2dccb, 0xb7a988] };
const DOOR = [0x5d6b70, 0x7b5a3c, 0x3f5a4c, 0x8b8f90, 0x4a5a78, 0xb9b6ac];
const wallOf = (b) => pick(WALL[b.kit], hs(b.i, 1)), rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255];

export function prepareHuts(H, list, gap, green = () => false, shops = new Set()) { // before the walls are built: which records are ours
  const named = new Map(); for (const k of ['kiosk', 'sub', 'guard', 'toilet', 'lean']) for (const q of (H && H[k]) || []) named.set(Array.isArray(q) ? q[0] : q, [k, Array.isArray(q) ? q[1] : '']); const out = [];
  for (const b of list) { if (!b.pts || b.pts.length < 3 || b.onRoad || b.hidden || b.lm || b.vols || b.listed || b.tw || b.h > 7) continue; let n = named.get(b.i); const A = Math.abs(area(b.pts)); if (!n && b.style !== 8) { // the survey's other small boxes are no flats either: pump rooms, transformer rooms, stores, toilets in a park
      if (b.style > 7 || b.kind || shops.has(b.i) || b.floors > 1 || b.h > 5.2 || b.doors?.length) continue; const park = A < 60 && green(b.cx, b.cy); if (A >= 26 && !park) continue; const q = hs(b.i, 11); if (A > 9 && b.h > 2.4) n = park && A > 14 && q < .3 ? ['toilet', ''] : q < (park ? .6 : .22) ? ['sub', ''] : null; }
    if (A < 2 || A > (n ? 90 : b.style === 8 ? 45 : 60)) continue;
    b.kit = n ? n[0] : 'hut'; b.kitLook = n ? n[1] : ''; b.nohome = true; if (area(b.pts) < 0) b.pts.reverse(); out.push(b); if (b.kit === 'kiosk') { b.hidden = true; if (gap) { // the drawn carriageway can be wider than the real one: the kiosk steps back onto its island, 4 m at most
      const bad = (dx, dy) => { let m = 0; for (let i = 0; i < b.pts.length; i++) { const p = b.pts[i], q = b.pts[(i + 1) % b.pts.length]; for (const t of [0, .5]) m = Math.max(m, .45 - gap(p[0] + (q[0] - p[0]) * t + dx, p[1] + (q[1] - p[1]) * t + dy)); } return m; };
      let best = [bad(0, 0), 0, 0]; for (let r = .5; best[0] > 0 && r <= 4; r += .5) for (let k = 0; k < 16; k++) { const dx = Math.cos(k * .3927) * r, dy = Math.sin(k * .3927) * r, m = bad(dx, dy); if (m < best[0] - .05) best = [m, dx, dy]; }
      b.kitMoved = Math.hypot(best[1], best[2]); if (b.kitMoved) { for (const q of b.pts) { q[0] += best[1]; q[1] += best[2]; } b.cx += best[1]; b.cy += best[2]; if (b.bb) b.bb = [b.bb[0] + best[1], b.bb[1] + best[2], b.bb[2] + best[1], b.bb[3] + best[2]]; } } continue; }
    b.vols = [{ pts: b.pts, y0: 0, y1: Math.max(2.1, b.h), variant: 6, tint: rgb(wallOf(b)), wrap: true }]; }
  return out; }

export function createHuts(ctx, huts) { // ctx: world, Lit, lowq, inFootprint, roadAt(x, y) -> nearest kerb, level(x, y)
  const mat = new ctx.Lit({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), glow = new ctx.Lit({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: .6 });
  const C = 96, cells = new Map(), key = (i, j) => i * 100003 + j, REACH = ctx.lowq ? 130 : 260, FAR = ctx.lowq ? 350 : 900;
  for (const b of huts) { const i = Math.floor(b.cx / C), j = Math.floor(b.cy / C), k = key(i, j) + (b.kit === 'kiosk' ? .5 : 0); let c = cells.get(k); if (!c) cells.set(k, (c = { x: (i + .5) * C, y: (j + .5) * C, far: b.kit === 'kiosk', l: [], m: null })); c.l.push(b); }
  const at = (l, x, y, yaw, h = 0) => { const m = new THREE.Matrix4().makeRotationY(yaw); m.setPosition(x, h, -y); return l.flat(9).map((g) => g.applyMatrix4(m)); };
  const grow = (p, d) => { const n = p.length, o = []; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n]; let ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1; ux /= lu; uy /= lu; vx /= lv; vy /= lv; const nx = uy + vy, ny = -ux - vx, q = nx * uy - ny * ux || 1, k = Math.min(3, Math.max(-3, 1 / q)); o.push([b[0] + nx * d * k, b[1] + ny * d * k]); } return o; }; // the outline moved outwards
  const slab = (p, y0, y1, c) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return tone(g, c); };
  function edges(b) { const p = b.pts, n = p.length; return p.map((a, i) => { const c = p[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || .01, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, x = (a[0] + c[0]) / 2, y = (a[1] + c[1]) / 2, nx = uy, ny = -ux; return { i, L, x, y, nx, ny, yaw: Math.atan2(uy, ux), open: !ctx.inFootprint(x + nx * .7, y + ny * .7) && !ctx.inFootprint(x + nx * 1.3, y + ny * 1.3) }; }); }
  const front = (b, E, min) => { const R = ctx.roadAt(b.cx, b.cy); let best = null, bs = -1e9; for (const e of E) { if (e.L < min || !e.open) continue; const s = (R ? e.nx * R.dx + e.ny * R.dy : 0) + Math.min(e.L, 3) * .25; if (s > bs) { bs = s; best = e; } } return best; };
  const door = (w, c, h = 2.02) => [bx(w + .12, h + .06, .05, 0, 0, .02, 0x6d706e), bx(w, h, .07, 0, 0, .03, c), bx(.03, .14, .06, w * .36, .98, .08, 0xc9ccce)], louvre = (w, h, y, c) => [bx(w, h, .04, 0, y, .02, 0x3d4344), ...Array.from({ length: Math.round(h / .11) }, (_, i) => bx(w - .04, .06, .05, 0, y + .02 + i * .11, .045, c, .5))];
  function* plain(b) { const E = edges(b), H = Math.max(2.1, b.h), k = b.kit, l = [], w = wallOf(b), on = (e, g, u = 0) => l.push(...at(g, e.x + Math.cos(e.yaw) * u, e.y + Math.sin(e.yaw) * u, e.yaw)), F = front(b, E, k === 'sub' ? 1.5 : .8), rest = E.filter((e) => e !== F && e.open && e.L > 1.1), dh = Math.min(2.02, H - .12);
    l.push(slab(grow(b.pts, k === 'guard' ? .28 : k === 'sub' ? .16 : .1), H, H + (k === 'lean' ? .06 : .13), k === 'guard' ? 0x59646b : k === 'sub' ? 0xbab6aa : pick([0xcfccc2, 0xaab0b1, 0xdedbd2, 0x9b8f7c], hs(b.i, 5))));
    yield;
    if (k === 'sub') { if (F) { const g = Math.min(1.1, F.L * .4), c = pick([0x74817b, 0x8a9093, 0x5f7468], hs(b.i, 2)); for (const s of [-.5, .5]) on(F, [door(g, c, dh), louvre(g * .74, .7, .3, c), louvre(g * .74, .5, 1.3, c)], s * (g + .04)); on(F, [ext([[-.13, 0], [.13, 0], [0, .23]], .03, 0xf0c21e)], 0); l.at(-1).translate(0, Math.min(1.75, H - .5), 0); } for (const e of rest.slice(0, 2)) on(e, louvre(Math.min(1.2, e.L * .5), .55, Math.max(.4, H - 1), 0x7d8687)); l.push(slab(grow(b.pts, .05), 0, .22, 0x9d998e)); }
    else if (k === 'guard') { for (const e of E) if (e.open && e.L > .7) on(e, [bx(e.L - .16, .06, .05, 0, .94, .02, 0x7b8386), bx(e.L - .2, Math.min(1.05, H - 1.2), .03, 0, 1, .015, 0x2c3a42), ...[-.5, .5].map((s) => bx(.05, Math.min(1.05, H - 1.2), .05, s * (e.L - .22), 1, .025, 0xe9eaea))]); if (F) on(F, door(Math.min(.8, F.L * .6), 0xd9dcdc, dh)); if (rest[0]) on(rest[0], [bx(.7, .32, .3, 0, H - .55, .16, 0xe8e8e4)]); }
    else if (k === 'toilet') { const D = F || rest[0]; if (D) { const two = D.L > 2.6; for (const s of two ? [-.5, .5] : [0]) { on(D, door(.85, 0x3f6f8c, dh), s * Math.min(3, D.L * .55)); on(D, [bx(.24, .24, .03, .62, 1.5, .02, 0x1f5fae)], s * Math.min(3, D.L * .55)); } } for (const e of rest) on(e, louvre(e.L * .7, .36, H - .6, 0xb9beb9)); }
    else { if (F) on(F, door(Math.min(.86, F.L * .7), pick(DOOR, hs(b.i, 3)), dh), F.L > 2.2 ? (hs(b.i, 6) - .5) * (F.L - 1.4) : 0); if (F && F.L > 2.6) { /* a small lamp over the door */ on(F, [bx(.22, .1, .12, 0, H - .28, .06, 0xe9e6dc)]); } if (k === 'hut') for (const e of rest.slice(0, hs(b.i, 7) < .6 ? 2 : 1)) if (e.L > 1.5 && H > 2.2) on(e, [bx(.92, .56, .03, 0, H - 1.05, .015, 0xd9dad6), bx(.8, .44, .04, 0, H - .99, .02, 0x33434b), ...[-.2, 0, .2].map((s) => bx(.015, .44, .05, s, H - .99, .025, 0xc9ccce))]); if (hs(b.i, 8) < .35 && rest[0]) on(rest[0], louvre(.4, .3, .3, 0x8d9394), .5 * rest[0].L * .5); }
    return l; }

  // ---- kiosks: open counters all round, a lit ceiling, a wide roof
  function* goods(L, id, y) { const l = [], n = Math.floor(L / .2); for (let i = 0; i < n; i++) { if (i && !(i % 12)) yield; const r = hs(id, i + y * 7); if (r < .2) continue; l.push(bx(.07 + r * .07, .1 + hs(id, i * 3 + y) * .16, .1, -L / 2 + .1 + i * .2, y, 0, pick([0xc8432f, 0xe2b23a, 0xf0ece0, 0x2f6b9a, 0x4f9a46, 0x7a4a2c, 0xe58432], hs(id, i * 5 + y)))); } return l; };
  const stoolParts = (c) => [cy(.17, .17, .04, 0, .74, 0, c, 10), ...[0, 1, 2, 3].map((i) => { const a = i * 1.571 + .785; return ln([Math.cos(a) * .12, .74, Math.sin(a) * .12], [Math.cos(a) * .22, 0, Math.sin(a) * .22], .014, c, 4); }), tor(.17, .012, 0, .28, 0, c, 'y', 10)];
  const stools = new Map();
  function stool(c) {
    if (!stools.has(c)) stools.set(c, stoolParts(c));
    return stools.get(c).map(part => {
      const g = part.clone();
      g.userData.stool = true;
      return g;
    });
  }
  const round = (p) => { let k = 0, L = 0; for (let i = 0; i < p.length; i++) { const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - p[i][0], c[1] - p[i][1]); if (l > L) { L = l; k = i; } } const c = p[(k + 1) % p.length], ux = (c[0] - p[k][0]) / L, uy = (c[1] - p[k][1]) / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of p) { const a = q[0] * ux + q[1] * uy, d = -q[0] * uy + q[1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, d); b1 = Math.max(b1, d); } return Array.from({ length: 14 }, (_, i) => { const t = i / 14 * 6.2832, a = (a0 + a1) / 2 + Math.cos(t) * (a1 - a0) * .54, d = (b0 + b1) / 2 + Math.sin(t) * (b1 - b0) * .54; return [a * ux - d * uy, a * uy + d * ux]; }); }; // an oval in place of a box
  function* kiosk(b0) { const look = b0.kitLook || 'wood', b = look === 'tamara' ? Object.assign(Object.create(b0), { pts: round(b0.pts) }) : b0, E = edges(b), H = Math.min(3.4, Math.max(2.6, b.h)), l = [], lit = [], on = (e, g, u = 0, o = 0) => l.push(...at(g, e.x + Math.cos(e.yaw) * u + e.nx * o, e.y + Math.sin(e.yaw) * u + e.ny * o, e.yaw)), R = ctx.roadAt(b.cx, b.cy), P = b.pts;
    let back = null, w = 1e9; if (P.length < 7 || look !== 'octagon') for (const e of E) { const s = (R ? -(e.nx * R.dx + e.ny * R.dy) : hs(b.i, e.i)) - e.L * .05; if (e.L > 1 && -s < w) { w = -s; back = e; } } // one closed side with the door, away from the street
    const S = { wood: { base: [0x8a4b2c, 0x7a5236, 0x5d4029, 0x6d3b2a], top: 0xb58a5a, post: 0x2f3234, band: 0x33373a, roof: 0x3b3f42 }, octagon: { base: [0x3b4043], top: 0xc39a5e, post: 0xf0efea, band: 0xf0efea, roof: 0x9aa0a2 }, tamara: { base: [0x7c4a38], top: 0x8a4b2c, post: 0x6b4030, band: 0xece8dc, roof: 0xf1efe8 }, white: { base: [0xe6e2d6, 0xcfd3d1, 0x7d8f86], top: 0xa8adb0, post: 0xdadcda, band: 0xe9e6dc, roof: 0xd9d6cc } }[look];
    l.push(slab(P, .02, .12, 0x8f8b82)); const base = pick(S.base, hs(b.i, 2)), ceil = H - .42;
    for (const e of E) {
      yield;
      if (e === back) { on(e, [bx(e.L, ceil, .08, 0, 0, -.04, base)], 0); if (e.L > 1.1) on(e, door(.8, S.post, 2)); continue; }
      if (look === 'octagon') on(e, [bx(e.L, .98, .07, 0, 0, -.035, base), louvre(Math.min(.8, e.L * .6), .5, .22, 0x565c5f)]); else if (look === 'tamara') { on(e, [bx(e.L, .98, .1, 0, 0, -.05, base), ...Array.from({ length: 7 }, (_, r) => bx(e.L, .012, .012, 0, .12 + r * .13, .004, 0xc9a68e))]); } else {
        on(e, [bx(e.L, .98, .06, 0, 0, -.03, base)]);
        const count = look === 'wood' ? Math.min(98,Math.floor(e.L/.16)) : 0;
        for (let i=0; i<count; i++) {
          if (i && !(i % 12)) yield;
          on(e, [bx(.02,.94,.02,-e.L/2+.1+i*.16,.02,.005,0x3a2418)]);
        }
      }
      yield;
      if (e.L > .5) on(e, [bx(e.L + .1, .06, .52, 0, .98, .06, S.top)]); on(e, yield* goods(Math.max(0, e.L - .5), b.i + e.i, 1.04), 0, -.18); on(e, [bx(e.L, .06, .3, 0, 1.55, 0, 0x5d4029)], 0, -.75); on(e, yield* goods(Math.max(0, e.L - 1), b.i + e.i * 3, 1.61), 0, -.75);
      yield;
      if (look === 'tamara' && e.L > .8) { const n = Math.floor(e.L / .34), F = [0xf08a1e, 0xf2c230, 0xa7c83c, 0xf08a1e]; for (let i = 0; i < n; i++) { yield; const x = -e.L / 2 + .2 + i * .34, c = F[Math.floor(hs(b.i, i + e.i * 9) * 4)]; on(e, [sp(.1, x, .62, .16, c, .85, 1.7, .85, 7), ln([x, .78, .16], [x, 1, .2], .008, 0xe8e4d8, 3), sp(.085, x + .1, 2.02, .12, F[(i + 1) % 4], .85, 1.6, .85, 7), ln([x + .1, 2.14, .12], [x + .1, ceil, .1], .006, 0xe8e4d8, 3)]); } }
      if (look !== 'tamara' && e.L > 1.4) for (let u = -e.L / 2 + .45; u < e.L / 2 - .2; u += .72) if (hs(b.i, e.i * 7 + u) < .72) { yield; const q = [e.x + Math.cos(e.yaw) * u + e.nx * .72, e.y + Math.sin(e.yaw) * u + e.ny * .72]; if (!ctx.inFootprint(...q) && ctx.gap(...q) > .5) l.push(...at(stool(look === 'octagon' ? 0xf1f1ee : 0x3a3d3f), q[0], q[1], e.yaw)); } }
    yield;
    for (let i = 0; i < P.length; i++) { const a = P[i], q = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length]; if (Math.hypot(a[0] - q[0], a[1] - q[1]) < .35) continue; void c; l.push(...at(look === 'octagon' ? [cy(.13, .15, ceil, 0, 0, 0, S.post, 10), bx(.36, .12, .36, 0, ceil - .12, 0, S.post), bx(.34, .3, .34, 0, 0, 0, S.post)] : [bx(.1, ceil, .1, 0, 0, 0, S.post)], a[0], a[1], E[i].yaw)); }
    yield;
    const mid = grow(P, -.95); if (Math.abs(area(mid)) > .6 && Math.abs(area(mid)) < Math.abs(area(P)) && area(mid) > 0) l.push(slab(mid, .1, ceil, 0x4a3a2e)); // the inner core: fridges, shelves
    const cx = b.cx, cy0 = b.cy, rr = Math.max(...P.map((p) => Math.hypot(p[0] - cx, p[1] - cy0)));
    yield;
    if (look === 'octagon') { l.push(slab(grow(P, .1), ceil, ceil + .34, S.band), slab(grow(P, .34), ceil + .34, ceil + .46, S.band)); const r = grow(P, .4), v = [], y0 = ceil + .46, y1 = ceil + 1.5; for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length]; v.push(a[0], y0, -a[1], c[0], y0, -c[1], cx, y1, -cy0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); l.push(tone(g, S.roof)); l.push(...at([cy(.12, .2, .2, 0, y1 - .12, 0, S.roof, 8), cy(.015, .03, .95, 0, y1, 0, S.roof, 5), sp(.06, 0, y1 + .5, 0, S.roof)], cx, cy0, 0)); }
    else if (look === 'tamara') { l.push(slab(P, ceil, ceil + .22, S.band)); const R0 = rr + 1.05; l.push(...at([cy(R0, R0 - .22, .42, 0, ceil + .22, 0, S.roof, 34), cy(R0 - .95, R0 - .95, .95, 0, ceil + .64, 0, 0x5b5246, 22), ...Array.from({ length: 26 }, (_, i) => { const a = i * .2417; return bx(.05, .95 + hs(b.i, i) * .3, .05, Math.cos(a) * (R0 - .93), ceil + .64, Math.sin(a) * (R0 - .93), 0x6d614f); })], cx, cy0, 0)); for (let i = 0; i < 9; i++) { const a = i * .698; lit.push(...at([cy(.17, .17, .02, Math.cos(a) * (R0 - .5), ceil + .205, Math.sin(a) * (R0 - .5), 0xffffff, 12)], cx, cy0, 0)); } }
    else { l.push(slab(grow(P, .06), ceil, ceil + .3, S.band), slab(grow(P, look === 'wood' ? 1.0 : .7), ceil + .3, ceil + .42, S.roof)); }
    yield;
    const cl = grow(P, -.08); if (area(cl) > .5) lit.push(slab(cl, ceil - .03, ceil - .01, 0xffffff));
    return [l, lit];
  }

  // These kits consist exclusively of non-indexed, painted triangles.
  // Keep the house height for each piece while its ownership is known.
  // Stools stand outside the kiosk and follow the ground under their feet.
  function* join(group, entries, material, shadow) {
    let n = 0;
    for (const {parts} of entries) for (const part of parts) n += part.attributes.position.count;
    if (!n) return;
    const g = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3();
    const p = new Float32Array(3*n), normals = new Float32Array(3*n);
    const colors = new Float32Array(3*n), heights = new Float32Array(n);
    let at = 0, next = 1536;
    for (const {parts, level, lift} of entries) for (const part of parts) {
      const {position, normal, color} = part.attributes;
      const h = part.userData.stool ? 0 : lift;
      part.translate(0, .1, 0);
      if (level) part.translate(0, level, 0);
      const end = at + position.count;
      p.set(position.array, at*3);
      normals.set(normal.array, at*3);
      colors.set(color.array, at*3);
      if (h) heights.fill(h,at,end);
      for (; at < end; at++) {
        v.fromArray(p, at*3);
        // Same footing as hill.seatOwned, including the lower beach level.
        if (h && v.y < .06) v.y = p[3*at+1] = Math.fround(Math.min(v.y, hillAt(v.x,-v.z) - h - .35));
        box.expandByPoint(v);
      }
      if (at >= next) { yield; next = at + 1536; }
    }
    const center = box.getCenter(new THREE.Vector3());
    let r2 = 0;
    for (let i = 0; i < n; i++) {
      r2 = Math.max(r2, center.distanceToSquared(v.fromArray(p, i*3)));
      if (!(i % 4096)) yield;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p,3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals,3));
    g.setAttribute('color', new THREE.BufferAttribute(colors,3));
    g.setAttribute('aLift', new THREE.BufferAttribute(heights,1));
    g.boundingBox = box;
    g.boundingSphere = new THREE.Sphere(center, Math.sqrt(r2));
    const mesh = new THREE.Mesh(g,material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
  }

  function* make(c) {
    const walls = [], lit = [], group = new THREE.Group();
    for (const b of c.l) {
      const level = ctx.level(b.cx,b.cy), lift = b.hl || 0;
      try {
        if (b.kit === 'kiosk') {
          const [parts, lights] = yield* kiosk(b);
          walls.push({parts, level, lift});
          lit.push({parts:lights, level, lift});
        } else walls.push({parts:yield* plain(b), level, lift});
      } catch (e) { bad++; }
      yield;
    }
    yield* join(group, walls, mat, true);
    yield* join(group, lit, glow, false);
    ctx.world.add(group);
    c.m = group;
  }

  const now = ctx.now || (() => performance.now()), budget = ctx.lowq ? .8 : 1.5;
  let lx = 1e9, ly = 1e9, was = false, bad = 0, pending = null;
  return { mat, count: huts.length, stats: () => ({ kinds: huts.reduce((o, b) => { o[b.kit] = (o[b.kit] || 0) + 1; return o; }, {}), built: [...cells.values()].filter((c) => c.m).length, cells: cells.size, bad }), night(v) { glow.emissiveIntensity = v * 1.6; },
    buildAll() {
      if (pending) { for (const _ of pending.steps) {} pending = null; }
      for (const c of cells.values()) if (!c.m) for (const _ of make(c)) {}
      return this.stats();
    },
    tick(x, y, on) {
      if (on === was && Math.hypot(x - lx, y - ly) < 20) return;
      was = on; lx = x; ly = y;
      const want = [], start = now();
      for (const c of cells.values()) {
        const d = Math.hypot(c.x - x, c.y - y), visible = (on && d < REACH + 68) || (c.far && d < FAR);
        if (!c.m) {
          if (visible) want.push([d,c]);
          else if (pending?.cell === c) pending = null;
        } else if (!visible && d > REACH * 3 && !c.far) {
          for (const o of c.m.children) o.geometry.dispose();
          ctx.world.remove(c.m);
          c.m = null;
        } else c.m.visible = visible;
      }
      // Resume one in-range cell across frames. No partial roof, light or
      // wall enters the scene, even after a sudden change of camera.
      want.sort((a,b) => a[0] - b[0]);
      let i = 0;
      while (pending || i < want.length) {
        if (!pending) {
          const cell = want[i++][1];
          if (cell.m) continue;
          pending = {cell, steps:make(cell)};
        }
        if (pending.steps.next().done) pending = null;
        if (now() - start >= budget) { lx = 1e9; break; }
      }
    }
  };
}
