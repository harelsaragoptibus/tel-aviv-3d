import {cloreCourts} from './park-seating.mjs?v=143';
import { corners, shadeSheet, shadeHeight, fitShade } from './park-sails.mjs?v=143';
// The things that make the parks and boulevards of Tel Aviv themselves, each set where the aerial photograph shows it: shade sails,
// pergolas, stone circles, the lake's boats, the mill ruins on the Yarkon, the clipped gardens, and the hedges along the boulevards.
import * as THREE from 'three';
import { level } from './level.js?v=143';

export async function createParks(k) { // { Bin, C, h, free, ctx, log, mids }
  const { Bin, C, h, free, ctx, log } = k, dry = (x, y) => !ctx.inside(x, y) && ctx.gap(x, y) > 0.4;
  const disc = (B, x, y, r, z, col, r0 = 0, n = 40, a0 = 0, a1 = 6.2832) => { col = C(col); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, P = (q, s) => [x + Math.cos(q) * s, z, -(y + Math.sin(q) * s)]; if (r0) B.quad(P(a, r0), P(a, r), P(b, r), P(b, r0), col); else B.tri([x, z, -y], P(a, r), P(b, r), col); } };
  const wall = (B, x, y, r, z, t, col, a0, a1, n = 24) => { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / n; B.box(x + Math.cos(a) * r, y + Math.sin(a) * r, 0, z, Math.abs(a1 - a0) * r / n * 1.04, t, a + Math.PI / 2, C(col).multiplyScalar(0.92 + 0.16 * h(i, r))); } };
  // a rough boulder: a squashed octahedron whose corners are pulled about
  const rock = (B, x, y, r, col = 0xb3a78f, tall = 0.7) => { const P = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.2832, q = r * (0.75 + 0.5 * h(x + i, y)); P.push([x + Math.cos(a) * q, 0, -(y + Math.sin(a) * q)]); } const Q = P.map((p, i) => [x + (p[0] - x) * 0.62, r * tall * (0.7 + 0.5 * h(i, x)), -y + (p[2] + y) * 0.62]), T = [x, r * tall * 1.12, -y], c = C(col); for (let i = 0; i < 7; i++) { const j = (i + 1) % 7; B.quad(P[i], P[j], Q[j], Q[i], C(c).multiplyScalar(0.86 + 0.2 * h(i, y))); B.tri(Q[i], Q[j], T, C(c).multiplyScalar(1.03)); } };
  // Fabric and mast heads share the same corner coordinates.
  const sail=(B,x,y,l,w,a,col,z=3.65,lift=.9)=>{
    const fit=fitShade(x,y,l,w,a,dry);
    if(!fit)return;
    const c=Math.cos(a),s=Math.sin(a);
    const point=(u,v,h)=>[fit.x+c*u*fit.l/2-s*v*fit.w/2,h,-fit.y-s*u*fit.l/2-c*v*fit.w/2];
    shadeSheet(B.quad.bind(B),point,z,lift,4,C(col),C(col).multiplyScalar(.72));
    const steel=C(0xa6aeb1);
    for(let i=0;i<4;i++) {
      const [u,v]=corners[i], [px,py]=fit.poles[i], h=shadeHeight(u,v,z,lift)+.085;
      const rim=(j,t,r)=>[px+Math.cos(j*Math.PI/3)*r,t,-py-Math.sin(j*Math.PI/3)*r];
      for(let j=0;j<6;j++) {
        const b=rim(j,h,.055),e=rim(j+1,h,.055);
        B.quad(rim(j,-.025,.071),rim(j+1,-.025,.071),e,b,steel);
        B.tri(b,e,[px,h,-py],steel);
      }
    }
  };
  const hedge = (B, x, y, a, len, wid, z, col = 0x43662f) => { if (!free(x, y, a, len, wid, 0.35)) return; for (let i = 0, n = Math.max(1, Math.round(len / (ctx.hedge ? 1 : 0.8))); i < n; i++) { const u = ((i + 0.5) / n - 0.5) * len; if (ctx.hedge) { ctx.hedge(x + Math.cos(a) * u, y + Math.sin(a) * u, a + (i % 2) * Math.PI, len / n * 1.02, z * (0.97 + 0.08 * h(x + i, y)), wid * 1.1); continue; } // desktops: leafy pieces of grow.js
      B.box(x + Math.cos(a) * u, y + Math.sin(a) * u, 0, z * (0.98 + 0.04 * h(x + i, y)), len / n * 1.02, wid * (0.97 + 0.05 * h(y, i)), a, C(col).multiplyScalar(0.9 + 0.2 * h(i + x, y))); } };

  // ---- Meir Park
  { const B = new Bin(520), blue = 0x2f62a8, white = 0xddd5c6;
    for (const [x, y, l, w, a, c] of [[-1961, -1570.7, 10, 8, 0.9, blue], [-1947, -1555.7, 8, 7, 0.7, blue], [-1957.3, -1538.5, 6, 11, 0.1, blue], [-1951.5, -1537, 5, 8, 0.2, blue], [-1936.5, -1525, 14, 6, 0.1, blue], [-1949.4, -1531, 14, 6, -0.15, white], [-1943, -1512.7, 6, 9, 0.3, white], [-1921.6, -1519, 5, 11, 0, white], [-1955.5, -1577, 8, 6, -0.4, white], [-1948, -1579.5, 8, 5, 0.15, white], [-1937.8, -1573.8, 9, 7, 0.2, white], [-1968, -1549, 6, 5, 0.4, white]]) sail(B, x, y, l, w, a, c);
    disc(B, -1934.7, -1590.8, 6.3, 0.02, 0x4f8293); // the blue rubber floor
    { const a = -0.39, c = Math.cos(a), s = Math.sin(a); [0xd9567a, 0xd8823a, 0xd9c23e, 0x5aa05a, 0x3f8ab0, 0x6a7cc0].forEach((q, i) => B.box(-1845.9 + c * 1.0 * (i - 2.5) * 2.4, -1567.6 + s * 1.0 * (i - 2.5) * 2.4, 0.02, 0.032, 2.42, 11.5, a, q)); } // the rainbow court
    // the stone terrace by King George with its white pillars and slatted roof
    const arc = [[-1996, -1573], [-1991, -1568.2], [-1985.8, -1563.8], [-1980.4, -1559.8], [-1975.2, -1556.4]]; arc.forEach(([x, y], i) => { const [x1, y1] = arc[Math.min(i + 1, arc.length - 1)], [x0, y0] = arc[Math.max(i - 1, 0)], a = Math.atan2(y1 - y0, x1 - x0); for (const v of [0, -3]) { const px = x - Math.sin(a) * v, py = y + Math.cos(a) * v; if (dry(px, py)) B.box(px, py, 0, 3.1, 0.42, 0.42, a, 0xe9e5da); } if (i < arc.length - 1) { const mx = (x + x1) / 2, my = (y + y1) / 2, b = Math.atan2(y1 - y, x1 - x), L = Math.hypot(x1 - x, y1 - y); for (const v of [0, -3]) B.box(mx - Math.sin(b) * v, my + Math.cos(b) * v, 2.86, 2.98, L, 0.1, b, 0xcfc8b8); for (let q = 0; q < 9; q++) { const t = (q + 0.5) / 9 - 0.5; B.box(mx + Math.cos(b) * t * L + Math.sin(b) * 1.5, my + Math.sin(b) * t * L - Math.cos(b) * 1.5, 2.98, 3.04, 0.09, 3.6, b, 0xcfc8b8); } } });
    for (const [x0, y0, x1, y1] of [[-1974.9, -1558.3, -1972.9, -1563], [-1972.9, -1563, -1973.4, -1567.6], [-1978, -1571.5, -1984.2, -1577], [-1989.6, -1581.5, -1998.8, -1578.4]]) B.box((x0 + x1) / 2, (y0 + y1) / 2, 0, 0.55, Math.hypot(x1 - x0, y1 - y0) + 0.3, 0.5, Math.atan2(y1 - y0, x1 - x0), 0xcdbd9c);
    B.done(); log.meir = 1; }

  await k.ctx.yieldBatch();
  // ---- Independence Park: the curved pergola over the sea, the paved circle in the lawn, the ring of stones, playground sails, stones along the paths
  { const B = new Bin(560), pg = [[-2130, 396.2], [-2125.8, 397.2], [-2121.6, 399.4], [-2118, 402.6], [-2115.8, 406.4], [-2114.4, 410.6]]; for (let i = 1; i < pg.length; i++) { const [x0, y0] = pg[i - 1], [x1, y1] = pg[i], a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; for (const v of [-1.5, 1.5]) { B.box(x0 - Math.sin(a) * v, y0 + Math.cos(a) * v, 0, 2.7, 0.16, 0.16, a, 0x8d9294); B.box(mx - Math.sin(a) * v, my + Math.cos(a) * v, 2.7, 2.84, L + 0.3, 0.12, a, 0x8d9294); } for (let q = 0; q < 14; q++) { const t = ((q + 0.5) / 14 - 0.5) * L; B.box(mx + Math.cos(a) * t, my + Math.sin(a) * t, 2.84, 2.92, 0.12, 3.8, a, 0x9a9384); } }
    disc(B, -2057, 362.6, 6.4, 0.03, 0xc9b996); disc(B, -2057, 362.6, 6.4, 0.034, 0xa89878, 6); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832; rock(B, -2032.4 + Math.cos(a) * 5.2, 354.5 + Math.sin(a) * 6, 0.42, 0xc3b18c); }
    sail(B, -2088, 336, 9, 7, 0.6, 0xa9adb0, 3.6); sail(B, -2085.5, 325.5, 9, 7, 0.9, 0x9ea3a8, 3.6); sail(B, -2087, 315, 10, 8, 0.4, 0xa9adb0, 3.6); for (let i = 0; i < 7; i++) sail(B, -2127 + i * 6.7, 313.8 - i * 0.9 + (i > 2 ? 3 : 0), 5.4, 5, 0.1, i % 3 ? 0xd9d3c6 : 0xc9c2b2, 2.8, 0.5);
    for (let i = 0; i < 74; i++) { const a = i / 74 * 6.2832, x = -2047 + Math.cos(a) * (35 + 1.6 * h(i)), y = 380.5 + Math.sin(a) * (36.6 + 1.6 * h(i, 2)); if (h(i, 7) > 0.35 && dry(x, y)) rock(B, x, y, 0.3 + 0.4 * h(i, 3), 0xc2ad88, 0.55); } B.done(); log.atzmaut = 1; }

  // ---- Charles Clore, the inland side: the round courts, the sand arena with its steps, the steel masts of the pergolas
  { const B = new Bin(620); disc(B, ...cloreCourts[0], 0.02, 0x3f7476); disc(B, -3135.5, -2641.2, 11.4, 0.028, 0x2c4f6a, 0, 30, 1.2, 5.08); disc(B, ...cloreCourts[1], 0.02, 0x46668a); disc(B, -3124.2, -2691.8, 22.4, 0.02, 0xa8906c); for (const [r, z] of [[23.4, 0.35], [24.6, 0.7], [25.8, 1.05]]) wall(B, -3124.2, -2691.8, r, z, 1.15, 0xcfc4ae, 2.75, 4.35, 30); B.done(false); log.clore = 1; }

  await k.ctx.yieldBatch();
  // ---- Yarkon Park. The lake: the boat dock with blue canopies, rows of pedal boats, the raft in the middle, boats out on the water by day
  { const B = new Bin(760), F = new Bin(620), pedal = (B, x, y, a, c) => { const ca = Math.cos(a), sa = Math.sin(a); for (const v of [-0.55, 0.55]) B.box(x - sa * v, y + ca * v, 0.02, 0.38, 2.5, 0.42, a, 0xeceae4); B.box(x, y, 0.3, 0.46, 1.8, 1.2, a, c); B.box(x - ca * 0.5, y - sa * 0.5, 0.46, 0.85, 0.3, 1.1, a, 0xf1efe9); }, PC = [0xd9b23a, 0xc8452f, 0x3a6fb0, 0xf0eee8, 0x3f9a6a, 0xd9772a];
    for (const [x, y, l, w] of [[1520.6, 1269.6, 3, 8], [1524.5, 1251.6, 3.4, 7], [1522, 1241.2, 8, 6.6]]) { B.box(x, y, 2.5, 2.62, l, w, 0, 0x2f5f9e); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(x + u * l * 0.45, y + v * w * 0.45, 0, 2.5, 0.1, 0.1, 0, 0xb4b8ba); }
    B.box(1542, 1230.2, 0.05, 0.42, 26, 1.8, 0.02, 0x8f7c62); B.box(1527.6, 1256, 0.05, 0.42, 1.8, 34, 0.02, 0x8f7c62);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) if (h(i, j) > 0.08) pedal(B, 1530.6 + i * 1.75 + (j === 2 ? 3 : 0), 1242.4 - j * 3.6, Math.PI / 2 + 0.05 * (h(j, i) - 0.5), PC[Math.floor(h(i * 3, j) * 6)]);
    for (let i = 0; i < 8; i++) pedal(B, 1530.5 + 1.6 * (i % 4), 1279 - Math.floor(i / 4) * 3.4, 0.9 + 0.5 * h(i), PC[i % 6]);
    B.box(1538.6, 1289.2, 0.05, 1.0, 9.6, 2.9, -0.05, 0xf0eeea); B.box(1537.6, 1289.2, 1.0, 1.9, 5, 2.4, -0.05, 0xe2dfd8); B.box(1540.4, 1289.3, 1.9, 1.97, 3.2, 2.2, -0.05, 0xc23a34);
    B.box(1596.5, 1245, 0.05, 0.5, 10, 8.4, 0.12, 0x9b8a6e); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; pedal(B, 1596.5 + Math.cos(a) * 6.9, 1245 + Math.sin(a) * 6.2, a, 0xf0eee8); }
    F.when = () => k.hour() > 8.5 && k.hour() < 17; for (const [x, y, a] of [[1569, 1211, 1.9], [1682, 1215, 2.3], [1759.4, 1181, 2.8], [1659, 1151, 0.6], [1597, 1199, 0.2], [1781, 1152, 0.1]]) pedal(F, x, y, a, PC[Math.floor(h(x) * 6)]); F.done(); B.done(); log.lake = 1; }
  await k.ctx.yieldBatch();
  // The Seven Mills: broken stone walls round the mill pond, the weir of boulders across the river, the small fall
  { const B = new Bin(620), st = 0xa8977a, run = (P, w, z0, z1) => { for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = Math.ceil(L / 1.3); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, z = z0 + (z1 - z0) * h(x0 + j, y0) ** 1.6; B.box(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0, z, L / n * 1.02, w * (0.85 + 0.3 * h(j, x1)), a, C(st).multiplyScalar(0.82 + 0.34 * h(j, y1))); } } };
    run([[1353, 990.5], [1351.6, 983], [1350, 976]], 3, 0.45, 0.62); run([[1350, 976], [1348.6, 968], [1347, 959.8]], 5, 0.5, 0.7); run([[1347, 959.8], [1362, 961], [1376, 957.6], [1388.4, 956.2]], 1.3, 0.35, 0.5); run([[1341, 975], [1348, 973]], 1.1, 0.5, 1.6); run([[1340, 966], [1347, 965]], 1.1, 0.5, 1.8); run([[1354, 981], [1366, 982.4], [1377, 982], [1388, 980.6]], 1.6, 0.3, 0.55);
    for (let i = 0; i < 230; i++) { const t = h(i, 1), v = (h(i, 2) - 0.5) * (4 + 4 * t); rock(B, 1394 + t * 44 - 0.63 * v, 985.5 + t * 37 + 0.77 * v, 0.7 + 1.0 * h(i, 3), [0xb5a88f, 0xa3967e, 0xc4b89f][i % 3], 0.24); } // flat ledges that people walk over
    for (let i = 0; i < 10; i++) B.box(1368.6 + i * 0.72, 986.6 + 0.4 * h(i), 0.05, 0.75, 0.6, 0.9, 0.1, 0xe4ebe8, -0.5, 0); B.done(); log.mills = 1; }
  await k.ctx.yieldBatch();
  // The rock garden: a circle of cream stone with cypresses' beds in the round lawn, boulders brought from all over the country, low stone edges along the paths
  { const B = new Bin(560), R = [0xcdbf9f, 0xa39a8c, 0x8f7f6c, 0xa88a6e, 0xd8d0be, 0x6f6a66]; disc(B, 1945, 1336.4, 12.4, 0.03, 0xcdbf97); wall(B, 1945, 1336.4, 5.2, 0.45, 0.6, 0xc4b591, 2.3, 4.6, 14); wall(B, 1945, 1336.4, 12.3, 0.16, 0.35, 0xb9ab88, 0, 6.2832, 48);
    const G = ctx.data.garden, at = (f, fn) => { for (let i = 0; i < f.length; i += 2) if (dry(f[i], f[i + 1])) fn(f[i], f[i + 1], i / 2); }; let n = 0; at(G.rock, (x, y, i) => { rock(B, x, y, 0.4 + 1.0 * h(i, x) ** 2, R[Math.floor(h(x, 3) * 6)], 0.75); n++; });
    // the cactus garden beside it: columns, barrels and agaves among the gravel
    const green = [0x5f7f5a, 0x6f8f6a, 0x7f9a7a, 0x4f6f4a]; let m = 0; at(ctx.lowq ? G.cactus.slice(0, 160) : G.cactus, (x, y, i) => { if (ctx.trees(x, y, 0.8).length) return; const t = h(i, 13), col = C(green[i % 4]).multiplyScalar(0.85 + 0.3 * h(i, 14)); m++;
      if (t < 0.45) { const s = 1 + Math.floor(h(i, 15) * 5); for (let q = 0; q < s; q++) { const a = q * 2.4, d = q ? 0.35 + 0.12 * q : 0, z = (1.2 + 2.6 * h(i, q)) * (q ? 0.75 : 1); for (const b of [0, Math.PI / 4]) B.box(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, z, 0.2, 0.2, b, col); } } else if (t < 0.7) { for (let q = 0; q < 4; q++) { const px = x + (h(i, q) - 0.5) * 1.6, py = y + (h(q, i) - 0.5) * 1.6; for (const b of [0, 0.79]) B.box(px, py, 0, 0.42, 0.44, 0.44, b, C(0x7f9a4a)); } } else for (let q = 0; q < 11; q++) { const a = q * 0.571, L = 0.75 + 0.35 * h(i), P = (r, w, z) => [x + Math.cos(a) * r - Math.sin(a) * w, z, -(y + Math.sin(a) * r + Math.cos(a) * w)]; B.quad(P(0.05, -0.05, 0.1), P(0.05, 0.05, 0.1), P(L * 0.55, 0.09, 0.55), P(L * 0.55, -0.09, 0.55), C(0x8aa596)); B.tri(P(L * 0.55, -0.09, 0.55), P(L * 0.55, 0.09, 0.55), P(L, 0, 0.85), C(0x7f9a8c)); } });
    // the three plastic tunnels of the nursery
    for (const [x, y] of [[1942.6, 1498.2], [1948.6, 1495], [1955, 1491]]) { const a = 1.25, W = 2.5, L = 15, P = (u, q) => [x + Math.cos(a) * u - Math.sin(a) * Math.cos(q) * W, Math.sin(q) * 2.7, -(y + Math.sin(a) * u + Math.cos(a) * Math.cos(q) * W)]; if (ctx.inside(x, y)) continue; for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) B.quad(P((j / 5 - 0.5) * L, i / 9 * Math.PI), P(((j + 1) / 5 - 0.5) * L, i / 9 * Math.PI), P(((j + 1) / 5 - 0.5) * L, (i + 1) / 9 * Math.PI), P((j / 5 - 0.5) * L, (i + 1) / 9 * Math.PI), C(0xdfe0d2).multiplyScalar(0.92 + 0.08 * (j % 2))); }
    B.done(); log.rocks = n; log.cacti = m; }
  // The clipped garden: two rows of beds edged with box, the round one with its rings of hedge
  { const B = new Bin(520), a = 0.735, c = Math.cos(a), s = Math.sin(a), box = 0x4a6b35; for (let i = 0; i < 4; i++) for (const [x0, y0] of [[2050.2, 1319], [2062, 1306]]) { const x = x0 + i * 11.8, y = y0 + i * 10.7; for (const [u, v, l, r] of [[0, -4.6, 10.6, 0], [0, 4.6, 10.6, 0], [-5, 0, 8.6, 1], [5, 0, 8.6, 1]]) hedge(B, x + c * u - s * v, y + s * u + c * v, a + r * Math.PI / 2, l, 0.7, 0.6, box); for (const [u, v] of [[-2.4, -2], [2.4, -2], [2.4, 2], [-2.4, 2], [0, 0]]) for (const b of [0, 0.79]) B.box(x + c * u - s * v, y + s * u + c * v, 0, u ? 0.7 : 1.3, 0.9, 0.9, b, C(box).multiplyScalar(1.1)); }
    for (const [r, z] of [[5, 0.5], [8, 0.7], [11, 0.9], [14, 1.1]]) for (let i = 0, n = Math.round(r * 2.2); i < n; i++) { const q = 3.35 + 5.6 * (i + 0.5) / n; if (h(i, r) > 0.93) continue; hedge(B, 1963.8 + Math.cos(q) * r, 1229.5 + Math.sin(q) * r, q + Math.PI / 2, 5.6 * r / n * 1.02, 0.7, z, box); } B.done(); log.clipped = 1; }

  // ---- HaMesila Park: the stretched umbrellas on single masts along the old railway, at the places the aerial shows them
  { const B = new Bin(520), tent = (x, y, w, a, col) => { if (!dry(x, y)) return; const c = C(col), N = 4, z0 = level(x, y), P = (u, v) => { const r = Math.max(Math.abs(u), Math.abs(v)), pull = 1 - 0.12 * r * (1 - Math.min(Math.abs(u), Math.abs(v)) / (r || 1)), U = u * pull * w / 2, V = v * pull * w / 2; return [x + Math.cos(a) * U - Math.sin(a) * V, z0 + 2.75 + 1.75 * (1 - r) ** 1.9, -(y + Math.sin(a) * U + Math.cos(a) * V)]; }; for (let i = 0; i < 2 * N; i++) for (let j = 0; j < 2 * N; j++) B.quad(P(i / N - 1, j / N - 1), P((i + 1) / N - 1, j / N - 1), P((i + 1) / N - 1, (j + 1) / N - 1), P(i / N - 1, (j + 1) / N - 1), c); B.box(x, y, z0, z0 + 4.55, 0.16, 0.16, a, 0x7f8588); n++; }; let n = 0;
    for (const [x, y] of [[-2363.1, -2944.5], [-2356.5, -2943.3], [-2349.6, -2941.8], [-2342.4, -2941.3], [-2334.7, -2940.4], [-2327.3, -2939.5]]) tent(x, y, 6.6, 0.14, 0xa9bab8);
    for (const [x, y] of [[-2386.9, -2949.5], [-2379.1, -2948.2], [-2407.3, -2953.6], [-2302.4, -2937.6], [-2292.5, -2937.3], [-2475.5, -2976.9], [-2487.6, -2983.6], [-2499.6, -2989.5], [-2567.6, -3033.6], [-2562.7, -3030.5], [-2594.9, -3055], [-2612.4, -3067.8]]) tent(x, y, 4.6, 0.5, 0xa9bab8);
    for (const [x, y] of [[-2111.8, -2915.4], [-2104.6, -2914.6], [-2096.4, -2913.7], [-2087.3, -2912.6], [-2078.7, -2911.7], [-2081.3, -2928.6], [-2223.6, -2929.5], [-2216.4, -2929.2]]) tent(x, y, 6.6, 0.1, 0xcfbd98); B.done(); log.mesila = n; }

  // Rabin Square’s stepped courses are now in the stone surface shader.
  log.rabin=1;
  // ---- the boulevards: clipped hedges and low rails along the walk in the middle
  { const by = new Map(); let n = 0; for (const { s, L, w } of k.mids) for (let d = 1.6; d < L.L - 1.6; d += 3) { const p = L.at(d), a = Math.atan2(p.dy, p.dx), W = w(d); if(s.k==='nordau'&&(p.x< -1758||p.x> -1621&&p.x< -1591))continue;const key = Math.floor(p.x / 500) + '_' + Math.floor(p.y / 500); let B = by.get(key); if (!B) by.set(key, (B = new Bin(420))); for (const sd of [1, -1]) { const e = W / 2 - 0.75, x = p.x + p.nx * e * sd, y = p.y + p.ny * e * sd; if (W < s.w + 2.4 || !k.clear(x, y, 0.35) || ctx.trees(x, y, 0.7).length) continue;
      if (h(Math.floor(d / 15), sd + L.L) < s.hedge * 0.85) { if (h(d, sd) > 0.06) { hedge(B, x, y, a, 3.02, 0.75, 0.75 + 0.15 * h(Math.floor(d / 15)), 0x47692f); n++; } } else if (s.k === 'nordau') { B.box(x, y, 0.4, 0.45, 3.02, 0.05, a, 0x8f9496); B.box(x, y, 0, 0.45, 0.06, 0.06, a, 0x8f9496); } } } for (const B of by.values()) B.done(); log.hedge = n; }
}
