// What stands on the sand, as solid models with soft shading: a parasol of sagging cloth between eight ribs with a scalloped fringe,
// a slatted lounger, a wicker armchair, a table, the square cloth roofs of the beach bars, towels, bags, balls and the boats of the river.
// Our own drawing; x is along, y up. Colours in linear light; a white part takes the colour of its copy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const fr = (v) => v - Math.floor(v), rnd = (n) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453), W = [1, 1, 1];
const done = (P, C, I, smooth = true) => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); if (!smooth) g = g.toNonIndexed(); g.computeVertexNormals(); return smooth ? g.toNonIndexed() : g; };
const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c, rz = 0, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return tint(g, c); };
const rod = (r0, r1, h, x, y, z, c, n = 8) => tint(new THREE.CylinderGeometry(r0, r1, h, n, 1, true).translate(x, y, z), c);
// a grid of points f(i, j) => [x, y, z, shade]
const sheet = (n, m, f, c) => { const P = [], C = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const [x, y, z, k = 1] = f(i, j); P.push(x, y, z); C.push(c[0] * k, c[1] * k, c[2] * k); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } return done(P, C, I); };

export function parasol(R = 1.28, y0 = 2.02, rise = .52, ribs = 8, sub = 3, rows = 4, heap = true) {
  const n = ribs * sub, at = (i) => { const u = (i % sub) / sub, w = 4 * u * (1 - u); return [i / n * 6.283185, w]; }; // w: 0 on a rib, 1 half way between two
  const top = sheet(n, rows, (i, j) => { const [a, w] = at(i), t = .05 + .95 * j / rows, r = R * t * (1 - .075 * w * t), y = y0 + rise * (1 - Math.pow(t, 1.18)) - .055 * w * Math.sin(t * 2.6); return [Math.cos(a) * r, y, Math.sin(a) * r, 1 - .10 * w * t]; }, W);
  const fringe = sheet(n, 1, (i, j) => { const [a, w] = at(i), r = R * (1 - .075 * w) * (j ? .985 : 1), y = y0 - .055 * w * .515; return [Math.cos(a) * r, j ? y - .13 - .05 * w : y, Math.sin(a) * r, j ? .92 : .98]; }, W);
  const vent = sheet(n / 2, 1, (i, j) => { const a = i / n * 12.56637, r = j ? .24 : .02; return [Math.cos(a) * r, y0 + rise + (j ? .015 : .11), Math.sin(a) * r]; }, W), G = [top, fringe, vent, rod(.021, .024, y0 + rise + .1, 0, (y0 + rise + .1) / 2, 0, [.62, .63, .62]), tint(new THREE.SphereGeometry(.035, 6, 4).translate(0, y0 + rise + .13, 0), [.7, .7, .68])];
  if (heap) G.push(tint(new THREE.ConeGeometry(.34, .15, 9, 1, true).translate(0, .06, 0), [.50, .41, .27])); const g = mergeGeometries(G); g.name = 'parasols'; return g; }
// A canopy seen from above retains the eight sewn gores and pole. At
// distance the fringe, top vent and weight each subtend less than one pixel.
export function parasolFar() {
  const top = tint(new THREE.ConeGeometry(1.26,.53,8,1,true).translate(0,2.265,0),W);
  const pole = rod(.041,.043,2.35,0,1.175,0,[.53,.51,.46],4);
  const g = mergeGeometries([top,pole]);
  g.name='parasols';
  return g;
}
// the slatted lounger of the beaches, its back raised: feet to the front
export function lounger() { const G = [], leg = [.80, .80, .78]; for (const z of [-.29, .29]) G.push(box(1.36, .055, .045, .28, .315, z, W), box(.80, .05, .045, -.70, .50, z, W, -.58)); // rails
  for (let k = 0; k < 11; k++) G.push(box(.088, .022, .56, -.33 + k * .124, .345, 0, W)); for (let k = 0; k < 6; k++) { const u = .08 + k * .125; G.push(box(.088, .022, .56, -.38 - u * .836, .345 + u * .548, 0, W, -.58)); }
  for (const [x, z] of [[.86, .27], [.86, -.27], [-.28, .27], [-.28, -.27]]) G.push(box(.06, .32, .05, x, .16, z, leg, x > 0 ? .10 : -.10)); for (const z of [-.33, .33]) G.push(box(.44, .035, .055, -.30, .53, z, leg), box(.04, .2, .04, -.12, .43, z, leg)); for (const z of [-.25, .25]) G.push(box(.03, .46, .03, -.92, .36, z, leg, -.35)); const g = mergeGeometries(G); return g; }
// the same for further off: its outline in a few boards
export function loungerFar() { const G = []; for (let k = 0; k < 3; k++) G.push(box(.38, .03, .60, -.17 + k * .42, .335, 0, W)); for (let k = 0; k < 2; k++) { const u = .20 + k * .38; G.push(box(.34, .03, .60, -.38 - u * .836, .345 + u * .548, 0, W, -.58)); } G.push(box(.05, .32, .58, .86, .16, 0, [.72, .72, .70]), box(.05, .42, .58, -.80, .24, 0, [.72, .72, .70])); return mergeGeometries(G); }
// a low wicker armchair: a round back that runs into the arms, a loose cushion
export function wicker() { const G = [], st = [.34, .225, .125], dk = [.20, .13, .07]; const shell = sheet(14, 4, (i, j) => { const a = -2.0 + i / 14 * 4.0, back = Math.pow(Math.max(0, Math.cos(a)), .8), h = .30 + (.14 + .32 * back) * (j / 4), r = .30 + .05 * (j / 4); return [-Math.cos(a) * r * 1.02, h, Math.sin(a) * r, (j + i) % 2 ? 1.12 : .84]; }, st); G.push(shell);
  const rim = sheet(14, 4, (i, j) => { const a = -2.0 + i / 14 * 4.0, back = Math.pow(Math.max(0, Math.cos(a)), .8), b = j / 4 * 6.283; return [-Math.cos(a) * (.352 + .022 * Math.cos(b)) * 1.02, .44 + .32 * back + .022 * Math.sin(b), Math.sin(a) * (.352 + .022 * Math.cos(b))]; }, dk); G.push(rim, box(.50, .05, .52, .02, .33, 0, st), box(.46, .08, .46, .03, .39, 0, [.70, .66, .56])); for (const [x, z] of [[.22, .23], [.22, -.23], [-.22, .20], [-.22, -.20]]) G.push(box(.04, .34, .04, x, .16, z, dk)); return mergeGeometries(G); }
export function setOfFour() { const G = [tint(new THREE.CylinderGeometry(.42, .42, .035, 16).translate(1.1, .72, .2), [.42, .30, .185]), rod(.03, .03, .7, 1.1, .36, .2, [.10, .10, .10]), tint(new THREE.CylinderGeometry(.20, .23, .03, 10).translate(1.1, .02, .2), [.10, .10, .10])]; for (const [x, z, c] of [[.98, .1, [.80, .82, .80]], [1.24, .34, [.75, .42, .10]], [1.16, .06, [.12, .35, .16]]]) G.push(rod(.034, .028, .12, x, .80, z, c, 7));
  for (const [x, z, r] of [[1.88, .2, Math.PI], [.32, .2, 0], [1.1, .98, Math.PI / 2], [1.1, -.58, -Math.PI / 2]]) { const c = wicker(); c.rotateY(r + (rnd(x * 3 + z) - .5) * .5); c.translate(x, 0, z); G.push(c); } const g = mergeGeometries(G); g.name = 'tables'; return g; }
// the square roofs of the beach bars: cloth drawn from a mast to four corners, hanging a little between them
export function barRoof(w = 3.95, y0 = 2.42, rise = .78, far = false) { const N = far ? 2 : 8, H = w / 2, top = sheet(N * 2, N * 2, (i, j) => { const x = (i / N - 1), z = (j / N - 1), t = Math.max(Math.abs(x), Math.abs(z)), e = Math.min(Math.abs(x), Math.abs(z)) / (t || 1), sag = .10 * Math.sin(Math.min(1, t) * 3.0) * (1 - e * e) + .07 * t * t * (1 - e * e); return [x * H * (1 - .035 * t * (1 - e * e)), y0 + rise * (1 - Math.pow(t, 1.1)) - sag, z * H * (1 - .035 * t * (1 - e * e)), .92 + .08 * e]; }, [.76, .69, .53]), G = [top];
  if (far) {
    const g=mergeGeometries([top,rod(.056,.062,y0+rise,0,(y0+rise)/2,0,[.24,.155,.085],4)]);
    g.name='distant sails'; return g;
  }
  for (let s = 0; s < 4; s++) { const f = sheet(16, 1, (i, j) => { const u = i / 8 - 1, k = (1 - u * u), x = u * H, z = H * (1 - .035 * k), y = y0 - .07 * k - (j ? .17 + .05 * Math.abs(Math.sin(i * Math.PI / 2)) : 0); const c = Math.cos(s * Math.PI / 2), q = Math.sin(s * Math.PI / 2); return [x * c + z * q, y, z * c - x * q, j ? .84 : .95]; }, [.76, .69, .53]); G.push(f); } G.push(rod(.045, .05, y0 + rise, 0, (y0 + rise) / 2, 0, [.24, .155, .085])); for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2 + Math.PI / 4, b = box(H * 1.32, .035, .035, H * .62, y0 + rise * .5 - .06, 0, [.24, .155, .085], -Math.atan2(rise, H * 1.414)); b.rotateY(a); G.push(b); } const g = mergeGeometries(G); g.name = 'sails'; return g; }
// a towel: thin, with a few folds and turned corners; two shades in stripes, so that one copy colour gives a striped towel
export function towel() { const f = (i, j) => { const x = (i / 20 - .5) * 1.75, z = (j / 8 - .5) * .88, e = Math.max(Math.abs(x) / .875, Math.abs(z) / .44); return [x + .015 * Math.sin(j * 2.1), .034 + .012 * Math.sin(x * 5.1 + z * 3.0) + .010 * Math.sin(z * 11 - x * 2) - .026 * Math.pow(e, 8), z + .02 * Math.sin(i * .9), i === 1 || i === 2 || i === 18 || i === 19 ? 1.55 : i % 4 < 2 ? 1 : .80]; }; const g = sheet(20, 8, f, W); return g; }
export function bag() { const G = [], c = [1, 1, 1]; G.push(sheet(12, 4, (i, j) => { const a = i / 12 * 6.283, t = j / 4, r = .20 * (1 - .22 * t); return [Math.cos(a) * r * 1.15, .02 + t * .30, Math.sin(a) * r * .55, .86 + .14 * Math.cos(a * 3)]; }, c)); for (const z of [-.06, .06]) { const t = new THREE.TorusGeometry(.10, .012, 4, 10, Math.PI); t.translate(0, .31, z); G.push(tint(t, [.55, .5, .42])); } G.push(box(.20, .05, .10, .42, .05, .12, [.85, .82, .75], 0, .5), box(.23, .025, .09, .36, .03, -.30, [.10, .22, .34], 0, .3), box(.23, .025, .09, .40, .03, -.18, [.10, .22, .34], 0, .1)); return mergeGeometries(G); } // a bag, a book, a pair of sandals
export function cooler() { return mergeGeometries([box(.50, .30, .30, 0, .16, 0, W), box(.52, .06, .32, 0, .34, 0, [.92, .92, .90]), box(.44, .02, .03, 0, .42, 0, [.8, .8, .8]), box(.02, .10, .03, -.22, .38, 0, [.8, .8, .8]), box(.02, .10, .03, .22, .38, 0, [.8, .8, .8])]); }
// ---- boats of the river: a slim single scull with its oars, a wide rowing boat for hire, a pedal boat
function hull(L,B,H,c,inside,keel=-.12,blunt=0) {
  const N=14, scull=L>6, row=blunt>0;
  const w=t=>B/2*Math.max(0,1-Math.abs(t<0?t*(1-blunt):t)**2.3)**.72;
  // Join the floor to the actual inner chine on both sides. The stem
  // rakes forward above the waterline. The square stern gets a transom.
  const point=(i,j)=>{
    const t=2*i/N-1, ring=Math.min(j,6-j), top=H*(1+.22*t*t);
    const y=[top,H*.55,H*.118+keel*.78,keel][ring];
    const rake=(row && t<0 ? 0 : .22)*t**5*(top-y)/(top-keel);
    return [t*L*.5-rake,y,Math.sign(j-3)*w(t)*[1,.90,.52,0][ring],[1,.88,.72,.66][ring]];
  };
  const skin=sheet(N,6,point,c);
  const deck=sheet(N,2,(i,j)=>{
    const [x,y,z]=point(i,1);
    return [x,y,(1-j)*z,j===1?1:.82];
  },inside);
  const G=[skin,deck];
  if(!row && !scull)G.push(sheet(N,1,(i,j)=>point(i,j*6),inside));
  if(row){
    const p=[],colors=[],indices=[];
    for(let j=0;j<=6;j++){
      const [x,y,z,k]=point(0,j);
      p.push(x,y,z);colors.push(...c.map(v=>v*k));
      if(j>1)indices.push(0,j-1,j);
    }
    G.push(done(p,colors,indices));
  }
  if(scull || row)for(const side of [-1,1]){
    const first=scull ? 5 : 0;
    G.push(sheet(N-2*first,1,(i,j)=>{
      const [x,y,z]=point(i+first,6);
      return [x,y+(j ? .014 : -.012),side*(z+(j ? -.035 : .011))];
    },scull?[.095,.117,.135]:[.063,.10,.12]));
    if(scull)G.push(sheet(first,2,(i,j)=>{
      const [x,y,z]=point(i,6);
      return [side*x,y+(j===1 ? .012 : 0),(j-1)*z];
    },[.75,.77,.74]));
  }
  return G;
}
// Seat heights match the local row poses, whose hip contact is .18 m
// above the file origin. The oars turn about their pins separately.
export function scull(low=false, berthed=false) {
  const G=hull(7.9,.46,.20,[.78,.77,.72],[.30,.29,.27],low ? 0 : -.12);
  G.push(box(.34,.057,.30,.45,.137,0,[.094,.086,.071]));
  G.push(box(.18,.018,.29,-.255,.113,0,[.11,.12,.13]));
  if (!berthed) for (const s of [-1,1]) {
    G.push(box(.046,.038,.86,-.15,.212,s*.43,[.35,.35,.34]),
      rod(.029,.038,.21,-.15,.312,s*.825,[.22,.225,.23],6));
  }
  for (const x of [-2.55,2.55]) {
    G.push(box(.075,.015,.263,x,.229,0,[.76,.13,.04]));
  }
  return mergeGeometries(G);
}

export function rowBoat(low=false) {
  const G=hull(4.1,1.5,.52,[.335,.465,.485],[.34,.22,.12],low ? 0 : -.14,.25);
  for (const x of [-1.1,0,1.1]) {
    G.push(box(.30,.05,1.34-Math.abs(x)*.36,x,.42,0,[.42,.27,.14]));
  }
  for (const s of [-1,1]) {
    for(const x of [-.58,.50])G.push(rod(.031,.047,.15,x,.58,s*.72,[.22,.22,.205],6));
  }
  for (const x of [-.685,.395]) G.push(box(.25,.118,.42,x,.341,0,[.295,.19,.106]));
  return mergeGeometries(G);
}

// Shaft along local x, pin at the origin. The blade turns edge-on
// during recovery. Both oars of a boat use the same geometry.
export function oar(scull) {
  const wood=scull ? [.105,.113,.13] : [.48,.29,.13];
  const length=scull ? 2.72 : 2.53, grip=scull ? .76 : .67;
  const shaft=rod(.016,.027,length,0,0,0,wood,6).rotateZ(Math.PI/2)
    .translate(length*.5-grip,0,0);
  const tip=scull ? 1.91 : 1.80;
  return mergeGeometries([shaft,
    box(.17,.048,.048,-grip+.018,0,0,[.18,.165,.125]),
    box(.44,.182,.026,tip,0,0,scull ? [.78,.075,.032] : [.50,.31,.13]),
    box(.11,.054,.052,0,0,0,[.59,.59,.56])]);
}
export function pedalBoat(paint=W){
  const G=[], trim=[.70,.72,.70];
  for(const side of [-1,1]){
    G.push(...hull(3.2,.55,.42,paint,trim,-.12).map(g=>g.translate(0,0,side*.52)));
    for(const x of [-.92,.72])G.push(rod(.02,.02,1.3,x,1.12,side*.66,[.52,.54,.54],5));
  }
  G.push(box(1.7,.10,1.45,-.1,.44,0,paint),
    box(.12,.55,1.3,-.72,.74,0,trim,.22),box(.55,.10,1.3,-.42,.54,0,trim),
    box(.5,.32,.5,.75,.62,0,paint,-.35),box(2,.035,1.5,-.1,1.75,0,[.72,.67,.56]));
  const bar=[.24,.24,.235];
  G.push(box(.046,.046,1.2,.32,.997,0,bar));
  for(const side of [-1,1])G.push(
    box(.22,.046,.36,.417,.508,side*.36,bar),
    box(.039,.52,.039,.32,.735,side*.575,bar));
  return mergeGeometries(G);
}
// ---- a clump of reeds: narrow leaves that bend, a few with a plume; the copy colour browns them
export function reeds(seed = 0, n = 34) { const P = [], C = [], N = [], put = (a, r, lean, h, w, c0, c1) => { const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, dx = Math.cos(a + .6), dz = Math.sin(a + .6), sx = -dz * w, sz = dx * w; let p = null; for (let k = 0; k <= 3; k++) { const t = k / 3, b = lean * t * t, x = x0 + dx * b, z = z0 + dz * b, y = h * (t - .10 * lean * t * t), q = (1 - t * .92), c = c0.map((v, i) => v + (c1[i] - v) * t); const e = [[x - sx * q, y, z - sz * q], [x + sx * q, y, z + sz * q], c]; if (p) for (const v of [p[0], p[1], e[1], p[0], e[1], e[0]]) { P.push(...v); const top = v === e[0] || v === e[1]; C.push(...(top ? c : p[2])); N.push(dx * .35, .9, dz * .35); } p = e; } };
  for (let i = 0; i < n; i++) { const r = (q) => rnd(seed * 91 + i * 3.7 + q), h = 1.0 + r(.1) * 1.35; put(r(.2) * 6.283, Math.sqrt(r(.3)) * .62, .15 + r(.4) * .75, h, .026 + r(.5) * .020, [.050, .085, .020], [.17, .20, .062]); if (i % 6 === 0) put(r(.6) * 6.283, r(.7) * .4, .12, h + .5, .030, [.12, .12, .045], [.42, .33, .20]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.name = 'reeds'; return g; }
// ---- boats of the marina and of Jaffa Port, bow to the front (x), water at y = 0
const shell = (L, B, H, c, foot, blunt = .45, sheer = .32, flare = .75,N=16,M=8) => { const w = (t) => B / 2 * (t < 0 ? 1 - (1 - blunt * 1.6) * Math.pow(-t, 2.6) : Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), .62)); const top = (t) => H + sheer * Math.max(0, t) ** 2 + .06 * t * t, skin = sheet(N, M, (i, j) => { const t = -1 + 2 * i / N, s = j <= M / 2 ? -1 : 1, u = Math.abs(j - M / 2) / (M / 2), y = -.18 + (top(t) + .18) * Math.pow(u, 1.25); return [t * L / 2 + (t > .55 ? (u - .5) * L * .05 : 0), y, s * w(t) * (flare + (1 - flare) * u) * Math.min(1, Math.pow(u, .42)), y < .10 ? foot : 1]; }, c); const deck = (cd) => sheet(N, 2, (i, j) => { const t = -1 + 2 * i / N; return [t * L / 2 * .992, top(t) - .07, (j - 1) * w(t) * .97]; }, cd), stern = sheet(1, 4, (i, j) => { const s = (j / 2 - 1) * w(-1); return [-L / 2 + .01, i ? top(-1) : -.15, s * (i ? 1 : flare * .7)]; }, c); return { skin, deck, stern, w, top }; };
const house = (L, B, h, x, y, c, glass, rake = .35) => { const s = (k, dx, dz, q) => sheet(12, 1, (i, j) => { const a = i / 12 * 6.283, e = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), .2), v = q[j], t = 1 - .16 * v; return [x + Math.cos(a) * e * (L / 2 + dx) * t - v * rake * (Math.cos(a) > 0 ? h : 0), y + v * h, Math.sin(a) * e * (B / 2 + dz) * t]; }, k); const roof = sheet(12, 1, (i, j) => { const a = i / 12 * 6.283, e = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), .2) * (j ? .84 : 0); return [x + Math.cos(a) * e * L / 2 - (Math.cos(a) > 0 && j ? rake * h : 0), y + h + (j ? 0 : .05), Math.sin(a) * e * B / 2]; }, c); return [s(c, 0, 0, [0, 1]), s(glass, .015, .015, [.34, .80]), roof]; };
const wire = (a, b, t, c, faces = 4) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), g = new THREE.CylinderGeometry(t, t, l, faces, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d[0] / l, d[1] / l, d[2] / l))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return tint(g, c); };
const railing = (S, L, h, c, from = -.9, to = .97, faces = 4) => { const G = []; for (const s of [-1, 1]) { let p = null; for (let i = 0; i <= 7; i++) { const t = from + (to - from) * i / 7, q = [t * L / 2 * .98, S.top(t) + h, s * S.w(t) * .94]; G.push(wire([q[0], q[1] - h - .1, q[2]], q, .014, c, faces)); if (p) G.push(wire(p, q, .010, c, faces)); p = q; } } return G; };
const cover = (L, r, x, y, c) => sheet(10, 6, (i, j) => { const t = i / 10, a = j / 6 * 6.283, q = r * (.55 + .45 * Math.sin(t * 3.14)) * (1 + .12 * Math.sin(t * 25)); return [x - L / 2 + t * L, y + Math.sin(a) * q * 1.25, Math.cos(a) * q]; }, c);
export function yacht() {
  const S = shell(10, 3.15, 1.02, [.84, .84, .81], .16), al = [.62, .63, .63], dk = [.018, .026, .034], G = [S.skin, S.deck([.52, .44, .32]), S.stern, ...house(4.3, 1.85, .46, 1.0, 1.0, [.82, .82, .79], dk), box(2.5, .30, .35, -2.9, 1.06, .95, [.80, .80, .77]), box(2.5, .30, .35, -2.9, 1.06, -.95, [.80, .80, .77]), rod(.055, .075, 12.4, .7, 7.2, 0, al, 8), wire([.7, 2.15, 0], [-3.4, 2.3, 0], .05, al), cover(3.7, .17, -1.35, 2.42, [.035, .085, .22])];
  for (const y of [6.4, 9.6]) G.push(wire([.7, y, -.85], [.7, y, .85], .02, al));
  for (const s of [-1, 1]) G.push(wire([.4, 1.05, s * 1.42], [.7, 9.6, s * .85], .008, al), wire([.7, 9.6, s * .85], [.7, 13.1, 0], .008, al));
  G.push(wire([4.9, 1.35, 0], [.7, 13.2, 0], .022, [.70, .70, .68]), wire([-4.8, 1.0, 0], [.7, 13.3, 0], .008, al), ...railing(S, 10, .58, al, -.9, .97, 3));
  // Deck fittings on the close sailboat. The ends of the paired bows meet
  // the exact four corners of the bimini cloth and sink into the coamings.
  const blue = [.035, .085, .22], frame = [.46, .50, .51];
  const canvas = (i, j) => [-2.9 + (i/4-.5)*1.7, 2.35 + .20*Math.cos((j/4-.5)*2.6) - .06*(i/4-.5)**2, (j/4-.5)*2];
  G.push(sheet(4, 4, canvas, blue));
  for (const s of [-1,1]) for (const i of [0,4]) {
    const top = canvas(i, s === 1 ? 4 : 0);
    G.push(wire([-2.9 + (i-2)*.28, 1.17, s*.95], top, .021, frame));
  }
  // A helm mounted on a pedestal. Three diameters share a central boss.
  const rim = new THREE.TorusGeometry(.36, .019, 3, 14);
  rim.rotateY(Math.PI/2); rim.translate(-3.7, 1.5, 0);
  G.push(tint(rim, al), wire([-3.50,.94,0], [-3.50,1.5,0], .063, frame),
    wire([-3.74,1.5,0], [-3.45,1.5,0], .055, [.19,.21,.20]));
  for (let j = 0; j < 3; j++) {
    const a = j*Math.PI/3, z = Math.sin(a)*.36, h = Math.cos(a)*.36;
    G.push(wire([-3.7,1.5-h,-z], [-3.7,1.5+h,z], .012, al, 3));
  }
  // Fender ropes start at existing stanchions. The soft cylinders follow
  // the hull flare, with dark end caps and lighter centres.
  for (const i of [2,5]) for (const s of [-1,1]) {
    const t = -.9 + 1.87*i/7, x = t*4.9, h = S.top(t), z = S.w(t);
    const fender = (k,j) => {
      const y = h - [.62,.55,.15,.085][j];
      const u = Math.pow((y+.18)/(h+.18), .8);
      const side = s * (S.w(x/5)*(.75+.25*u)*Math.pow(u,.42) + .111);
      const r = j === 0 || j === 3 ? .026 : .105, a = k*Math.PI/3;
      return [x + Math.cos(a)*r, y, side + Math.sin(a)*r, r < .05 ? .21 : 1];
    };
    const eye = fender(0,3);
    G.push(sheet(6, 3, fender, [.70, .72, .74]),
      wire([x,h+.58,s*z*.94], [x,eye[1]-.015,eye[2]], .014, [.24,.22,.16], 3));
  }
  const g = mergeGeometries(G); g.name = 'yachts'; return g;
}
export function motorYacht() { const S = shell(8, 2.85, 1.05, [.86, .86, .84], .12, .56, .40), al = [.62, .63, .63], dk = [.014, .020, .028], G = [S.skin, S.deck([.70, .67, .60]), S.stern, ...house(3.3, 2.0, .92, .55, .98, [.84, .84, .82], dk, .85), box(2.2, .07, 2.0, -.75, 2.78, 0, [.84, .84, .82]), box(1.1, .34, 1.7, -2.9, 1.10, 0, [.72, .68, .58])]; for (const s of [-1, 1]) G.push(wire([-1.75, 1.0, s * .95], [-1.55, 2.75, s * .9], .03, al), wire([.2, 1.9, s * .85], [-.1, 2.75, s * .85], .03, al)); G.push(wire([-.9, 2.8, 0], [-1.2, 3.9, 0], .02, al), rod(.22, .22, .16, -.8, 2.92, 0, [.85, .85, .83], 10), ...railing(S, 8, .5, al, 0, .97)); for (const s of [-.42, .42]) G.push(box(.55, .62, .40, -4.05, .92, s, [.03, .035, .04], .12), box(.18, .8, .14, -4.1, .3, s, [.05, .05, .055])); const g = mergeGeometries(G); g.name = 'motorboats'; return g; }
export function fishingBoat() { const S = shell(9, 3.1, 1.22, [.045, .20, .42], .55, .50, .55, .70), wd = [.42, .30, .17], G = [S.skin, S.deck(wd), S.stern, ...house(1.9, 1.7, 1.55, .5, 1.15, [.80, .78, .72], [.018, .026, .034], .06), box(2.3, .09, 2.1, .45, 2.78, 0, [.035, .16, .34]), rod(.045, .06, 5.28, -.7, 3.76, 0, [.45, .33, .20]), wire([4.3, 1.70, 0], [-.7, 6.2, 0], .010, [.3, .3, .3]), wire([-4.3, 1.21, 0], [-.7, 6.2, 0], .010, [.3, .3, .3])]; for (const s of [-1, 1]) { let p = null; for (let i = 0; i <= 12; i++) { const t = -1 + 2 * i / 12, q = [t * 4.5 * .99, S.top(t) + .02, s * S.w(t)]; if (p) G.push(wire(p, q, .05, [.80, .77, .68])); p = q; } } G.push(sheet(8, 6, (i, j) => { const u = i / 8 - .5, v = j / 6 - .5, d = Math.max(0, 1 - 3.6 * (u * u + v * v)); return [-2.6 + u * 2.2, 1.2 + .55 * d + .05 * Math.sin(i * 5 + j * 3), v * 1.8]; }, [.055, .19, .13])); for (const [x, z, c] of [[-3.8, .7, [.62, .20, .03]], [-3.6, .1, [.62, .20, .03]], [-3.9, -.6, [.60, .58, .50]], [2.3, .3, [.50, .38, .04]]]) G.push(tint(new THREE.SphereGeometry(.17, 8, 6).translate(x, 1.36, z), c)); G.push(wire([-3.9, 1.2, .95], [-3.9, 3.3, .95], .04, [.42, .43, .43]), wire([-3.9, 1.2, -.95], [-3.9, 3.3, -.95], .04, [.42, .43, .43]), wire([-3.9, 3.3, -.95], [-3.9, 3.3, .95], .04, [.42, .43, .43])); const g = mergeGeometries(G); g.name = 'fishing boats'; return g; }

// Outside the marina the white deck, hull, wheelhouse and mast survive in
// the image. Sample those same curves on a smaller grid. Keep dimension,
// orientation and the waterline identical to the close models.
export function boatFar(kind,close=false) {
  const sail=kind==='sail',fish=kind==='fish';
  const shellArgs=sail?[10,3.15,1.02,[.84,.84,.81],.16,.45,.32,.75]:
    fish?[9,3.1,1.22,[.045,.20,.42],.55,.5,.55,.70]:
      [8,2.85,1.05,[.86,.86,.84],.12,.56,.40,.75];
  const H=shell(...shellArgs,close?10:6,close?4:2);
  const parts=[H.skin,H.stern,H.deck(fish?[.42,.30,.17]:[.65,.59,.48])];
  const w=sail?4.3:fish?1.9:3.3,d=sail?1.85:fish?1.7:2;
  const x=sail?1:fish?.5:.55, h=sail?1.46:fish?2.7:2.05;
  const al=[.61,.62,.62],blue=[.035,.085,.22],roof=[.84,.84,.81];
  // The mobile close silhouette shares the deck, beam, cabin height,
  // sheers and colours with the full kit but skips fine hardware.
  if(close) {
    const base=sail?1:fish?1.15:.98;
    parts.push(...house(w,d,h-base,x,base,fish?[.78,.76,.70]:roof,[.02,.035,.046],sail?.35:fish?.06:.6));
  } else {
    parts.push(box(w,h-.95,d,x,(h+.95)*.5,0,[.54,.58,.59]),
      box(w+.04,sail?.17:.36,d+.041,x,h-.21,0,[.044,.07,.088]),
      box(w+.13,.11,d+.13,x,h+.025,0,roof));
  }
  if(sail) {
    parts.push(rod(.063,.079,12.4,.7,7.2,0,al,close?6:4),
      box(3.89,.25,.22,-1.255,2.42,0,blue));
    if(close) {
      parts.push(wire([4.83,1.32,0],[.7,13.17,0],.018,al,3),
        wire([-4.77,1,0],[.7,13.24,0],.018,al,3));
      parts.push(sheet(2,3,(i,j)=>[-2.9+(i/2-.5)*1.7,2.35+.20*Math.cos((j/3-.5)*2.6)-.06*(i/2-.5)**2,(j/3-.5)*2],blue));
      for(const side of [-1,1]){
        parts.push(box(2.5,.30,.35,-2.9,1.06,side*.95,roof));
        for(const k of [-1,1])parts.push(wire([-2.9+k*.56,1.17,side*.95],[-2.9+k*.85,2.39,side],.027,al,3));
      }
    }
  } else if(fish) {
    parts.push(rod(.052,.067,5.28,-.7,3.76,0,[.48,.4,.31],4),
      box(2.3,.09,2.1,.45,2.78,0,[.035,.16,.34]));
    if(close){
      parts.push(wire([4.24,1.68,0],[-.7,6.2,0],.013,al,3),
        wire([-4.26,1.23,0],[-.7,6.2,0],.013,al,3));
      for(const side of [-1,1])parts.push(wire([-3.9,1.15,side*.95],[-3.9,3.3,side*.95],.043,al,3));
      parts.push(wire([-3.9,3.3,-.95],[-3.9,3.3,.95],.043,al,3),
        sheet(4,3,(i,j)=>{
          const u=i/4-.5,v=j/3-.5;
          return [-2.6+u*2.2,1.145+.55*Math.max(0,1-3.6*(u*u+v*v)),v*1.8];
        },[.055,.19,.13]));
    }
  } else {
    parts.push(box(2.2,.1,2,-.75,2.78,0,roof),
      box(.55,.68,1.2,-4.05,.92,0,[.04,.045,.05]),
      wire([-.9,2.8,0],[-1.2,3.9,0],.027,al));
    // Supports meet both the cabin and canopy even in the distant shape.
    for(const side of [-1,1])parts.push(
      wire([-1.75,1,side*.95],[-1.55,2.78,side*.9],.037,al,3),
      wire([.2,1.79,side*.78],[-.1,2.78,side*.85],.037,al,3));
  }
  if(close&&!fish) {
    for(const side of [-1,1]) {
      let last;
      for(const t of [-.82,-.24,.38,.77,.975]) {
        const deck=[t*shellArgs[0]*.5,H.top(t)-.04,side*H.w(t)*.946];
        const rail=[deck[0],deck[1]+.54,deck[2]];
        parts.push(wire(deck,rail,.023,al,3));
        if(last)parts.push(wire(last,rail,.019,al,3));
        last=rail;
      }
    }
  }
  const g=mergeGeometries(parts);
  g.name=(close?'harbour ':'distant ')+kind;
  return g;
}
