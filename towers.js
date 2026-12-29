// Towers from a compact description (tw.json): every record names its volumes, facade skin, floor height, balconies,
// crown and lettering. The skins live in a small data texture that one branch of the wall shader reads (variant 11);
// the same numbers build solid slabs, rails, fins and mullions for the towers nearest the viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SKIN = 11, SKIN_W = 6;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// g glass, w wall, a accent; f floor height, c module width, p pier (share of the module), s spandrel and t head (share of the floor),
// b balcony depth in metres, k balcony pattern, r rail (0 glass 1 solid 2 bars), o how far slabs stand out, n fins in metres, u panes per module, e a plant band every e floors, l lobby height, q top band, m flags
const DEF = { g: '#5f7f92', w: '#e9e6df', a: '#8f979c', f: 3.4, c: 3.4, p: .1, s: .12, t: .04, b: 0, k: 0, r: 0, o: .12, n: 0, u: 2, e: 0, l: 6, q: 1, m: 0, z: .7 };
// flags: 1 piers in the accent colour, 2 spandrels of dark glass, 4 homes (warm rooms at night), 8 panes of uneven tone, 16 slabs in the accent colour, 32 plant bands in the wall colour, 64 the back of the balconies in the accent colour (wood), 128 no glass (plant rooms, blank walls: dark at night)

export const SKIN_PARS = `
uniform sampler2D uTw;
float twBal(int pat, float ci, float fi, float nc){
  if (pat == 0 || fi < 0.0) return 0.0;
  if (pat == 1) return 1.0;
  if (pat == 2) return step(mod(ci, 2.0), .5);
  if (pat == 3) return step(mod(ci + fi, 2.0), .5);
  if (pat == 4) return step(min(ci, nc - 1.0 - ci), .5);
  if (pat == 5) return step(.42, fract(sin(ci * 12.9 + floor(fi) * 78.2) * 437.58));
  if (pat == 6) return step(mod(ci + floor(fi / 2.0), 2.0), .5);
  if (pat == 7) return 1.0 - step(min(ci, nc - 1.0 - ci), .5);
  if (pat == 8) return step(mod(ci, 3.0), .5);
  if (pat == 9) return step(mod(ci + floor(fi / 3.0), 3.0), .5);
  return 0.0; }
`;
export const twBal = (pat, ci, fi, nc) => { // the same rule for the solid geometry
  if (!pat || fi < 0) return false; const end = Math.min(ci, nc - 1 - ci) < .5, s = Math.sin(ci * 12.9 + fi * 78.2) * 437.58;
  return [false, true, ci % 2 < .5, (ci + fi) % 2 < .5, end, s - Math.floor(s) >= .42, (ci + Math.floor(fi / 2)) % 2 < .5, !end, ci % 3 < .5, (ci + Math.floor(fi / 3)) % 3 < .5][pat]; };
export const SKIN_READ = `
    vec4 s0 = vec4(0.0), s1 = s0, s2 = s0, s3 = s0, s4 = s0, s5 = s0; float lob = 0.0; int sfl = 0;
    if (tv == 11) { int sk = int(vTint.r * 255.0 + .5) + 256 * int(vTint.g * 255.0 + .5); s0 = texelFetch(uTw, ivec2(0, sk), 0); s1 = texelFetch(uTw, ivec2(1, sk), 0); s2 = texelFetch(uTw, ivec2(2, sk), 0); s3 = texelFetch(uTw, ivec2(3, sk), 0); s4 = texelFetch(uTw, ivec2(4, sk), 0); s5 = texelFetch(uTw, ivec2(5, sk), 0);
      seed = vTint.b; st = 6; sfl = int(s2.a * 255.0 + .5); lob = s5.z * 25.5; }`;
export const SKIN_MAIN = `if (tv == 11) { // a tower described in tw.json
        float pw = s3.y * .5, sp = s1.a, hd = s4.w, bd = s3.w * 5.1, top = s5.w * 25.5, ev = floor(s5.y * 255.0 + .5); int pat = int(s4.x * 255.0 + .5), rail = int(s4.z * 255.0 + .5);
        vec3 wl = s1.rgb * (0.985 + .03 * h2(vec2(ci + seed * 9.0, fi))), ac = s2.rgb; bool home = (sfl & 4) != 0; po *= 1.0 - lod; vec2 cM = vec2(cu, fh); float sub = max(1.0, floor(s5.x * 255.0 + .5));
        vec4 win4 = vec4(pw, 1.0 - pw, sp, 1.0 - hd); vec2 pq = vec2(fu, fv), q1 = pq + po * .16 / cM; vec2 gq = vec2(fract((q1.x - pw) / max(.05, 1.0 - 2.0 * pw) * sub), q1.y);
        float pane = h2(vec2(floor(u / cu * sub) + seed * 31.0, fi * 3.1));
        gl = s0.rgb * mix(.93, 1.06, h2(vec2(fi, seed * 33.0))) * ((sfl & 8) != 0 ? mix(.84, 1.2, pane * pane) : mix(.94, 1.06, pane));
        if (lob < .5 && fi < .5 && sp < .2 && pw < .07 && (sfl & 132) == 0) gl = mix(hallRoom(vec2(u, v), po, fh, seed, max(fwidth(u), fwidth(v)) * .7 + 1e-4) * .85, uSky * .6, .28 * (1.0 - uNight)); // a glazed ground floor shows the hall behind it
        float blank = (sfl & 128) != 0 && pw > .42 ? 1.0 : 0.0; // museums, halls, synagogues: a wall without openings, not a grid of tiny holes
        float opn = boxAA(pq, win4, fw) * (1.0 - blank), ins = boxAA(q1, win4, fw), mu = 1.0 - boxAA(vec2(gq.x, .5), vec4(.035, .965, -1.0, 2.0), vec2(fw.x * sub, 1.0));
        vec3 pcol = mix(gl, mix(gl * 1.25 + .05, ac, .5), mu * .75), wc = wl; if ((sfl & 2) != 0) wc = mix(gl * .62, wl, .12);
        float pier = 1.0 - boxAA(vec2(fu, .5), vec4(pw, 1.0 - pw, -1.0, 2.0), fw); if ((sfl & 1) != 0) wc = mix(wc, ac, pier); else wc = mix(wc, wl, pier); if ((sfl & 16) != 0) wc = mix(wc, ac, (1.0 - pier) * (1.0 - opn));
        col = mix(wc, mix(wc * .62, pcol, ins), opn); glassAmt = opn * ins * (1.0 - mu); coverage = max(0.0, (1.0 - 2.0 * pw) * (1.0 - sp - hd)); covR = max(0.0, 1.0 - 2.0 * pw) * boxAA(vec2(.5, fv), vec4(-1.0, 2.0, sp, 1.0 - hd), fw) * (1.0 - blank); base = (sfl & 2) != 0 ? mix(gl * .7, wl, .1) : mix(wl, ac, (sfl & 17) != 0 ? .5 : 0.0);
        if (blank > .5) { vec2 jc = vec2(u / 1.2, v / .6); jc.x += .5 * mod(floor(jc.y), 2.0); vec2 jw = vec2(fwidth(u) / 1.2, fwidth(v) / .6) * .8 + 1e-4, je = min(fract(jc), 1.0 - fract(jc)) * vec2(1.2, .6); float jn = 1.0 - smoothstep(.003, .008 + max(jw.x * 1.2, jw.y * .6), min(je.x, je.y)), jf = 1.0 - smoothstep(.12, .5, max(jw.x, jw.y)); col *= (1.0 - .13 * jn * jf) * (1.0 + (h2(floor(jc) + seed * 17.0) - .5) * .045 * jf); coverage = 0.0; } // cladding in courses
        float bal = twBal(pat, ci, fi, ncol);
        if (bal > 0.5) { // a recess as deep as the balcony, its slab edge, a rail and the shaded rooms behind
          float slab = .30 / fh, rl = 1.05 / fh; vec2 qb = pq + po * bd / cM; float inb = boxAA(qb, pat == 1 ? vec4(-9.0, 10.0, .0, .97) : vec4(.0, 1.0, .0, .97), fw), door = boxAA(vec2(fract(qb.x), qb.y), vec4(.10, .90, .03, .84), fw);
          vec3 bk = (sfl & 64) != 0 ? ac : wl; vec3 inner = qb.y > .97 ? wl * .50 : qb.y < 0.0 ? wl * .74 : bk * .60, rec = mix(inner, mix(bk * .66, gl * .92, door), inb);
          vec3 rc = rail == 1 ? wl * .97 : rail == 2 ? mix(rec, ac, mix(step(.62, fract(u * 7.0)), .4, smoothstep(.05, .3, fwidth(u) * 7.0)) * .85) : mix(rec, gl * 1.12 + .10, .46);
          float cap = smoothstep(slab + rl - .035, slab + rl - .03, fv); if (rail != 1) rc = mix(rc, ac * .9, cap * .8);
          col = fv < slab ? ((sfl & 16) != 0 ? ac : wl) * 1.02 : fv < slab + rl ? rc : rec; glassAmt = inb * door * (fv < slab ? 0.0 : fv < slab + rl ? (rail == 1 ? 0.0 : .5) : .7); }
        base = mix(base, base * .80, pat == 1 ? .8 : pat > 0 ? .4 : 0.0);
        if (ev > 0.5 && mod(fi + 1.0, ev) < .5) { float lv = (sfl & 32) != 0 ? 1.0 : 0.0; col = mix(mix(ac * .55, ac * .8, step(.4, fract(v * 3.3)) * (1.0 - lod)), wl, lv); glassAmt = 0.0; }
        if (v < lob) { float cg = boxAA(vec2(fract(u / (cu * 2.0)), v / max(lob, .1)), vec4(.06, .94, .0, .88), vec2(fw.x * .5, fwidth(v) / max(lob, .1)) + 1e-4); float bar = step(.94, fract(u / 1.6)) * (1.0 - lod); vec3 hall = hallRoom(vec2(u, v), po, max(lob * .88, 2.6), seed, max(fwidth(u), fwidth(v)) * .7 + 1e-4), lg = mix(mix(hall * .85, uSky * .6, .26 * (1.0 - uNight)), ac * .7, bar); col = mix(wl * .96, lg, cg); glassAmt = cg * (1.0 - bar); isDoor = 1.0; doorEm = hall * hall * vec3(1., .88, .70) * .6 * glassAmt; }
        if (v > H - top) { col = wl * 1.02; glassAmt = 0.0; } if ((sfl & 128) != 0) glassAmt = 0.0;
      } else `;

export function skinTable(T) { // named skins and the overrides of single records become rows of one table
  const rows = [], key = new Map();
  const get = (name, over) => { const s = { ...DEF, ...(T.skins[name] || {}), ...(over || {}) }, k = JSON.stringify(s); if (!key.has(k)) { key.set(k, rows.length); rows.push(s); } return key.get(k); };
  const texture = () => { const n = Math.max(1, rows.length), d = new Uint8Array(n * SKIN_W * 4), b = (v) => Math.round(clamp(v, 0, 1) * 255);
    rows.forEach((s, i) => { d.set([...hex(s.g), b(s.z), ...hex(s.w), b(s.s), ...hex(s.a), s.m, b(s.c / 25.5), b(s.p), b(s.f / 5.1), b(s.b / 5.1), s.k, 0, s.r, b(s.t), s.u, s.e, b(s.l / 25.5), b(s.q / 25.5)], i * SKIN_W * 4); });
    const t = new THREE.DataTexture(d, SKIN_W, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  const real = (i) => { const s = rows[i]; return { ...s, c: Math.round(s.c * 10) / 10, f: Math.round(s.f / 5.1 * 255) / 255 * 5.1, p: Math.round(s.p * 255) / 255, l: Math.round(s.l * 10) / 10 }; }; // as the shader reads it back
  return { get, texture, rows, real };
}

export function offsetRing(p, d) { // the outline moved inwards by d metres (outwards when negative)
  if (!d) return p.map((q) => [...q]); const n = p.length, out = [], A = area(p), sg = Math.sign(A) || 1;
  const nr = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * sg, (b[0] - a[0]) / l * sg]; };
  for (let i = 0; i < n; i++) { const a = nr(p[(i + n - 1) % n], p[i]), b = nr(p[i], p[(i + 1) % n]), k = Math.max(.35, 1 + a[0] * b[0] + a[1] * b[1]); out.push([p[i][0] + (a[0] + b[0]) / k * d, p[i][1] + (a[1] + b[1]) / k * d]); }
  const B = area(out); if (B * sg > 0 && (d < 0 || Math.abs(B) < Math.abs(A))) return out;
  let cx = 0, cy = 0; for (const q of p) { cx += q[0] / n; cy += q[1] / n; } const s = Math.max(.2, 1 - d / Math.sqrt(Math.abs(A) / Math.PI)); return p.map((q) => [cx + (q[0] - cx) * s, cy + (q[1] - cy) * s]);
}
const scaleRing = (p, k, c) => p.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]);
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
export function ringOf(o, foot, c) { // outline of a volume: the surveyed footprint, a polygon, a box, an ellipse or a rounded box, in metres from the centre
  let p; const t = (q) => q.map(([x, y]) => [c[0] + x, c[1] + y]);
  if (o.p) p = t(o.p);
  else if (o.b) { const [x, y, w, d, deg = 0, r = 0] = o.b, a = deg * Math.PI / 180, q = []; if (!r) q.push([-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]); else for (const [sx, sy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= 5; i++) { const g = (a0 + i * 18) * Math.PI / 180; q.push([sx * (w / 2 - r) + Math.cos(g) * r, sy * (d / 2 - r) + Math.sin(g) * r]); } p = t(q.map(([u, v]) => { const m = rot(u, v, a); return [x + m[0], y + m[1]]; })); }
  else if (o.e) { const [x, y, rx, ry, deg = 0, n = 40] = o.e, a = deg * Math.PI / 180; p = t(Array.from({ length: n }, (_, i) => { const g = i / n * Math.PI * 2, m = rot(Math.cos(g) * rx, Math.sin(g) * ry, a); return [x + m[0], y + m[1]]; })); }
  else p = foot.map((q) => [...q]);
  if (area(p) < 0) p.reverse(); if (o.in) p = offsetRing(p, o.in); return p;
}

// ---- before the city is built: records become volumes the building tiles draw
export function applyTowers(T, list, lmLog, tab, opt = {}) {
  const done = []; const hash = (i) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
  for (const i of T.gone || []) { const b = list[i]; if (b && b.pts) { b.vols = []; b.lm = b.lm || 'part'; b.hidden = true; } }
  for (const r of T.towers) { const b = list[r.i]; if (!b || !b.pts) continue; const c = [b.cx, b.cy], foot = area(b.pts) < 0 ? b.pts.slice().reverse() : b.pts, rnd = Math.floor(hash(r.i) * 255);
    b.h = r.h; if (r.fl) b.floors = r.fl; if (r.y) b.year = r.y; b.lm = r.n || b.lm || 'Tower'; b.style = 6; b.tw = r;
    const src = r.vp && b.vols ? b.vols.map((q) => ({ ring: q.pts, y: [q.y0, q.y1], w: 1, ...(r.vp[Math.round(q.y1)] ? { s: r.vp[Math.round(q.y1)] } : Math.abs(area(q.pts)) < 40 ? { s: 'plain' } : {}) })) : r.v || [{}];
    b.vols = src.map((v) => { const p = v.ring || ringOf(v, foot, c), y0 = v.y ? v.y[0] : 0, y1 = v.y ? v.y[1] : r.h, base = tab.get(v.s || r.s, { ...r.c, ...v.c });
      const o = { pts: p, y0, y1, variant: SKIN, tint: [base & 255, base >> 8, (rnd + Math.round(y0)) & 255], sk: base, wrap: v.w ?? r.w ?? (!!v.e || !!(v.b && v.b[5])), ry: v.d === 0 ? undefined : y1 - (v.d ?? (y1 >= r.h - 14 && !v.f0 ? r.d ?? 2.2 : .9)) };
      if (v.t) o.p1 = Array.isArray(v.t) ? v.t.map((q) => [c[0] + q[0], c[1] + q[1]]) : v.t.in ? offsetRing(p, v.t.in) : scaleRing(p, v.t.k ?? 1, c).map((q) => [q[0] + (v.t.x || 0), q[1] + (v.t.y || 0)]);
      const F = v.f || r.f; if (F) o.skE = p.map((a, i) => { const q = p[(i + 1) % p.length], az = (Math.atan2(q[1] - a[1], -(q[0] - a[0])) * 180 / Math.PI + 360) % 360; /* compass bearing of the outward normal */ for (const [b0, tol, s, over] of F) { const d = Math.abs(((az - b0) % 360 + 540) % 360 - 180); if (d <= tol) return tab.get(s || v.s || r.s, { ...r.c, ...v.c, ...over }); } return base; });
      return o; });
    if (r.n) { for (let k = lmLog.length - 1; k >= 0; k--) if (Math.hypot(lmLog[k].x - b.cx, lmLog[k].y - b.cy) < 3) lmLog.splice(k, 1); lmLog.push({ name: r.n, h: Math.round(r.h), x: Math.round(b.cx), y: Math.round(b.cy), vols: b.vols.length }); }
    done.push(b); }
  // the towers nobody described: homes get slabs and balconies instead of one office glass
  const hx = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  if (T.auto) for (const b of list) { if (!b.pts || b.tw || b.lm || !b.vols || !b.vols.length || b.h < 30 || b.style === 8 || (opt.skip && opt.skip(b))) continue; // mapped parts keep their shapes and colours, with real floors and openings on them
    let top = 0; for (const v of b.vols) top = Math.max(top, v.y1); if (top < 30) continue; const home = !T.auto.office.includes(b.i) && !b.vols.some((v) => v.variant === 1);
    for (const v of b.vols) { if (v.sk != null) continue; if (Math.abs(area(v.pts)) < 45 || v.y1 - v.y0 < 6) { if (v.tint[2] > v.tint[0] + 40) { v.variant = 6; v.tint = [104, 128, 142]; } continue; } const c = v.tint, has = c[0] + c[1] + c[2] > 3, sum = (c[0] + c[1] + c[2]) / 3, blue = has && c[2] > c[0] + 12, g = v.variant === 1 || blue; let k; const u = Math.max(1, sum / 95);
      if (g) k = tab.get(blue || !has ? 'blue' : 'dark', has ? { g: hx(c.map((q, i) => (q / u * .86 + 12) * .45 + [70, 96, 112][i] * .55)) } : null); else { const w = has ? c.map((q) => q * .5 + (150 + sum * .42) * .5) : [226, 220, 208]; k = tab.get(home ? 'cream' : 'gridO', { w: hx(w) }); }
      v.sk = k; v.variant = SKIN; v.tint = [k & 255, k >> 8, Math.floor(hash(b.i) * 255)]; v.ry = v.y1 - .9; if (v.pts.length > 24) v.wrap = true; }
    b.auto = true; done.push(b); }
  if (T.auto) for (const b of list) { if (!b.pts || b.tw || b.lm || b.vols || b.hidden || b.style !== 6 || b.h < 30 || !b.i) continue; if (opt.skip && opt.skip(b)) continue; const a = Math.abs(area(b.pts)), office = T.auto.office.includes(b.i) || a > 2400; const set = office ? T.auto.o : T.auto.h, s = set[Math.floor(hash(b.i + 5) * set.length)], foot = area(b.pts) < 0 ? b.pts.slice().reverse() : b.pts, fh = clamp(b.floors > 3 ? b.h / b.floors : 3.4, 3, 4.3), base = tab.get(s, { f: +fh.toFixed(1) });
    b.vols = [{ pts: foot, y0: 0, y1: b.h, variant: SKIN, tint: [base & 255, base >> 8, Math.floor(hash(b.i) * 255)], sk: base, wrap: foot.length > 24, ry: b.h - 1.4 }]; if (a > 260) b.vols.push({ pts: offsetRing(foot, Math.sqrt(a) * .24), y0: b.h - 1.4, y1: b.h + 2.6, variant: 6, tint: [206, 203, 196], wrap: true, crown: true }); b.auto = true; done.push(b); }
  return done;
}

// ---- solids: everything below collects plain triangles with a colour per vertex
export class Kit {
  constructor() { this.P = []; this.C = []; }
  col(c) { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }
  tri(a, b, c, k) { this.P.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1]); this.C.push(...k, ...k, ...k); }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  prism(p, y0, y1, c, o = {}) { // upright extrusion of a ring; p1: another ring on top; y1 may be a list, one height a vertex
    const k = this.col(c), kt = o.top ? this.col(o.top) : k, q = area(p) < 0 ? p.slice().reverse() : p, t = o.p1 ? (area(p) < 0 ? o.p1.slice().reverse() : o.p1) : q, n = q.length, hi = (i) => Array.isArray(y1) ? y1[i] : y1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([...q[i], y0], [...q[j], y0], [...t[j], hi(j)], [...t[i], hi(i)], k); }
    if (o.lid !== false) { let f = []; try { f = THREE.ShapeUtils.triangulateShape(t.map((a) => new THREE.Vector2(a[0], a[1])), []); } catch { /* no lid */ } for (const [a, b, d] of f) this.tri([...t[a], hi(a)], [...t[b], hi(b)], [...t[d], hi(d)], kt); if (o.under) for (const [a, b, d] of f) this.tri([...q[a], y0], [...q[d], y0], [...q[b], y0], k); }
    return this; }
  box(x, y, z, w, d, h, deg, c, o) { const a = (deg || 0) * Math.PI / 180, p = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => { const m = rot(u, v, a); return [x + m[0], y + m[1]]; }); return this.prism(p, z, z + h, c, { under: z > .3, ...o }); }
  bar(a, b, w, h, c) { // a beam between two points in space, w wide, h high, a and b at its underside
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2, k = this.col(c), P = (q, s, u) => [q[0] + nx * s, q[1] + ny * s, q[2] + u];
    this.quad(P(a, -1, 0), P(b, -1, 0), P(b, -1, h), P(a, -1, h), k); this.quad(P(b, 1, 0), P(a, 1, 0), P(a, 1, h), P(b, 1, h), k); this.quad(P(a, -1, h), P(b, -1, h), P(b, 1, h), P(a, 1, h), k); this.quad(P(a, 1, 0), P(b, 1, 0), P(b, -1, 0), P(a, -1, 0), k); this.quad(P(a, 1, 0), P(a, -1, 0), P(a, -1, h), P(a, 1, h), k); this.quad(P(b, -1, 0), P(b, 1, 0), P(b, 1, h), P(b, -1, h), k); return this; }
  cyl(x, y, z0, z1, r0, r1, c, n = 16, o) { const R = (r) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.28319) * r, y + Math.sin(i / n * 6.28319) * r]); return this.prism(R(r0), z0, z1, c, { p1: R(Math.max(r1, .01)), under: z0 > .3, ...o }); }
  dome(x, y, z, r, h, c, n = 20, m = 6) { const k = this.col(c), P = (i, j) => { const a = i / n * 6.28319, b = j / m * Math.PI / 2; return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(a) * Math.cos(b) * r, z + Math.sin(b) * h]; }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) this.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), k); return this; }
  frame(ring, z, h, gap, w, c, deg) { // an open grid of beams across a ring, clipped to it
    let a = (deg ?? 0) * Math.PI / 180; if (deg == null) { let L = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }); }
    for (const b of [a, a + Math.PI / 2]) { const ux = Math.cos(b), uy = Math.sin(b), V = ring.map((p) => [p[0] * ux + p[1] * uy, -p[0] * uy + p[1] * ux]), v0 = Math.min(...V.map((q) => q[1])), v1 = Math.max(...V.map((q) => q[1])), n = Math.max(1, Math.round((v1 - v0) / gap));
      for (let i = 1; i < n; i++) { const v = v0 + (v1 - v0) * i / n, X = []; V.forEach((p, j) => { const q = V[(j + 1) % V.length]; if ((p[1] > v) !== (q[1] > v)) X.push(p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1])); }); X.sort((p, q) => p - q); for (let j = 0; j + 1 < X.length; j += 2) this.bar([X[j] * ux - v * uy, X[j] * uy + v * ux, z], [X[j + 1] * ux - v * uy, X[j + 1] * uy + v * ux, z], w, h, c); } }
    return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}

function extras(kit, b, ring) { // what stands on the roof or at the foot of a tower
  const c = [b.cx, b.cy], X = c[0], Y = c[1];
  for (const e of b.tw.x || []) { const [k, ...a] = e;
    if (k === 'frame') { const [vi, dz, h, gap, w, col] = a, v = b.vols[vi]; kit.frame(v.p1 || v.pts, v.y1 + dz, h, gap, w, col); }
    else if (k === 'box') { const [x, y, z, w, d, h, deg, col] = a; kit.box(X + x, Y + y, z, w, d, h, deg, col); }
    else if (k === 'cyl') { const [x, y, z0, z1, r0, r1, col, n] = a; kit.cyl(X + x, Y + y, z0, z1, r0, r1, col, n || 24); }
    else if (k === 'dome') { const [x, y, z, r, h, col] = a; kit.dome(X + x, Y + y, z, r, h, col); }
    else if (k === 'bar') { const [x0, y0, z0, x1, y1, z1, w, h, col] = a; kit.bar([X + x0, Y + y0, z0], [X + x1, Y + y1, z1], w, h, col); }
    else if (k === 'poly') { const [p, z0, z1, col] = a; kit.prism(p.map((q) => [X + q[0], Y + q[1]]), z0, z1, col, { under: z0 > .3 }); }
    else if (k === 'slab') { const [vi, z, h, out, col] = a; kit.prism(offsetRing(b.vols[vi].p1 || b.vols[vi].pts, -out), z, z + h, col, { under: true }); }
    else if (k === 'ring') { const [vi, z, h, out, thick, col] = a, p = b.vols[vi].p1 || b.vols[vi].pts, o = offsetRing(p, -out), q = offsetRing(p, thick - out), K = kit.col(col), n = p.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; kit.quad([...o[i], z], [...o[j], z], [...o[j], z + h], [...o[i], z + h], K); kit.quad([...q[j], z], [...q[i], z], [...q[i], z + h], [...q[j], z + h], K); kit.quad([...o[i], z + h], [...o[j], z + h], [...q[j], z + h], [...q[i], z + h], K); kit.quad([...o[j], z], [...o[i], z], [...q[i], z], [...q[j], z], K); } }
    else if (k === 'cols') { const [vi, z0, z1, gap, r, inn, col] = a, p = offsetRing(b.vols[vi].pts, inn); p.forEach((q, i) => { const t = p[(i + 1) % p.length], L = Math.hypot(t[0] - q[0], t[1] - q[1]), n = Math.max(1, Math.round(L / gap)); for (let j = 0; j < n; j++) kit.cyl(q[0] + (t[0] - q[0]) * j / n, q[1] + (t[1] - q[1]) * j / n, z0, z1, r, r, col, 8); }); }
    else if (k === 'slope') { const [vi, z0, lo, hi, az, gap, col] = a, p = b.vols[vi].p1 || b.vols[vi].pts, t = az * Math.PI / 180, d = p.map((q) => q[0] * Math.sin(t) + q[1] * Math.cos(t)), d0 = Math.min(...d), d1 = Math.max(...d), H = (q) => lo + (hi - lo) * (q[0] * Math.sin(t) + q[1] * Math.cos(t) - d0) / (d1 - d0); // an open lattice whose top edge rises towards one side
      p.forEach((q, i) => { const e = p[(i + 1) % p.length], L = Math.hypot(e[0] - q[0], e[1] - q[1]), n = Math.max(1, Math.round(L / gap)); if (L < 1) return; kit.bar([...q, H(q) - 1], [...e, H(e) - 1], .7, 1, col); for (let j = 0; j < n; j++) { const m = [q[0] + (e[0] - q[0]) * j / n, q[1] + (e[1] - q[1]) * j / n]; kit.box(m[0], m[1], z0, .5, .5, Math.max(.2, H(m) - z0 - .5), 0, col); } });
      const u = [Math.cos(t), -Math.sin(t)], v = [Math.sin(t), Math.cos(t)]; for (let s = d0 + gap; s < d1; s += gap) { const X2 = []; p.forEach((q, i) => { const e = p[(i + 1) % p.length], a0 = q[0] * v[0] + q[1] * v[1] - s, a1 = e[0] * v[0] + e[1] * v[1] - s; if ((a0 > 0) !== (a1 > 0)) { const r = a0 / (a0 - a1); X2.push([q[0] + (e[0] - q[0]) * r, q[1] + (e[1] - q[1]) * r]); } }); X2.sort((m, n) => (m[0] - n[0]) * u[0] + (m[1] - n[1]) * u[1]); for (let j = 0; j + 1 < X2.length; j += 2) kit.bar([...X2[j], H(X2[j]) - 1], [...X2[j + 1], H(X2[j + 1]) - 1], .5, .7, col); } }
    else if (k === 'mast') { const [x, y, z0, z1, r, col] = a; kit.cyl(X + x, Y + y, z0, z1, r, r * .35, col, 6); }
  }
}

// A single tower can have thousands of balusters. Append to fixed pages
// so growing one long array cannot copy the entire facade in one frame.
const PAGE = 9 * 384; // whole triangles, three floats per corner
class NearKit extends Kit {
  size = 0;
  tri(a, b, c, k) {
    const i = this.size % PAGE;
    if (!i) {
      this.P.push(this.xyz = new Float32Array(PAGE));
      this.C.push(this.rgb = new Float32Array(PAGE));
    }
    const p = this.xyz, q = this.rgb;
    p[i] = a[0]; p[i+1] = a[2]; p[i+2] = -a[1];
    p[i+3] = b[0]; p[i+4] = b[2]; p[i+5] = -b[1];
    p[i+6] = c[0]; p[i+7] = c[2]; p[i+8] = -c[1];
    q[i] = q[i+3] = q[i+6] = k[0];
    q[i+1] = q[i+4] = q[i+7] = k[1];
    q[i+2] = q[i+5] = q[i+8] = k[2];
    this.size += 9;
  }
  *finish(lift) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(this.size);
    const color = new Float32Array(this.size), normal = new Float32Array(this.size);
    const height = new Float32Array(this.size / 3), box = new THREE.Box3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let part = 0; part < this.P.length; part++) {
      const start = part * PAGE, end = Math.min(this.size, start + PAGE);
      p.set(this.P[part].subarray(0, end - start), start);
      color.set(this.C[part].subarray(0, end - start), start);
      if (lift) height.fill(lift, start / 3, end / 3);
      for (let i = start; i < end; i += 9) {
        a.fromArray(p, i); b.fromArray(p, i+3); c.fromArray(p, i+6);
        box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
        // r160's non-indexed normals round the cross product to Float32
        // before normalization. All three vertices use that same normal.
        c.sub(b).cross(a.sub(b)).toArray(normal, i);
        c.fromArray(normal, i).normalize();
        c.toArray(normal, i); c.toArray(normal, i+3); c.toArray(normal, i+6);
      }
      yield;
    }
    const center = box.getCenter(new THREE.Vector3());
    let r2 = 0;
    for (let start = 0; start < this.size; start += PAGE * 4) {
      const end = Math.min(start + PAGE * 4, this.size);
      for (let i = start; i < end; i += 3) r2 = Math.max(r2, center.distanceToSquared(a.fromArray(p, i)));
      yield;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p,3));
    g.setAttribute('color', new THREE.BufferAttribute(color,3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal,3));
    // Even an overhanging balcony belongs to this tower's survey footprint.
    g.setAttribute('aLift', new THREE.BufferAttribute(height,1));
    g.boundingBox = box;
    g.boundingSphere = new THREE.Sphere(center, Math.sqrt(r2));
    return g;
  }
}

export function createTowers(ctx) { // ctx: world, Lit, grain, lowq, tab, list (what applyTowers returned), canvasTex
  const { world, tab, list, lowq } = ctx, mat = ctx.grain(new ctx.Lit({ vertexColors: true })), glass = new ctx.Lit({ color: 0xb8d2d8, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false });
  mat.side = THREE.DoubleSide;
  // crowns and masts: one mesh for each square kilometre and a half, always there
  const cell = new Map(); for (const b of list) if (b.tw && b.tw.x) { const k = Math.floor(b.cx / 1500) + '_' + Math.floor(b.cy / 1500); let q = cell.get(k); if (!q) cell.set(k, (q = new Kit())); extras(q, b); }
  for (const q of cell.values()) { if (!q.P.length) continue; const m = new THREE.Mesh(q.geometry(), mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; world.add(m); }
  // lettering on crowns, only where a photograph shows it
  const S = []; for (const b of list) for (const s of (b.tw && b.tw.g) || []) S.push([b, s]);
  if (S.length && !lowq) { const W = 1024, RH = 64, tex = ctx.canvasTex(W, Math.max(64, Math.ceil(S.length / 2) * RH), (x) => { x.textBaseline = 'middle'; S.forEach(([, s], i) => { x.font = `700 46px Arial, sans-serif`; const w = Math.min(500, x.measureText(s[0]).width + 8); s.w = w; x.fillStyle = '#fff'; x.save(); x.translate((i % 2) * 512 + 4, Math.floor(i / 2) * RH + RH / 2); x.fillText(s[0], 0, 2, 500); x.restore(); }); });
    const P = [], U = [], C = [], H = Math.max(64, Math.ceil(S.length / 2) * RH); S.forEach(([b, s], i) => { const [, az, z, h, col, dx = 0] = s, a = az * Math.PI / 180, nx = Math.sin(a), ny = Math.cos(a), tx = -ny, ty = nx; let best = -1e9; const v = b.vols.reduce((p, q) => q.y1 >= z && q.y0 <= z && (!p || q.y1 - q.y0 > p.y1 - p.y0) ? q : p, null) || b.vols[0]; let u0 = 1e9, u1 = -1e9; const R = v.p1 && z > (v.y0 + v.y1) / 2 ? v.p1 : v.pts; for (const q of R) best = Math.max(best, q[0] * nx + q[1] * ny); for (const q of R) if (q[0] * nx + q[1] * ny > best - 4) { const t = q[0] * tx + q[1] * ty; u0 = Math.min(u0, t); u1 = Math.max(u1, t); }
      const w = h * s.w / 46 * .8, cu = (u0 + u1) / 2 + dx, d = best + .35, q = (u, y) => [nx * d + tx * u, y, -(ny * d + ty * u)], x0 = (i % 2) * 512 / W, x1 = ((i % 2) * 512 + s.w) / W, y1 = 1 - Math.floor(i / 2) * RH / H, y0 = y1 - RH / H, A = q(cu + w / 2, z), B = q(cu - w / 2, z), D = q(cu - w / 2, z + h * 1.1), E = q(cu + w / 2, z + h * 1.1); // read from outside: left is the viewer's left
      P.push(...A, ...B, ...D, ...A, ...D, ...E); U.push(x1, y0, x0, y0, x0, y1, x1, y0, x0, y1, x1, y1); const k = new THREE.Color(col); for (let j = 0; j < 6; j++) C.push(k.r, k.g, k.b); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, alphaTest: .25, side: THREE.DoubleSide, toneMapped: true })); m.raycast = () => {}; world.add(m); this_sign = m; }
  // ---- near the viewer: slabs, rails, fins and mullions as solids
  const cache = new Map(); let shown = [];
  const now = ctx.now || (() => performance.now());
  let pending = null;
  function* build(b) {
    const kit = new NearKit(), gls = new NearKit(), one = [1, 1, 1];
    for (const v of b.vols) { if (v.sk == null) continue; const P = v.pts, Q = v.p1 || P, n = P.length, H = v.y1 - v.y0; if (H < 3) continue; let per = 0, run = 0; const len = P.map((a, i) => { const c = P[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); per += l; return l; });
      for (let i = 0; i < n; i++) { const L = len[i], j = (i + 1) % n, u0 = v.wrap ? run : 0, T = v.wrap ? per : L; run += L; if (L < .5) continue; const sk = tab.real(v.skE ? v.skE[i] : v.sk), nc = Math.max(1, Math.floor(T / sk.c + .35)), cu = T / nc, tx = (P[j][0] - P[i][0]) / L, ty = (P[j][1] - P[i][1]) / L, nx = ty, ny = -tx;
        const at = (u, y, d) => { const k = clamp((y - v.y0) / H, 0, 1), s = u / L, ax = P[i][0] + (P[j][0] - P[i][0]) * s, ay = P[i][1] + (P[j][1] - P[i][1]) * s, bx = Q[i][0] + (Q[j][0] - Q[i][0]) * s, by = Q[i][1] + (Q[j][1] - Q[i][1]) * s; return [ax + (bx - ax) * k + nx * d, ay + (by - ay) * k + ny * d, y]; };
        const wall = kit.col(sk.w), acc = kit.col(sk.a), slabC = sk.m & 16 ? acc : wall; // colours are sRGB hex: THREE turns them linear
        const lip = (a, e, y, h, d0, d1, c, K = kit) => { const A = at(a, y, d1), B = at(e, y, d1), C = at(e, y + h, d1), D = at(a, y + h, d1), A0 = at(a, y, d0), B0 = at(e, y, d0), C0 = at(e, y + h, d0), D0 = at(a, y + h, d0); K.quad(A, B, C, D, c); K.quad(D, C, C0, D0, c); K.quad(A0, B0, B, A, c); K.quad(A0, A, D, D0, c); K.quad(B, B0, C0, C, c); };
        const out = Math.max(.06, sk.o), f0 = Math.max(0, Math.ceil((v.y0 - sk.l) / sk.f - .02)), f1 = Math.floor((v.y1 - sk.l) / sk.f + .02);
        for (let f = f0; f < f1; f++) {
          yield;
          const y = sk.l + f * sk.f; if (sk.e && (f + 1) % sk.e === 0) continue; let a = null; const c0 = Math.floor(u0 / cu + 1e-4), c1 = Math.ceil((u0 + L) / cu - 1e-4);
          if (sk.k) for (let c = c0; c <= c1; c++) { if (c > c0 && !(c % 32)) yield; const on = c < c1 && twBal(sk.k, c, f, nc); if (on && a === null) a = c; if (!on && a !== null) { const e0 = Math.max(0, a * cu - u0), e1 = Math.min(L, c * cu - u0); a = null; if (e1 - e0 < .3) continue; lip(e0, e1, y, .28, 0, out, slabC);
              if (sk.r === 1) lip(e0, e1, y + .28, 1.0, out - .14, out, wall); else { lip(e0, e1, y + 1.28, .05, out - .07, out - .01, acc); if (sk.r === 0) lip(e0, e1, y + .3, .98, out - .05, out - .03, one, gls); else for (let u = e0 + .1, bar = 0; u < e1; u += .28) {
                lip(u, u + .03, y + .28, 1.0, out - .055, out - .025, acc);
                if (!(++bar % 32)) yield;
              } } } }
          else if (sk.s > .02 && sk.o > .14) lip(0, L, y, sk.s * sk.f, 0, out, slabC); }
        const yb = Math.max(v.y0, sk.l), yt = v.y1; const fin = (u, w, d, c) => { if (u < -.01 || u > L + .01) return; const a = clamp(u - w / 2, 0, L), e = clamp(u + w / 2, 0, L), A = at(a, yb, d), B = at(e, yb, d), C = at(e, yt, d), D = at(a, yt, d); if (e - a < .01) return; kit.quad(A, B, C, D, c); kit.quad(at(a, yb, 0), A, D, at(a, yt, 0), c); kit.quad(B, at(e, yb, 0), at(e, yt, 0), C, c); };
        if (sk.n && sk.p > .01) {
          for (let c = Math.floor(u0 / cu); c * cu <= u0 + L + .01; c++) {
            fin(c * cu - u0, sk.p * cu, sk.n, sk.m & 1 ? acc : wall);
            if (!(c % 32)) yield;
          }
        } else if (!sk.k && sk.u && L > 1.2) {
          for (let k = Math.floor(u0 / cu * sk.u); k * cu / sk.u <= u0 + L; k++) {
            fin(k * cu / sk.u - u0, .06, .07, acc);
            if (!(k % 32)) yield;
          }
        }
        yield;
      }
    }
    const o = [];
    if (kit.size) {
      const g = yield* kit.finish(b.hl || 0);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      o.push(m);
    }
    if (gls.size) {
      const g = yield* gls.finish(b.hl || 0);
      o.push(new THREE.Mesh(g, glass));
    }
    // Publish the opaque and transparent parts together.
    for (const m of o) {
      m.raycast = () => {};
      m.visible = false;
      world.add(m);
    }
    return o;
  }
  const R = 420, FAR = 1250, MAX = 34, MOST = 420000; let timing = 0; // FAR: from the air, what lies before the camera as well; MOST: triangles in all
  return { mat, count: () => shown.length, get worst() { return timing; }, reset() {}, tick(x, y, show, cam = null) { if (lowq) return; const t0 = now(); let L = []; if (show) { const cx = cam ? cam.x : x, cy = cam ? -cam.z : y, ax = x - cx, ay = y - cy, al = Math.hypot(ax, ay) || 1; for (const b of list) { if (b.tw?.shell) continue; let d = Math.hypot(b.cx - x, b.cy - y); if (d >= R) d = 1e9; if (cam) { const vx = b.cx - cx, vy = b.cy - cy, e = Math.hypot(vx, vy); if (e < FAR && (e < 160 || (vx * ax + vy * ay) / al > e * .35)) d = Math.min(d, e * .8 * Math.sqrt(90 / Math.max(30, b.h))); } if (d < 1e8) L.push([d, b]); } L.sort((p, q) => p[0] - q[0]); L = L.slice(0, MAX).map((q) => q[1]); let sum = 0; L = L.filter((b) => (sum += (cache.get(b) || []).reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0)) < MOST); }
    if (pending && !L.includes(pending.b)) pending = null;
    if (!pending) {
      const b = L.find(item => !cache.has(item));
      if (b) pending = { b, steps:build(b) };
    }
    if (pending) {
      // Always make some progress, even if finding the nearest towers
      // already took the available time. Limit publication to one per tick.
      do {
        const step = pending.steps.next();
        if (step.done) {
          cache.set(pending.b, step.value);
          pending = null;
          break;
        }
      } while (now() - t0 < 1.8);
      timing = Math.max(timing, now() - t0);
    }
    for (const b of shown) if (!L.includes(b)) for (const m of cache.get(b) || []) m.visible = false; for (const b of L) for (const m of cache.get(b) || []) m.visible = true; shown = L.filter((b) => cache.has(b));
    if (cache.size > 64) for (const [b, o] of cache) { if (shown.includes(b)) continue; for (const m of o) { world.remove(m); m.geometry.dispose(); } cache.delete(b); if (cache.size <= 44) break; } } };
}
let this_sign = null; export const signMesh = () => this_sign;
