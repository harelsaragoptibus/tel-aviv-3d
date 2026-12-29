// The Carmel Market: tables under cloths, crates heaped with real shapes (round, long, leafy, bunched), sacks of spice, tubs of olives, shirts
// on hangers, price cards, scales, bulbs on a wire, sheets that sag between ropes, and a trader behind every table.
// Which stall sells what is typical, not recorded: no names. The heaps are seen in detail only from close by.
import { produceModels, stockTable, cardGeometry, olivePail } from './market-produce.mjs?v=143';
import { clothesCards,tags } from './market-tags.js?v=143';
import { hangerShirt } from './apron-shirts.js?v=143';
import { marketRow, browsing, canvasFrame, blockCanvas } from './market-row.mjs?v=143';
import { garmentModels, rack, displayHats } from './millinery.js?v=143';
import * as THREE from 'three';
import { bx, cy, sp, ln, tb, tor, ext } from './furniture-kits.js?v=143';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uploadInstances } from './dynamic-buffers.mjs?v=143';
const W = 0xffffff, h = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 5.3) * 43758.5453; return s - Math.floor(s); };
const dye = (g, t) => { g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(t), 1)); return g; }, own = (l) => l.flat(9).map((g) => dye(g, 0)), tin = (l) => l.flat(9).map((g) => dye(g, 1)), mg = (...l) => mergeGeometries(l.flat(9));
const goods = {
  sack: [() => mg(own([cy(.17, .15, .34, 0, 0, 0, 0xbfae8c, 16), tor(.172, .022, 0, .34, 0, 0xcdbd9b, 'y', 18), bx(.09, .10, .003, 0, .16, .163, 0xe9e2cf)]), tin([(() => { const g = cy(.012, .165, .10, 0, .335, 0, W, 18); return g; })()])), 70],
  fold: [() => mg(tin([0, 1, 2, 3, 4].map((i) => { const g = bx(.26 + .02 * h(i), .026, .32, (h(i, 2) - .5) * .02, i * .028, 0, new THREE.Color().setScalar([1, .55, .8, 1.1, .4][i])); return g; }))), 90], purse: [() => mg(tin([ext([[-.17, .01], [-.15, 0], [.15, 0], [.17, .01], [.135, .21], [.11, .225], [-.11, .225], [-.135, .21]], .085, W), ext([[-.128, .10], [.128, .10], [.118, .23], [-.118, .23]], .097, 0xd8d8d8)]), own([tb([[-.09, .22, 0], [-.07, .38, 0], [.07, .38, 0], [.09, .22, 0]], .007, 0x3a2a20, 12, 5), bx(.03, .02, .01, 0, .19, .062, 0xc0a24a)])), 60],
  scale: [() => mg(own([bx(.30, .10, .30, 0, 0, 0, 0xc9cccd), bx(.33, .015, .33, 0, .11, 0, 0xe2e4e4), bx(.05, .32, .05, 0, .10, -.14, 0xb5b9ba), bx(.22, .10, .06, 0, .40, -.14, 0x2a2d2e), bx(.18, .06, .004, 0, .42, -.108, 0x7f9a78)])), 24], bulb: [() => mg(own([ln([0, 0, 0], [0, -.26, 0], .005, 0x222222, 4), cy(.03, .03, .05, 0, -.30, 0, 0x2a2a2a, 8)]), tin([sp(.045, 0, -.335, 0, W, 1, 1.15, 1, 10)])), 60],
};
// what a table carries: [kind, colour]
const FOOD = [['round', 0xc8641a], ['round', 0xa8241c], ['round', 0x9a1c18], ['round', 0x7f9a34], ['round', 0xc9a02a], ['round', 0x94683e], ['round', 0x8c2038], ['round', 0xc98a4c], ['small', 0x8c1a1c], ['small', 0x4a1f34], ['small', 0xc88a2a], ['pepper', 0xa21d17], ['pepper', 0xc99718], ['pepper', 0x4a7a2a], ['long', 0x3f6a2c], ['long', 0x2a1830], ['long', 0xc0601c], ['long', 0x86a052], ['banana', 0xcba52c], ['grape', 0x7f9a44], ['grape', 0x3a1c34], ['leafy', W], ['leafy', W], ['melon', 0x2f5a2a], ['melon', 0xc0a25c], ['bread', 0xb07a3c]];
const SPICE = [0xa84a1c, 0x8a2412, 0xc48f24, 0x4f3a24, 0xb89a62, 0x66752e, 0xb0621e, 0xc9b48a, 0x7a3a22, 0x5a4a34], OLIVE = [0x55602a, 0x2a2024, 0x7a7a38, 0x6b2f2a, 0x94843c, 0xb0502a], SHIRT = [0xe6e2d8, 0x1d1f24, 0x2f4a80, 0x9a2f3a, 0xb8a03a, 0x2f7068, 0xa04a70, 0x6a6d72, 0xb8703a, 0x7f9cb4, 0x3a4a34, 0xc9b8a0], CLOTH = [0x3f5f7a, 0x5f6f4a, 0x7a3a34, 0x8a8478, 0x4a4f58, 0xb0a48c, 0x35586a], TARP = [0xd6d2c4, 0xcac5b4, 0xe0dccf, 0xb9b5a6, 0x55789a, 0xbfc2bf, 0x4f6a58, 0xc9bfa6];

export async function createCarmel(k) { // { Bin, C, free, ctx, log, walk, named, market, groups }
  const { Bin, C, free, ctx, log, walk, named, market } = k, stalls = [], low = ctx.lowq; let B, G, Z, n = 0;
  const GOODS={...goods,...garmentModels(mg,own,tin,low),
    shirt:[()=>hangerShirt(tin,own,mg,false,low),low?68:160],
    sportshirt:[()=>hangerShirt(tin,own,mg,true,low),low?48:88]};
  Object.assign(GOODS,produceModels(low),{tub:[()=>olivePail(low),70]});
  const begin = () => { B = new Bin(420); G = Object.assign(new Bin(420), { when: market }); Z = Object.assign(new Bin(420), { when: () => !market() }); }, end = () => { B.done(); G.done(); Z.done(); };
  // a sheet between four corners that hangs through in the middle, with a loose edge toward the lane
  const sheet = (at, u0, u1, v0, v1, zf, zb, col, id, stripes) => { const N = low ? 3 : 6, M = low ? 2 : 4, P = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = i / N, b = j / M, [x, y] = at(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b), sag = .20 * Math.sin(a * Math.PI) * Math.sin(b * Math.PI) + .05 * Math.sin(a * 9 + id) * Math.sin(b * 5 + id * 2) + .07 * (1 - Math.abs(2 * a - 1)) * (b === 0 ? 1 : 0); P.push([x, zf + (zb - zf) * b - sag, -y]); }
    const c = C(col), d = C(0xa8322c); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j, t = stripes && i % 2 ? d : c, f = .84 + .22 * h(i + id, j); B.quad(P[q], P[q + M + 1], P[q + M + 2], P[q + 1], C(t).multiplyScalar(f)); } for (let i = 0; i < N; i++) { const p = P[i * (M + 1)], q = P[(i + 1) * (M + 1)], l = .13 + .05 * h(i, id); B.quad([p[0], p[1] - l, p[2]], [q[0], q[1] - l - .02, q[2]], q, p, C(stripes && i % 2 ? d : c).multiplyScalar(.80)); } return P; };
  const rope = (a, b, c = 0x3a3630) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); B.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2]) - .006, Math.min(a[2], b[2]) + .006, L, .012, Math.atan2(b[1] - a[1], b[0] - a[0]), c); };
  begin(); for (const r of named('הכרמל', ['pedestrian'])) {
    await ctx.yieldBatch();
    walk(r.pts, 2.55, (x, y, a, run) => { for (const sd of [1, -1]) {
      const id=x*3.1+sd,row=marketRow(run,sd,h(id,1));
      if(!row)continue;
      const {kind,textile,covered}=row;
      let o = 3.06 + .225*h(id,13); const nx = -Math.sin(a) * sd, ny = Math.cos(a) * sd; while (o > 1.9 && !free(x + nx * o, y + ny * o, a, 2.4, 1.2, 1.0)) o -= .25; if (o <= 1.9 || h(x, sd) > (covered?.993:.93) || blockCanvas(x,y,nx,ny,o,ctx.trees)) continue;
      const sx = x + nx * o, sy = y + ny * o, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [sx + c * u + nx * v, sy + s * u + ny * v], L = 2.45, col = CLOTH[Math.floor(h(id, 2) * CLOTH.length)], z = (covered?3.09:2.91) + .17 * h(y, sd), box = (T, u, v, z0, z1, l, w, cc) => { const [px, py] = at(u, v); T.box(px, py, z0, z1, l, w, a, cc); };
      // the table: legs, a board, a cloth that hangs in folds to the ground on the side of the lane
      box(B, 0, 0, .70, .74, L, 1.10, 0x6f5a40); for (const u of [-1.12, 1.12]) for (const v of [-.42, .46]) box(B, u, v, 0, .70, .05, .05, 0x5d4c38); for (let i = 0; i < (low ? 3 : 14); i++) { const w = L / (low ? 3 : 14), u = (i + .5) * w - L / 2; box(B, u, -.535 - .018 * (i % 2), .05 + .03 * h(i, id), .735, w * 1.01, .012, C(col).multiplyScalar(.80 + .26 * ((i % 2) * .6 + .4 * h(i, id + 3)))); } if (h(id, 4) < .5) for (let i = 0; i < 3; i++) box(G, -.8 + i * .75, .1, 0, .30 + .1 * h(i, id), .5, .4, [0x8f7048, 0x4a6a58, 0xa5834f][i]); // crates in store under it
      box(Z, 0, .02, .74, 1.02 + .25 * h(id, 21), L * .96, 1.0, C([0x3f5f86, 0x55595c, 0x6b7a6a, 0x9a958a][Math.floor(h(id, 22) * 4)]));
      const things = [];
      if (!textile) stockTable(kind,box,G,things,h,id,low,FOOD,SPICE,OLIVE,C);
      else if(kind==='hats')displayHats(box,G,things,h,id,z,low);
      else if (kind === 'cloth') { for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) things.push(['fold', (i - 3) * .34, -.26 + j * .42, .74, 0, SHIRT[Math.floor(h(id, i * 5 + j * 3) * 12)]]); for (const v of [-.50, .55]) { const height=v<0?z-.58:2.04;
        box(G,0,v,height,height+.026,L,.026,0x8d9296);
        const m=v<0?4:low?7:16; for (let i = 0; i < m; i++) if (h(id, i + 3 + v) > .15) things.push([h(id+v,i+46)<.39?'sportshirt':'shirt', ((i + .5) / m - .5) * L * .94, v,height-.752,v < 0 ? h(id,i)*.55 : 1.32, SHIRT[Math.floor(h(id, i + v * 17) * 12)]]); } }
      else { for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) things.push(['purse', (i - 2.5) * .38, -.26 + j * .40, .74, (h(i, id) - .5) * .5, [0x5a3420, 0x1d1b1c, 0x8a5a34, 0x6a2430, 0xa88a5c, 0x2f4450][Math.floor(h(id, i * 3 + j) * 6)]]); box(G, 0, .5, 1.985, 2.005, L, .02, 0x8d9296); for (let i = 0; i < 7; i++) things.push(['purse', (i - 3) * .33, .5, 1.586, 0, [0x5a3420, 0x1d1b1c, 0x8a5a34, 0x6a2430][Math.floor(h(id, i + 50) * 4)]]); }
      if (textile)tags(kind,box,G,things,h,id);
      if (textile)for(const u of [-1.14,1.14]){
        if(kind==='hats')box(G,u*.952,-.257,1.47,z-.02,.023,.025,0x52514f);
        else if(kind==='bags')box(G,u,.49,1.97,z+.05,.026,.026,0x787470);
        else box(G,u,.55,1.97,z+.05,.026,.026,0x7d7970);
      }
      if (textile && (kind!=='bags'||h(id,16)<.32))rack(box,G,things,h,id,low);
      if (!textile)for (const u of [-.6,.6]) things.push(['bulb',u,-.50,z-.074,0,0xffe2a8]);
      // the frame, the sheets over it, ropes to the neighbours
      for (const u of [-L / 2 + .04, L / 2 - .04]) { box(B, u, .52, 0, z + .16, .042, .042, 0x73777a); box(B, u, -.50, 0, z, .038, .038, 0x73777a); } box(B, 0, -.50, z - .02, z + .02, L, .035, 0x6a6e71); box(B, 0, .52, z + .13, z + .17, L, .035, 0x6a6e71);
      const fixture=canvasFrame(B,box,at,o,z,sd,run,low,C);
      const reach=covered ? o-.55+(sd===1?.075:-.045) : Math.min(1.75, o-1.05+.5*h(x,5)), lift = .10 + .16 * h(id, 15); sheet(at, -L / 2 - .06, L / 2 + .06, -.55 - reach, .62, z+.024+lift*.6+(sd===1?.08:0),z+.22,
        TARP[Math.floor(h(id,9)*(covered?4:TARP.length))],id,!covered && h(id,11)>.80);
      if (covered&&!low) {
        const l=2.51, roof=C(0x847e74).multiplyScalar(.53+.32*h(id,15));
        sheet(at,-l/2,l/2,-o+.06,.45,z-.071,z+.105,roof,id,false);
      } if (!covered && h(id, 12) < .45) sheet(at, -L / 2 + .2, L / 2 + .35, -.2, 1.0, z + .30, z + .36, TARP[Math.floor(h(id, 14) * TARP.length)], id + 3, false);
       rope([...at(-L / 2, -.50), z - .07], [...at(L / 2, -.50), z - .07], 0x1f1f1f);
      const T = at((h(id, 31) - .5) * 1.4, 1.05), room = !ctx.inside(T[0], T[1]) && !ctx.inside(...at(0, 1.35)); stalls.push({ x: sx, y: sy, a, nx, ny, id, things, kind, trader: room ? T : null, fixture, buyers:browsing(o,at,h(id,33),h(id,35),h(id,34)) }); k.solid(sx, sy, a, L + .1, 1.2); n++; if (n % 40 === 0) { end(); begin(); } } });
  } end(); log.carmel = n;

  const mat = new ctx.Lit({ vertexColors: true, roughness: .62, side: THREE.DoubleSide }); mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float aT;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n vColor *= mix(vec3(1.0), instanceColor, aT);\n#endif');
    // Short-range fill from the fluorescent battens. The stock exists
    // only while the stall is staffed and the display lights are on.
    sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(.31,.294,.269);');
  }; mat.customProgramCacheKey = () => 'goods';
  const M = {}, o = new THREE.Object3D(), col = new THREE.Color(); for (const [id, [, cap]] of Object.entries(GOODS)) { const m = (M[id] = new THREE.InstancedMesh(undefined, mat, cap)); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !low && /shirt|straw|panama|drape/.test(id); m.raycast = () => {}; m.setColorAt(0, col); ctx.world.add(m); }
  // price cards: written by hand, in shekels a kilo
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const g = cv.getContext('2d'); g.direction = 'rtl'; for (let i = 0; i < 16; i++) { const x = i % 4 * 128, y = Math.floor(i / 4) * 64; g.fillStyle = ['#f4e04a', '#f7f5ec', '#f2f0e6', '#ef8f3a'][i % 4]; g.fillRect(x + 2, y + 2, 124, 60); g.fillStyle = i % 3 ? '#1a1a1c' : '#b01818'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 34px Arial'; g.fillText(['9.90', '5', '12.90', '7.90', '3.90', '15', '6.90', '10', '4.90', '19.90', '8', '24.90', '2 ב־10', '14.90', '3 ב־10', '29'][i], x + 58, y + 26, 100); g.font = '700 17px Arial'; g.fillText('₪', x + 114, y + 20); g.font = '15px Arial'; g.fillText('לק״ג', x + 64, y + 52); }
  clothesCards(g);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const cm = new ctx.Lit({ map: tex, side: THREE.DoubleSide, roughness: .7 }); cm.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((uv.x + aCell.x) / 4.0, 1.0 - (1.0 - uv.y + aCell.y) / 6.0);');
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n if (aCell.y >= 4.0 && position.y < -.06) transformed.yz = vec2(-.0425,0.);');
  }; cm.customProgramCacheKey = () => 'cards'; const cg = cardGeometry(), at2 = new THREE.InstancedBufferAttribute(new Float32Array(400), 2); cg.setAttribute('aCell', at2); const cards = new THREE.InstancedMesh(cg, cm, 200); cards.count = 0; cards.visible = false; cards.frustumCulled = false; cards.raycast = () => {}; ctx.world.add(cards);
  return { stalls, near(x, y, on) { for (const id in M) M[id].count = 0; cards.count = 0; if (on && market()) { const L = stalls.map((s) => [Math.hypot(s.x - x, s.y - y), s]).filter((s) => s[0] < (low?16:31)).sort((a, b) => a[0] - b[0]); for (const [d, s] of L) for (const [id, u, v, z, turn, c] of s.things) { const px = s.x + Math.cos(s.a) * u + s.nx * v, py = s.y + Math.sin(s.a) * u + s.ny * v, yaw = Math.atan2(-s.nx, s.ny) + turn; if (id === 'card') { if (cards.count >= 200 || d > (low?9:18)) continue; o.position.set(px, z, -py); o.rotation.set(c>=16?0:-.25, yaw, 0, 'YXZ'); o.scale.setScalar(c>=16?(z<1?2.23:2):1); o.updateMatrix(); at2.setXY(cards.count, c % 4, Math.floor(c / 4)); cards.setMatrixAt(cards.count++, o.matrix); continue; } const m = M[id]; if (!m || m.count >= m.instanceMatrix.count) continue; if (!m.geometry.attributes.position) m.geometry = GOODS[id][0](); o.position.set(px, z, -py); o.rotation.set(0, yaw, 0, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix); m.setColorAt(m.count++, col.set(c)); } }
      for (const id in M) { const m = M[id]; m.visible = m.count > 0; uploadInstances(m); } cards.visible = cards.count > 0; uploadInstances(cards, at2); } }; }
