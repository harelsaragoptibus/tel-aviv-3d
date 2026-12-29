import {bindShape,geometryBinding} from './instance-bindings.mjs?v=143';
// What stands on the roofs. Three things for the whole town, drawn simply from afar and fully round the viewer:
// water heaters, stair houses and their plant rooms. And round the viewer only, worked out block by block as the
// view moves: parapet copings, pipes, vent stacks, condensers, aerials, dishes, pergolas, washing lines, pots, junk.
// What a roof carries follows from the age, the height and the use of the house. Image-based positions have priority, then estimates use the hash of the
// building number; the heaters turn to the south, the dishes to the south-west, as in the real town.
import { shadowShape } from './casters.mjs?v=143';
import * as THREE from 'three';
import { roofSeat, roofContacts, solarFinish } from './roof-mount.mjs?v=143';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { uploadInstances } from './dynamic-buffers.mjs?v=143';
import { hs, pick, area, inPoly, edgeD, boxOf, homeRoofs, stairSpan } from './roof-layout.mjs?v=143';

const R_HEAT = 105, R_ROOM = 130, R_KIT = 170, R_LOW = 120, R_CELL = 735, CELL = 150, SLOTS = 88, SLOT = 1500; // metres; R_LOW: pipes, vents and copings, too thin to be seen farther off; the last two: blocks held at once, and simple boxes in one block
const tone = (g, c) => { for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (g.index) g = g.toNonIndexed(); const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c, ry = 0) => tone(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c);
const cyl = (r0, r1, h, x, y, z, c, n = 10, open = false) => tone(new THREE.CylinderGeometry(r0, r1, h, n, 1, open).translate(x, y, z), c);
const Y = new THREE.Vector3(0, 1, 0), bar = (a, b, w, c, n = 4) => { // a straight member between two points
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length(), g = new THREE.CylinderGeometry(w, w, l, n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, D.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return tone(g, c); };
const quad = (p, c, both) => { const t = both ? [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0] : [0, 1, 2, 0, 2, 3], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.flatMap((i) => p[i])), 3)); g.computeVertexNormals(); return tone(g, c); };
const faces = (g, keep) => { const n = g.attributes.normal.array, p = g.attributes.position.array, c = g.attributes.color.array, P = [], N = [], C = []; for (let i = 0; i < p.length; i += 9) if (keep(n[i], n[i + 1], n[i + 2])) for (let k = 0; k < 9; k++) { P.push(p[i + k]); N.push(n[i + k]); C.push(c[i + k]); } const o = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), 3)); return o; };

// ---- the water heater: a glazed panel leaning to the south, the tank lying above its upper edge, an angle-iron stand, lagged pipes
function heaterKit() {
  const T = .64, W = .54, s = Math.sin(T), c = Math.cos(T), at = (x, v, h) => [x, .80 - v * s + h * c, .30 + v * c + h * s], P = []; // v down the slope, h out of the glass
  const slab = (x0, x1, v0, v1, h0, h1, k, thin) => { const g = thin ? new THREE.PlaneGeometry(x1 - x0, v1 - v0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, h1, (v0 + v1) / 2) : new THREE.BoxGeometry(x1 - x0, h1 - h0, v1 - v0).translate((x0 + x1) / 2, (h0 + h1) / 2, (v0 + v1) / 2); g.rotateX(T); g.translate(0, .80, .30); P.push(tone(g, k)); };
  slab(-W, W, -.98, .98, -.05, .03, 0x9aa0a2); slab(-W + .035, W - .035, -.945, .945, .02, .036, 0x141d2b, true); // case and absorber
  for (let i = 1; i < 7; i++) { const x = -W + i * 2 * W / 7; slab(x - .008, x + .008, -.93, .93, .036, .04, 0x33445c, true); } slab(-W + .035, W - .035, -.06, -.03, .036, .042, 0x7f888c, true); // the risers behind the glass, and the bar across it
  for (const x of [-W, W]) slab(x - .02, x + .02, -.98, .98, .03, .05, 0xb9bdbd); for (const v of [-.98, .98]) slab(-W, W, v - .02, v + .02, .03, .05, 0xb9bdbd);
  const ty = 1.62, tz = -.70, R = .285, tank = new THREE.LatheGeometry([[0, -.68], [.14, -.665], [.24, -.62], [R, -.55], [R, .55], [.24, .62], [.14, .665], [0, .68]].map(([r, y]) => new THREE.Vector2(r, y)), 12); tank.rotateZ(Math.PI / 2); tank.translate(0, ty, tz); P.push(tone(tank, 0xf2f1ec));
  for (const x of [-.38, .38]) P.push(tone(new THREE.CylinderGeometry(R + .008, R + .008, .035, 12, 1, true).rotateZ(Math.PI / 2).translate(x, ty, tz), 0xb4b6b2)); P.push(tone(new THREE.CylinderGeometry(.09, .09, .05, 8).rotateZ(Math.PI / 2).translate(.70, ty - .02, tz), 0x2c2e30)); // straps, the cover of the electric element
  const iron = 0x8d9190; for (const x of [-.44, .44]) P.push(bar([x, 0, tz - .22], [x, ty - .16, tz - .2], .022, iron), bar([x, 0, tz + .22], [x, ty - .16, tz + .2], .022, iron), bar([x, 0, 1.06], [x, .20, 1.06], .022, iron), bar([x, .17, 1.08], [x, 1.33, -.48], .02, iron), bar([x, .04, tz - .22], [x, .04, 1.06], .02, iron), bar([x, ty - .27, tz - .24], [x, ty - .27, tz + .24], .022, iron));
  P.push(bar([-.44, .1, tz - .22], [.44, ty - .35, tz - .21], .014, iron), bar([-.46, .16, 1.07], [.46, .16, 1.07], .02, iron));
  P.push(bar([.60, .24, 1.10], [.60, 1.36, -.42], .022, 0x5a5d5e, 5), bar([.60, 1.36, -.42], [.60, ty - .1, tz + .22], .022, 0x5a5d5e, 5), bar([-.60, 1.38, -.46], [-.60, ty + .1, tz + .22], .026, 0x26282a, 5), bar([.56, ty - .2, tz - .1], [.56, .06, tz - .34], .024, 0x26282a, 5), bar([.50, ty - .2, tz], [.50, .06, tz - .30], .02, 0xa8a49a, 5), bar([.56, .06, tz - .34], [-.3, .06, tz - .42], .024, 0x26282a, 5));
  const flat = [at(-W, -.98, .03), at(-W, .98, .03), at(W, .98, .03), at(W, -.98, .03)], inn = [at(-W + .05, -.93, .045), at(-W + .05, .93, .045), at(W - .05, .93, .045), at(W - .05, -.93, .045)];
  // The mid-distance jacket has a hexagonal section and flat end caps.
  const shell=tone(new THREE.CylinderGeometry(.281,.281,1.3,6).rotateZ(Math.PI/2).translate(0,ty,tz),0xefece6);
  // Keep the load path visible at middle distance. Short triangular
  // profiles carry the vessel and the lower corners of the absorber.
  const feet=[];
  for(const x of [-.44,.44]){
    feet.push(bar([x,0,tz-.18],[x,ty-.08,tz-.18],.045,iron,3),
      bar([x,0,tz+.18],[x,ty-.08,tz+.18],.04,iron,3),
      bar([x,.01,1.06],[x,.21,1.06],.045,iron,3),
      bar([x,.03,tz],[x,.04,1.1],.04,iron,3));
  }
  const far=mergeGeometries([quad(flat,0x898f93,true),quad(inn,0x18243a),shell,...feet]);
  // Farther away a single bright folded strip, as wide as the cylinder,
  // sits above the two faces of the panel. Keep the underside lighter
  // than its absorber so a row still reads correctly from the north.
  const a=.65,b=ty-.24,d=ty+.26;
  const distant=mergeGeometries([
    quad(flat,0x2a3950),quad(flat.slice().reverse(),0x8b9093),
    quad([[-a,b,tz+.23],[a,b,tz+.23],[a,d,tz],[-a,d,tz]],0xefece6),
    quad([[a,b,tz-.23],[-a,b,tz-.23],[-a,d,tz],[a,d,tz]],0xefece6)
  ]);
  return {near:mergeVertices(mergeGeometries(P)),far:mergeVertices(far),distant:mergeVertices(distant)};
}

// ---- the stair house. Its walls stretch with the size of the copy, its door and rims do not: each corner is an anchor on the unit box plus metres
function stairKit() {
  const near = [], far = [], put = (L, a, o, k, keep) => { let g = new THREE.BoxGeometry(1, 1, 1); g = tone(g, k); if (keep) g = faces(g, keep); const p = g.attributes.position, n = p.count, off = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = [p.getX(i) > 0 ? 1 : 0, p.getY(i) > 0 ? 1 : 0, p.getZ(i) > 0 ? 1 : 0]; p.setXYZ(i, a[0][s[0]], a[1][s[1]], a[2][s[2]]); for (let j = 0; j < 3; j++) off[i * 3 + j] = o[j][s[j]]; } g.setAttribute('aOff', new THREE.BufferAttribute(off, 3)); L.push(g); };
  const F = [-.5, .5], side = (x, y, z) => y === 0, up = (x, y) => y >= 0, front = (x, y, z) => z > .5, back = (x, y, z) => z < -.5, z1 = [.5, .5], z0 = [-.5, -.5], m = [0, 0], top = [1, 1], low = [0, 0];
  for (const L of [near, far]) { put(L, [F, [0, 1], F], [[0, 0], [0, 0], [0, 0]], 0xf6f6f6, side); put(L, [F, top, F], [[-.16, .16], [0, .15], [-.16, .16]], 0xffffff); put(L, [F, top, F], [[-.03, .03], [.15, .17], [-.03, .03]], 0xb8b6b0, (x, y) => y > .5);
    put(L, [F, top, F], [[-.006, .006], [-.16, 0], [-.006, .006]], 0x9d9d9b, side); // under the slab's edge it is always dark
    put(L, [m, low, z1], [[-.44, .44], [.10, 2.08], [.004, .012]], 0x4b5459, front); }
  const n = near; put(n, [F, low, F], [[-.015, .015], [0, .20], [-.015, .015]], 0x767676, side); // tar turned up the foot of the walls
  put(n, [m, low, z1], [[-.53, -.44], [.10, 2.16], [0, .05]], 0xcfcfcb); put(n, [m, low, z1], [[.44, .53], [.10, 2.16], [0, .05]], 0xcfcfcb); put(n, [m, low, z1], [[-.53, .53], [2.08, 2.17], [0, .05]], 0xcfcfcb); // door frame
  put(n, [m, low, z1], [[-.34, .34], [.28, .92], [.012, .02]], 0x424a4f, front); put(n, [m, low, z1], [[-.34, .34], [1.12, 1.9], [.012, .02]], 0x424a4f, front); put(n, [m, low, z1], [[.30, .38], [1.02, 1.07], [.012, .07]], 0xc9c9c4);
  put(n, [m, low, z1], [[-.62, .62], [0, .10], [0, .42]], 0xbdbbb4); put(n, [m, low, z1], [[-.70, .70], [2.24, 2.33], [0, .55]], 0xe6e6e2); put(n, [m, low, z1], [[.62, .76], [1.85, 1.99], [0, .10]], 0xd9d6c4); // step, little hood, lamp
  for (const [z, f, s] of [[z0, back, -1]]) { put(n, [m, top, z], [[-.55, .55], [-.95, -.42], [s * .012, s * .004]], 0x2e3437, f); for (let i = 0; i < 4; i++) put(n, [m, top, z], [[-.55, .55], [-.92 + i * .13, -.88 + i * .13], [s * .05, 0]], 0xb9bcba); put(n, [m, top, z], [[-.62, .62], [-1.02, -.95], [s * .07, 0]], 0xdededa); } // louvres
  for (const x of [-.22, .22]) put(n, [[-.5, -.5], [0, 1], m], [[-.10, -.06], [.1, .7], [x - .02, x + .02]], 0x6d7274); for (let i = 0; i < 8; i++) put(n, [[-.5, -.5], [i / 8, i / 8], m], [[-.10, -.07], [.30, .33], [-.2, .2]], 0x6d7274); // iron rungs to its own roof
  put(n, [[.3, .3], top, [-.3, -.3]], [[-.06, .06], [.15, .85], [-.06, .06]], 0xb2b2ae); put(n, [[.3, .3], top, [-.3, -.3]], [[-.11, .11], [.85, .92], [-.11, .11]], 0x8d8f8e); put(n, [[-.28, -.28], top, [.2, .2]], [[-.25, .25], [.15, .34], [-.25, .25]], 0xa9aaa6);
  put(n, [[.5, .5], [0, 1], [.42, .42]], [[0, .08], [.05, 0], [-.04, .04]], 0xc4c4be); // At a few pixels the door and cap disappear but the room keeps its
  // full height, its darker foot and the colour of the bitumen top.
  // The roof edge, louvre and the two door panels stay readable
  // in the phone version, without individual slats or iron steps.
  put(far,[m,top,z0],[[-.55,.55],[-.95,-.42],[-.04,-.02]],0x303a3e,back);
  for(const y of [-.85,-.67,-.49])put(far,[m,top,z0],[[-.55,.55],[y,y+.07],[-.062,-.05]],0x9fa19f,back);
  for(const y of [.23,1.12])put(far,[m,low,z1],[[-.36,.36],[y,y+.75],[.02,.03]],0x636863,front);
  put(far,[m,low,z1],[[-.65,.65],[2.16,2.28],[0,.49]],0xcac9c2,up);
  put(far,[[.3,.3],top,[-.3,-.3]],[[-.08,.08],[.15,.81],[-.08,.08]],0xa9aba7,up);
  const distant=[];
  put(distant,[F,[0,1],F],[m,[0,.16],m],0xe8e8e6,side);
  put(distant,[F,top,F],[m,[.16,.16],m],0xbcbab4,(x,y)=>y>.5);
  for(const pieces of [near,far,distant]){
    const geo=pieces[0],c=geo.attributes.color,pos=geo.attributes.position;
    for(let i=0;i<c.count;i++)if(pos.getY(i)===0)
      c.setXYZ(i,c.getX(i)*.69,c.getY(i)*.67,c.getZ(i)*.65);
  }
  return {near:mergeVertices(mergeGeometries(near)),far:mergeVertices(mergeGeometries(far)),distant:mergeVertices(mergeGeometries(distant))};
}

// ---- small things, in metres, standing on y = 0
function kits() {
  const g = {}, W = 0xffffff, steel = 0x9aa0a2;
  g.para = mergeGeometries([box(1, .76, .15, 0, .38, .085, 0xf4f4f4), box(1, .055, .25, 0, .785, .075, 0xe2e1dc)]); // the inner half of the parapet and its coping; the front of it is at z = 0, looking out to -z
  const fan = (x, y, z, r) => [tone(new THREE.CircleGeometry(r, 14).translate(x, y, z), 0x24282a), tone(new THREE.RingGeometry(r * .93, r * 1.04, 14).translate(x, y, z + .008), 0xa7abab), box(r * 1.9, .012, .01, x, y, z + .012, 0x8a8f90), box(.012, r * 1.9, .01, x, y, z + .012, 0x8a8f90)];
  g.cond = mergeGeometries([box(.86, .60, .33, 0, .42, 0, W), ...fan(-.12, .42, .167, .235), box(.10, .4, .008, .34, .45, .168, 0x9b9f9f), box(.05, .12, .42, -.3, .06, 0, 0x54585a), box(.05, .12, .42, .3, .06, 0, 0x54585a), bar([.43, .3, -.05], [.62, .05, -.1], .022, 0x202224, 4), bar([.62, .05, -.1], [1.0, .05, -.5], .022, 0x202224, 4)]);
  const top = (x, r) => [tone(new THREE.CircleGeometry(r, 16).rotateX(-Math.PI / 2).translate(x, 1.665, 0), 0x202426), tone(new THREE.CylinderGeometry(r * 1.05, r * 1.05, .10, 16, 1, true).translate(x, 1.65, 0), 0xc2c5c4), box(r * 1.9, .015, .02, x, 1.675, 0, 0x8a8f90), box(.02, .015, r * 1.9, x, 1.675, 0, 0x8a8f90)], grille = []; for (let i = 0; i < 9; i++) grille.push(box(2.0, .03, .02, 0, .42 + i * .125, .772, 0x7b8183)); // a chiller
  g.hvac = mergeGeometries([box(2.3, 1.35, 1.5, 0, .92, 0, W), box(2.35, .22, 1.55, 0, .13, 0, 0x6a6f71), ...top(-.56, .47), ...top(.56, .47), box(2.0, 1.12, .01, 0, .92, .757, 0x4a5053), ...grille]);
  g.pipe = mergeGeometries([tone(new THREE.CylinderGeometry(.034, .034, 1, 6, 1, true).rotateZ(Math.PI / 2).translate(0, .11, 0), W), box(.03, .09, .14, -.32, .045, 0, 0x8f8d86), box(.03, .09, .14, .32, .045, 0, 0x8f8d86)]);
  g.vent = mergeGeometries([cyl(.055, .055, 1, 0, .5, 0, W, 8, true), cyl(.10, .08, .07, 0, 1.03, 0, 0xc9c9c4, 8), cyl(.11, .15, .07, 0, .035, 0, 0x55575a, 8)]);
  g.cube = box(1, 1, 1, 0, .5, 0, W);
  const m = [cyl(.018, .026, 3.6, 0, 1.8, 0, 0x8f9396, 5)]; for (let i = 0; i < 7; i++) m.push(box(.95 - i * .09, .014, .014, 0, 3.32, -.6 + i * .2, 0xb4b8b9)); m.push(box(.018, .018, 1.35, 0, 3.32, 0, 0xb4b8b9)); for (let i = 0; i < 4; i++) m.push(box(.5, .012, .012, 0, 2.55 + i * .12, .06, 0xb4b8b9)); for (const [x, z] of [[1.1, .5], [-1.1, .5], [0, -1.2]]) m.push(bar([0, 2.3, 0], [x, .05, z], .006, 0x6c7072, 3)); g.mast = mergeGeometries(m);
  const bowl = new THREE.SphereGeometry(.62, 14, 3, 0, 6.2832, 0, .72).translate(0, -.47, 0), inner = bowl.clone(); { const i = inner.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 2]; i[k + 2] = t; } inner.computeVertexNormals(); }
  g.dish = mergeGeometries([...[bowl, inner].map((q, k) => tone(q.rotateX(Math.PI).rotateX(1.0).translate(0, 1.02, .05), k ? 0xe9e9e5 : 0xd3d3ce)), bar([0, 0, -.05], [0, 1.0, -.05], .025, 0x7c8184, 6), bar([0, .82, .12], [0, 1.33, .52], .011, 0x7c8184, 4), box(.06, .06, .10, 0, 1.33, .52, 0xe6e6e0), box(.34, .03, .34, 0, .015, -.05, 0x77797a)]); // looks along +z and up
  const pg = []; for (const x of [-1.9, 1.9]) for (const z of [-1.3, 1.3]) pg.push(box(.10, 2.3, .10, x, 1.15, z, W)); for (const z of [-1.3, 1.3]) pg.push(box(4.4, .15, .07, 0, 2.37, z, W)); for (let i = 0; i < 15; i++) pg.push(box(.05, .10, 3.1, -2.03 + i * .29, 2.49, 0, 0xf2f2f2)); g.pergola = mergeGeometries(pg);
  const tb = [cyl(.48, .48, .035, 0, .73, 0, W, 14), cyl(.03, .03, .72, 0, .36, 0, 0xbfc1c0, 6), cyl(.24, .26, .03, 0, .015, 0, 0xbfc1c0, 10)]; for (const [a, r] of [[.4, .82], [2.6, .9], [4.4, .78]]) { const c = Math.cos(a), s = Math.sin(a), q = []; q.push(box(.42, .035, .42, 0, .44, 0, W), box(.42, .42, .03, 0, .66, -.21, W)); for (const x of [-.18, .18]) for (const z of [-.18, .18]) q.push(box(.03, .44, .03, x, .22, z, 0xe2e2df)); for (const k of q) { k.rotateY(Math.atan2(-c, -s)); k.translate(c * r, 0, s * r); tb.push(k); } } g.table = mergeGeometries(tb);
  const ln = []; for (const x of [-1.25, 1.25]) ln.push(cyl(.02, .02, 1.75, x, .875, 0, steel, 5), box(.03, .03, .9, x, 1.72, 0, steel), box(.05, .03, .7, x, .015, 0, steel)); for (const z of [-.4, -.13, .13, .4]) ln.push(box(2.5, .006, .006, 0, 1.735, z, 0xd9dcdc)); const cl = [0xf1f0ec, 0x35506e, 0xb14a45, 0xe8e4d8, 0x5d7f86, 0xd9b36a, 0xf4f3ef, 0x474a55, 0xc7d3da]; let ci = 0; for (const [z, L] of [[-.4, [[-1.05, .75, .95], [-.2, .5, .62], [.4, .7, 1.05]]], [-.13, [[-.9, .45, .6], [-.35, .38, .55], [.5, .55, .7]]], [.4, [[-1.1, .55, .68], [-.3, .85, 1.0], [.72, .4, .55]]]]) for (const [x, w, h] of L) ln.push(quad([[x, 1.73, z], [x + .02, 1.73 - h, z + .05], [x + w - .03, 1.74 - h, z - .03], [x + w, 1.73, z]], cl[ci++], true)); g.wash = mergeGeometries(ln);
  const pot = [], leaf = (x, y, z, r, c) => { const q = new THREE.IcosahedronGeometry(r, 2), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = .66 + .55 * hs(Math.round(p.getX(i) * 90) + Math.round(p.getY(i) * 70) * 7, Math.round(p.getZ(i) * 80)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.15, p.getZ(i) * k); } return tone(q.translate(x, y, z), c); }; pot.push(cyl(.22, .16, .38, -.45, .19, 0, 0xa9674a, 9), leaf(-.45, .66, 0, .34, 0x4f6b35), box(.8, .34, .3, .4, .17, .05, 0xd4cfc2), leaf(.18, .52, .05, .25, 0x5d7a3d), leaf(.52, .56, .05, .28, 0x456030), leaf(.72, .47, .02, .2, 0x6e8646), cyl(.15, .11, .27, .05, .135, -.5, 0x53514e, 8), leaf(.05, .5, -.5, .24, 0x3f5a2c)); g.pots = mergeGeometries(pot);
  g.junk = mergeGeometries([box(2.1, .05, .22, 0, .05, 0, 0x9c8468), box(1.9, .05, .2, .1, .10, .08, 0xb09a7c), box(2.0, .04, .25, -.05, .145, -.05, 0x8a7358, .08), box(.55, .42, .4, 1.35, .21, .5, 0x6f7f8c, .3), box(.5, .36, .5, -1.0, .18, .75, 0xb9b3a5, -.2), cyl(.17, .14, .32, -.3, .16, .7, 0xe5e3dc, 9), tone(new THREE.CylinderGeometry(.05, .05, 1.6, 6).rotateZ(Math.PI / 2).rotateY(.5).translate(.3, .05, .75), 0xc7c9c8)]);
  g.tank = mergeGeometries([cyl(.52, .52, 1.05, 0, .92, 0, W, 14), cyl(.16, .5, .16, 0, 1.52, 0, 0xf0f0f0, 14), cyl(.16, .16, .07, 0, 1.63, 0, 0xd8d8d8, 8), ...[.62, .92, 1.22].map((y) => tone(new THREE.CylinderGeometry(.535, .535, .035, 14, 1, true).translate(0, y, 0), 0xe6e6e6)), box(1.15, .08, 1.15, 0, .36, 0, 0x8c8f8f), ...[[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([x, z]) => box(.06, .34, .06, x, .17, z, 0x7f8383))]);
  const pv = []; for (let i = 0; i < 4; i++) pv.push(box(1.0, .04, 1.95, -1.545 + i * 1.03, 0, 0, 0xaeb4b8), box(.95, .01, 1.9, -1.545 + i * 1.03, .022, 0, 0x16233d)); for (let i = 0; i < 4; i++) for (const z of [-.63, -.32, 0, .32, .63]) pv.push(box(.94, .004, .012, -1.545 + i * 1.03, .029, z, 0x3d5276)); const q = mergeGeometries(pv).rotateX(.26); q.translate(0, .50, 0); g.pv = mergeGeometries([q, ...[-1.5, 1.5].flatMap((x) => [bar([x, 0, -.8], [x, .7, -.8], .02, steel), bar([x, 0, .8], [x, .28, .8], .02, steel)])]);
  return g; }
const CAPS = { heat: 1400, room: 520, para: 6500, cond: 1800, hvac: 260, pipe: 4200, vent: 1600, cube: 1500, mast: 260, dish: 520, pergola: 160, table: 200, wash: 160, pots: 420, junk: 320, tank: 160, pv: 700 };
const FLAT = new Set(['para', 'pipe', 'vent', 'dish', 'mast', 'pots', 'heat', 'room']); // too small to throw a shadow worth its price; for heaters and stair houses the simple copies throw it, near and far
const LOW = new Set(['para', 'pipe', 'vent']), HIGH = new Set(['mast', 'dish', 'pergola', 'wash', 'tank']); // HIGH: what shows over the parapet from the street

// a named building drawn as one plain block, with nothing of its own on top (civic.js, kirya.js and the rest build domes, ramps and stacks)
const block = (b) => !b.lm || !b.tw?.shell && b.vols && b.vols.length === 1 && b.vols[0].variant === 11 && !b.vols[0].p1 && b.h > 5 && b.h < 40 && !/church|synagogue|mosque|ramps|power|planetarium|square|station|dellal/i.test(b.lm);

// ctx: { world, Lit, grain(mat), lowq, chunked(mesh, cell, reach), chunks, list, heaters, rooms: from the workers [x, h, y, size, turn, height, building], plant: rooms of kinds.js [x, h, y, turn, w, height, d, building], wall(b) -> plaster colour, tiled(b), pitched: halls with a roof of their own, tick }
export async function createRooftops(ctx) {
  const { world, Lit, lowq, list, heaters, rooms } = ctx, eye = { value: new THREE.Vector3(1e9, 1e9, 1e9) }, o = new THREE.Object3D(), col = new THREE.Color(), lin = (k) => new THREE.Color(k).toArray();
  const mat = (x, h, y, a, sx = 1, sy = 1, sz = 1) => { o.position.set(x, h, -y); o.rotation.set(0, a, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix; };
  const vary = (m, R, slice) => { // R: a copy nearer than this to the eye is left to the full model; slice: rims keep their metres
    const was = m.onBeforeCompile, own = m._own; m.onBeforeCompile = (sh, r) => { if (own) own.call(m, sh, r); sh.uniforms.uRtEye = eye; sh.vertexShader = 'uniform vec3 uRtEye;' + (slice ? ' attribute vec3 aOff;' : '') + '\n' + sh.vertexShader; void was;
      if (slice) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += aOff / vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));');
      if (R) sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n if (distance(instanceMatrix[3].xyz, uRtEye) < ${R.toFixed(1)}) gl_Position = vec4(2., 2., 2., 1.);`); };
    const key = 'rt' + R + (slice ? 's' : '') + (own ? own.toString().length : ''), all = m.customProgramCacheKey; m.customProgramCacheKey = function () { return key + all.call(this); }; return m; };

  // The detailed roof pass runs after the worker jobs. Some footprints
  // now carry a hip, sawtooth or barrel roof. Drop the original flat-roof
  // plan before creating any instances, including its stair enclosures.
  const onFlat=i=>{
    const b=list[i];
    if(!b||b.hidden||b.onRoad||b.roofed||ctx.pitched.has(b)){
      if(b)b.hot=undefined;
      return false;
    }
    return true;
  };
  let hKept=0,rKept=0;
  for(const item of heaters)if(onFlat(item[5]))heaters[hKept++]=item;
  for(const item of rooms)if(onFlat(item[6]))rooms[rKept++]=item;
  heaters.length=hKept;rooms.length=rKept;
  // ---- the roofs the workers do not plan: set-back top floors, and offices and halls without a known use
  const tops = [], stat = {}; let done = 0;
  for (const b of list) { if (++done % 6000 === 0) await ctx.tick(); if (!b.pts || b.onRoad || b.hidden || !block(b) || b.vols && !b.lm || b.listed || b.oldTown || b.roofed || ctx.pitched.has(b)) continue; const home = (b.contextHome || b.style >= 1 && b.style <= 5) && !b.nohome;
    if (b.top && home) { const A = Math.abs(area(b.top.ring)); if (A > 60 && b.h < 45) tops.push({ b: { i: b.i, box: null, pts: b.top.ring, floors: Math.max(3, b.floors), style: b.style, collectors:ctx.readings?.get(b.i), src: b }, h: b.top.y1, A }); }
    else if (home && ctx.tiled(b)) { const A = Math.abs(area(b.pts)); if (A > 70 && b.h < 45) tops.push({ b: { i: b.i, box: b.box, pts: b.pts, floors: b.floors, style: b.style, collectors:ctx.readings?.get(b.i), src: b }, h: b.roofY ?? b.h, A }); } // red-brown, but flat
    else if ((!home || b.lm) && b.h > 6 && !b.plant) { const P = b.pts, A = Math.abs(area(P)); if (A < 160) continue; const q = b.box || (b.box = boxOf(P)), s = Math.min(3.2 + hs(b.i, 520) * 2.4, q.hu * .6, q.hv * .8), h = b.style === 6 && b.h > 55 ? 0 : b.lm ? b.vols[0].ry ?? b.vols[0].y1 : b.roofY ?? b.h; if (!h) continue; for (const [u, v] of [[0, 0], [.35, 0], [-.35, .1], [.2, .3]]) { const x = q.x + u * q.hu * q.ux - v * q.hv * q.uy, y = q.y + u * q.hu * q.uy + v * q.hv * q.ux; if (inPoly(x, y, P) && edgeD(x, y, P) > s * .85) { rooms.push([x, h, y, s, Math.atan2(q.uy, q.ux), 2.6 + hs(b.i, 521) * 1.2, b.i]); break; } } } }
  if (tops.length) { const q = homeRoofs(tops); heaters.push(...q.heaters); rooms.push(...q.rooms); for (const { b } of tops) b.src.hot = b.hot; } stat.tops = tops.length; await ctx.tick();

  const byB = new Map(), G = new Map(), KIT = lowq ? null : kits(), H = heaterKit(), S = stairKit(), key = (x, y) => Math.floor(x / CELL) * 1009 + Math.floor(y / CELL), cellOf = (x, y) => { const k = key(x, y); let c = G.get(k); if (!c) G.set(k, (c = { k, x: (Math.floor(x / CELL) + .5) * CELL, y: (Math.floor(y / CELL) + .5) * CELL, b: [], heat: [], room: [], items: null, slot: -1 })); return c; };
  // ---- stair houses take the colour of their house; the door looks at the wider part of the roof
  const wallOf = (b) => ctx.wall(b), R = []; for (const [x, h, y, s, a, up, i] of rooms) { const b = list[i], r = (k) => hs(i, k + 540), [sx,sz] = stairSpan(i,s); R.push([x, h, y, a, sx, Math.max(2.45, up + .3), sz, b, r]); } for (const [x, h, y, a, sx, up, sz, i] of ctx.plant) R.push([x, h, y, a, sx, Math.max(2.5, up), sz, list[i], (k) => hs(i + Math.round(x), k + 560)]);
  rooms.length = ctx.plant.length = 0;
  const RM = new Float32Array(R.length * 16), RC = new Float32Array(R.length * 3); R.forEach(([x, h, y, a, sx, up, sz, b, r], i) => { const P = b.top && b.top.ring || b.split && b.split.ring || b.pts, ahead = (t) => { const px = x + Math.sin(t) * (sz / 2 + 1.1), py = y - Math.cos(t) * (sz / 2 + 1.1); return inPoly(px, py, P) ? edgeD(px, py, P) : -1; }; if (ahead(a + Math.PI) > ahead(a) + (r(3) - .5)) a += Math.PI; mat(x, h, y, a, sx, up, sz).toArray(RM, i * 16); RM[i*16+3]=roofSeat(b);
    const w = wallOf(b), g = r(4), k = .90 + .12 * r(5); (g < .16 ? [.42, .41, .39] : g < .3 ? [.76, .74, .69] : w).forEach((v, j) => { RC[i * 3 + j] = v * k; }); let L = byB.get(b.i); if (!L) byB.set(b.i, (L = [])); L.push([x, y, a, sx, sz, h + up]); cellOf(x, y).room.push(i); if (i % 4000 === 0) o.updateMatrix(); });
  await ctx.tick();
  const HM = new Float32Array(heaters.length * 16), HC = new Float32Array(heaters.length * 3); stat.imageUnits=0; heaters.forEach(([x, h, y, a, score, id], i) => { if(score)stat.imageUnits++; const r = (k) => hs(i, k + 580), s = .94 + .14 * r(1), k = r(2) < .2 ? .74 + .1 * r(3) : .9 + .1 * r(3); mat(x, h, y, a + (score?0:(r(4) - .5) * .06), s, s, s).toArray(HM, i * 16); HM[i*16+3]=roofSeat(list[id]); HC.set([k, k * (r(2) < .2 ? .97 : 1), k * (r(2) < .2 ? .9 : .99)], i * 3); cellOf(x, y).heat.push(i); });
  await ctx.tick();
  const field = (kit, m, M4, C, cell, reach) => {
    const f = new THREE.InstancedMesh(kit.far, m, 0);
    f.count=C.length/3;
    f.instanceMatrix=new THREE.InstancedBufferAttribute(M4,16);
    f.instanceColor=new THREE.InstancedBufferAttribute(C,3);
    f.castShadow=true;
    for (const q of ctx.chunked(f, cell, reach)) {
      const levels={far:q.geometry,distant:lowq?kit.distant:geometryBinding(q,kit.distant)};
      q.userData[kit===H?'collectors':'stairRooms']=levels;
      ctx.roofShade?.add(q,kit===H);
      if (!lowq) shadowShape(q, pass => pass === 'near' ? null : levels.distant);
      q.receiveShadow = !lowq;
      q.raycast = () => {};
    }
    f.dispose();
  };
  field(H, vary(solarFinish(new Lit({ vertexColors: true, roughness: .5 })), lowq ? 0 : R_HEAT), HM, HC, 340, lowq?1040:1580);
  await ctx.tick();
  field(S, vary(ctx.grain(new Lit({ vertexColors: true })), lowq ? 0 : R_ROOM, true), RM, RC, 420, lowq?2400:4000);
  await ctx.tick();
  stat.heaters = heaters.length; stat.rooms = R.length; const nHeat = heaters.length; heaters.length = 0; for (const c of G.values()) c.tall = 0;
  if (lowq) return { stat, tick() {} };

  // ---- round the viewer
  const N = {}, plain = new Lit({ vertexColors: true, roughness: .72 }), plaster = ctx.grain(new Lit({ vertexColors: true })), mesh = (k, geo, m) => { const q = new THREE.InstancedMesh(geo, m, CAPS[k]); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPS[k] * 3).fill(1), 3); q.count = 0; q.frustumCulled = false; q.castShadow = !FLAT.has(k); q.receiveShadow = true; q.raycast = () => {}; q.matrixAutoUpdate = false; q.userData.compact = true; q.userData.kind = 'rooftop'; world.add(q); N[k] = q; };
  mesh('heat', H.near, solarFinish(new Lit({ vertexColors: true, roughness: .42 }))); mesh('room', S.near, vary(ctx.grain(new Lit({ vertexColors: true })), 0, true)); for (const k in KIT) mesh(k, KIT[k], k === 'para' || k === 'cube' ? plaster : plain);
  const hotContact=roofContacts(world,N.heat,false),roomContact=roofContacts(world,N.room,true);
  const farMat = vary(new Lit({ vertexColors: true }), R_KIT), slots = [], unit = faces(KIT.cube, (x, y) => y >= 0); for (let i = 0; i < SLOTS; i++) { const q = bindShape(new THREE.InstancedMesh(unit, farMat, SLOT)); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SLOT * 3), 3); q.count = 0; q.boundingSphere = new THREE.Sphere(); q.receiveShadow = true; q.castShadow = false; q.raycast = () => {}; q.matrixAutoUpdate = false; q.visible = false; q.userData.kind = 'rooftop'; world.add(q); slots.push({ q, c: null }); }
  done = 0; for (const b of list) { if (++done % 12000 === 0) await ctx.tick(); if (b.pts && !b.onRoad && !b.hidden && block(b) && !b.oldTown && b.h > 2.6 && !b.roofed && !ctx.pitched.has(b) && !(b.listed && b.listed.make)) cellOf(b.cx, b.cy).b.push(b); }

  function furnish(b, add, slab) { // add(kit, matrix, colour); slab(matrix, colour): what is drawn of it from afar
    const all = b.vols ? b.vols.filter((v) => v.pts && !(v.y0 >= v.y1)) : null; if(!all){
      level(b,null,b.top?[b.top.ring]:[],0,add,slab);
      if(b.top)level(b,{pts:b.top.ring,y1:b.top.y1},[],1,add,slab);
      return;
    }
    if (all.length > 24) return; all.forEach((v, i) => { if (v.crown || v.p1) return; const y = v.ry ?? v.y1; level(b, v, all.filter((q) => q !== v && q.y1 > y + .3).map((q) => q.pts), i, add, slab); }); }
  function level(b, vol, over, li, add, slab) { // one flat roof of the house; over: outlines of what rises above it
    const levels = vol && [vol], P = vol ? vol.pts : b.pts, A = Math.abs(area(P)); if (A < 28 || P.length > 90) return;
    const y = levels ? levels[0].ry ?? levels[0].y1 : b.roofY ?? b.h, edge = !levels && b.h - y > .5 || levels && levels[0].y1 - y > .5, st = b.style, home = (b.contextHome || st >= 1 && st <= 5) && !b.nohome && !b.vols, r = (k) => hs(b.i + li * .37, k + 1200), q = levels ? boxOf(P) : b.box || (b.box = boxOf(P)), th = Math.atan2(q.uy, q.ux), old = (b.year || 1962) < 1985, fresh = b.redone || (b.facts & 2) || st === 5 || (b.year || 0) > 1998, F = Math.max(1, b.floors), wall = wallOf(b);
    if (edge) { const cc = P.reduce((s, a, i) => { const c = P[(i + 1) % P.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0) > 0 ? 1 : -1, w = wall.map((v) => v * .97); for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < .3 || b.br && b.br.has(i)) continue; add('para', mat((a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2, Math.atan2(c[1] - a[1], c[0] - a[0]) + (cc > 0 ? Math.PI : 0), l + (l > 1.2 ? .02 : 0), 1, 1), w); } }
    const occ = []; for (const h of b.hot || []) occ.push([h[0], h[1], 1.41]); for (const [x, z, , sx, sz] of byB.get(b.i) || []) occ.push([x, z, Math.hypot(sx, sz) / 2 + .15]); for (const u of b.plant || []) occ.push([q.x + u[0] * q.ux - u[1] * q.uy, q.y + u[0] * q.uy + u[1] * q.ux, Math.max(u[2], u[3]) + .3]); if ((b.plant || []).some((u) => u[2] > q.hu * .95)) return; // covered with solar panels
    const at = (u, v) => [q.x + u * q.ux - v * q.uy, q.y + u * q.uy + v * q.ux], room = b.top && !vol ? null : byB.get(b.i)?.[0], clear = (x, z, d) => inPoly(x, z, P) && edgeD(x, z, P) > d && !over.some((o) => inPoly(x, z, o) || edgeD(x, z, o) < d), free = (x, z, d, e = d) => clear(x, z, e) && !occ.some((k) => Math.hypot(k[0] - x, k[1] - z) < k[2] + d);
    let seed = li * 97; const place = (d, tries = 7, e = d) => { for (let t = 0; t < tries; t++) { const n = seed++, u = (hs(b.i, n * 2 + 1301) - .5) * 2 * q.hu * .92, v = (hs(b.i, n * 2 + 1302) - .5) * 2 * q.hv * .92, [x, z] = at(u, v); if (free(x, z, d, e)) { occ.push([x, z, d]); return [x, z]; } } return null; };
    const rim = (d) => { for (let t = 0; t < 6; t++) { const n = seed++, i = Math.floor(hs(b.i, n + 1501) * P.length), a = P[i], c = P[(i + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 2) continue; const k = .12 + .76 * hs(b.i, n + 1601), tx = (c[0] - a[0]) / l, ty = (c[1] - a[1]) / l, x = a[0] + tx * l * k - ty * d, z = a[1] + ty * l * k + tx * d; if (free(x, z, .35, d * .8)) { occ.push([x, z, .5]); return [x, z, Math.atan2(ty, tx)]; } } return null; };
    const run = (x0, z0, x1, z1, c, w = 1) => { const l = Math.hypot(x1 - x0, z1 - z0); if (l < .5 || !clear((x0 + x1) / 2, (z0 + z1) / 2, .15) || !clear(x1, z1, .1)) return false; const m = Math.max(1, Math.round(l / 6)); for (let j = 0; j < m; j++) { const t = (j + .5) / m; add('pipe', mat(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, Math.atan2(z1 - z0, x1 - x0), l / m, w, w), c); } return true; }, bend = (x0, z0, x1, z1, c, w) => { const u = (x1 - x0) * q.ux + (z1 - z0) * q.uy, xm = x0 + u * q.ux, zm = z0 + u * q.uy; if (run(x0, z0, xm, zm, c, w)) run(xm, zm, x1, z1, c, w); };
    const PIPE = [[.62, .62, .60], [.035, .036, .04], [.30, .29, .27], [.26, .13, .08], [.75, .74, .70]], GREY = [.52, .51, .48];
    // water: from groups of heaters to the stair house, or to the edge where the old risers come up the wall
    const hot = b.top && !vol ? [] : b.hot || []; for (let j = 0; j < Math.min(5, hot.length); j++) { const h = hot[Math.floor(j * hot.length / Math.min(5, hot.length))], c = PIPE[Math.floor(r(20 + j) * 3)]; if (room && r(30 + j) < .7) { bend(h[0], h[1] + .9, room[0], room[1], c); if (r(35 + j) < .6) bend(h[0] + .12, h[1] + 1.02, room[0] + .12, room[1] + .12, PIPE[1]); } else { const e = rim(.35); if (e) bend(h[0], h[1] + .9, e[0], e[1], c); } }
    // outdoor units: single on old houses, in rows on newer and on offices
    if (home || b.nohome || st >= 6) { const n = home ? Math.min(12, Math.round(F * A / (fresh ? 210 : 420) * (.35 + r(1)))) : Math.min(26, Math.round(A * Math.min(F, 8) / 190 * (.5 + r(1)))), row = fresh || !home ? 5 : 2; let k = 0; for (let g = 0; g < 7 && k < n; g++) { const m = Math.min(n - k, 1 + Math.floor(hs(b.i, g + 1701) * row)), p = place(.55 * m + .1, 7, .8); if (!p) continue; const a = th + (r(40) < .5 ? 0 : Math.PI / 2) + (r(41) < .5 ? Math.PI : 0), dx = Math.cos(a), dy = Math.sin(a), grey = hs(b.i, g + 1711), c = grey < .6 ? [.72, .72, .69] : grey < .85 ? [.60, .58, .50] : [.46, .48, .49];
        for (let j = 0; j < m; j++) { const e = (j - (m - 1) / 2) * 1.08, x = p[0] + dx * e, z = p[1] + dy * e; if (!clear(x, z, .5)) continue; const s = .92 + .25 * hs(b.i, g * 9 + j + 1721); add('cond', mat(x, y, z, a, s, s, s), c); slab(mat(x, y, z, a, .9 * s, .72 * s, .36 * s), c); k++; } if (r(42 + g) < .5 && room) bend(p[0], p[1], room[0], room[1], PIPE[1], 1.3); } }
    for (let j = 0, n = Math.min(9, 1 + Math.round(A / 95 * (.5 + r(2)))); j < n; j++) { const p = j % 2 ? place(.25, 5, .4) : rim(.45); if (p) add('vent', mat(p[0], y, p[1], 0, 1 + .5 * hs(b.i, j + 1731), .45 + .75 * hs(b.i, j + 1741), 1 + .5 * hs(b.i, j + 1731)), pick([[.72, .71, .67], [.55, .54, .50], [.30, .30, .30], [.42, .28, .20]], hs(b.i, j + 1751))); }
    if (home) { // what the people of the house put there
      if (r(3) < (old ? .62 : .2)) { const t = room && r(4) < .6 ? [room[0] + (r(5) - .5) * room[3] * .6, room[1], room[5] + .15] : (() => { const e = rim(.5); return e && [e[0], e[1], y]; })(); if (t) add('mast', mat(t[0], t[2], t[1], r(6) * 6.28, 1, .7 + .5 * r(7), 1), [.9, .9, .9]); if (old && r(8) < .4) { const e = rim(.6); if (e) add('mast', mat(e[0], y, e[1], r(9) * 6.28, 1, .6 + .3 * r(10), 1), [.7, .68, .65]); } }
      for (let j = 0, n = st === 1 ? 1 : Math.min(6, Math.round(F * (.2 + r(11) * 1.1))); j < n; j++) { const e = rim(.55), s = .75 + .5 * hs(b.i, j + 1761); if (e) add('dish', mat(e[0], y, e[1], -.96 + (hs(b.i, j + 1771) - .5) * .3, s, s, s), pick([[.9, .9, .88], [.62, .62, .6], [.78, .74, .68]], hs(b.i, j + 1781))); }
      if (r(12) < (fresh ? .42 : st === 2 ? .3 : .08)) { const p = place(2.5, 9, 2.2); if (p) { const c = r(13) < .55 ? [.30, .19, .11] : r(13) < .8 ? [.74, .73, .70] : [.13, .13, .13]; add('pergola', mat(p[0], y, p[1], th, 1, 1, 1), c); slab(mat(p[0], y + 2.42, p[1], th, 4.3, .12, 2.9), c.map((v) => v * .8)); if (r(14) < .75) add('table', mat(p[0], y, p[1], r(15) * 6), pick([[.8, .8, .78], [.24, .15, .09], [.2, .22, .23]], r(16))); if (r(17) < .7) { const g = [p[0] + q.ux * 2.7, p[1] + q.uy * 2.7]; if (clear(...g, .7)) { add('pots', mat(...[g[0], y, g[1]], th), [1, 1, 1]); slab(mat(g[0], y, g[1], th, 1.3, .7, .6), [.09, .13, .05]); } } } }
      if (r(18) < .24) { const p = place(1.5, 6, 1.2); if (p) { add('wash', mat(p[0], y, p[1], th + (r(19) < .5 ? 0 : 1.57)), [1, 1, 1]); slab(mat(p[0], y + .8, p[1], th + (r(19) < .5 ? 0 : 1.57), 2.4, .85, .5), [.5, .5, .52]); } }
      for (let j = 0, n = r(50) < .3 ? 1 + Math.floor(r(51) * 3) : 0; j < n; j++) { const p = rim(.8); if (p) { add('pots', mat(p[0], y, p[1], p[2], 1 + .3 * r(52), 1 + .5 * hs(b.i, j + 1791), 1), [1, 1, 1]); slab(mat(p[0], y, p[1], p[2], 1.3, .8, .6), [.09, .13, .05]); } }
      if (old && r(53) < .3) { const p = place(1.4, 6, 1.1); if (p) { add('junk', mat(p[0], y, p[1], r(54) * 6), [1, .98, .95]); slab(mat(p[0], y, p[1], r(54) * 6, 2, .25, .7), [.32, .27, .21]); } }
      if (old && F <= 5 && r(55) < .16) { const p = place(.8, 6, .8); if (p) { const c = pick([[.8, .8, .77], [.03, .03, .035], [.72, .70, .64], [.10, .17, .30]], r(56)); add('tank', mat(p[0], y, p[1], r(57) * 3), c); slab(mat(p[0], y + .35, p[1], .4, .95, 1.1, .95), c); } } }
    // bases of the old common tanks, upstands over light shafts
    for (let j = 0, n = A > 110 ? Math.floor(r(60) * (old ? 3.2 : 1.8)) : 0; j < n; j++) { const a = 1 + hs(b.i, j + 1801) * 2.2, c = .7 + hs(b.i, j + 1811) * .9, h = .25 + .75 * hs(b.i, j + 1821) ** 2, p = place(a * .55 + .25, 6, a * .55); if (!p) continue; const k = j % 2 ? GREY : wall.map((v) => v * .9); add('cube', mat(p[0], y, p[1], th, a, h, c), k); slab(mat(p[0], y, p[1], th, a, h, c), k); }
    if (!home && !b.plant) { const m = Math.min(8, Math.round(A / 260 * (.4 + r(61)))); for (let j = 0; j < m; j++) { const p = place(1.6, 6, 1.4); if (!p) break; const s = .8 + .5 * r(62), a = th + (r(63) < .5 ? Math.PI / 2 : 0), c = pick([[.70, .70, .66], [.55, .57, .57], [.78, .77, .72]], r(64)); add('hvac', mat(p[0], y, p[1], a, s, s, s), c); slab(mat(p[0], y, p[1], a, 2.3 * s, 1.6 * s, 1.5 * s), c); const l = 2.5 + 5 * hs(b.i, j + 1831), e = [p[0] + q.ux * (l / 2 + 1), p[1] + q.uy * (l / 2 + 1)]; if (r(65 + j) < .6 && free(e[0], e[1], .3, .5) && clear(p[0] + q.ux * (l + 1), p[1] + q.uy * (l + 1), .4)) { const k = [.50, .51, .51]; add('cube', mat(e[0], y + .35, e[1], th, l, .5, .6), k); slab(mat(e[0], y + .35, e[1], th, l, .5, .6), k); } }
      if (A > 420 && r(66) < .34) for (let v = -q.hv + 1.7; v < q.hv - 1.2; v += 3) for (let u = -q.hu + 2.6; u < q.hu - 2; u += 4.4) { const [x, z] = at(u, v); if (!free(x, z, 1.3, 1.6)) continue; add('pv', mat(x, y, z, Math.round((0 - th) / (Math.PI / 2)) * Math.PI / 2 + th), [1, 1, 1]); slab(mat(x, y + .3, z, Math.round((0 - th) / (Math.PI / 2)) * Math.PI / 2 + th, 4.1, .3, 1.9), [.016, .032, .085]); } } }

  // Retain a margin around the currently visible blocks. A long flight
  // should not keep every roof, vent and pipe visited since start-up.
  const cached=new Map();
  function touch(c) {
    cached.delete(c.k);
    cached.set(c.k,c);
    if(cached.size>SLOTS*2)for(const [key,old] of cached){
      if(old.slot>=0||old===c)continue;
      old.items=null;cached.delete(key);
      break;
    }
  }
  function build(c) { const K = [], M4 = [], C = [], SM = [], SC = []; for (const b of c.b) furnish(b, (k, m, q) => { K.push(k); for (let i = 0; i < 16; i++) M4.push(i===3?roofSeat(b):m.elements[i]); C.push(q[0], q[1], q[2]); }, (m, q) => { if (SC.length / 3 >= SLOT) return; for (let i = 0; i < 16; i++) SM.push(i===3?roofSeat(b):m.elements[i]); SC.push(q[0], q[1], q[2]); }); c.items = { K, M: new Float32Array(M4), C: new Float32Array(C), SM: new Float32Array(SM), SC: new Float32Array(SC) }; }
  const pos = new THREE.Vector3(), want = []; let n = 0, dirty = true, shown = true, high = null, px = 1e9, pz = 1e9;
  function take(k, M, i, C) { const m = N[k], n = m.count; if (n >= CAPS[k]) return; m.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), n * 16); m.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), n * 3); m.count = n + 1; }
  const within = (M, i, r) => { const x = M[i * 16 + 12] - pos.x, h = M[i * 16 + 13] - pos.y, z = M[i * 16 + 14] - pos.z; return x * x + h * h + z * z < r * r; };
  function fill() { for (const k in N) N[k].count = 0; const g = Math.ceil(R_KIT / CELL) + 1, cx = Math.floor(pos.x / CELL), cy = Math.floor(-pos.z / CELL); for (let i = -g; i <= g; i++) for (let j = -g; j <= g; j++) { const c = G.get((cx + i) * 1009 + cy + j); if (!c || Math.max(Math.abs(c.x - pos.x), Math.abs(c.y + pos.z)) > R_KIT + CELL * .75) continue; for (const k of c.heat) if (within(HM, k, R_HEAT)) take('heat', HM, k, HC); for (const k of c.room) if (within(RM, k, R_ROOM)) take('room', RM, k, RC); if (c.items) { const { K, M, C } = c.items; for (let k = 0; k < K.length; k++) { const q = K[k], below = M[k * 16 + 13] > pos.y + 1; if (below && !HIGH.has(q) && !(q === 'para' && within(M, k, 45))) continue; if (within(M, k, LOW.has(q) ? R_LOW : R_KIT)) take(q, M, k, C); } } }
    for (const k in N) { N[k].visible = N[k].count > 0; uploadInstances(N[k]); } hotContact(true);roomContact(true); }
  return { stat, meshes: N, slots, nHeat, tick(cam, on, fx = cam.x, fz = cam.z) { n++; // the eye, and where the view rests
      if (!on) { if (shown) { shown = false; hotContact(false); roomContact(false); eye.value.set(1e9, 1e9, 1e9); for (const k in N) { N[k].count = 0; N[k].visible = false; } for (const s of slots) s.q.visible = false; high = null; } return; } if (!shown) { shown = true; dirty = true; px = 1e9; }
      if (high !== cam.y > 14) { high = cam.y > 14; for (const s of slots) s.q.visible = high && s.q.count > 0; } // from the pavement the far roofs show nothing but their edge
      const X = cam.x + Math.max(-300, Math.min(300, fx - cam.x)), Z = cam.z + Math.max(-300, Math.min(300, fz - cam.z)); // from the air the furnished ground lies ahead of the eye
      if (Math.hypot(X - px, Z - pz) > 40 || n % 240 === 1) { px = X; pz = Z; want.length = 0; const g = Math.ceil(R_CELL / CELL), cx = Math.floor(X / CELL), cy = Math.floor(-Z / CELL); for (let i = -g; i <= g; i++) for (let j = -g; j <= g; j++) { const c = G.get((cx + i) * 1009 + cy + j); if (!c || !c.b.length) continue; const d = Math.hypot(c.x - X, c.y + Z); if (d < R_CELL) want.push([d, c]); } want.sort((a, b) => a[0] - b[0]); want.length = Math.min(want.length, SLOTS); const keep = new Set(want.map((w) => w[1])); for (const s of slots) if (s.c && !keep.has(s.c)) { s.c.slot = -1; s.c = null; s.q.visible = false; s.q.count = 0; } }
      const t0 = performance.now(); for (const [d, c] of want) { if (c.slot >= 0) continue; if (!c.items) build(c); touch(c); const i = slots.findIndex((s) => !s.c); if (i < 0) break; const s = slots[i], k = c.items.SC.length / 3; s.c = c; c.slot = i; s.q.count = k; s.q.instanceMatrix.array.set(c.items.SM); s.q.instanceColor.array.set(c.items.SC); s.q.boundingSphere.center.set(c.x, 20, -c.y); s.q.boundingSphere.radius = CELL * .9 + 30; s.q.visible = k > 0 && high; uploadInstances(s.q); if (d < R_KIT + CELL) dirty = true; if (performance.now() - t0 > 2) break; }
      if (dirty && n % 4 === 0 || cam.distanceToSquared(pos) > 100) { pos.copy(cam); eye.value.copy(cam); dirty = false; fill(); } } }; }
