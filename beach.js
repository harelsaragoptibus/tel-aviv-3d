// Life on the sand: bathers on their towels and in the water, matkot by the waterline, bags and coolers, coloured parasols brought from
// home, the tracks of the beach tractors. The aerial of August 2022 shows the crowd in a band of some 45 m from the water; who sits
// where is typical, not surveyed. Everything is laid out in squares of 24 m, each worked out once, and drawn only round the viewer.
import * as THREE from 'three';
import { uploadInstances } from './dynamic-buffers.mjs?v=141';
import { level, DROP } from './level.js?v=141';
import * as K from './beachkit.js?v=141';
import { beachSpace, chairSpace, footprint, onSand } from './beach-space.mjs?v=141';
const fr = (v) => v - Math.floor(v), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453), CELL = 24;
const inP = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const SKIN = [[.55, .33, .21], [.50, .29, .175], [.42, .235, .135], [.60, .39, .27], [.33, .175, .10], [.46, .26, .15]], SUIT = [[.02, .03, .07], [.015, .015, .018], [.45, .03, .03], [.03, .16, .36], [.60, .58, .52], [.02, .22, .20], [.62, .26, .03], [.30, .04, .20], [.05, .07, .05], [.55, .42, .05]], CLOTH = [[.62, .60, .55], [.10, .28, .52], [.55, .10, .08], [.60, .42, .08], [.10, .36, .32], [.55, .30, .38], [.20, .22, .26], [.68, .52, .36], [.30, .50, .62]], SHADE = [[.05, .16, .42], [.50, .05, .05], [.62, .60, .55], [.05, .30, .22], [.62, .34, .04]];
const CROWD = [0, 0, 0, 0, 0, .04, .14, .3, .45, .6, .75, .85, .95, 1, 1, 1, 1, .9, .62, .3, .1, .05, .03, .02]; // by the hour

export function createBeach(ctx) { // { world, Lit, lowq, inside, roadGap, pathGap, groundKind, areas, para: (x, y) => is a parasol of the hire there, uT }
  const { world, Lit, lowq, groundKind } = ctx, low = lowq, R = low ? 46 : 105, beaches = ctx.areas.filter((a) => (a.k === 'beach' || a.k === 'sand') && a.r[0].length >= 16 && a.r[0][0] < 0).map((a) => { const p = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < a.r[0].length; i += 2) { const x = a.r[0][i], y = a.r[0][i + 1]; p.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { p, x0, x1, y0, y1 }; });
  const onBeach = (x, y) => beaches.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && inP(x, y, b.p)), water = (x, y) => groundKind(x, y) === 'water', RING = []; for (const r of [3, 6, 10, 15, 21, 28, 36, 46]) for (let k = 0; k < 10; k++) RING.push([r, Math.cos(k * .6283 + r) * r, Math.sin(k * .6283 + r) * r]);
  const toWater = (x, y) => { for (const [r, a, b] of RING) if (water(x + a, y + b)) return [r, Math.atan2(b, a)]; return null; };
  const sand = (x, y) => !groundKind(x, y) && level(x, y) < .1 - DROP && !ctx.inside(x, y) && ctx.roadGap(x, y) > 1.5 && ctx.pathGap(x, y) > 1.6 && onBeach(x, y);
  // ---- one square: rows of [what, x, y, height, turn, colour or person, size]
  const cells = new Map();
  function lay(i, j) { const key = i * 100003 + j; let c = cells.get(key); if (c) return c; if (cells.size > 420) cells.clear(); cells.set(key, (c = { sand: [], groups: [], play: [], stand: [] })); const X = (i + .5) * CELL, Y = (j + .5) * CELL; let any = false; for (const [a, b] of [[0, 0], [-9, -9], [9, -9], [-9, 9], [9, 9]]) if (onBeach(X + a, Y + b)) any = true;
    if (!any) { if (!water(X, Y)) return c; const w = [6, 14, 24, 36].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [X + Math.cos(k * .785) * r, Y + Math.sin(k * .785) * r])).some(([x, y]) => onBeach(x, y) && !water(x, y)); if (!w) return c; }
    const near = []; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) near.push(toWater(i * CELL + a * 8 + 4, j * CELL + b * 8 + 4));
    for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { const id = key * .013 + u * 8.31 + v * 1.17, x = (i + (u + .15 + .7 * h(id, 1)) / 8) * CELL, y = (j + (v + .15 + .7 * h(id, 2)) / 8) * CELL, W = near[Math.floor(u / 2.67) * 3 + Math.floor(v / 2.67)], rank = h(id, 3), pick = h(id, 4), patch = .35 + .65 * h(Math.floor(x / 40), Math.floor(y / 40), 5);
      if (water(x, y)) { if (rank < .10 * patch && !water(x + 40, y) || rank < .05 * patch) { const q = toLand(x, y); if (q > 4 && q < 42) c.sand.push(['body', x, y, -DROP + (pick < .3 ? .02 : -.04), h(id, 6) * 6.283, pick < .3 ? 'swim' : 'float', 1, id, rank / .10]); } continue; }
      if (!W || W[0] > 45 || !sand(x, y)) continue; const sea = W[1] + (h(id, 7) - .5) * .9, z = -DROP;
      if (W[0] <= 6) { if (rank < .07) c.stand.push([x, y, z, sea + (h(id, 8) - .5) * 3, id, rank / .07]); else if (rank < .12) c.sand.push(['body', x, y, z, h(id, 6) * 6.283, 'stand', 1, id, (rank - .07) / .05]); else if (rank < .135 && [3.6, -3.6].every((d) => sand(x - Math.sin(W[1]) * d, y + Math.cos(W[1]) * d))) c.play.push([x, y, z, W[1] + Math.PI / 2, id]); continue; }
      const p = .46 * patch * (W[0] < 30 ? 1 : .5), r = rank / p;
      if (r > 1) continue;
      const ca = Math.cos(sea), sa = Math.sin(sea), items = [];
      const place = (dx, dy, kind, turn, color, length, width, k = 0) => {
        const px = x + ca*dx - sa*dy, py = y + sa*dx + ca*dy;
        if (ctx.para(px, py, kind === 'shade' ? 2.65 : 1.9)) return false;
        // The sandals and book extend past one side of the bag.
        const room = kind === 'bag'
          ? footprint(px + .15*Math.cos(turn) - .08*Math.sin(turn), py + .15*Math.sin(turn) + .08*Math.cos(turn), turn, length, width)
          : footprint(px, py, turn, length, width);
        const roof = kind === 'shade' ? footprint(px, py, 0, 1.1, 1.1) : null;
        if (ctx.furniture?.blocked(roof || room) || !onSand(room, sand)) return false;
        const row = [kind, px, py, z, turn, color, roof ? .92 : 1, id, r];
        let body = null;
        if (kind === 'towel') {
          const q = h(id, 11, k);
          if (q < .86) body = ['body', px, py, z + .03, turn + (q > .55 && turn !== sea ? Math.PI : 0),
            q < .24 ? 'back' : q < .42 ? 'front' : q < .66 ? 'sit' : 'hug', 1, id + k * .37, r];
        }
        items.push({room, row, body, roof});
        return true;
      };
      const towel = k => place(.1*k, 1.12*k, 'towel', sea + (h(id, 9, k) < .3 ? Math.PI : 0),
        CLOTH[Math.floor(h(id, 10, k) * CLOTH.length)], 1.05, .53, k);
      if (!towel(0)) continue;
      if (pick < .52) towel(1);
      if (pick > .4 && pick < .75) place(-.68, -1.14, 'bag', h(id, 12) * 6.283, CLOTH[Math.floor(h(id, 13) * CLOTH.length)], .41, .32);
      if (pick > .68 && pick < .84) place(.45, -.95, 'cooler', sea + .3, SHADE[Math.floor(h(id, 14) * 4)], .29, .19);
      // A tilted pole beside the towel, clear of the reclining person's head.
      if (pick > .60 && pick < .74) place(-.46, .86, 'shade', id, SHADE[Math.floor(h(id, 15) * SHADE.length)], .16, .16);
      c.groups.push({items, r, id, x, y});
    }
    return c; }
  const toLand = (x, y) => { for (const [r, a, b] of RING) if (!water(x + a, y + b)) return r; return 99; };
  // ---- drawing
  const o = new THREE.Object3D(), C = new THREE.Color(), soft = new Lit({ vertexColors: true, side: THREE.DoubleSide, roughness: .82 }), things = {}, bodies = {};
  const batch = (geo, mat, cap, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow && !low; m.receiveShadow = true; m.raycast = () => {}; m.userData.flatBase = true; /* heights here are the world's own: level.js leaves them alone */ m.setColorAt(0, C.setRGB(1, 1, 1)); m.userData.noPhoto = true; world.add(m); return m; };
  const put = (m, x, y, z, yaw, c, s = 1, tilt = 0) => { if (m.count >= m.instanceMatrix.count) return -1; o.position.set(x, z, -y); o.rotation.set(0, yaw, tilt); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix); m.setColorAt(m.count, C.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace)); return m.count++; };
  const flush = (m, extra) => { m.visible = m.count > 0; uploadInstances(m, extra); };
  let ready = 0, info = null; // the figures come when somebody first goes to the sea
  const bodyMat = new Lit({ vertexColors: true, roughness: .62 }), cutOff = (sh) => { sh.vertexShader = 'attribute vec4 aSuit; varying vec2 vCut;\n' + sh.vertexShader.replace('#include <color_vertex>', `#ifdef USE_COLOR
      { float s = color.r + color.g + color.b, k = fract(aSuit.r * 91.7 + aSuit.g * 37.1); vec3 hair = k < 0.45 ? vec3(0.018, 0.013, 0.010) : k < 0.8 ? vec3(0.055, 0.030, 0.016) : vec3(0.105, 0.062, 0.030); vColor.rgb = s > 2.0 ? vec3(0.62) : s < 0.5 ? vec3(0.40, 0.26, 0.13) : color.r * instanceColor + color.g * aSuit.rgb + color.b * hair; }
      #endif`).replace('#include <project_vertex>', '#include <project_vertex>\n vCut = vec2((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y, aSuit.w);'); sh.fragmentShader = 'varying vec2 vCut;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vCut.x < vCut.y) discard;'); };
  bodyMat.onBeforeCompile = cutOff; bodyMat.customProgramCacheKey = () => 'bather'; const deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); deep.onBeforeCompile = cutOff; deep.customProgramCacheKey = () => 'batherd';
  const figure = (b, q) => { const p = new Int16Array(b, q.p, q.n * 4), m = new Uint8Array(b, q.m, q.n), P = new Float32Array(q.n * 3), N = new Float32Array(q.n * 3), D = new Float32Array(q.n * 3), H = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 1, 1]]; for (let i = 0; i < q.n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = p[i * 4 + k] / 10000; const w = p[i * 4 + 3] & 65535; let x = w >> 8, z = w & 255; x = (x > 127 ? x - 256 : x) / 127; z = (z > 127 ? z - 256 : z) / 127; const y = 1 - Math.abs(x) - Math.abs(z); if (y < 0) { const a = (1 - Math.abs(z)) * (x < 0 ? -1 : 1), c = (1 - Math.abs(x)) * (z < 0 ? -1 : 1); x = a; z = c; } const l = Math.hypot(x, y, z) || 1; N.set([x / l, y / l, z / l], i * 3); D.set(H[m[i]], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(D, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, q.x, q.i).slice(), 1)); return g; };
  const get = async (f, t) => { const r = await fetch(f); if (!r.ok) throw Error(f); return r[t](); }; let book = null, fineP = null; const index = () => (book ??= get('bathers.json?v=1', 'json')), fineBin = () => (fineP ??= get('bathers.bin?v=1', 'arrayBuffer'));
  let farP;
  const farBin = () => (farP ??= get('bathers_far.bin?v=1', 'arrayBuffer'));
  async function load() { ready = 1; try { info = await index(); const far = await farBin(), fine = low ? null : await fineBin();
      for (const k in info) bodies[k] = [fine, far, low ? null : far].map((b, l) => { if (!b) return null; const cap = [8, low ? 14 : 24, 40][l], g = figure(b, info[k][Math.min(1, l)]), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aSuit', a); const m = batch(g, bodyMat, cap, l < 2); /* close by, near, and too far off for its shadow to count */ m.customDepthMaterial = deep; return { m, a }; }); ready = 2; bx = 1e9; } catch (e) { console.warn('beach', e); } }
  const person = (pose, id, x, y, z, yaw, d, cut = -99, s = 1) => {
    if (ready < 2) return;
    const sex = h(id, 21) < .5 && info[pose + 1] ? 1 : 0, L = bodies[pose + sex];
    const b = d < 13 && L[0] && L[0].m.count < 8 ? L[0] : L[2] && (d > 48 || L[1].m.count >= 24) ? L[2] : L[1];
    const scale = s * (.95 + .09 * h(id, 23)), seated = pose === 'bed';
    // Recline to rest the hip and calf together on the horizontal slats.
    // Scale the two measured hip heights about the seat, keeping contact.
    if (seated) z += .35 - scale * (sex ? .306 : .299);
    const i = put(b.m, x, y, z, yaw, SKIN[Math.floor(h(id, 22) * SKIN.length)], scale, seated ? -.082 : 0);
    if (i >= 0) {
      const c = SUIT[Math.floor(h(id, 24) * SUIT.length)], v = .8 + .5 * h(id, 25);
      b.a.setXYZW(i, c[0] * v, c[1] * v, c[2] * v, cut);
    }
  };
  function kit() { things.towel = batch(K.towel(), soft, low ? 40 : 260, false); things.bag = batch(K.bag(), soft, low ? 10 : 90); things.cooler = batch(K.cooler(), soft, low ? 8 : 50); things.shade = batch(K.parasol(1.05, 1.86, .46, 8, 3, 4, false), soft, low ? 8 : 60); things.ball = batch(new THREE.SphereGeometry(.03, 8, 6), new Lit({ color: 0xffffff }), 6, false); things.ball.userData.ride = 'x'; }
  let bx = 1e9, by = 1e9, hourN = -1, rainBand = 0, more = false, games = [], standing = [], beds = [], swim = [], on = false, cnt = 0;
  function fill(x, y, hour) {
    const t0 = performance.now();
    more = false;
    const f = CROWD[Math.floor(hour) % 24] * (1 - rainBand / 3), L = [], groups = [];
    standing = []; games = [];
    const reach = R + 3;
    const x0 = Math.floor((x - reach)/CELL), x1 = Math.floor((x + reach)/CELL);
    const y0 = Math.floor((y - reach)/CELL), y1 = Math.floor((y + reach)/CELL);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      if (performance.now() - t0 > 4 && !cells.has(i * 100003 + j)) { more = true; continue; }
      const c = lay(i, j);
      for (const g of c.groups) if (g.r < f && Math.hypot(g.x - x, g.y - y) < reach) groups.push(g);
      for (const q of c.sand) {
        const d = Math.hypot(q[1] - x, q[2] - y);
        if (d < R && q[8] < f) L.push([d, q]);
      }
      for (const q of c.stand) if (q[5] < f && Math.hypot(q[0] - x, q[1] - y) < 80) standing.push(q);
      if (f > .3) for (const q of c.play) if (Math.hypot(q[0] - x, q[1] - y) < 90 && games.length < (low ? 1 : 5)
        && games.every((g) => Math.hypot(g[0] - q[0], g[1] - q[1]) > 14)) games.push(q);
    }
    // Resolve adjacent squares together. Seed order keeps priorities stable
    // when the view moves or a light shower thins the crowd.
    const busy = beachSpace(), roofs = beachSpace();
    for (const [px, py, yaw] of beds) busy.add(chairSpace(px, py, yaw));
    groups.sort((a, b) => a.r - b.r || a.id - b.id);
    for (const g of groups) {
      if (busy.blocked(g.items[0].room)) continue;
      const keep = [];
      for (const item of g.items) {
        if (busy.blocked(item.room) || (item.roof && roofs.blocked(item.roof))) continue;
        busy.add(item.room);
        if (item.roof) roofs.add(item.roof);
        keep.push(item);
      }
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < R) L.push([d, null, keep]);
    }
    // layBeds supplies the actual chair centre and heading. The viewer's
    // distance changes even while the same set of chairs is displayed.
    const occupied = .36 * f;
    for (const [px, py, yaw] of beds) {
      if (h(px * 3, py, 31) >= occupied) continue;
      const d = Math.hypot(px - x, py - y);
      if (d < R) L.push([d, ['body', px, py, level(px, py), yaw, 'bed', 1, px * 7 + py, 0]]);
    }
    L.sort((p, q) => p[0] - q[0]); for (const k in things) things[k].count = 0; for (const k in bodies) for (const q of bodies[k]) if (q) q.m.count = 0; swim = [];
    for (const [d, q, group] of L) {
      if (!group) {
        person(q[5], q[7], q[1], q[2], q[3], q[4], d, q[5] === 'swim' || q[5] === 'float' ? -DROP + .015 : -99);
        continue;
      }
      // Keep the towel, its bather and belongings together at the drawing
      // limit, particularly on phones with space for just forty towels.
      for (const {row, body} of group) {
        const at = put(things[row[0]], row[1], row[2], row[3], row[4], row[5], row[6], row[0] === 'shade' ? .10 : 0);
        if (at < 0 && row === group[0].row) break;
        if (at >= 0 && body) person(body[5], body[7], body[1], body[2], body[3], body[4], d);
      }
    }
    for (const g of games) for (const s of [0, 1]) { const e = g[3] + s * Math.PI, d = 3.6; person(s ? 'bat2' : 'bat', g[4] + s * 3.3, g[0] - Math.cos(g[3]) * d * (s ? -1 : 1), g[1] - Math.sin(g[3]) * d * (s ? -1 : 1), g[2], e, Math.hypot(g[0] - x, g[1] - y)); }
    for (const k in things) if (k !== 'ball') flush(things[k]); cnt = 0; for (const k in bodies) for (const q of bodies[k]) if (q) { flush(q.m, q.a); cnt += q.m.count; } }
  const clear = () => { if (!on) return; on = false; bx = 1e9; for (const k in things) things[k].visible = false; for (const k in bodies) for (const q of bodies[k]) if (q) q.m.visible = false; };
  // the people of a boat: spots are [x, y, z, turn] in the boat
  async function crew(pose, id, spots) { const J = await index(), b = low ? await farBin() : await fineBin(); return spots.map(([x, y, z, yaw], k) => { const s = id * 5.3 + k * 2.1, g = figure(b, J[pose + (h(s, 1) < .45 ? 1 : 0)][low ? 1 : 0]), c = SUIT[Math.floor(h(s, 2) * SUIT.length)]; g.setAttribute('aSuit', new THREE.InstancedBufferAttribute(new Float32Array([...c, -99]), 4)); const m = new THREE.InstancedMesh(g, bodyMat, 1); m.customDepthMaterial = deep; m.userData.flatBase = true; o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(0, o.matrix); m.setColorAt(0, C.setRGB(...SKIN[Math.floor(h(s, 3) * SKIN.length)], THREE.LinearSRGBColorSpace)); m.castShadow = !low; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; return m; }); }
  return { crew, get count() { return cnt; }, get ready() { return ready; }, beds(list) { beds = list; bx = 1e9; }, onBeach, toWater, sand, water,
    tick(x, y, show, hour, rain = 0) {
      if (!show || x > 0 || !beaches.some((b) => x > b.x0 - R && x < b.x1 + R && y > b.y0 - R && y < b.y1 + R)) { clear(); return; }
      if (!ready) { kit(); load(); }
      on = true;
      // The weather eases over several frames. Refill only at band changes.
      const band = Math.min(3, Math.round(rain * 5));
      if (more || Math.hypot(x - bx, y - by) > 8 || hourN !== Math.floor(hour) || band !== rainBand) {
        bx = x; by = y; hourN = Math.floor(hour); rainBand = band;
        fill(x, y, hour);
      }
    },
    play(t) { if (!on || !things.ball) return; const m = things.ball; m.count = 0; for (const g of games) { const u = t / .82 + h(g[4]) * 7, s = Math.floor(u) % 2 ? -1 : 1, f = u - Math.floor(u), k = (f - .5) * 2 * s * 3.05; put(m, g[0] + Math.cos(g[3]) * k, g[1] + Math.sin(g[3]) * k, g[2] + 1.22 + 1.15 * 4 * f * (1 - f) * (.7 + .3 * h(Math.floor(u), g[4])), 0, [.02, .02, .02]); } flush(m); }, // the ball flies from bat to bat
    still(out, cx, cy, sit) { if (!on) return; for (const [x, y, z, a, id] of standing) sit(Math.floor(h(id, 41) * 8), h(id, 42) < .3 ? 'phone' : 'wait', x, y, z + DROP, a, 0, 1); },
  };
}
// the tracks of the tractors that clean the sand every morning: two pairs along the beach, broken where people or the sea have wiped them out
export function tracks(beach, lines) { const pos = [], uv = [], idx = [];
  for (const [off, amp, seed] of [[13, 5, 1], [27, 7, 2]]) for (const [y0, y1] of lines) { let last = null; for (let y = y0; y < y1; y += 3) { let x = null; for (let k = -4200; k < -1500; k += 60) if (!beach.water(k, y) && beach.onBeach(k, y)) { x = k; break; } if (x === null) { last = null; continue; } while (!beach.water(x, y) && x > -4300) x -= 2; x += off + amp * Math.sin(y / 61 + seed * 2) + 1.6 * Math.sin(y / 17); if (!beach.sand(x, y) || !beach.sand(x + 1.6, y)) { last = null; continue; } if (last && Math.abs(last[0] - x) < 3.2) { const l = Math.hypot(x - last[0], 3), nx = 3 / l, ny = -(x - last[0]) / l; for (const s of [0, 1.55]) { const b = pos.length / 3, q = (p, d) => { pos.push(p[0] + nx * (s + d), 0, -(p[1] + ny * (s + d))); uv.push(d / .34, p[1]); }; q(last, 0); q(last, .34); q([x, y], .34); q([x, y], 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } } last = [x, y]; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g; }
export function trackMaterial(Lit) { const m = new Lit({ color: 0xffffff, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.lampOff = 'ground';
  m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec4 vTr;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTr = vec4(uv, position.xz);'); sh.fragmentShader = 'varying vec4 vTr; float tH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float tN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tH(i), tH(i + vec2(1., 0.)), f.x), mix(tH(i + vec2(0., 1.)), tH(i + vec2(1., 1.)), f.x), f.y); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float px = length(fwidth(vTr.zw)), e = min(vTr.x, 1.0 - vTr.x) * 0.34, bar = abs(fract(vTr.y / 0.17 + abs(vTr.x - 0.5) * 1.6) - 0.5) * 2.0; float keep = smoothstep(0.38, 0.62, tN(vTr.zw * 0.16)) * (0.55 + 0.45 * tN(vTr.zw * 2.7)), tread = mix(0.45, smoothstep(0.30, 0.62, bar), 1.0 - smoothstep(0.02, 0.09, px)); float rim = 1.0 - smoothstep(0.0, 0.035 + px * 0.5, e); diffuseColor = vec4(mix(vec3(0.235, 0.175, 0.105), vec3(0.62, 0.52, 0.37), rim * 0.8), keep * (0.20 + 0.42 * tread) * mix(1.0, 0.7, rim)); if (diffuseColor.a < 0.01) discard; }`); }; m.customProgramCacheKey = () => 'tracks'; return m; }
