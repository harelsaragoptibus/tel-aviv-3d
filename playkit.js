// Playground equipment as the city buys it today: round galvanised or robinia posts, powder-coated panels a few summers old, moulded
// slides with real side walls, rope nets, rubber seats. Same names and sizes as the pieces of the municipal list in furniture-kits.js.
import * as THREE from 'three';
import { bx, cy, sp, ln, tb, tor, mg, ext, tone } from './furniture-kits.js?v=141';
const RED = 0x9c4034, SUN = 0xb98f3c, TEAL = 0x3d7078, BLUE = 0x3c5f86, LIME = 0x7f9150, STEEL = 0x9aa0a3, WOOD = 0x9b7b56, WOOD2 = 0x7d6244, ROPE = 0x2b3646, RUB = 0x1f2123, PALE = 0xcfc7b4, P2 = Math.PI * 2;
const post = (x, z, h, c = STEEL, r = .052) => [cy(r, r, h, x, 0, z, c, 12), sp(r * 1.06, x, h, z, RUB, 1, .55, 1, 8), cy(r + .035, r + .045, .035, x, 0, z, 0x6d7173, 12)];
const panel = (w, h, x, y, z, c, ry = 0, hole = .16) => { const s = new THREE.Shape(), R = .07, a = w / 2, b = h / 2; s.moveTo(-a + R, -b); s.lineTo(a - R, -b); s.quadraticCurveTo(a, -b, a, -b + R); s.lineTo(a, b - R); s.quadraticCurveTo(a, b, a - R, b); s.lineTo(-a + R, b); s.quadraticCurveTo(-a, b, -a, b - R); s.lineTo(-a, -b + R); s.quadraticCurveTo(-a, -b, -a + R, -b); if (hole) { const q = new THREE.Path(); q.absarc(0, .02, hole, 0, P2, true); s.holes.push(q); } const g = new THREE.ExtrudeGeometry(s, { depth: .018, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -.009); if (ry) g.rotateY(ry); g.translate(x, y + b, z); return tone(g, c); };
// a moulded chute: a U swept along a curve in x, y
const chute = (P, w, c, z0 = 0) => { const pts = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(p[0], p[1], 0))).getPoints(18), U = [[-w / 2 - .035, .19], [-w / 2, .20], [-w / 2 + .02, .03], [-w / 4, 0], [w / 4, 0], [w / 2 - .02, .03], [w / 2, .20], [w / 2 + .035, .19]], pos = []; const at = (i, k) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(18, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; return [pts[i].x + nx * U[k][1], pts[i].y + ny * U[k][1], z0 + U[k][0]]; }; for (let i = 0; i < 18; i++) for (let k = 0; k < 7; k++) { const a = at(i, k), b = at(i + 1, k), d = at(i + 1, k + 1), e = at(i, k + 1); pos.push(...a, ...e, ...d, ...a, ...d, ...b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return tone(g, c); };
const net = (o, u, v, nu, nv, c = ROPE, r = .009) => { const l = [], at = (i, j) => [0, 1, 2].map((k) => o[k] + u[k] * i / nu + v[k] * j / nv); for (let i = 0; i <= nu; i++) l.push(ln(at(i, 0), at(i, nv), r, c, 5)); for (let j = 0; j <= nv; j++) l.push(ln(at(0, j), at(nu, j), r, c, 5)); return l; };
const roof = (x, z, y, w, c) => [[-1, 1].map((s) => { const g = new THREE.BoxGeometry(w * .62, .022, w * 1.12); g.rotateZ(-s * .62); g.translate(x + s * w * .25, y + .17, z); return tone(g, c); }), [-1, 1].map((s) => ext([[x - w * .405, y - .047], [x + w * .405, y - .047], [x, y + .432]], .02, PALE).translate(0, 0, z + s * w * .46))];
const bars = (x0, x1, y0, y1, z, c, n) => [ln([x0, y1, z], [x1, y1, z], .02, c, 8), ln([x0, y0, z], [x1, y0, z], .016, c, 8), Array.from({ length: n }, (_, i) => { const x = x0 + (x1 - x0) * (i + .5) / n; return ln([x, y0, z], [x, y1, z], .011, c, 6); })];
const deck = (x, z, y, c) => [bx(1.18, .05, 1.18, x, y, z, c), bx(1.22, .09, .05, x, y - .05, z - .59, STEEL), bx(1.22, .09, .05, x, y - .05, z + .59, STEEL)];
const tower = wood => {
  const pc=wood?WOOD:STEEL, r=wood ? .075 : .052, A=wood?LIME:RED, B=wood?WOOD2:SUN, l=[];
  for(const s of [-1,1]){
    const x=s*1.3, eave=s<0?3:3.15, y=s<0?1.15:1.45;
    // Support both eaves on the four uprights. Keep post caps below the roof.
    for(const side of [-1,1]) {
      const u=x+.6*side;
      for(const z of [-.6,.6]) l.push(post(u,z,eave-.105,pc,r));
      l.push(bx(.13,.11,1.43,u,eave-.155,0,pc));
    }
    l.push(deck(x,0,y,wood?WOOD2:0x4a4e52),roof(x,0,eave,1.5,s<0?A:wood?WOOD2:TEAL));
  }
  l.push(panel(1.13,.68,-1.3,1.26,-.6,A),panel(1.13,.68,1.3,1.56,-.6,wood?WOOD:TEAL,0,.2),
    panel(1.13,.52,1.3,.3,-.6,B,0,.13),
    bars(.71,1.89,1.6,2.2,.6,wood?STEEL:BLUE,8),bars(-1.89,-1.31,1.3,1.9,.6,wood?STEEL:BLUE,4));

  // Each slat actually rests on the two lower cables. The side ropes
  // rise with the bridge and terminate on the inner pair of posts.
  const floor=x=>{const t=(x+.7)/1.4;return 1.20+.30*t-.07*Math.sin(Math.PI*t);};
  for(let i=-3;i<=3;i++)l.push(bx(.178,.052,.86,i*.2,floor(i*.2)-.052,0,WOOD2));
  for(const s of [-1,1]){
    const rope=(h,z,r)=>tb([-.727,-.35,0,.35,.727].map(x=>[x,floor(x)+h,s*z]),r,ROPE,8,6);
    l.push(rope(-.068,.36,.027),rope(.335,.58,.013),rope(.688,.58,.017));
    for(const x of [-.4,0,.4])l.push(ln([x,floor(x)-.05,s*.411],[x,floor(x)+.688,s*.58],.011,ROPE,5));
  }
  // Four equal rises and a fifth up onto the deck. Stringers begin at
  // grade, with the handrail returning to the lower and upper supports.
  for(let i=0;i<4;i++)l.push(bx(.65,.045,.24,-1,.195+i*.24,1.42-i*.22,wood?WOOD2:0x5a5f63));
  for(const x of [-1.31,-.69])l.push(
    ln([x,.018,1.64],[x,1.18,.565],.031,STEEL,8),
    ln([x,.89,1.5],[x,1.91,.59],.022,wood?STEEL:BLUE,8),
    ln([x,.163,1.5],[x,.89,1.5],.02,STEEL,7));
  l.push(ln([-1.31,1.15,.59],[-1.31,1.91,.59],.024,STEEL,8));
  l.push(net([-1.92,.035,-.59],[0,0,1.18],[0,1.16,0],4,4));
  l.push(chute([[1.86,1.495],[2.2,1.42],[3.1,.72],[3.75,.33],[4.35,.27]],.47,wood?SUN:0xb0503c),
    ln([3.9,0,0],[3.9,.32,0],.04,STEEL,8),
    tb([[1.875,1.48,-.265],[1.95,2.3,-.27],[1.95,2.3,.27],[1.875,1.48,.265]],.02,STEEL,12,7));
  return l;
};
const legs = (w, h, c) => [[-w, w].map((x) => [-1, 1].map((s) => [ln([x, 0, s * .95], [x * .97, h, 0], .05, c, 12), cy(.09, .1, .03, x, 0, s * .95, 0x6d7173, 12)])), ln([-w, h, 0], [w, h, 0], .055, c, 12)], chain = (x, y0, y1, z = 0, z1 = z) => ln([x, y0, z], [x, y1, z1], .0095, 0x8b9092, 5);
export const PLAYKITS = {
  pad: [() => mg([cy(1, 1, .012, 0, 0, 0, 0xffffff, 44)]), 220, 80, 0],
  pMetal: [() => mg(tower(false)), 260, 14, 1], pWood: [() => mg(tower(true)), 260, 10, 1],
  pNest: [() => mg([legs(1.7, 2.5, STEEL), tor(.56, .055, 0, .55, 0, ROPE, 'y', 26), Array.from({ length: 9 }, (_, i) => { const a = (i - 4) * .125, w = Math.sqrt(.3136 - a * a); return [ln([a, .545, -w], [a, .545, w], .007, ROPE, 4), ln([-w, .545, a], [w, .545, a], .007, ROPE, 4)]; }), [-.45, .45].map((x) => [chain(x, .57, 2.46, .33, 0), chain(x, .57, 2.46, -.33, 0)])]), 220, 14, 1],
  pSpring: [() => mg([tb(Array.from({ length: 23 }, (_, i) => [Math.cos(i * 1.257) * .085, i * .018 + .012, Math.sin(i * 1.257) * .085]), .015, 0x2c2f31, 60, 6), bx(.275,.045,.275,0,.385,0,STEEL), cy(.12, .13, .025, 0, 0, 0, 0x6d7173, 14), ...[-.13, .13].map((z) => ext([[-.5, .42], [-.42, .74], [-.2, .80], [.02, .74], [.16, .96], [.34, 1.02], [.46, .9], [.40, .82], [.27, .80], [.34, .56], [.2, .40]], .02, RED).translate(0, 0, z)), bx(.32, .045, .24, -.14, .73, 0, SUN), ln([.17, .88, -.24], [.17, .88, .24], .015, STEEL, 8), ln([.05, .5, -.26], [.05, .5, .26], .015, STEEL, 8), ...[-.146, .146].map((z) => sp(.026, .33, .92, z, RUB, 1, 1, .5, 8))]), 150, 20, 1],
  pSeesaw: [() => mg([cy(.09, .125, .575, 0, 0, 0, STEEL, 12), ln([0,.57,-.125],[0,.57,.125],.068,STEEL,10), ln([-1.45, .42, 0], [1.45, .72, 0], .05, BLUE, 12), ...[-1, 1].flatMap((s) => [bx(.34, .045, .27, s * 1.28, .57 + s * .15, 0, RUB, 0, 0, .1), ln([s*1.02,.54+s*.1,-.18],[s*1.02,.54+s*.1,.18],.021,STEEL,6), tb([[s * 1.02, .54 + s * .1, -.17], [s * 1.0, .84 + s * .1, -.13], [s * 1.0, .84 + s * .1, .13], [s * 1.02, .54 + s * .1, .17]], .014, STEEL, 12, 6), tor(.14, .05, s * 1.36, .10, 0, RUB, 'z', 14)])]), 170, 14, 1],
  pSwing: [() => mg([legs(1.9, 2.35, STEEL), [-.95, .95].map((x, i) => (i ? [bx(.42, .035, .17, x, .46, 0, RUB), [-.2, .2].map((d) => chain(x + d, .48, 2.32))] : [bx(.27, .04, .24, x, .5, 0, RUB), tor(.155, .028, x, .68, 0, RUB, 'y', 14), [-.1, .1].map((d) => ln([x + d, .52, .12], [x + d, .69, .13], .014, RUB, 5)), [-.15, .15].map((d) => chain(x + d, .7, 2.32))]))]), 220, 14, 1],
  pCarousel: [() => mg([cy(.075,.09,.12,0,0,0,STEEL,10),cy(.95, .95, .05, 0, .12, 0, 0x565b5e, 30), cy(.97, .97, .03, 0, .10, 0, RED, 30), cy(.06, .06, .95, 0, .1, 0, STEEL, 12), cy(.24, .24, .03, 0, .80, 0, SUN, 18), Array.from({ length: 4 }, (_, i) => { const a = i * 1.571 + .4, c = Math.cos(a), s = Math.sin(a); return tb([[c * .18, .82, s * .18], [c * .6, .84, s * .6], [c * .84, .6, s * .84], [c * .86, .17, s * .86]], .02, STEEL, 12, 7); })]), 170, 8, 1],
  pPyramid: [() => mg([cy(.075, .09, 3.1, 0, 0, 0, STEEL, 12), sp(.1, 0, 3.14, 0, RED, 1, 1, 1, 12), Array.from({ length: 6 }, (_, i) => { const a = i * P2 / 6, b = a + P2 / 6, c = [Math.cos(a) * 2, Math.sin(a) * 2], d = [Math.cos(b) * 2, Math.sin(b) * 2]; return [ln([c[0], .06, c[1]], [0, 3.0, 0], .014, ROPE, 6), cy(.06, .07, .09, c[0], 0, c[1], STEEL, 10), Array.from({ length: 8 }, (_, k) => { const t = .12 + k * .105; return [ln([c[0] * (1 - t), .06 + 2.94 * t, c[1] * (1 - t)], [d[0] * (1 - t), .06 + 2.94 * t, d[1] * (1 - t)], .009, k % 3 === 1 ? 0x7c3a34 : ROPE, 4), k % 2 ? null : ln([(c[0] + d[0]) / 2 * (1 - t), .06 + 2.94 * t, (c[1] + d[1]) / 2 * (1 - t)], [(c[0] + d[0]) / 2 * (.79 - t), .06 + 2.94 * (t + .21), (c[1] + d[1]) / 2 * (.79 - t)], .008, ROPE, 4)].filter(Boolean); })]; })]), 240, 8, 1],
  pLadder: [() => mg([[-1.35, 1.35].map((x) => [-.4, .4].map((z) => post(x, z, 2.2, STEEL))), [-.4, .4].map((z) => ln([-1.35, 2.12, z], [1.35, 2.12, z], .028, BLUE, 10)), Array.from({ length: 9 }, (_, i) => ln([-1.12 + i * .28, 2.12, -.4], [-1.12 + i * .28, 2.12, .4], .018, STEEL, 8)), [-1.35, 1.35].map((x) => [.45, .85, 1.25].map((y) => ln([x, y, -.4], [x, y, .4], .018, STEEL, 8)))]), 190, 8, 1],
  pBeam: [() => mg([ln([-1.5, .34, -.3], [.1, .34, .3], .085, WOOD, 12), ln([.1, .34, .3], [1.5, .42, -.3], .085, WOOD, 12), [[-1.4, -.26], [.1, .3], [1.4, -.26]].map(([x, z]) => cy(.07, .07, x > 1 ? .375 : .3, x, 0, z, WOOD2, 12)), [[-.6, .75, .32], [-.1, .95, .45], [.45, .8, .28]].map(([x, z, h]) => [cy(.15, .15, h, x, 0, z, WOOD2, 14), cy(.152, .152, .02, x, h, z, 0xb79a74, 14)])]), 170, 8, 1],
  pHouse: [() => mg([[-.72, .72].map((x) => [-.6, .6].map((z) => cy(.05, .05, 1.35, x, 0, z, WOOD, 10))), panel(1.37, .95, 0, .1, -.6, SUN, 0, .19), panel(1.13, .55, -.72, .1, 0, LIME, Math.PI / 2, 0), panel(1.13, .55, .72, .1, 0, LIME, Math.PI / 2, 0), panel(.42, .95, -.48, .1, .6, SUN, 0, 0), bx(.99, .06, .3, .2, .52, .66, WOOD2), [-1, 1].map((s) => { const g = new THREE.BoxGeometry(1.0, .025, 1.55); g.rotateZ(-s * .6); g.translate(s * .40, 1.58, 0); return tone(g, RED); }), [-.62, .62].map((z) => ext([[-.72, 1.32], [.72, 1.32], [0, 1.80]], .02, WOOD).translate(0, 0, z)), bx(1.4, .05, .39, 0, .28, -.42, WOOD2)]), 180, 8, 1],
  pCar: [() => mg([...[-.36, .36].map((z) => ext([[-.92, .26], [-.92, .62], [-.55, .68], [-.42, 1.12], [.18, 1.12], [.36, .72], [.88, .62], [.92, .26], [.72, .24], [.5, .24], [.3, .24], [-.3, .24], [-.72, .24]], .022, RED).translate(0, 0, z)), bx(.42, .05, .714, -.28, .46, 0, WOOD2), bx(.05, .4, .714, -.5, .5, 0, WOOD2), bx(1.7, .04, .7, 0, .22, 0, 0x55595c), bx(.04, .36, .70, .9, .26, 0, SUN), tor(.12, .014, .2, .82, 0, RUB, 'x', 16), ln([.2,.82,-.12],[.2,.82,.12],.012,RUB,5), ln([.2,.82,0],[.49,.25,0],.02,STEEL,6), ...[-.55, .55].flatMap((x) => [-.376, .376].map((z) => [cy(.17, .17, .023, 0, 0, 0, RUB, 18).rotateX(Math.PI / 2).translate(x, .22, z-.0115), cy(.07, .07, .028, 0, 0, 0, PALE, 12).rotateX(Math.PI / 2).translate(x, .22, z-.014)]))].flat(2)), 170, 8, 1],
  pZip: [() => mg([[-3, 3].map((x) => [ln([x, 0, -.8], [x, 2.7, 0], .06, WOOD, 12), ln([x, 0, .8], [x, 2.7, 0], .06, WOOD, 12), ln([x, 1.6, -.33], [x, 1.6, .33], .03, WOOD2, 10)]), tb([[-3, 2.62, 0], [-1, 2.44, 0], [1, 2.4, 0], [3, 2.56, 0]], .009, STEEL, 14, 5), ln([-1.6, .62, 0], [-1.6, 2.484, 0], .009, STEEL, 5), cy(.15, .15, .05, -1.6, .57, 0, RUB, 16), bx(.9, .08, 1.1, -2.7, .42, 0, WOOD2), [-1, 1].map((z) => [bx(.07, .42, .07, -2.35, 0, z * .48, WOOD), bx(.07, .42, .07, -3.03, 0, z * .48, WOOD)])]), 220, 5, 1],
  pSand: [() => mg([[-1, 1].map((s) => [ln([-1.25, .12, s * 1.12], [1.25, .12, s * 1.12], .12, WOOD, 12), ln([s * 1.12, .12, -1.25], [s * 1.12, .12, 1.25], .12, WOOD, 12)]), bx(2.1, .1, 2.1, 0, 0, 0, 0xc9b27e), sp(.42, .35, .06, -.3, 0xc4ab76, 1, .5, .8, 10), sp(.3, -.5, .06, .4, 0xcdb886, 1, .45, 1, 10), cy(.09, .07, .14, .1, .097, .5, RED, 12)]), 170, 6, 0],
};
