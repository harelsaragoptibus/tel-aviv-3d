// The light-rail works on Allenby: rough track concrete with cast joints, rail grooves with the rails in them, dug earth on both sides,
// grey fences with printed sheets, and what stands about on such a site: pipes, pallets, cones, a skip, sacks, steel mats.
import * as THREE from 'three';
import { bx, cy, sp, ln, tor, mg, ext, tone } from './furniture-kits.js?v=141';
import { TYPICAL } from './typical.js?v=141';
import { uploadInstances } from './dynamic-buffers.mjs?v=141';
import {workHash as h,rootBreaks} from './allenby-site.mjs?v=141';
const KIT = {
  cone: [TYPICAL.cone[0], 60], pallet: [TYPICAL.pallet[0], 30],
  pipes: [() => mg([...[0, 1, 2, 3].map((i) => pipe(-.33 + i * .22, .11, 0x23262a, 0x2f5f9a)), ...[0, 1, 2].map((i) => pipe(-.22 + i * .22, .30, 0x23262a, 0x2f5f9a)), ...[-1.4, 1.4].map((x) => bx(.08, .06, 1.1, x, 0, 0, 0x8a6b45))]), 16],
  ducts: [() => mg([...[0, 1, 2, 3, 4].map((i) => ln([-1.5, .06, -.24 + i * .12], [1.5, .06, -.24 + i * .12], .055, 0xa8441f, 10)), ...[0, 1, 2, 3].map((i) => ln([-1.45, .16, -.18 + i * .12], [1.55, .16, -.18 + i * .12], .055, 0xb04a22, 10)), ...[0, 1].map((i) => tor(.42, .035, 2.0, .05 + i * .07, 0, 0x2a2c30, 'y', 22))]), 16],
  bigbag: [() => mg([sack(), sp(.36, 0, .66, 0, 0x9c835c, 1, .42, 1, 14), ...[-.33, .33].flatMap((x) => [-.33, .33].map((z) => ln([x, .68, z], [x * .7, .92, z * .7], .012, 0x4a5f7c, 5)))]), 20],
  mats: [() => mg([0, 1, 2].flatMap((k) => [...Array.from({ length: 11 }, (_, i) => ln([-1.4, .03 + k * .035, -.75 + i * .15], [1.4, .03 + k * .035, -.75 + i * .15], .006, 0x6f4a32, 4)), ...Array.from({ length: 15 }, (_, i) => ln([-1.4 + i * .2, .04 + k * .035, -.78], [-1.4 + i * .2, .04 + k * .035, .78], .006, 0x7a5236, 4))])), 14],
  barrier: [() => mg([bx(1.9, .22, .035, 0, .72, 0, 0xc9571f), ...[-.7, -.23, .24, .71].map((x) => ext([[x - .1, .725], [x + .06, .725], [x + .14, .935], [x - .02, .935]], .038, 0xe6e4da)), bx(1.9, .16, .03, 0, .38, 0, 0xc9571f), ...[-.86, .86].flatMap((x) => [bx(.05, .98, .05, x, 0, 0, 0xc9571f), bx(.10, .10, .62, x, 0, 0, 0x26282a)])]), 24],
  skip: [() => mg([ext([[-1.7, .55], [-1.25, .08], [1.25, .08], [1.7, .55], [1.7, 1.25], [-1.7, 1.25]], 1.7, 0x2f5a6e), bx(3.2, .02, 1.5, 0, 1.18, 0, 0x4a4032), bx(3.5, .08, .08, 0, 1.22, .87, 0x27495a), bx(3.5, .08, .08, 0, 1.22, -.87, 0x27495a), ...Array.from({ length: 16 }, (_, i) => bx(.2 + .3 * h(i), .10 + .14 * h(i, 2), .2 + .2 * h(i, 3), (h(i, 4) - .5) * 2.7, 1.18, (h(i, 5) - .5) * 1.1, [0x9a9488, 0x8a6b45, 0xb0aa9c, 0x6a5038][i % 4], h(i) * .5, h(i, 6) * 3))]), 6],
};
function sack() { const g = new THREE.BoxGeometry(.80, .72, .80, 6, 6, 6).translate(0, .36, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), q = Math.max(Math.abs(x), Math.abs(z)), f = r > .01 ? 1 - .42 * (r / (q * 1.414) - .707) + .13 * Math.sin(y / .72 * Math.PI) + .03 * Math.sin(x * 21 + z * 17 + y * 9) : 1; p.setXYZ(i, x * f, y, z * f); } g.computeVertexNormals(); return tone(g, 0xb5ad98); }
function pipe(z, y, c, s) { return [ln([-1.8, y, z], [1.8, y, z], .108, c, 14), ln([-1.8, y + .1, z + .03], [1.8, y + .1, z + .03], .012, s, 4), ...[-1.8, 1.8].map((x) => cy(.09, .09, .004, 0, 0, 0, 0x060708, 14).rotateZ(Math.PI / 2).translate(x * 1.0012, y, z))]; }

export async function createAllenby(k) {
  const { Bin, C, ctx, log, fence, sections, groups } = k, B = new Bin(1100), P = [], N = [], K = [], put = [], low = ctx.lowq;
  // The continuous site footprint also serves as its collision surface.
  B.temporary=true;
  const quad = (a, b, c, d, col, n = [0, 1, 0]) => { for (const q of [a, b, c, a, c, d]) { P.push(...q); N.push(...n); K.push(col.r, col.g, col.b); } };
  for(const panel of sections){
    const {x,y,a,s,c:cx,t:cy2,left,right,leftBar,rightBar,crossing}=panel;
    const trees=ctx.trees(x,y,6);
    const nx=-cy2, ny=cx, at = (u, v, z) => [x + cx * u + nx * v, z, -(y + cy2 * u + ny * v)], w = 2.8, wet = h(Math.floor(s / 21), 3), base = C(wet < .3 ? 0x8f8a80 : wet < .6 ? 0x9c968a : 0xa59f92).multiplyScalar(.92 + .16 * h(x));
    const {from,to,start,stop}=panel;
    const endAt=(e,v,z)=>[e.x+e.nx*v,z,-e.y-e.ny*v];
    // Split only the side whose groove would otherwise hit a trunk.
    const missing=rootBreaks(panel,trees);
    if(missing)log.allenbyRootFields=(log.allenbyRootFields||0)+1;
    for(const sd of [-1,1]){
      const bare=missing&(sd>0?1:2);
      const q=(a,b,c,d,col)=>sd>0?quad(a,b,c,d,col):quad(d,c,b,a,col);
      if(bare){
        const point=(i,j)=>{
          const v=sd*j*w/3,u=i/4, a=endAt(from,v,0),b=endAt(to,v,0);
          const px=a[0]*(1-u)+b[0]*u,pz=a[2]*(1-u)+b[2]*u;
          const grade=start.slab*(1-u)+stop.slab*u;
          // A cell adjacent to a 1.43 m well must be below the 2 mm
          // outer rim, even when the trunk straddles two panels.
          const near=trees.some(t=>t[7]&&t[8]&&(t[0]-px)**2+(t[1]+pz)**2<2.32**2);
          const rough=i===0||i===4||j===0||j===3 ? .029:.032+.046*h(x+2*i,sd*j);
          return [px,near ? .0014:rough*grade/.12,pz];
        };
        for(let i=0;i<4;i++)for(let j=0;j<3;j++)
          q(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),
            C(0x94785d).multiplyScalar(.88+.18*h(x+i,j)));
        continue;
      }
      const cuts=[0,.64,.8,2.04,2.2,w];
      for(let i=0;i<5;i++){
        const groove=i%2===1,kind=groove?'groove':'slab';
        const col=groove?C(0x2b2926):C(base).multiplyScalar(.95+.1*h(x,4+sd*i));
        const v=sd*cuts[i],u=sd*cuts[i+1];
        q(endAt(from,v,start[kind]),endAt(to,v,stop[kind]),endAt(to,u,stop[kind]),endAt(from,u,start[kind]),col);
      }
      // Use the same mitred ends for the head and its support. A box
      // with square ends leaves a wedge of asphalt exposed on a curve.
      for(const g of [sd*.72,sd*2.12]){
        const ring=(a,b)=>[endAt(from,g+.031,a),endAt(from,g-.031,a),
          endAt(to,g-.031,b),endAt(to,g+.031,b)];
        B.add([...ring(start.groove-.001,stop.groove-.001),...ring(start.head,stop.head)],10,
          C(h(x,g)<.5?0x6d5b4c:0x7d7672));
      }
      const end=sd*w,c=C(base).multiplyScalar(.74);
      if(missing||sd===1){
        const v=missing?end*.5:0;
        B.box(to.x+to.nx*v,to.y+to.ny*v,stop.slab-.0005,stop.joint,.022,
          (missing?w:2*w)*Math.hypot(to.nx,to.ny),Math.atan2(-to.nx,to.ny),0x4a4641);
      }
      q(endAt(from,end,0),endAt(to,end,0),endAt(to,end,stop.slab),endAt(from,end,start.slab),c);
      if(missing)q(endAt(from,0,start.slab),endAt(to,0,stop.slab),endAt(to,0,0),endAt(from,0,0),c);
      if(trees.length||start!==stop)for(const e of [from,to])
        q(endAt(e,0,0),endAt(e,end,0),endAt(e,end,e.grade.slab),endAt(e,0,e.grade.slab),c);
    }
    for(const sd of [1,-1]){
      const o=sd>0?left:right;
      if(crossing){
        if(sd>0?leftBar:rightBar)put.push(['barrier',x+nx*2.95*sd,y+ny*2.95*sd,a+Math.PI/2]);
        continue;
      }
      if(!o)continue;
      // earth between slab and fence: heaped unevenly, darker where it was dug last
      const c0 = C([0x8a6f4e, 0x7c6446, 0x967a56, 0x70593f][Math.floor(h(Math.floor(s / 9), sd) * 4)]), u4 = 4, v3 = 3, Z = (i, j) => (j === 0 || j === v3 ? .02 : .03 + .16 * h(Math.round((s + i * .75) * 4), j + sd * 5)); for (let i = 0; i < u4; i++) for (let j = 0; j < v3; j++) { const p = (ii, jj) => at(-1.5 + ii * .755, sd * (w + (o - .1 - w) * jj / v3), Z(ii, jj)), q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; if (sd < 0) q.reverse(); quad(...q, C(c0).multiplyScalar(.8 + .4 * h(i + s, j))); }
      log.allenby = (log.allenby || 0) + fence(B, x + nx * o * sd, y + ny * o * sd, a, 3, 'g', 1, sd);
      if (o > 4) { const q = h(x * 1.7, sd + 9), m = (w + o) / 2, px = x + nx * m * sd, py = y + ny * m * sd, kind = q < .10 ? 'pipes' : q < .18 ? 'ducts' : q < .27 ? 'bigbag' : q < .34 ? 'mats' : q < .42 ? 'pallet' : q < .54 ? 'cone' : q < .56 ? 'skip' : ''; if (kind && !(kind === 'skip' && o < 4.8)) put.push([kind, px, py, a + (kind === 'pipes' || kind === 'ducts' || kind === 'skip' ? (h(x) - .5) * .06 : h(x, 8) * 3)]); if (kind === 'pallet') put.push(['pallet', px, py, a + h(x, 9), .145]); }
      if (s % 12 < 3) { const px = x + nx * (o - .14) * sd, py = y + ny * (o - .14) * sd; B.box(px, py, 0, 2.5, .06, .06, a, 0x8a8f92); B.box(px - nx * .35 * sd, py - ny * .35 * sd, .02, .22, .5, .22, a, 0x9b978e); }
    }
  } // braces and their concrete feet
  B.done(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); const mat = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), m = new THREE.Mesh(g, ctx.grain ? ctx.grain(mat, k.layer, 2.2, 1) : mat); m.receiveShadow = true; m.castShadow = false; m.raycast = () => {}; ctx.world.add(m); groups.push([m, 1100]);
  // printed sheets on the fence, one in four: a row of palms and houses, no name on them
  if (low) return { near() {} };
  const im = new ctx.Lit({ vertexColors: true, roughness: .8 }), M = {}, o = new THREE.Object3D(); for (const [id, [, cap]] of Object.entries(KIT)) { const q = (M[id] = new THREE.InstancedMesh(undefined, im, cap)); q.count = 0; q.visible = false; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.raycast = () => {}; ctx.world.add(q); }
  log.allenbyThings = put.length; return { things: put, near(x, y, on) { for (const id in M) M[id].count = 0; if (on) for (const [id, px, py, a, z = 0] of put) { if (Math.hypot(px - x, py - y) > 90) continue; const q = M[id]; if (q.count >= q.instanceMatrix.count) continue; if (!q.geometry.attributes.position) q.geometry = KIT[id][0](); o.position.set(px, .06 + z, -py); o.rotation.set(0, a, 0); o.updateMatrix(); q.setMatrixAt(q.count++, o.matrix); } for (const id in M) { M[id].visible = M[id].count > 0; uploadInstances(M[id]); } } }; }
