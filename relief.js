import {reliefPage,reliefPages,retracted} from './relief-pages.mjs?v=142';
import {geometryBinding} from './instance-bindings.mjs?v=142';
// The houses as they stand out from their walls when seen from above, out to about 900 metres: balcony slabs with their parapets or
// railings, balconies closed in with shutters or glass, air conditioners, awnings and planters, each thrown into sun and shade by the
// real light. Nothing is invented here: facades.js says what hangs on a house and where, the same list it builds close to the viewer,
// and this turns every balcony of that list into one plain tray of a few faces. The town is cut into squares; those round the view are
// worked out a few houses at a time, nearest first, and let go again when the view has left. Two edges are kept out of sight:
// - inside, where facades.js has put the fully built thing, the plain one draws in to nothing (uRn);
// - outside, trays grow out of the wall over the last hundred metres, while the wall shader takes back the parapet it had painted (uRl).
import { shadowShape, forgetCaster } from './casters.mjs?v=142';
import * as THREE from 'three';


export const reliefU = { uRl: { value: new THREE.Vector4(0, 0, 0, 0) }, uRn: { value: new THREE.Vector3(0, 0, 0) } }; // centre and reach of the plain relief; centre and reach of the full models
export const RELIEF_GLSL = `uniform vec4 uRl; uniform vec3 uRn;
float rlOut(vec2 p){ return 1.0 - smoothstep(max(.0,uRl.z*.80), max(uRl.z,.01), distance(p,uRl.xy)); }
float rlHas(vec2 p){ return max(rlOut(p) * step(1.0, uRl.z), step(distance(p, uRn.xy), uRn.z)); }`; // how far a balcony stands out at a place: 0 painted, 1 solid
// Which bays carry a balcony, the rule of facades.js; and the shade a row of balconies throws on its own wall, worked out from the way to
// the sun instead of looked up: the maps of shadow give a balcony two or three points from the air, too few for the line under each slab.
export const RELIEF_SHADE = `
bool rlBay(int st, float seed, float floors, vec4 dD, float c, float n){ if (c < 0.0 || c >= n) return false; if (st == 5) return mod(c, 2.0) < 1.0; if (st == 1 || st > 5 || any(equal(dD.xyz, vec3(c + 1.0))) && floors >= 3.0) return false;
  if (st == 2) return dD.w > 1.5 || mod(c + floor(seed * 9.0), dD.w > .5 ? 4.0 : 3.0) < (dD.w > .5 ? 2.5 : 1.0); return floors >= 3.0 && mod(c + floor(seed * 9.0), 3.0) < 1.0; }
float rlBays(int st, float seed, float floors, vec4 dD, float x, float n, float e){ float c = floor(x), f = x - c; bool a = rlBay(st, seed, floors, dD, c, n), l = rlBay(st, seed, floors, dD, c - 1.0, n), r = rlBay(st, seed, floors, dD, c + 1.0, n); float A = a ? 1.0 : 0.0;
  return f < .5 ? mix((A + (l ? 1.0 : 0.0)) * .5, A, smoothstep(-e, e, f) * 2.0 - 1.0) : mix((A + (r ? 1.0 : 0.0)) * .5, A, smoothstep(-e, e, 1.0 - f) * 2.0 - 1.0); }
// q: metres from the start of the wall and above the floor; L: the sun along, up and out; returns direct light and light of the sky
vec2 rlShade(int st, float seed, float floors, vec4 dD, vec2 q, float cu, float fh, float fi, float H, float n, vec3 L, vec2 px){
  float D = st == 5 ? 1.45 : 1.18, top = fh - .1, up = step((fi + 2.0) * fh, H + .4), here = step(.5, fi), sky = 1.0, sun = 1.0; vec2 e = px + vec2(.03);
  float own = rlBays(st, seed, floors, dD, q.x / cu, n, e.x / cu); sky -= own * (up * .46 * exp(-(top - q.y) * 1.1) + here * .22 * smoothstep(1.1 + e.y, .7 - e.y, q.y));
  if (L.z > .03) { float s = L.y / L.z, k = L.x / L.z, d = clamp((top - q.y) / max(s, .05), 0.0, D); sun -= up * rlBays(st, seed, floors, dD, (q.x + k * d) / cu, n, e.x / cu) * smoothstep(-e.y, e.y, q.y + s * D - top);
    sun = min(sun, 1.0 - here * rlBays(st, seed, floors, dD, (q.x + k * D) / cu, n, e.x / cu) * smoothstep(1.0 + e.y, 1.0 - e.y, q.y + s * D)); }
  return vec2(sun, sky); }`;

const geo = () => { const P = [], C = [], I = []; const k = {
  tri(a,b,c,t){
    const i=P.length/3;
    I.push(i,i+1,i+2);
    for(const p of [a,b,c]){P.push(...p);C.push(t[0],t[1],t[2],1);}
    return k;
  },
  quad(a, b, c, d, t, al = 1) { const i=P.length/3; I.push(i,i+1,i+2,i,i+2,i+3); for (const p of [a, b, c, d]) { P.push(...p); C.push(t[0], t[1], t[2], al); } return k; }, make() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); return g; } }; return k; };
const g3 = (v) => [v, v, v];
// every kit is a metre wide in x, a metre high from the floor of the balcony, a metre deep in z (0 = the wall); the slab hangs a little below
const S0 = -.10, S1 = .07, X = .5;
function shell(k, y1, low) { // the outside of a tray: front, two cheeks, underside
  k.quad([-X, S0, 1], [X, S0, 1], [X, y1, 1], [-X, y1, 1], g3(1)).quad([-X, S0, 0], [-X, S0, 1], [-X, y1, 1], [-X, y1, 0], g3(1)).quad([X, S0, 1], [X, S0, 0], [X, y1, 0], [X, y1, 1], g3(1));
  if (!low) k.quad([-X, S0, 0], [X, S0, 0], [X, S0, 1], [-X, S0, 1], g3(.86)); return k; }
const tray = (low) => { const k = shell(geo(), 1, low), t = .035, d = .1;
  if (low) return k.quad([-X, .55, 1 - d], [X, .55, 1 - d], [X, .55, 0], [-X, .55, 0], g3(.40)).quad([-X, 1, 1], [X, 1, 1], [X, .97, 1 - d], [-X, .97, 1 - d], g3(1.04)).make();
  k.quad([-X, 1, 1], [X, 1, 1], [X - t, 1, 1 - d], [-X + t, 1, 1 - d], g3(1.04)).quad([-X, 1, 0], [-X, 1, 1], [-X + t, 1, 1 - d], [-X + t, 1, 0], g3(1.04)).quad([X, 1, 1], [X, 1, 0], [X - t, 1, 0], [X - t, 1, 1 - d], g3(1.04)); // the coping
  return k.quad([X - t, S1, 1 - d], [-X + t, S1, 1 - d], [-X + t, 1, 1 - d], [X - t, 1, 1 - d], g3(.80)).quad([-X + t, S1, 1 - d], [-X + t, S1, 0], [-X + t, 1, 0], [-X + t, 1, 1 - d], g3(.82)).quad([X - t, S1, 0], [X - t, S1, 1 - d], [X - t, 1, 1 - d], [X - t, 1, 0], g3(.82)).quad([-X + t, S1, 1 - d], [X - t, S1, 1 - d], [X - t, S1, 0], [-X + t, S1, 0], [.62, .58, .52]).make(); };
const rail = (low, c, al, top) => { const k = shell(geo(), S1, low).quad([-X, S1, 1], [X, S1, 1], [X, S1, 0], [-X, S1, 0], [.74, .70, .64]), z = .96, h = .97; // an open slab behind bars or glass
  k.quad([-X, S1, z], [X, S1, z], [X, h, z], [-X, h, z], c, al).quad([-X, S1, 0], [-X, S1, z], [-X, h, z], [-X, h, 0], c, al).quad([X, S1, z], [X, S1, 0], [X, h, 0], [X, h, z], c, al);
  if (!low) k.quad([-X, h, 1], [X, h, 1], [X, h, .92], [-X, h, .92], top).quad([-X, h, 1], [-X, h - .06, 1], [X, h - .06, 1], [X, h, 1], top); return k.make(); };
const block = () => shell(geo(), 1).quad([-X, 1, 1], [X, 1, 1], [X, 1, 0], [-X, 1, 0], g3(1)).make();
const closed = () => { const k = geo(), n = 4, f = [.82, .82, .80], g = [.17, .20, .22]; k.quad([-X, 0, .985], [X, 0, .985], [X, 1, .985], [-X, 1, .985], g).quad([-X, 0, 0], [-X, 0, 1], [-X, 1, 1], [-X, 1, 0], g).quad([X, 0, 1], [X, 0, 0], [X, 1, 0], [X, 1, 1], g).quad([-X, 1, 1], [X, 1, 1], [X, 1, 0], [-X, 1, 0], f); // glazed in: panes between white posts
  for (let i = 0; i <= n; i++) { const x = -.48 + .96 * i / n; k.quad([x - .02, 0, 1], [x + .02, 0, 1], [x + .02, 1, 1], [x - .02, 1, 1], f); } k.quad([-X, .9, 1], [X, .9, 1], [X, 1, 1], [-X, 1, 1], f); return k.make(); };
export const cap = (sg,far=false) => { const k = geo(), n = 3, R = (r, y) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 * i / n; return [sg * r * Math.sin(a), y, r * Math.cos(a)]; }), q = (a, b, c, d, t) => sg > 0 ? k.quad(a, b, c, d, t) : k.quad(b, a, d, c, t), o0 = R(1, S0), o1 = R(1, 1), i1 = R(.9, 1), i0 = R(.9, S1); // the rounded end of an International Style balcony
  // The outer edge is identical at either distance. Once the rim is
  // subpixel the dark floor spans the whole fan, as on the long tray.
  function fan(a,b,h,color){
    k.tri(sg>0?a:b,sg>0?b:a,[0,h,0],color);
  }
  const floor=far?R(1,.55):i0;
  for(let i=0;i<n;i++){
    q(o0[i],o0[i+1],o1[i+1],o1[i],g3(1));
    fan(floor[i],floor[i+1],far?.55:S1,far?g3(.41):[.62,.58,.52]);
    if(!far){
      q(o1[i],o1[i+1],i1[i+1],i1[i],g3(1.04));
      q(i0[i+1],i0[i],i1[i],i1[i+1],g3(.8));
      fan(o0[i+1],o0[i],S0,g3(.86));
    }
  }
  return k.make();
};
const awn = () => geo().quad([-X, .62, 1], [X, .62, 1], [X, 1, 0], [-X, 1, 0], g3(1)).quad([-X, .42, 1], [X, .42, 1], [X, .62, 1], [-X, .62, 1], g3(.9)).quad([-X, 1, 0], [X, 1, 0], [X, .62, 1], [-X, .62, 1], g3(.5)).make();

const RAILS = new Set(['para', 'low', 'bars', 'tubes', 'gpane', 'ghold']), SHUT = new Set(['louvre', 'glaz', 'glazf']);
const DULL = [.115, .135, .145];
// what facades.js hangs on one house, said again in plain kits: put(kit, matrix of the thing, width, height, depth, colour, lift from its foot)
export function plain(items, put) {
  for (let i = 0; i < items.length; i++) { const [k, , , e, c] = items[i], w = Math.hypot(e[0], e[1], e[2]);
    if (k === 'slab' || k === 'mid') { const mid = k === 'mid', d = mid ? 1.2 : Math.hypot(e[8], e[9], e[10]); let j = i + 1, kind = mid ? 'para' : null, shut = null;
      while(j<items.length && RAILS.has(items[j][0])){kind ??= items[j][0];j++;}
      if (mid) while (j < items.length && (items[j][0] === 'capL' || items[j][0] === 'capR')) { put(items[j][0], items[j][3], 1.2, 1, 1.2, c, 0); j++; }
      while(j<items.length && SHUT.has(items[j][0])){shut ??= items[j];j++;}
      if (!kind) put('block', e, w, .15, d, c, -.02); else put(kind === 'para' || shut ? 'tray' : kind === 'low' ? 'half' : kind === 'gpane' ? 'pane' : 'bars', e, w, 1, d, c, 0);
      if (shut) { const h = Math.hypot(shut[3][4], shut[3][5], shut[3][6]); if (shut[0] === 'louvre') put('block', e, w * .985, h * .93, d * .96, shut[4].map((v) => v * .82), 1 + h * .07); else put('closed', e, w * .985, h, d * .97, [1, 1, 1], 1); }
      i = j - 1; }
    else if (k === 'solid' || k === 'rail' || k === 'pane') put(k === 'solid' ? 'tray' : k === 'rail' ? 'bars' : 'pane', e, w, 1, 1.2 * Math.hypot(e[8], e[9], e[10]), c, 0);
    else if (k === 'ac') put('small', e, .86, .56, .33, [.72, .71, .66], 0); else if (k === 'awning') put('awn', e, w, 1.0, 1.15, c, -.95); else if (k === 'plant') put('small', e, .8, .55 * Math.hypot(e[4], e[5], e[6]), .34, [.075, .125, .045], .1);
    else if (k === 'shade') put('awn', e, w, .9, 1.1, c, -.85); } }

// ctx: { world, Lit, grain(mat), glow(mat), list, items(b), reach(): [x, y, r] of the full models, lowq }
export function createRelief(ctx) {
  const { world, lowq } = ctx, CELL = 180, REACH = lowq ? 420 : 860, FINE = lowq ? 0 : 348, stat = { tiles: 0, pieces: 0, tris: 0, built: 0, ms: 0, worst: 0, r: 0 };
  const bar = [.30, .30, .30], pane = [.42, .50, .52], K = { tray: [tray(false), tray(true)], bars: [rail(false, bar, .42, g3(.35)), rail(true, bar, .5)], pane: [rail(false, pane, .72, g3(.75)), rail(true, pane, .75)], block: [block(), block()], small: [block(), block()], closed: [closed(), closed()], capL: [cap(-1), cap(-1,true)], capR: [cap(1), cap(1,true)], awn: [awn(), awn()] };
  const cut = (sh) => { Object.assign(sh.uniforms, reliefU); sh.vertexShader = RELIEF_GLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec2 rq = instanceMatrix[3].xz; float rk = rlOut(rq) * step(uRn.z, distance(rq, uRn.xy)); transformed.z *= rk; transformed *= step(.02, rk); }`); };
  const wrap = (m, tag) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { cut(sh); was.call(this, sh, r); }; m.customProgramCacheKey = function () { return tag + key.call(this); }; return m; };
  const mat = wrap(ctx.glow(ctx.grain(new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }))), 'relief'); mat.alphaToCoverage = !lowq;
  (mat.defines??={}).SK_OFF='';
  const depth = wrap(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), 'reliefD');
  const cells = new Map(); for (const b of ctx.list) { if (!b.pts || b.floors<2 || b.style>5 || b.hidden || b.onRoad || b.vols && !b.split || b.lm) continue; const i = Math.floor(b.cx / CELL), j = Math.floor(b.cy / CELL), k = i * 4099 + j; let c = cells.get(k); if (!c) cells.set(k, (c = { x: (i + .5) * CELL, y: (j + .5) * CELL, b: [], at: 0, parts: null, meshes: null, d: 0 })); c.b.push(b); }
  let want = [], allocated = -1, px = 1e9, py = 1e9, n = 0, r = 0, shown = false; const live = new Set();
  function some(c, until) { // a few more houses of a square; true when it is done
    c.parts ??= {}; while (c.at < c.b.length) { const b = c.b[c.at++];
      plain(ctx.items(b), (k, e, w, h, d, col, up) => { const q = c.parts[k === 'half' ? 'tray' : k] ??= { M: [], C: [] }, a = Math.hypot(e[0], e[1], e[2]) || 1, z = Math.hypot(e[8], e[9], e[10]) || 1; if (k === 'half') h = .62; q.M.push(e[0] / a * w, 0, e[2] / a * w, e[3], 0, h, 0, 0, e[8] / z * d, 0, e[10] / z * d, 0, e[12], e[13] + up, e[14], 1); q.C.push(col[0], col[1], col[2]); });
      stat.built++; if (performance.now() > until) return c.at >= c.b.length; } return true; }
  const far=ctx.camera&&reliefPages(world,ctx.camera,K,mat);
  let changed=true;
  const lastEye=new THREE.Vector3(),lastReach=new THREE.Vector4(),lastNear=new THREE.Vector3();
  function raise(c) {
    changed=true;
    c.meshes=[];
    for(const k in c.parts){
      const {M,C}=c.parts[k],m=new THREE.InstancedMesh(K[k][lowq?1:0],mat,0);
      m.count=C.length/3;
      m.instanceMatrix=new THREE.InstancedBufferAttribute(new Float32Array(M),16);
      m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(C),3);
      m.customDepthMaterial=depth;
      m.boundingSphere=new THREE.Sphere(new THREE.Vector3(c.x,14,-c.y),CELL*.75+40);
      m.castShadow=false;m.receiveShadow=true;
      m.matrixAutoUpdate=m.matrixWorldAutoUpdate=false;
      m.raycast=()=>{};
      m.visible=false;
      Object.assign(m.userData,{kind:'relief',k,off:true,mirrored:-1});
      if(far)m.userData.page=reliefPage(m);
      c.meshes.push(m);
    }
    c.parts=null;
    live.add(c);
  }
  function unbatched(m){
    if(m.parent)return;
    const shapes=K[m.userData.k];
    const levels=m.userData.reliefShapes=lowq?shapes:shapes.map(g=>geometryBinding(m,g));
    m.geometry=levels[lowq?1:0];
    world.add(m);
    if(!lowq&&levels[0].index.count>levels[1].index.count)shadowShape(m,()=>levels[1]);
  }
  function publish(cam) {
    // The masks are dynamic uniforms. If no page changed and the exact
    // projection, orbit centre and reaches repeat, all published rows,
    // caster flags and distances still apply to the current draw.
    if(far&&!far.begin(!lowq&&!changed&&lastEye.equals(cam)&&lastReach.equals(reliefU.uRl.value)&&lastNear.equals(reliefU.uRn.value)))return;
    changed=false;
    lastEye.copy(cam);
    lastReach.copy(reliefU.uRl.value);
    lastNear.copy(reliefU.uRn.value);
    stat.tiles=stat.pieces=stat.tris=0;
    for(const c of live){
      const vis=c.d-CELL*.75<r;
      if(vis)stat.tiles++;
      const dc=Math.hypot(c.x-cam.x,c.y+cam.z,cam.y);
      const level=lowq||dc>FINE?1:0;
      for(const m of c.meshes){
        const {k,page}=m.userData;
        m.visible=false;
        if(!vis||k==='small'&&dc>480)continue;
        stat.pieces+=m.count;
        stat.tris+=m.count*K[k][level].index.count/3;
        if(far&&level){
          if(!lowq&&retracted(page.box,lastReach,lastNear))continue;
          // Only a narrow street view has a large fraction of its coarse
          // rows retracted. Keep long-range batches contiguous in flight.
          if(lowq||lastReach.z>FINE)far.add(k,page);
          else far.add(k,page,lastReach,lastNear);
          continue;
        }
        // Adding to the world settles any missing building lift. Do it
        // at the usual distance even if this page is fully retracted.
        unbatched(m);
        m.visible=!page||lowq||!retracted(page.box,lastReach,lastNear);
        m.geometry=m.userData.reliefShapes[level];
        m.castShadow=!lowq&&dc<340&&k!=='small';
      }
    }
    far?.finish();
  }
  function drop(c) { changed=true; for (const m of c.meshes || []) { forgetCaster(m); world.remove(m); m.dispose(); } c.meshes = c.parts = null; c.at = 0; live.delete(c); }
  return { stat, cells, live, tick(cam, fx, fz, on, still) { n++;
      if (!on) { if (shown) { far?.hide();shown = false;px=1e9; reliefU.uRl.value.z = 0; for (const c of live) for (const m of c.meshes) m.visible = false; } return; } shown = true;
      const a = lowq ? 150 : 300, x = cam.x + Math.max(-a, Math.min(a, fx - cam.x)), y = -(cam.z + Math.max(-a, Math.min(a, fz - cam.z))); // from the air the houses lie ahead of the eye
      // In a street the view stops at the next few blocks. Do not assemble
      // thousands of invisible balconies to the aerial radius at this height.
      const reach = THREE.MathUtils.lerp(lowq ? 170 : 305, REACH, THREE.MathUtils.smoothstep(cam.y, 10, 92));
      const extent = Math.ceil(reach/40)*40;
      if (extent !== allocated || Math.hypot(x - px, y - py) > 25 || reliefU.uRl.value.z===0&&r>0) { changed=true; allocated = extent; px = x; py = y; want = []; for (const c of cells.values()) { c.d = Math.hypot(c.x - x, c.y - y); if (c.d < extent + CELL * .75) want.push(c); else if (c.d > extent + 170 + CELL * .75 && (c.meshes || c.parts)) drop(c); } want.sort((p, q) => p.d - q.d); }
      const t0 = performance.now(), until = t0 + (lowq?1:still?2.6:1.6); let next = null; for (const c of want) { if (c.meshes) continue; if (performance.now() > until || !some(c, until)) { next = c; break; } raise(c); if (performance.now() > until) { next = want.find((q) => !q.meshes) || null; break; } }
      const ms = performance.now() - t0; stat.ms += ms; stat.worst = Math.max(stat.worst, ms);
      const goal = next ? Math.max(0, Math.min(reach, next.d - CELL * .75)) : reach; r = goal < r ? Math.max(goal, r - 14) : Math.min(goal, r + 9); reliefU.uRl.value.set(x, -y, r, 1); stat.r = r;
      // The camera can turn even while the same streets remain live.
      if(far||n%6===0||next||goal!==r)publish(cam);
    },
    near(q) { reliefU.uRn.value.set(q[0], -q[1], q[2]); } }; }
