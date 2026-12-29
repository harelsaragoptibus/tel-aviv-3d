import { inViewer } from './viewer-space.mjs?v=141';
import {insideLot,parkingLines,lotJobs} from './parking-plan.mjs?v=141';
import {distantParking} from './distant-parking.mjs?v=141';
import {neighbourhoodWork, splitPath, widen} from './pavement-paths.mjs?v=141';
import { carBody, roofBoxes } from './car-finish.js?v=141';
import { uploadChangedInstances as uploadInstances } from './instance-updates.mjs?v=141';
import { shadowShape } from './casters.mjs?v=141';
// Parked cars and people on the pavements around the viewer.
// Published CC BY car models (see scripts/cars and the README). Order and weights come from the packed metadata.
// People: Microsoft Rocketbox avatars (MIT), thinned, with a recorded walk stored as positions per frame.
import * as THREE from 'three';
import { dress, cloth, wear, armature, ARM_VERT, parties, locate, tangents, Manners, PERSON } from './passers.js?v=141';
const fr = (x) => x - Math.floor(x), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
// what is actually parked on an Israeli street: mostly white, silver and grey
export const PAINT = [[.68, .69, .69], [.71, .705, .68], [.64, .655, .67], [.46, .475, .49], [.40, .41, .42], [.20, .21, .225], [.115, .12, .13], [.014, .014, .016], [.024, .027, .036], [.026, .055, .15], [.24, .012, .014], [.36, .335, .285], [.055, .095, .10]];
export const TINT = [[0, 22], [1, 13], [3, 11], [4, 10], [5, 12], [6, 9], [7, 8], [8, 5], [9, 5], [10, 3], [11, 1], [12, 1]].flatMap(([i, n]) => Array(n).fill(i)); // white, silver and grey, black, then the rest
let lastCar = [-1, -1]; const other = (m, p) => { if (m === lastCar[0] && (p === lastCar[1] || h(m, p, lastCar[1]) < .6)) m = [1, 2, 0, 3][(m + p) % 4]; lastCar = [m, p]; return lastCar; }; // no two alike side by side

export async function loadStreetModels(v) {
  const [ch, ph] = await Promise.all(['cars', 'people'].map(async name => {
    const r = await fetch('mdl/' + name + '.json' + v);
    if (!r.ok) throw Error('Missing ' + name + ' metadata');
    return r.json();
  }));
  return { ch, ph };
}

import { seatWalkCycle } from './contact.mjs?v=141';
export function decodeCar(l, cb) {
  let o = l.o; const take = (T, n, b) => { const a = new T(cb, o, n*b/T.BYTES_PER_ELEMENT); o += Math.ceil(n * b / 4) * 4; return a; };
  const p = take(Int16Array, l.v, 6), n = take(Int8Array, l.v, 4), u = take(Uint16Array, l.v, 4), i = take(Uint16Array, l.i, 2);
  const pos = new Float32Array(p.length);
  for (let k=0; k<p.length; k++) pos[k] = p[k] / 4000;
  // Preserve the four-byte normal and material record on the GPU.
  const record = new THREE.InterleavedBuffer(n.slice(), 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(record, 3, 0, true));
  g.setAttribute('aKind', new THREE.InterleavedBufferAttribute(record, 1, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(u.slice(), 2, true));
  g.setIndex(new THREE.BufferAttribute(i.slice(), 1));
  return g;
}

// All four tyres share dimensions and are symmetric about the origin.
// A single instanced record replaces four floats per vertex.
export function movingCarGeometry(source, capacity) {
  const g = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(source.attributes)) g.setAttribute(key,attr);
  g.setIndex(source.index);
  const {position, aKind} = source.attributes;
  const box = new THREE.Box3(), point = new THREE.Vector3();
  for (let i=0; i<position.count; i++) if (aKind.getX(i) >= 3) {
    point.fromBufferAttribute(position,i);
    if (point.x > 0 && point.z > 0) box.expandByPoint(point);
  }
  box.getCenter(point);
  const axis = new Float32Array([point.y, point.x, (box.max.y-box.min.y)/2, point.z]);
  g.setAttribute('axle', new THREE.InstancedBufferAttribute(axis,4,false,capacity));
  return g;
}

// A detailed ground-floor volume can extend beyond the surveyed footprint.
// Bucket only the additional rings. The margin lets us look up the car's
// centre once, even when its nose crosses a cell boundary.
export function parkingVolumes(buildings) {
  const cells = new Map();
  const key = (i,j) => i*100003+j;
  for (const b of buildings) {
    if (!b.vols || b.onRoad || b.hidden) continue;
    for (const part of b.vols) {
      const ring = part.pts;
      if (!ring || ring === b.pts || part.y0 > 2 || part.y1 <= .1 || part.open) continue;
      let l=Infinity, r=-Infinity, s=Infinity, n=-Infinity;
      for (const [x,y] of ring) {
        l=Math.min(l,x); r=Math.max(r,x); s=Math.min(s,y); n=Math.max(n,y);
      }
      const box = {l,r,s,n,part};
      for (let i=Math.floor((l-3)/50); i<=Math.floor((r+3)/50); i++)
        for (let j=Math.floor((s-3)/50); j<=Math.floor((n+3)/50); j++) {
          const k=key(i,j);
          if (!cells.has(k)) cells.set(k,[]);
          cells.get(k).push(box);
        }
    }
  }
  return ([x,y,yaw],spec) => {
    const nearby = cells.get(key(Math.floor(x/50),Math.floor(y/50)));
    if (!nearby) return false;
    const a=spec.len/2, b=spec.w/2, c=Math.cos(yaw), s=Math.sin(yaw);
    for (const box of nearby) {
      if (box.part.y0 > spec.h+.1 || x<box.l-3 || x>box.r+3 || y<box.s-3 || y>box.n+3) continue;
      // Segment vs oriented rectangle, testing the two local axes and
      // the segment normal. Parity covers a car wholly inside the ring.
      const ring=box.part.pts;
      let inside=false;
      for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
        const dx=ring[i][0]-x, dy=ring[i][1]-y, ex=ring[j][0]-x, ey=ring[j][1]-y;
        if ((dy>0)!==(ey>0) && dx > dy*(ex-dx)/(ey-dy)) inside=!inside;
        const u=dx*c+dy*s, v=dy*c-dx*s, p=ex*c+ey*s, q=ey*c-ex*s;
        if (Math.min(u,p)>a || Math.max(u,p)<-a || Math.min(v,q)>b || Math.max(v,q)<-b) continue;
        if (Math.abs(u*q-v*p) <= a*Math.abs(q-v)+b*Math.abs(p-u)) return true;
      }
      if (inside) return true;
    }
    return false;
  };
}

export async function createStreetLife(ctx) { // world, Lit, lowq, roads, areas, blocked(x, y, tree), gap(x, y), busNear(x, y), stopNear(x, y), onCar(x, y), v
  const { ch, ph } = await ctx.assets;
  ctx.assets = null;
  const low = ctx.lowq;
  // ---- cars
  const mix = ch.flatMap(({weight}, i) => Array(weight).fill(i));
  const delivery = ch.findIndex(m => m.n === 'sprinter');
  const carMat = new ctx.Lit({ roughness: .4, side: THREE.DoubleSide });
  carMat.onBeforeCompile = carBody(ctx, low);
  const models = ctx.models;
  const CAP = low ? 24 : 90, cars = ch.map(c => c.lod.map(l => {
    const m = new THREE.InstancedMesh(undefined, carMat, CAP); m.count = 0; m.userData.ride = 'x'; m.userData.half = 1.35; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); ctx.world.add(m); models.car(m); return m; }));
  if (!low) for (const [a, b, c] of cars) if (b) { shadowShape(a, (pass) => (pass === 'still' && c || b).geometry); if (c) shadowShape(b, () => c.geometry); }
  await ctx.yieldBatch();
  const PARK = new Set(['residential', 'living_street', 'unclassified', 'tertiary']), GC = 120, grid = new Map(), put = (o, x, y) => { const k = Math.floor(x / GC) * 100003 + Math.floor(y / GC); let a = grid.get(k); if (!a) grid.set(k, (a = { roads: new Set(), lots: new Set() })); return a; };
  for (const r of ctx.roads) if (r.pts) for (const p of r.pts) put(r, p[0], p[1]).roads.add(r);
  await ctx.yieldBatch();
  for (const r of ctx.roads) if (r.pts) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = GC / 2; s < L; s += GC / 2) put(r, a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L).roads.add(r); }
  for (const a of ctx.areas) if (a.k === 'parking') {
    const r=a.r[0];
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(let j=0;j<r.length;j+=2){
      x0=Math.min(x0,r[j]);x1=Math.max(x1,r[j]);y0=Math.min(y0,r[j+1]);y1=Math.max(y1,r[j+1]);
    }
    for(let i=Math.floor(x0/GC);i<=Math.floor(x1/GC);i++)
      for(let j=Math.floor(y0/GC);j<=Math.floor(y1/GC);j++)put(a,i*GC,j*GC).lots.add(a);
  }
  const mk = (x, y, yaw, id) => { const van = delivery >= 0 && ctx.workAt && h(id, 31) < .34 && ctx.workAt(x, y); if (van) return [x, y, yaw, delivery, PAINT[h(id, 33) < .7 ? 0 : 2], id]; /* delivery vans where the workshops are */ const [m, p] = other(mix[Math.floor(h(id, 3) * mix.length)], TINT[Math.floor(h(id, 5) * TINT.length)]); return [x, y, yaw, m, PAINT[p], id]; };
  const intersectsPart = parkingVolumes(ctx.buildings || []);
  const clear = candidate => !intersectsPart(candidate,ch[candidate[3]]);
  const okCar = (x, y, dx, dy) => { for (const f of [-2.6, -1.3, 0, 1.3, 2.6]) for (const l of [-1.1, 1.1]) if (ctx.blocked(x + dx * f - dy * l, y + dy * f + dx * l, 0.7)) return false; return !ctx.busNear(x, y) && !ctx.stopNear(x, y) && !(ctx.lane && ctx.lane(x, y, dx, dy)); };
  // where the kerb was measured, cars stand in the real parking lane beside the carriageway, clear of every bus
  const taken = new Map(), clash = (x, y, ex, ey) => { const i = Math.floor(x / 6), j = Math.floor(y / 6), hit = (ax, ay, ux, uy, bx, by, vx, vy) => { for (const f of [-2.3, -1.1, 0, 1.1, 2.3]) for (const w of [-.95, .95]) { const px = bx + vx * f - vy * w - ax, py = by + vy * f + vx * w - ay; if (Math.abs(px * ux + py * uy) < 2.4 && Math.abs(-px * uy + py * ux) < 1) return true; } return false; };
    for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const c of taken.get((i + p) * 100003 + j + q) || []) if (hit(c[0], c[1], c[2], c[3], x, y, ex, ey) || hit(x, y, ex, ey, c[0], c[1], c[2], c[3])) return true; const k = i * 100003 + j; (taken.get(k) || taken.set(k, []).get(k)).push([x, y, ex, ey]); return false; }; // cars of two streets that meet at a corner
  const laneCars = (r, out) => { const id0 = r.pts[0][0] * 1.7 + r.pts[0][1] * 3.1; let run = 0, tot = 0; for (let i = 1; i < r.pts.length; i++) tot += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
    for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / (L || 1), dy = (y1 - y0) / (L || 1);
      for (const sd of [1, -1]) for (let s = 2.7; s < L - 2.5;) { const at = run + s, k = [-2.4, 0, 2.4].map((e) => ctx.kerb(r, at + e, -sd)), v = k.some((q) => q == null) ? 0 : Math.min(...k) - r.w / 2, id = id0 + i * 17.3 + s * 1.31 + sd, ko = ctx.kerbOff ? ctx.kerbOff(r, at, sd) : null, pk = ctx.kerb(r, at, sd), vo = pk == null ? 0 : pk - r.w / 2, free = Math.min(...k) - 4.9 + (ko == null ? r.w / 2 : ko) - (vo >= 4.6 ? 4.9 : vo >= 1.85 ? 2.05 : 0), across = v >= 4.6 && free >= 6; s += across ? 2.6 : 5.6; if (v < 1.85 || at < 9 || at > tot - 9 || h(id) > .82) continue;
        const off = r.w / 2 + (across ? v - 2.45 : v - 1.02) + (h(id, 2) - .5) * .1, x = x0 + dx * (at - run) + dy * off * sd, y = y0 + dy * (at - run) - dx * off * sd, ex = across ? dy * sd : dx * sd, ey = across ? -dx * sd : dy * sd; let ok = !ctx.stopNear(x, y);
        if (!ok) continue;
        const yaw = Math.atan2(ey, ex) + (h(id, 7) - .5) * .035;
        const candidate = mk(x, y, yaw, id);
        const spec = ch[candidate[3]], hl = spec.len / 2, hw = spec.w / 2;
        const ux = Math.cos(yaw), uy = Math.sin(yaw);
        for (const f of [-hl, -hl/2, 0, hl/2, hl]) for (const w of [-hw, hw]) {
          const px = x + ux*f - uy*w, py = y + uy*f + ux*w;
          if (ctx.gap(px, py) < .02 || ctx.blocked(px, py, .6)) ok = false;
        }
        const before = out[out.length - 1]; // the bays are for cars: two vans in a row would touch
        if (before && Math.hypot(before[0] - x, before[1] - y) < (ch[before[3]].len + spec.len) / 2 + .25 && Math.abs((before[0] - x) * ux + (before[1] - y) * uy) > 3) ok = false;
        if (ok && clear(candidate) && !clash(x, y, ux, uy)) out.push(candidate); } run += L; } return out; };
  const allocateRoad = (r) => { if (r._cars) return r._cars; const out = (r._cars = []); if (ctx.kerb && ctx.kerb(r, 0, 1) !== undefined) return r.w < 2.5 ? out : laneCars(r, out); if (!PARK.has(ctx.cls(r)) || r.w < 5.4) return out; const both = r.w >= 7.4, base = r.pts[0][0] * 1.7 + r.pts[0][1] * 3.1; let run = 0, tot = 0; for (let i = 1; i < r.pts.length; i++) tot += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
    for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < 6) { run += L; continue; } const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
      for (const sd of both ? [1, -1] : [1]) for (let s = 2.8 + h(base, i, sd) * 2; s < L - 2.8; s += 5.5) { const id = base + i * 17.3 + s * 1.31 + sd, at = run + s; if (at < 11 || at > tot - 11 || h(id) > .74) continue;
        const j = (h(id, 1) - .5) * .5, off = r.w / 2 - 1.12 + (h(id, 2) - .5) * .12, x = x0 + dx * (s + j) + dy * off * sd, y = y0 + dy * (s + j) - dx * off * sd, ox = dy * sd, oy = -dx * sd;
        if (ctx.gap(x + ox * 1.75, y + oy * 1.75) < .15 || ctx.gap(x + ox * 1.75 + dx * 3.6, y + oy * 1.75 + dy * 3.6) < .15 || ctx.gap(x + ox * 1.75 - dx * 3.6, y + oy * 1.75 - dy * 3.6) < .15 || !okCar(x, y, dx, dy)) continue; // a side street or a junction: nobody parks across it
        const candidate = mk(x, y, Math.atan2(dy * sd, dx * sd) + (h(id, 7) - .5) * .035, id);
        if (clear(candidate)) out.push(candidate); } run += L; } return out; };
  const roadCars = r => {
    if(r._cars)return r._cars;
    const list=allocateRoad(r);
    for(const c of list)parking.add(c);
    return list;
  };
  function* fillLot(a) {
    const out=[];
    let count=0;
    for(const [x,y,vx,vy] of parkingLines(a,false,ctx.roads,ctx.cls)){
      if(++count%5===0)yield;
      const id=x*1.3+y*2.7;
      if(h(id)>.66)continue;
      let ok=true;
      for(const f of [-2.5,2.5])for(const l of [-1,1]){
        const px=x+vx*f-vy*l,py=y+vy*f+vx*l;
        if(!insideLot(a,px,py)||ctx.gap(px,py)<.3)ok=false;
      }
      if(!ok||!okCar(x,y,vx,vy))continue;
      const yaw=Math.atan2(vy,vx)+(h(id,4)>.5?Math.PI:0)+(h(id,7)-.5)*.06;
      const candidate=mk(x,y,yaw,id);
      if(ch[candidate[3]].len>4.94 || !clear(candidate)||clash(x,y,vx,vy))continue;
      out.push(candidate);parking.add(candidate);
    }
    return out;
  }
  const fills=lotJobs(fillLot),lotCars=fills.get;
  const parking=distantParking(ctx,ch,fills);
  // ---- people
  function decodeWalk(p, pb) {
    const FR = 16, n = p.v, raw = new Int16Array(pb, p.o, FR * n * 4), uv = new Uint16Array(pb.slice(p.o + FR * n * 8, p.o + FR * n * 8 + n * 4)), io = p.o + FR * n * 8 + n * 4, ix = new Uint16Array(pb.slice(io, io + p.i * 2)), d = new Float32Array(FR * n * 4);
    for (let k = 0; k < FR * n; k++) { d[k * 4] = raw[k * 4] / 12000; d[k * 4 + 1] = raw[k * 4 + 1] / 12000; d[k * 4 + 2] = raw[k * 4 + 2] / 12000; d[k * 4 + 3] = raw[k * 4 + 3] & 65535; }
    seatWalkCycle(d,n,FR);
    const texture = new THREE.DataTexture(d, n, FR, THREE.RGBAFormat, THREE.FloatType); texture.needsUpdate = true; const g = new THREE.BufferGeometry(), P0 = new Float32Array(n * 3), id = new Float32Array(n); for (let k = 0; k < n; k++) { P0[k * 3] = d[k * 4]; P0[k * 3 + 1] = d[k * 4 + 1]; P0[k * 3 + 2] = d[k * 4 + 2]; id[k] = k; }
    g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aId', new THREE.BufferAttribute(id, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.userData.arm = armature(d, n, uv, p.n.startsWith('Male')); g.setAttribute('aArm', new THREE.BufferAttribute(g.userData.arm.aArm, 3));
    return { g, texture };
  }
  const people = ph.map((p, i) => {
    const animation = { value:null };
    const PC = low ? 8 : 64, ia = new THREE.InstancedBufferAttribute(new Float32Array(PC * 4), 4), arm = { uPiv: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uF0: { value: 0 }, body: null, set(b) { this.body = b; b.piv.forEach((v, k) => this.uPiv.value[k].copy(v)); this.uF0.value = b.f0; } }; // aCyc: step, what the arms do, clothes, child
    const vp = `attribute float aId; attribute vec4 aCyc; uniform sampler2D uVat;
      vec4 vF(float f){ return texelFetch(uVat, ivec2(int(aId + 0.5), int(mod(f, 16.0))), 0); }
      vec3 vN(float w){ float a = floor(w / 256.0), b = w - a * 256.0; vec2 o = vec2(a > 127.5 ? a - 256.0 : a, b > 127.5 ? b - 256.0 : b) / 127.0; vec3 q = vec3(o.x, 1.0 - abs(o.x) - abs(o.y), o.y); if (q.y < 0.0) q.xz = (1.0 - abs(q.zx)) * vec2(q.x < 0.0 ? -1.0 : 1.0, q.z < 0.0 ? -1.0 : 1.0); return normalize(q); }\n`;
    const walk = (sh) => { Object.assign(sh.uniforms, { uVat: animation, uPiv: arm.uPiv, uF0: arm.uF0 }); sh.vertexShader = vp + ARM_VERT + sh.vertexShader.replace('#include <beginnormal_vertex>', 'float cf = floor(aCyc.x * 16.0), ct = fract(aCyc.x * 16.0); vec4 fA = vF(cf), fB = vF(cf + 1.0); vec3 objectNormal = vN(ct < 0.5 ? fA.w : fB.w); if (aCyc.y > 0.5) objectNormal = armed(objectNormal, vN(vF(uF0).w), aCyc.y, true);').replace('#include <begin_vertex>', `vec3 transformed = mix(vF(floor(aCyc.x * 16.0)).xyz, vF(floor(aCyc.x * 16.0) + 1.0).xyz, fract(aCyc.x * 16.0)); if (aCyc.y > 0.5) transformed = armed(transformed, vF(uF0).xyz, aCyc.y, false); transformed = child(transformed, aCyc.w);`); if (sh.fragmentShader.includes('color_fragment')) dress(sh, i, 'aCyc.z'); };
    const mat = new ctx.Lit({ alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }); mat.onBeforeCompile = walk; mat.customProgramCacheKey = () => 'walk'; // one texture of poses each
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .45 }); dm.onBeforeCompile = walk; dm.customProgramCacheKey = () => 'walkd';
    const m = new THREE.InstancedMesh(undefined, mat, PC); m.customDepthMaterial = dm; m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.userData = { ride: 'z', animation, ia, arm, dur: p.dur, tall: p.h, cap: PC }; ctx.world.add(m); models.person(m); return m; });
  const BUSY = { pedestrian: 9, primary: 17, secondary: 15, tertiary: 17, footway: 30, living_street: 26, residential: 27, unclassified: 27 };
  // how far to the left and right of the middle line of a walk the pavement is free, for each of its points; smoothed so that nobody jumps aside
  function* traceRoad(r) { let steps=0; const out = [], c = ctx.cls(r), every = BUSY[c] || (c === 'path' && (r.flags & 2) ? 24 : 0); /* the bridges over the Ayalon and the Yarkon are mapped as paths */ if (!every) return out; const aisle=ctx.marketAisle?.(r), plaza=ctx.pavedEdges?.get(r.i);
    const crowd=aisle?(low?2.76:3.95):ctx.crowd?ctx.crowd(r):1; const blkAt = (x, y, w) => (plaza&&!plaza.fits(x,y,.62)) || (up && ctx.deck(x, y, w) ? true : (ctx.kerbside && !ctx.kerbside(x, y)) || ctx.blocked(x, y, .75) || ctx.gap(x, y) < (foot ? .4 : .75) || (!foot && ctx.median && ctx.median(x, y)) || ctx.stopNear(x, y, 3)); const near = (x, y, w) => (plaza&&!plaza.fits(x,y,.32)) || (up && ctx.deck(x, y, w) ? true : (ctx.kerbside && !ctx.kerbside(x, y)) || ctx.blocked(x, y, .46) || (ctx.inside && ([.27, -.27].some((d) => ctx.inside(x + d, y) || ctx.inside(x, y + d) || ctx.inside(x + d * .7, y + d * .7) || ctx.inside(x + d * .7, y - d * .7)))) || ctx.gap(x, y) < .42 || (!foot && ctx.median && ctx.median(x, y)) || ctx.stopNear(x, y, 3)); /* a shoulder may come nearer to a tree than the middle of the walk */ const foot = c === 'footway' || c === 'pedestrian' || c === 'path', up = foot && ctx.deck && ((r.flags & 2) || r.layer > 0), /* a footbridge: what lies below does not matter; on a median people walk only where a path is mapped */ base = r.pts[0][0] * 2.3 + r.pts[0][1] * 1.9;
    for (const sd of foot ? [0] : [1, -1]) { let runP = []; const flush = () => { if (runP.length >= (up ? 6 : 9)) { // Offsetting a road around a bend stretches the outside pavement.
        // Use actual walking distance for both speed and stride.
        const dist = runP.dist = new Float64Array(runP.length);
        for (let i = 1; i < runP.length; i++) dist[i] = dist[i - 1] + Math.hypot(runP[i][0] - runP[i - 1][0], runP[i][1] - runP[i - 1][1]);
        const L = dist[dist.length - 1], market = foot && crowd >= 2.5, n = Math.max(up || h(base, runP.length, sd) < L * crowd / every ? 1 : 0, Math.floor(L * crowd / every * (market ? 1.7 : 1))); for(const path of splitPath(runP,n)) out.push({ ...path, id: base + runP.length * .37 + sd * 1.7 + out.length * 5.3, blk: blkAt, near, market, aisle }); } runP = []; };
      let side = 1.75; const edge = (sd, at) => ctx.kerbMax ? ctx.kerbMax(r, -sd, at) - .45 : r.w / 2; if (!foot) { let best = 1e9; for (const q of [1.75, 3.2, 4.5, 1.1]) { let bad = 0, n = 0, at = 0; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0) || 1; for (let s = 1; s < L; s += 5) { if(++steps%52===0) yield; const e = edge(sd, at + s) + q, x = x0 + (x1 - x0) * s / L + (y1 - y0) / L * e * sd, y = y0 + (y1 - y0) * s / L - (x1 - x0) / L * e * sd; n++; if (ctx.blocked(x, y, .75) || ctx.gap(x, y) < .75 || (ctx.kerbside && !ctx.kerbside(x, y))) bad++; } at += L; } if (bad < best - n * .12) { best = bad; side = q; } } } // the line along the pavement with the fewest obstacles: beside a bike path, not on it
      let carry = 0, ran = 0; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < .1) continue; const dx = (x1 - x0) / L, dy = (y1 - y0) / L, r0 = ran; ran += L; for (let s = carry; s < L; s += 2) { if(++steps%12===0) yield; const off = foot ? 0 : ctx.kerbMax ? ctx.kerbMax(r, -sd, r0 + s) + side - .45 : r.w / 2 + side, x = x0 + dx * s + dy * off * sd, y = y0 + dy * s - dx * off * sd; if (up && ctx.deck(x, y, Math.atan2(dy, dx))) { runP.push([x, y]); carry = s + 2 - L; continue; } // A clear pair of endpoints can still straddle an obstacle. Try
        // a small detour on the same pavement before splitting the run.
        const previous = runP[runP.length - 1];
        let next = null;
        for (const offset of plaza?.offsets || [0, .5, -.5, 1, -1, 1.5, -1.5]) {
          if (offset && (up || (foot && !plaza && Math.abs(offset) > r.w / 2))) continue;
          const a = x + dy * offset, b = y - dx * offset;
          if (blkAt(a, b, Math.atan2(dy, dx))) continue;
          if (previous) {
            const u = a - previous[0], v = b - previous[1], angle = Math.atan2(v, u);
            const steps = Math.ceil(Math.hypot(u, v) / .4);
            if (steps > 9 || u * dx + v * dy < .25) continue;
            let clear = true;
            for (let j = 1; j < steps; j++) {
              if (blkAt(previous[0] + u * j / steps, previous[1] + v * j / steps, angle)) {
                clear = false;
                break;
              }
            }
            if (!clear) continue;
          }
          next = [a, b];
          break;
        }
        if (!next) {
          flush();
          if (!blkAt(x, y, Math.atan2(dy, dx))) next = [x, y];
        }
        if (next) runP.push(next);
        carry = s + 2 - L; } } flush(); } return out; };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), SC = new THREE.Vector3(), C = new THREE.Color();
  let near = [], walkers = [], fx = 1e9, fy = 1e9, on = false; const RC = low ? 70 : 230, RP = low ? 45 : 120;
  function gather(x, y) { const rs = new Set(), ls = new Set(); for (let i = Math.floor((x - RC) / GC); i <= Math.floor((x + RC) / GC); i++) for (let j = Math.floor((y - RC) / GC); j <= Math.floor((y + RC) / GC); j++) { const c = grid.get(i * 100003 + j); if (c) { c.roads.forEach((r) => rs.add(r)); c.lots.forEach((a) => ls.add(a)); } }

    const items=[];
    near=[]; walkers=[];
    const accept=c=>{if((c[0]-x)**2+(c[1]-y)**2<RC*RC)near.push(c);};
    function ready(w){
      const q=w.p[w.p.length>>1];
      if((q[0]-x)**2+(q[1]-y)**2>(RP+w.L*.5)**2)return false;
      if(w.all){walkers.push(...w.all);return false;}
      return !!w.n && (!ctx.covered || ctx.covered(...w.bounds));
    }
    for(const r of rs){
      if(r._cars)r._cars.forEach(accept);
      const pending=r._walk ? r._walk.filter(ready) : [];
      if(r._cars && r._walk && !pending.length)continue;
      let d=Infinity;
      for(let i=1;i<r.pts.length;i++){
        const a=r.pts[i-1], b=r.pts[i];
        const u=b[0]-a[0],v=b[1]-a[1],dx=x-a[0],dy=y-a[1];
        const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(u*u+v*v||1)));
        d=Math.min(d,(dx-t*u)**2+(dy-t*v)**2);
      }
      if(d>(RC+26)**2)continue;
      items.push({d,step(){
        if(!r._cars){roadCars(r).forEach(accept);carsChanged=true;return false;}
        if(!r._walk && d<(RP+45)**2){
          let job=tracing.get(r);
          if(!job) tracing.set(r,job=traceRoad(r));
          const state=job.next();
          if(!state.done)return false;
          tracing.delete(r);
          r._walk=state.value;
          for(const w of r._walk)if(ready(w))pending.push(w);
          if(pending.length)return false;
        }
        if(pending.length)walkers.push(...fill(pending.pop()));
        return !pending.length;
      }});
    }
    for(const a of ls) {
      if(a._cars)a._cars.forEach(accept);
      else items.push({d:(a.r[0][0]-x)**2+(a.r[0][1]-y)**2,step(){
        if(!fills.step(a))return false;
        a._cars.forEach(accept);carsChanged=true;return true;
      }});
    }
    tasks.set(items);
    carsChanged=true;
  }
  const tasks=neighbourhoodWork();
  let tracing=new WeakMap(),carsChanged=false;
  // Two maps of the same pavement give two walks on top of each other: the later one stays empty. Everybody else is told where people walk.
  const trod = new Map(); let serial = 0, known = 0; const T = (i, j) => i * 100003 + j;
  function onWalk(x, y, r, self, c = 2, s = 0) { const i = Math.floor(x), j = Math.floor(y); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = trod.get(T(i + a, j + b)); if (l) for (const q of l) if (q[2] !== self && Math.hypot(q[0] - x, q[1] - y) < q[3] + r && (c > 1 || Math.abs(q[4] * c + q[5] * s) > .75)) return true; } return false; }
  // garden walls and hedges are known only near the viewer: keep the longest stretch that none of them crosses
  function open(run) { if (!ctx.fence || low || !run.p.length) return; const bad = run.p.map((p, i) => { const q = run.p[i + 1] || p; for (const t of [0, .25, .5, .75]) if (ctx.fence(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)) return true; return run.near(p[0], p[1], 0) || run.near((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0); }); if (!bad.some(Boolean)) return; let best = [0, 0]; for (let i = 0, s = 0; i <= bad.length; i++) if (i === bad.length || bad[i]) { if (i - s > best[1] - best[0]) best = [s, i]; s = i + 1; } const P = run.p.slice(best[0], best[1]), L0 = run.L; if (P.length < 6) { run.n = 0; return; } const d = (P.dist = new Float64Array(P.length)); for (let i = 1; i < P.length; i++) d[i] = d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); run.p = P; run.L = d[d.length - 1]; run.n = Math.max(run.n ? 1 : 0, Math.round(run.n * run.L / L0)); }
  // a walk is wide in one place and narrow in the next: each stretch gets the traffic it can take
  function fill(run) { if (run.all) return run.all; open(run); const P = run.p; if (!run.n) return (run.all = []); widen(P, (x, y, w) => run.near(x, y, w) || (!low && ctx.fence && ctx.fence(x, y))); tangents(P); const wide = P.map((_, i) => P.lo[i] + P.hi[i] >= (run.aisle ? 4*PERSON : PERSON)), cut = [0]; for (let i = 0, s = 0; i <= P.length; i++) if (i === P.length || wide[i] !== wide[s]) { if (wide[s] && P.dist[i - 1] - P.dist[s] > 15) { if (s) cut.push(s); if (i < P.length) cut.push(i - 1); } s = i; } cut.push(P.length - 1); run.all = [];
    for (let k = 0; k + 1 < cut.length; k++) { const a = cut[k], b = cut[k + 1]; if (b - a < 3) continue; const p = cut.length === 2 ? P : P.slice(a, b + 1); if (p !== P) { p.dist = P.dist.slice(a, b + 1).map((v) => v - P.dist[a]); p.lo = P.lo.slice(a, b + 1); p.hi = P.hi.slice(a, b + 1); p.tan = P.tan.slice(a * 2, b * 2 + 2); } const L = p.dist[p.length - 1], q = p === P ? run : { p, L, id: run.id + a * .61, n: Math.max(h(run.id, a) < run.n * L / run.L ? 1 : 0, Math.round(run.n * L / run.L)), blk: run.blk, market: run.market, aisle:run.aisle }; run.all.push(...tread(q)); } return run.all; }
  function tread(run) { const P = run.p; run.all = parties(run, people.length); if (!run.all.length) return run.all; const S = [], half = run.W < PERSON ? .3 : Math.max(...run.all.map((w) => w.a + w.slot * PERSON + (w.spread||0))) + .3; let twice = 0;
    for (let i = 0; i + 1 < P.length; i++) for (const t of [0, .5]) { const x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, y = P[i][1] + (P[i + 1][1] - P[i][1]) * t, tx = P.tan[i * 2], ty = P.tan[i * 2 + 1], o = (P.hi[i] - P.lo[i]) / 2; S.push([x + ty * o, y - tx * o, run, half, tx, ty]); if (onWalk(x + ty * o, y - tx * o, half * .6, run, tx, ty)) twice++; }
    if (twice > S.length * .22 || twice > 12) return (run.all = []);
    for (const q of S) { const k = T(Math.floor(q[0]), Math.floor(q[1])), l = trod.get(k); if (l) l.push(q); else trod.set(k, [q]); }
    let lead = null; run.all.forEach((w) => { w.num = serial++; if (w.mate) w.lead = lead; else lead = w; w.x = w.y = 0; }); return run.all; }
  const boxes = roofBoxes(ctx.world, ctx.Lit), ROOF = new Set(['tucson', 'cx5', 'sportage', 'octavia', 'i30', 'optima']);
  const parkedEye=new THREE.Vector3(1e6,1e6,1e6);
  function drawCars(x,y) {
    const eye=ctx.camera?.position;
    if(eye)parkedEye.copy(eye);
    parking.clearDetail();
    boxes.reset();
    for(const l of cars)for(const m of l)m.count=0;
    const all=ctx.more?near.concat(ctx.more().map(q=>mk(q[0],q[1],q[2],q[3]))):near;
    for(let i=0;i<all.length;i++){
      const c=all[i],dx=c[0]-(eye?eye.x:x),dy=c[1]+(eye?eye.z:-y),hgt=eye?eye.y:0;
      const d2=dx*dx+dy*dy+hgt*hgt;
      // Extra private-driveway cars have no instance in the shared batch.
      if(i<near.length&&d2>(low?51:122)**2)continue;
      const lod=low?1:d2<23*23?0:d2<57*57?1:2;
      const m=cars[c[3]][lod];
      if(m.count>=CAP)continue;
      parking.detail(c);
      if(ctx.busTouch(c[0],c[1]))continue;
      Q.setFromAxisAngle(UP,c[2]);
      M4.compose(V.set(c[0],0,-c[1]),Q,SC.set(1,1,1));
      m.setMatrixAt(m.count,M4);
      C.fromArray(c[4]);m.setColorAt(m.count,C);m.count++;
      if(d2<110**2 && models.carsLoaded && ROOF.has(ch[c[3]].n) && h(c[0]*1.7,c[1]*2.3)<.035)
        boxes.add(c[0],c[1],c[2],ch[c[3]].h,h(c[1],c[0])<.7);
    }
    boxes.flush();
    for(const l of cars)for(const m of l)uploadInstances(m);
  }
  let k = 0;
  const spots = [], spotYaw = []; // where every walker stands this frame, and which way it goes (of two ways above each other that tells which)
  // in the picture, or near enough for its shadow to fall into it
  const fru = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.6), manners = new Manners(); let eye = null;
  const look = () => { eye = ctx.camera && !low ? ctx.camera.position : null; if (eye) { ctx.camera.updateMatrixWorld(); fru.setFromProjectionMatrix(pm.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)); } }, seen = (x, y) => !eye || (x - eye.x) ** 2 + (y + eye.z) ** 2 < 196 || (ball.center.set(x, 1, -y), fru.intersectsSphere(ball));
  const one = (who, px, py, z, yaw, s, fat, phase, act, code, kid, sh) => { const m = people[who];
    if (m.count >= m.userData.cap) return false;
    if(!z && px> -1906 && px< -1846 && ctx.boardHeight)z=ctx.boardHeight(px,py);
    if (inViewer(ctx.camera?.position,px,py,z,s*m.userData.tall,.39*s*fat)) return false;
    const n = m.count++; Q.setFromAxisAngle(UP, yaw);
    M4.compose(V.set(px, z, -py), Q, SC.set(s * fat, s, s * fat)); m.setMatrixAt(n, M4); m.userData.ia.setXYZW(n, phase, act, code, kid); m.setColorAt(n, cloth(sh, C)); return true; };
  const walk = (who, px, py, dx, dy, gone, sh = 0, up = 0) => { if (!up) { spots.push(px, py); spotYaw.push(Math.atan2(dy, dx)); } if (!seen(px, py)) return; const u = h(who, sh); one(who, px, py, up, Math.atan2(dx, -dy), 1, 1, fr(gone / 1.52), 0, wear(u + who * .31), 0, u); }; // one more walker this frame, for life.js
  return { parking, spots, spotYaw, kit: { cars, ch, carMat, probe: ctx.probe, people, walk, models, decodeWalk, decodeCar, ph }, get pending(){return tasks.pending;}, rewalk() { fills.reset();parking.reset();tasks.set([]);tracing=new WeakMap();trod.clear(); taken.clear(); /* or every car would clash with its own first draft */ for (const r of ctx.roads) r._walk = r._cars = null; for (const a of ctx.areas) a._cars = null; fx = 1e9; }, cars: () => near, walkers: () => walkers, onWalk, seen, manners, company: ctx.company, roadCars, lotCars, counts: () => ({ cars: cars.flat().reduce((a, m) => a + m.count, 0), people: people.reduce((a, m) => a + m.count, 0) }),
    tick(x, y, show, t, late) { // x, y: where the viewer looks; t: seconds; late: 0 in the evening .. 1 deep at night
      if (!show) { if (on) { parking.clearDetail(); for (const m of [...cars.flat(), ...people]) m.count = 0; boxes.reset(); boxes.flush(); on = false; fx = 1e9; } return; } on = true;
      if (ctx.survey && known !== ctx.survey()) { known = ctx.survey(); fx = 1e9; } // new fences open more streets; completed paths already had all of theirs
      if (Math.hypot(x - fx, y - fy) > 12) { fx = x; fy = y; gather(x, y); }
      tasks.next(low ? 1.05 : 1.65);
      if (carsChanged || ++k % 45 === 0 || (ctx.camera&&parkedEye.distanceToSquared(ctx.camera.position)>9**2)) {drawCars(x,y);carsChanged=false;}
      for (const m of people) m.count = 0; spots.length = spotYaw.length = 0;
      look(); const list = (this.list = []), co = ctx.company, share = ctx.out ? ctx.out() : 1;
      const shoppers=x>-2620&&x<-2040&&y>-2385&&y<-1830&&ctx.trading?.();
      const craft=x>-2400&&x<-1950&&y>-2470&&y<-1790&&ctx.artFair?.();
      for (const w of walkers) { if (w.lead ? !w.lead.shown : w.late > 1 - late * .85 || w.busy > (w.run.aisle==='craft' ? share*(craft?1:.39) : w.run.aisle && !shoppers ? share*.22:share)) { w.shown = false; continue; } const L = w.lead || w; w.u = w.u0 + w.sp * t - L.lag; locate(w, w.u, w); w.shown = true; if (Math.hypot(w.x - x, w.y - y) < RP) list.push(w); }
      manners.step(list, t, ctx.fixed ? ctx.fixed() : [], ctx.camera?.position); co?.begin();
      for (const w of list) { spots.push(w.x, w.y); spotYaw.push(Math.atan2(w.dy, w.dx)); if (!seen(w.x, w.y)) continue; const v = w.lead ? w.lead.v : w.v, s = w.sz, body = people[w.who].userData.arm.body, dd = eye ? (w.x - eye.x) ** 2 + (w.y + eye.z) ** 2 : 1e9; let phase = fr(w.u / (1.52 * s) + w.ph);
        if (v < .4 && body) { let d = fr(body.neutral - phase); if (d > .5) d -= .5; if (d > .25) d -= .5; w.ph += d * .12; } // nobody waits on one leg
        const yaw = Math.atan2(w.dx, -w.dy), act = body && co ? w.act : 0; const drawn = one(w.who, w.x, w.y, 0, yaw, s, w.fat, phase, act, w.code, w.kid || 0, w.sh); if (drawn && co && body && dd < 2500 && (w.has || w.hat)) co.dress(w, body, w.x, w.y, 0, yaw, s, phase, act, w.u); }
      ctx.animals?.(t); co?.flush();
    },
    // Crosswalk and terrace walkers are appended by life.tick after street.tick.
    flushWalkers() { for (const m of people) uploadInstances(m, m.userData.ia); }
  };
}
