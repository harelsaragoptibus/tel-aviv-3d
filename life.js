import { seatSurvey } from './seat-survey.mjs?v=143';
import { cafeShades } from './cafe-shades.mjs?v=143';
import {level} from './level.js?v=143';
import {BENCH,SLAB,CHAIR,STOP,TABLE_OFFSET,seatContact,seatRow,feetClear,waitingSpot,placeChair,seatHeight,shoeContact,varySeat} from './seat-contact.mjs?v=143';
import { inViewer } from './viewer-space.mjs?v=143';
import { fitsBay } from './wheel-space.mjs?v=143';
import { signalLenses } from './signal-heads.js?v=143';
import {contactFrames,pedestrianContact} from './pedestrian-contact.mjs?v=143';
import { tyreContact, contactMaterial } from './parked-cycles.mjs?v=143';
import { shadowShape } from './casters.mjs?v=143';
import { uploadChangedInstances as uploadInstances } from './instance-updates.mjs?v=143';
import { uploadPrefix } from './dynamic-buffers.mjs?v=143';
import { parkingLayout } from './vehicle-layout.mjs?v=143';
// Life in the streets: moving cars, taxis and scooters (traffic.js drives them, this file draws them), people who sit, wait
// and cross, cafe tables, cyclists, scooters in the municipal bays. Everything exists only around the viewer.
import * as THREE from 'three';
import { riderSamples } from './cycle-siting.mjs?v=143';
import { bikePathGrid } from './clearance.mjs?v=143';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arterialTraffic } from './arterial-traffic.mjs?v=143';
import { createTraffic, activity, obb as obb0 } from './traffic.js?v=143';
import * as K from './rides.js?v=143';
import { TINT, PAINT, movingCarGeometry } from './streetlife.js?v=143';
import { dress, cloth, wear } from './passers.js?v=143';
import { closeCars } from './car-finish.js?v=143';
const fr = (x) => x - Math.floor(x), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const WHITE = [.88, .88, .87];
const BIKEP = [[.02, .02, .022], [.80, .80, .79], [.12, .13, .14], [.35, .36, .37], [.32, .03, .03], [.04, .09, .24], [.02, .02, .022]], BOXP = [[.02, .42, .62], [.75, .33, .02], [.03, .03, .03], [.02, .42, .62], [.60, .03, .03]];
// how busy the pavements, cafes and stops are, by the hour
const OUT = [.3, .18, .1, .07, .06, .1, .25, .5, .7, .8, .85, .9, .95, .95, .9, .9, .95, 1, 1, 1, .95, .85, .7, .5], EAT = [.35, .2, .08, 0, 0, 0, .1, .35, .55, .65, .6, .6, .8, .9, .75, .6, .6, .65, .75, .9, 1, .95, .8, .55];

export function loadLifeModels(v) {
  const get = async (f, t) => (await fetch(`${f}${v}`))[t]();
  return Promise.all([get('mdl/poses.json', 'json'), get('life.json', 'json')]);
}

import { hillAt } from './hill.js?v=143';
import { shellDistance } from './lens-clearance.mjs?v=143';
import { addStationPlatforms } from './station-platforms.mjs?v=143';
export async function createLife(ctx) { // { world, Lit, lowq, v, kit, city, street, shops, stops, benches, crossings, blocked, camera, hour, night }
  const obb = (ax, ay, aw, al, ab, bx, by, bw, bl, bb) => obb0(ax, ay, aw, al, ab, bx, by, bw, bl, bb) && Math.abs(ctx.city.lev(ax, ay, aw) - ctx.city.lev(bx, by, bw)) < 3; // one above the other is no contact
  const X = ctx.city, low = ctx.lowq, [pj, data] = await ctx.assets;
  ctx.assets = null;
  const kit = ctx.kit, world = ctx.world, NC = kit.cars.length, C = new THREE.Color(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), un = { value: 0 };
  const key = (a, b, s) => Math.floor(a / s) * 100003 + Math.floor(b / s), hash = (list, s, fx = (q) => q.x, fy = (q) => q.y) => { const G = new Map(); for (const q of list) { const k = key(fx(q), fy(q), s); let a = G.get(k); if (!a) G.set(k, (a = [])); a.push(q); } return (x, y, r) => { const o = [], n = Math.ceil(r / s); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of G.get(key(x + i * s, y + j * s, s)) || []) if (Math.hypot(fx(q) - x, fy(q) - y) <= r) o.push(q); return o; }; };
  // ---- instanced copies: a colour, and four numbers (wheel angle, brake, steer, lamps)
  class Copies { constructor(geo, mat, cap, shadow = true) { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) if (!geo.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aDo', this.a); const m = (this.m = new THREE.InstancedMesh(g, mat, cap)); m.userData.ride = 'x'; if (g.attributes.aZ) m.userData.half = 1.35; m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.raycast = () => {}; m.setColorAt(0, C.setRGB(1, 1, 1)); this.cap = cap; world.add(m); }
    reset() { this.m.count = 0; } add(x, y, z, yaw, col, a = 0, b = 0, c = 0, d = 0, scale = S1) { const m = this.m, n = m.count; if (n >= this.cap) return false; Q.setFromAxisAngle(UP, yaw); M4.compose(V.set(x, z, -y), Q, scale); m.setMatrixAt(n, M4); m.setColorAt(n, C.setRGB(col[0], col[1], col[2], THREE.LinearSRGBColorSpace)); this.a.setXYZW(n, a, b, c, d); m.count++; return true; }
    flush() { uploadInstances(this.m, this.a); this.m.visible = this.m.count > 0; } }
  const ROLL = 'attribute vec4 aDo; attribute vec3 aWheel; varying vec4 vDo; varying float vFwd;\nvec3 rollW(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.y, c * p.y - s * p.x, p.z); }\nvec3 steerW(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }\n';
  const ROLLN = '#include <beginnormal_vertex>\n vDo = aDo; vFwd = position.x; if (aWheel.z > 0.0) { objectNormal = rollW(objectNormal, aDo.x / aWheel.z); if (aWheel.y > 0.0) objectNormal = steerW(objectNormal, aDo.z); }', ROLLP = '#include <begin_vertex>\n if (aWheel.z > 0.0) { vec3 wc = vec3(aWheel.y, aWheel.x, STEERZ); transformed = rollW(transformed - vec3(aWheel.y, aWheel.x, 0.0), aDo.x / aWheel.z); if (aWheel.y > 0.0) { transformed.z -= wc.z; transformed = steerW(transformed, aDo.z); transformed.z += wc.z; } transformed += vec3(aWheel.y, aWheel.x, 0.0); }';
  const kitMat = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }); kitMat.onBeforeCompile = (sh) => { sh.uniforms.uNi = un; sh.vertexShader = ROLL + 'attribute vec4 aKit; varying vec4 vKit;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', ROLLN).replace('#include <begin_vertex>', ROLLP.replace('STEERZ', '0.0') + '\n vKit = aKit;').replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n vColor = mix(color, instanceColor, aKit.x);\n#endif');
    sh.fragmentShader = 'uniform float uNi; varying vec4 vKit, vDo; varying float vFwd;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKit.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKit.w * 0.7;').replace('#include <emissivemap_fragment>', 'if (vKit.z > 2.5) totalEmissiveRadiance += vec3(1.0, 0.62, 0.08) * uNi * 0.9; else if (vKit.z > 1.5) totalEmissiveRadiance += vec3(1.0, 0.03, 0.015) * vDo.w * (uNi * 0.5 + vDo.y * 1.6); else if (vKit.z > 0.5) totalEmissiveRadiance += vec3(1.0, 0.93, 0.78) * vDo.w * uNi * 2.4;'); };
  // ---- the packed car models, now with wheels that roll and steer and lamps that light
  const carMat = new ctx.Lit({ map: kit.carMat.map, roughness: 0.4, side: THREE.DoubleSide }); carMat.onBeforeCompile = (sh) => { kit.carMat.onBeforeCompile(sh); sh.uniforms.uNi = un; sh.vertexShader = '#define CAR_DRIVEN\n' + ROLL.replace('attribute vec3 aWheel;', 'attribute vec4 axle;') + sh.vertexShader.replace('#include <beginnormal_vertex>', `
      vec3 aWheel = aKind > 2.5 ? vec3(axle.x, sign(position.x)*axle.y, axle.z) : vec3(0.);
      float aZ = sign(position.z)*axle.w;
    ` + ROLLN).replace('#include <begin_vertex>', ROLLP.replace('STEERZ', 'aZ')); sh.fragmentShader = '#define CAR_DRIVEN\nuniform float uNi; varying vec4 vDo; varying float vFwd;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'if (vKind > 1.5 && vKind < 2.5) { float lm = (0.35 + 0.65 * max(tx.r, max(tx.g, tx.b))) * cWeb; if (abs(vDo.z) > 0.16 && vDo.z * vCp.z < 0.0 && abs(vCp.z) > 0.70) { totalEmissiveRadiance += vec3(1.0, 0.36, 0.02) * step(fract(uCarTime * 1.45), 0.55) * (0.7 + 0.8 * uNi); lm *= 0.4; } /* the indicator of the side it turns to */ if (vFwd > 0.0) totalEmissiveRadiance += vec3(1.0, 0.94, 0.8) * lm * uNi * 2.6; else totalEmissiveRadiance += vec3(1.0, 0.025, 0.012) * lm * (uNi * 0.55 + vDo.y * 1.9); }'); };
  await ctx.yieldBatch();
  const parking = parkingLayout(kit.ch);
  const cars = kit.cars.map((lods, i) => {
    const moving = lods.map(() => new Copies(new THREE.BufferGeometry(), carMat, low ? 16 : 64));
    kit.models.vehicles.push(lods.map((parked, j) => {
      const { m, a } = moving[j];
      m.userData.half = 1.35;
      m.visible = false;
      // On phones the same compact LOD serves parked and moving cars.
      if (low && j !== 1) return null;
      kit.models.car(m);
      return (bytes, atlas, bind, compact) => {
        const g = kit.decodeCar(compact ? parking[i] : kit.ch[i].lod[j], bytes);
        bind(parked, g, atlas);
        const driving = movingCarGeometry(g, a.count);
        driving.setAttribute('aDo', a);
        bind(m, driving, atlas);
      };
    }).filter(Boolean));
    if (!low && moving[1]) { shadowShape(moving[0].m, () => moving[1].m.geometry); if (moving[2]) shadowShape(moving[1].m, () => moving[2].m.geometry); }
    return moving;
  });
  const geo = { box: K.scooter(true), plain: K.scooter(false), bike: K.bicycle(false), bikeB: K.bicycle(true), kick: K.kick(), helmet: K.helmet(), chair: K.chair(), table: K.table(), parasol: K.parasol() }, stk = {}; K.detail(0.4); geo.plainF = K.scooter(false); geo.boxF = K.scooter(true); geo.chairF = K.chair(); geo.kick = K.kick(); K.detail(1); for (const [k, n] of Object.entries({ box: 14, boxF: 30, plain: 40, plainF: 170, chairF: 260, bike: 14, bikeB: 14, kick: 24, helmet: 34, chair: 60, table: 130, parasol: 80 })) stk[k] = new Copies(geo[k], kitMat, low ? Math.ceil(n / 5) : n, !/helmet|F$/.test(k)); if (!low) for (const [k, f] of [['box', 'boxF'], ['plain', 'plainF'], ['chair', 'chairF']]) shadowShape(stk[k].m, () => stk[f].m.geometry);
  await ctx.yieldBatch();
  ctx.furniture?.installCycles(geo);
  // ---- people in set poses: the walkers' own meshes, one row of positions per pose
  const rows = pj.map((r) => Object.fromEntries(Object.keys(r).map((k, i) => [k, i]))), PC = low ? 10 : 46;
  const seated=pj.map(()=>({})), footFrames=[];
  function fitSeats(data,n,i,offset) {
    for(const pose of ['sit','talk']){
      const source=rows[i][pose];
      if(source==null)continue;
      const target=pose+'Feet';
      const fit=seatRow(data,n,source,offset);
      if(!fit)continue;
      rows[i][target]=offset++;
      const table={};
      for(const h of [CHAIR,BENCH,BENCH-SLAB,STOP]){
        const q=seatContact(fit,h===BENCH-SLAB?BENCH:h,h===BENCH-SLAB?SLAB:0);
        table[h]={...q,target};
      }
      seated[i][pose]=table;
    }
  }
  function decodePose(i, src, pb) {
    const n = src.attributes.aId.count, names = Object.keys(pj[i]), d = new Float32Array((names.length+2) * n * 4); names.forEach((nm, r) => { const a = new Int16Array(pb, pj[i][nm].o, n * 4); for (let k = 0; k < n; k++) { const q = (r * n + k) * 4; d[q] = a[k * 4] / 12000; d[q + 1] = a[k * 4 + 1] / 12000; d[q + 2] = a[k * 4 + 2] / 12000; d[q + 3] = a[k * 4 + 3] & 65535; } });
    fitSeats(d,n,i,names.length);
    const vat = new THREE.DataTexture(d, n, names.length+2, THREE.RGBAFormat, THREE.FloatType); vat.needsUpdate = true; const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aId']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
    return { g, vat };
  }
  const folk = kit.people.map((src, i) => {
    const animation = { value:null };
    const at = new THREE.InstancedBufferAttribute(new Float32Array(PC * 4), 4);
    const vp = `attribute float aId; attribute vec4 aRow; uniform sampler2D uVat; vec4 pF(float f){ return texelFetch(uVat, ivec2(int(aId + 0.5), int(f + 0.5)), 0); }\nvec3 pN(float w){ float a = floor(w / 256.0), b = w - a * 256.0; vec2 o = vec2(a > 127.5 ? a - 256.0 : a, b > 127.5 ? b - 256.0 : b) / 127.0; vec3 q = vec3(o.x, 1.0 - abs(o.x) - abs(o.y), o.y); if (q.y < 0.0) q.xz = (1.0 - abs(q.zx)) * vec2(q.x < 0.0 ? -1.0 : 1.0, q.z < 0.0 ? -1.0 : 1.0); return normalize(q); }\n`, patch = (sh) => { sh.uniforms.uVat = animation; sh.vertexShader = vp + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pN(aRow.z < 0.5 ? pF(aRow.x).w : pF(aRow.y).w);').replace('#include <begin_vertex>', 'vec3 transformed = mix(pF(aRow.x).xyz, pF(aRow.y).xyz, aRow.z);'); if (sh.fragmentShader.includes('color_fragment')) dress(sh, i, 'aRow.w'); };
    const mat = new ctx.Lit({ alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }); mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => 'pose'; const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.45 }); dm.onBeforeCompile = patch; dm.customProgramCacheKey = () => 'posed';
    const m = new THREE.InstancedMesh(undefined, mat, PC); m.customDepthMaterial = dm; m.userData.ride = 'z'; m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, C.setRGB(1, 1, 1)); world.add(m);
    kit.models.person(m);
    m.userData.animation = animation;
    kit.models.avatars.push((walk, poses, skin, bind) => {
      const { g, texture } = kit.decodeWalk(kit.ph[i], walk);
      g.setAttribute('aCyc', src.userData.ia); src.userData.arm.set(g.userData.arm);
      bind(src, g, skin, texture);
      const pose = decodePose(i, g, poses);
      footFrames[i]=contactFrames(pose.vat.image.data,texture.image.data,kit.ph[i].v,rows[i]);
      pose.g.setAttribute('aRow', at);
      bind(m, pose.g, skin, pose.vat);
    });
    return { m, at };
  });
  const person = (i, pose, x, y, z, yaw, r2 = null, f = 0, top = h(Math.round(x * 2), Math.round(y * 2))) => { const R = rows[i], r = R[pose]; if (r == null || inViewer(ctx.camera?.position,x,y,z)) return; const { m, at } = folk[i]; if (m.count >= PC) return; const n = m.count++; Q.setFromAxisAngle(UP, yaw + Math.PI / 2); M4.compose(V.set(x, z, -y), Q, S1); m.setMatrixAt(n, M4); m.setColorAt(n, cloth(top, C)); at.setXYZW(n, r, r2 == null ? r : R[r2], f, wear(top * 91.7 + i)); return true; }; // yaw: the way the person faces, map angle
  const RIDERS = pj.map((r, i) => (r.ride ? i : -1)).filter((i) => i > 0), KICKERS = pj.map((r, i) => (r.kick ? i : -1)).filter((i) => i >= 0), CYCLISTS = pj.map((r, i) => (r.bike0 ? i : -1)).filter((i) => i >= 0);
  const along = (x, y, yaw, f, l) => [x + Math.cos(yaw) * f - Math.sin(yaw) * l, y + Math.sin(yaw) * f + Math.cos(yaw) * l];
  function rider(i, x, y, yaw, dx, hipH, pose, hel, r2, f, top = 0) { const [px, py] = along(x, y, yaw, dx, 0); if (!person(i, pose, px, py, hipH, yaw, r2, f, top)) return; if (hel) { const H = pj[i][pose].head, [a, b] = along(px, py, yaw, H[2] + 0.015, 0); stk.helmet.add(a, b, hipH + H[1] + 0.085, yaw, hel); } }
  // ---- traffic
  await ctx.yieldBatch();
  const near20 = hash(ctx.crossings, 20), BL = ctx.grids.lanes;
  const fru = new THREE.Frustum(), pm = new THREE.Matrix4(), models = kit.ch.map((m) => ({ len: m.len, w: m.w, kind: 0 })); models.push({ len: 2.2, w: 0.86, kind: 2 }, { len: 2.0, w: 0.86, kind: 3 });
  const inView = (x, y) => { if (!fru.containsPoint(V.set(x, 0.8+hillAt(x,y), -y))) return false; const c = ctx.camera.position, D = Math.hypot(x - c.x, y + c.z); if (D > 700) return false; // in the picture, and no house in front of it
    for (let s = 6; s < D - 2; s += 7) { const f = s / D, z = c.y + (0.9 - c.y) * f; if (z < 70 && ctx.roof(c.x + (x - c.x) * f, -c.z + (y + c.z) * f) > z) return false; } return true; };
  const retainBounds = new THREE.Sphere();
  const mix = kit.ch.flatMap(({ weight }, i) => Array(weight).fill(i));
  const traffic = await createTraffic({ ...X, lanePlan: ctx.lanePlan, laneSource: ctx.laneSource, yieldBatch: ctx.yieldBatch, eligible: ctx.plan?.edges, models, pick: (r, x, y, list) => { const u = r(); if (u < 0.1) return [NC, 0]; if (u < 0.16) return [NC + 1, 0]; // the pair of model and colour least seen about, and never twice side by side
      let best = null, bs = 1e9; for (let k = 0; k < 6; k++) { const mi = mix[Math.floor(r() * mix.length)], q = kit.ch[mi].n === "taxi" ? -1 : TINT[Math.floor(r() * TINT.length)]; let s = k * 0.4; for (const a of list) if (a.mi === mi && a.tint === q) s += Math.hypot(a.x - x, a.y - y) < 60 ? 6 : 1; if (s < bs) { bs = s; best = [mi, q]; } } return best; }, crossings: (x, y) => near20(x, y, 24),
    seen: inView,
    // Protect the entire vehicle, including partially visible bumpers.
    retain: (x,y) => fru.intersectsSphere(retainBounds.set(V.set(x,.8,-y),2.7)),
    busLane: (x, y, w) => { const o = Math.round(w / Math.PI * 4 + 8) % 8, m = 1 << o | 1 << (o + 1) % 8 | 1 << (o + 7) % 8; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (BL.get(key(x + i * 8, y + j * 8, 8)) & m) return true; return false; },
    buses: (x, y, R, H) => { const o = [], have = new Set(); for (const b of X.busNow()) { have.add(b[4]); if (Math.hypot(b[0] - x, b[1] - y) > R + 150) continue; o.push({ id: b[4], hl: b[3], train: b[5].op === 'רכבת ישראל', now: b, at: H.map((t) => { if (!t) return [b[0], b[1], b[2]]; const q = X.busAhead(b[5], t); return q && b[6] ? [q[0] - b[6] * Math.cos(q[2]), q[1] - b[6] * Math.sin(q[2]), q[2]] : q; }) }); } const t = X.clock(); for (const r of X.rides()) if (!have.has(r.id) && r.p.length > 1 && r.p[0].t < t + 32 && r.p[r.p.length - 1].t > t) { const p = r.p[0]; if (Math.hypot(p.x - x, p.y - y) > R + 200) continue; const at = H.map((q) => X.busAhead(r, q)), n = at.find((q) => q); if (n) o.push({ id: r.id, hl: 6, train: r.op === 'רכבת ישראל', now: n, at }); } return o; } });
  const arterial=arterialTraffic(ctx,traffic,PAINT,TINT,activity);
  traffic.set({ cap: low ? 18 : 95, capM: low ? 20 : 105, R: low ? 215 : 372 }); const R0 = low ? 60 : 130;
  // A single transparent batch anchors both parked and rolling cars.
  // Only submit contact patches near the focus, where tyres are resolved.
  const soles=[];
  const contact = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 64;
    const c = canvas.getContext('2d');
    c.filter = 'blur(6px)'; c.fillStyle = 'rgba(0,0,0,.65)';
    c.fillRect(10,8,108,48);
    c.filter = 'blur(3px)'; c.fillStyle = 'rgba(0,0,0,.83)';
    c.fillRect(12,10,104,44);
    c.filter = 'blur(1.5px)';
    for (const x of [30,98]) for (const y of [11,53]) {
      c.beginPath(); c.ellipse(x,y,10,5,0,0,Math.PI*2); c.fill();
    }
    const material = contactMaterial(new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(canvas),
      transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 }));
    const batch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),material,low?272:448);
    // Composite after the additive streetlamp pools (order 3) so the
    // underbody still occludes their light after sunset.
    batch.renderOrder=4;
    batch.count=0; batch.frustumCulled=false; batch.raycast=()=>{}; world.add(batch);
    const matrix=new THREE.Matrix4(), size=new THREE.Vector3();
    return (x,y,show) => {
      batch.count=0;
      if (show && kit.models.carsLoaded && ctx.camera.position.distanceToSquared(V.set(x,0,-y)) < 55*55) {
        for (let i=0; i<cars.length; i++) {
          const spec=kit.ch[i];
          size.set(spec.len*1.19,1,spec.w*1.37);
          for (const m of [kit.cars[i][0],kit.cars[i][1],cars[i][0].m,cars[i][1].m]) {
            if (!m.geometry.attributes.aKind) continue;
            for (let j=0; j<m.count && batch.count<160; j++) {
              m.getMatrixAt(j,matrix);
              const e=matrix.elements;
              if ((e[12]-x)**2 + (e[14]+y)**2 > 30*30) continue;
              e[13] += .009;
              batch.setMatrixAt(batch.count++,matrix.scale(size));
            }
          }
        }
      }
      if (show && ctx.camera.position.distanceToSquared(V.set(x,0,-y)) < 62*62) {
        tyreContact(ctx.furniture?.wheels,x,y,batch,matrix,size);
        shoeContact(soles,x,y,batch,matrix,size);
        pedestrianContact(kit.people,folk,footFrames,ctx.camera.position,batch,matrix,low);
      }
      batch.visible=batch.count>0;
      if (batch.visible) uploadInstances(batch);
    };
  })();
  const close = low ? null : closeCars({ kit, driving: cars, world, Lit: ctx.Lit, probe: kit.probe, camera: ctx.camera }); // the cabin and clear glass of the nearest cars
  function drawCars(cx, cy) { for (const l of cars) for (const c of l) c.reset(); const L = traffic.cars.slice(); if (L.length > 90) L.sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - (b.x - cx) ** 2 - (b.y - cy) ** 2);
    for (const a of L) { const m = models[a.mi], d = Math.hypot(a.x - cx, a.y - cy), z = (Math.floor(a.s) - a.i0) * 4, P = a.P, st = z + 12 < P.length ? Math.max(-0.5, Math.min(0.5, wrap(P[z + 10] - P[z + 2]) * 1.35)) : 0; a.st = (a.st || 0) + (st - (a.st || 0)) * 0.2; const roll = a.roll || 0;
      const eye = ctx.camera.position;
      if (Math.abs(eye.x-a.x)<4 && Math.abs(eye.z+a.y)<4 &&
          shellDistance(a.x,a.y,a.yaw,a.hl,a.hw,eye)<.09) {
        const dz=eye.y-X.lev(a.x,a.y,a.yaw);
        if (dz>=-.25 && dz<2.08) continue;
      }
      if (!m.kind) { const taxi = a.tint < 0, col = taxi ? WHITE : (a.col = a.col || PAINT[a.tint].map((v) => v * (0.93 + a.paint * 0.12))); cars[a.mi][low ? 1 : d < 30 ? 0 : d < 80 ? 1 : 2].add(a.x, a.y, 0, a.yaw, col, roll, a.brake ? 1 : 0, a.st, fr(a.id * .6180339)); }
      else { const w = RIDERS[a.id % RIDERS.length], b = m.kind === 2; stk[(b ? 'box' : 'plain') + (d < 26 ? '' : 'F')].add(a.x, a.y, 0, a.yaw, b ? BOXP[a.id % BOXP.length] : BIKEP[a.id % BIKEP.length], roll, a.brake ? 1 : 0, a.st, 1); if (d < 110) rider(w, a.x, a.y, a.yaw, -0.3, 0.885, 'ride', [[.75, .75, .74], [.02, .02, .02], [.3, .3, .3]][a.id % 3], null, 0, h(a.id, 2)); } }
    for (const l of cars) for (const c of l) c.flush(); close?.tick(true); }
  // ---- parked scooters in the municipal bays (layer 951), square to the kerb, where the pavement leaves a clear way behind them
  const solid = (x, y, t = 0.6) => ctx.blocked(x, y, t), bays = [], taken = new Map(), mark = (x, y) => taken.set(key(x, y, 1), 1), isTaken = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (taken.has(key(x + i, y + j, 1))) return true; return false; };
  let bayIndex = 0;
  for (const [bx, by, cap] of data.bays) {
    if (bayIndex++ % 100 === 0) await ctx.yieldBatch();
    const e = X.nearEdges(bx, by, 26).filter((q) => traffic.net.ok[q.e]).sort((a, b) => a.d - X.ew[a.e] / 2 - b.d + X.ew[b.e] / 2)[0]; if (!e) continue; const sd = (bx - e.px) * -e.dy + (by - e.py) * e.dx >= 0 ? 1 : -1, nx = -e.dy * sd, ny = e.dx * sd, hw = X.ew[e.e] / 2, want = Math.min(16, cap || 6); let n = 0;
    for (const side of [1, -1]) { if (n) break; for (let k = 0; k < 44 && n < want; k++) { const u = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.86, x0 = e.px + e.dx * u, y0 = e.py + e.dy * u, x = x0 + nx * side * (hw + 1.35), y = y0 + ny * side * (hw + 1.35); let ok = !ctx.stopNear(x, y, 9) && !near20(x, y, 6).length && !isTaken(x, y); for (const f of [-1.0, 0, 1.0, 1.9, 2.7]) { const px = x + nx * side * f, py = y + ny * side * f; if (ok && (solid(px, py, 0.5) || X.gap(px, py) < (f < 0 ? 0.18 : 0.9 + f * 0.5))) ok = false; } if (!ok || h(bx + k, by) > 0.86) continue; const id = bx * 1.7 + k;
      const yaw=Math.atan2(-ny * side, -nx * side) + .16 + (h(id, 2) - .5)*.12;
      if (ctx.centralReserve?.(x,y)||!fitsBay(x,y,yaw,nx*side,ny*side,ctx.baySpace)) continue;
      bays.push({ x, y, yaw, col: BIKEP[Math.floor(h(id, 3) * BIKEP.length)], box: h(id, 4) < 0.12, id }); n++; } }
    // Reserve after the row is filled. A second record for this bay
    // must not reuse its slots. Adjacent bikes in one row are .86 m apart.
    for(let i=bays.length-n;i<bays.length;i++){
      const b=bays[i];
      for(const f of [-.8,0,.8])mark(...along(b.x,b.y,b.yaw,f,0));
    }
  }
  const nearBays = hash(bays, 60);
  // ---- workshops of the register: goods against the wall and somebody at work before the open shutter, in working hours
  await ctx.yieldBatch();
  const works = ctx.works || [], nearWork = hash(works, 60), WG = low ? [] : (() => { const tint = (g, c) => { g.deleteAttribute('uv'); const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }; const B = (w, h0, d, x, y, z, c, rz = 0) => { const g = new THREE.BoxGeometry(w, h0, d); if (rz) g.rotateX(rz); g.translate(x, y, z); return tint(g, c); }, Y = (r, l, x, y, z, c, ax, n = 14) => { const g = new THREE.CylinderGeometry(r, r, l, n); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return tint(g, c); }, T = (r, x, y, z, up) => { const g = new THREE.TorusGeometry(r, .095, 8, 18); if (up) g.rotateX(Math.PI / 2); g.translate(x, y, z); return tint(g, 0x17181a); }, H1 = (n) => h(n, 41); // x along the wall, z out into the street (0 at the wall)
    const pallet = (x, z) => [...[-.42, 0, .42].map((u) => B(1.1, .09, .1, x, .06, z + u, 0x9a7a52)), ...[-.42, -.21, 0, .21, .42].map((u) => B(1.1, .02, .14, x, .115, z + u, 0xb08c60))];
    return [ // 1 garage: tyres, a drum, a jack; 2 joinery: boards and a door leaning, a trestle; 3 metal: tubes and a rack; 4 cartons on a pallet; 5 rolls of cloth and a rail
      [...[0, 1, 2, 3].map((i) => T(.24, -.55, .1 + i * .19, .36, true)), ...[0, 1, 2].map((i) => T(.24, .0, .1 + i * .19, .38, true)), T(.24, .42, .33, .2), Y(.28, .86, .95, .43, .36, 0x2f5a86), Y(.285, .03, .95, .3, .36, 0x244666), Y(.285, .03, .95, .58, .36, 0x244666)],
      [...[0, 1, 2, 3, 4, 5].map((i) => B(.16 + .05 * H1(i), 2.1 + .3 * H1(i + 9), .03, -.95 + i * .2, 1.08, .2 + .03 * i, [0xc49a66, 0xa87a48, 0xd2b184][i % 3], -.13)), B(.82, 2.02, .045, .62, 1.0, .26, 0xe4ded0, -.14), B(.78, .06, .46, .9, .78, .72, 0xb08c60), ...[[.6, .54], [1.2, .54], [.6, .9], [1.2, .9]].map(([x, z]) => B(.045, .78, .045, x, .39, z, 0x9a7a52))],
      [...[0, 1, 2, 3, 4, 5, 6].map((i) => Y(.025 + .02 * H1(i), 2.3, 0, .32 + (i % 3) * .34, .16 + .07 * Math.floor(i / 3), [0x777c80, 0x8a5a3c, 0x9ba0a3][i % 3], 'x', 8)), ...[-.9, .9].map((x) => B(.05, 1.25, .05, x, .62, .34, 0x3f4a52)), ...[-.9, .9].flatMap((x) => [.28, .62, .96].map((y) => B(.05, .04, .34, x, y, .2, 0x3f4a52))), B(.7, .5, .04, .2, .25, .52, 0x6f7376, -.2)],
      [...pallet(-.2, .6), ...[[-.5, .3, .13], [.06, .3, .13], [-.5, .82, .13], [.06, .82, .13], [-.48, .34, .55], [.04, .36, .55], [-.2, .74, .55]].map(([x, z, y], i) => B(.5, .41, .44, x, y + .205, z, [0xb98f60, 0xc79c6c, 0xa98254][i % 3])), B(.5, .9, .5, .95, .45, .4, 0x5a6e7a)],
      [...[0, 1, 2, 3, 4, 5, 6].map((i) => Y(.075, 1.5, -.75 + i * .17, .76, .2 + .05 * (i % 2), [0x8c2f3a, 0x2f4f7a, 0xd9d2c4, 0x3f6a5a, 0xc8963a, 0x5a4a6a, 0x2a2c30][i], '', 10)), Y(.018, 1.5, 1.0, 1.5, .4, 0x9a9ea1, 'x', 8), ...[.28, 1.72].map((x) => B(.03, 1.5, .03, x, .75, .4, 0x9a9ea1)), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => B(.03, .75 + .2 * H1(i), .42, .42 + i * .16, 1.06, .4, [0x24262b, 0xe6e1d6, 0x7a2f3a, 0x35567a][i % 4]))]].map((L) => mergeGeometries(L.map((g) => (g.index ? g.toNonIndexed() : g)))); })();
  const goodsM = low ? [] : WG.map((g) => { const m = new THREE.InstancedMesh(g, new ctx.Lit({ vertexColors: true, roughness: .8 }), 26); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; world.add(m); return m; });
  const workOf = (w) => { if (w.at) return w.at; w.at = []; const id = w.x * 1.7 + w.y, ux = -w.ny, uy = w.nx, yaw = Math.atan2(w.nx, -w.ny); if (h(id) < .18) return w.at; for (const sd of h(id, 1) < .5 ? [1, -1] : [-1, 1]) { const cx = w.x + ux * sd * (w.w * .5 + 1.35), cy = w.y + uy * sd * (w.w * .5 + 1.35); let ok = ctx.doorNear(cx, cy) > 2.2 && !ctx.stopNear(cx, cy, 6); for (const u of [-1.3, -.65, 0, .65, 1.3]) for (const v of [.12, .6, 1.1, 1.9]) { const px = cx + ux * u + w.nx * v, py = cy + uy * u + w.ny * v; if (ok && (solid(px, py, .45) && v > .2 || !X.pave(px, py, .3) || X.gap(px, py) < .4 || isTaken(px, py) || ctx.shopNear(px - w.nx * v, py - w.ny * v) < 1.2)) ok = false; } if (!ok) continue; w.at.push([cx, cy, yaw, w.k - 1]); for (const u of [-.9, 0, .9]) mark(cx + ux * u + w.nx * .5, cy + uy * u + w.ny * .5); break; } return w.at; };
  // ---- the platforms of the four railway stations: what lies between two pairs of tracks. Savidor and University get their slabs here, the other two have them
  const RAILH = [0, 0, 0, 0, 0, .15, .6, 1, 1, .7, .45, .4, .42, .45, .5, .7, .95, 1, .8, .55, .4, .3, .2, .1], noTrain = (hr) => { const d = ctx.day ? ctx.day() : 1; return d === 5 && hr > 15.5 || d === 6 && hr < 19.5; }, railZ = (x, y, v, w, yw) => { let z = null; for (const e of [1, -1]) for (const d of [1.7, 2]) { const px = x + v[0] * e * (w + d), py = y + v[1] * e * (w + d); if (X.railGap(px, py) < 0.6) { const l = X.lev(px, py, yw); if (z == null || Math.abs(l) > Math.abs(z)) z = l; } } return z; }, /* the height of the track beside the platform: there the train stops */ PF = []; // typical shape of a working day; none run on the Sabbath
  await ctx.yieldBatch();
  await addStationPlatforms(ctx, PF, mark);
  if (!low) { const add = (A, u, s0, s1, max, busy) => { const v = [-u[1], u[0]], P = { x: A[0] + u[0] * (s0 + s1) / 2, y: A[1] + u[1] * (s0 + s1) / 2, u, v, busy, sec: [] }; for (let s = s0; s < s1; s += 4) { const m = [A[0] + u[0] * (s + 2), A[1] + u[1] * (s + 2)]; if (X.railGap(...m) < 1.8) continue; const side = (e) => { let w = 0; while (w < max && [-2, 0, 2].every((k) => X.railGap(m[0] + v[0] * e * (w + .2) + u[0] * k, m[1] + v[1] * e * (w + .2) + u[1] * k) >= 1.72)) w += .1; return w; }; const a = side(1), b = side(-1); if (a + b < 2.6) continue; { const px = m[0] + v[0] * (a - b) / 2, py = m[1] + v[1] * (a - b) / 2; P.sec.push([px, py, (a + b) / 2, railZ(px, py, v, (a + b) / 2, Math.atan2(u[1], u[0]))]); } } if (P.sec.length) { P.sec.forEach((q, k) => { if (q[3] == null) for (let d = 1; d < P.sec.length && q[3] == null; d++) for (const o of [P.sec[k - d], P.sec[k + d]]) if (o && o[3] != null) { q[3] = o[3]; break; } if (q[3] == null) q[3] = X.lev(q[0], q[1], 0); }); PF.push(P); for (const [qx, qy, w] of P.sec) for (let k = -2; k < 2; k++) for (let t = -w; t <= w; t += 1) mark(qx + u[0] * k + v[0] * t, qy + u[1] * k + v[1] * t); /* paths mapped along a platform have no walkers at the level of the tracks */ } };
    const line = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [[(b[0] - a[0]) / L, (b[1] - a[1]) / L], L]; };
    for (const [a, b, w, n] of [[[-36.4, -1501], [-47.8, -1776], 2.1, 15], [[-19.5, -1499], [-32.9, -1767], 3.1, 18]]) { const [u, L] = line(a, b); add(a, u, 4, L - 4, w, n); } for (const [a, b, w] of [[[-16.2, -59], [-13, -2.4], 3.4], [[2.8, -54], [3.8, -2.4], 3.9], [[-1.5, -121], [.6, -66], 3], [[17, -76], [20.5, -22], 3], [[21, 2], [23.5, 45], 3.9]]) { const A = [-823.6 + a[0], -3724.4 + a[1]], [u, L] = line(A, [-823.6 + b[0], -3724.4 + b[1]]); add(A, u, 2, L - 2, w, 6); }
    await ctx.yieldBatch();
  }
  function drawPlatforms(hr, cx, cy, sit) { if (noTrain(hr)) return; const H = Math.floor(hr) % 24, k = RAILH[H]; for (const p of PF) { if (Math.hypot(p.x - cx, p.y - cy) > 260) continue; const N = Math.round(p.busy * k), L = p.sec.length; for (let i = 0, n = 0; i < N * 4 && n < N; i++) { const id = p.x + i * 7.3 + H * .77, t = .5 + (h(id, 1) + h(id, 2) - 1) * .42, q = p.sec[Math.min(L - 1, Math.floor(t * L))], e = h(id, 3) < .5 ? 1 : -1, w = e * Math.max(.2, q[2] - .95 - h(id, 4) * Math.max(0, q[2] - 1.4)), o = (h(id, 5) - .5) * 3.6, x = q[0] + p.v[0] * w + p.u[0] * o, y = q[1] + p.v[1] * w + p.u[1] * o, f = Math.atan2(p.v[1] * e, p.v[0] * e) + (h(id, 6) - .5) * 1.3; if (Math.hypot(x - cx, y - cy) > 150 || X.railGap(x, y) < 2.2 ) continue; n++; sit(Math.floor(h(id, 7) * 8), h(id, 8) < .55 ? 'phone' : 'wait', x, y, q[3] + .95 + (q[4] || 0) * o - X.lev(x, y, f), f, 0, 1); } } }
  // ---- the terrace of City Hall, 4.2 m up, and its steps down to the square
  const TZ = (x, y) => (y <= -711.5 ? 0 : y < -688.1 ? 4.2 * (1 + (y + 688.1) / 24) : x > -1212 && x < -1184.2 && y > -669.4 && y < -651 ? 4.26 : 4.2), TWALK = [[[-1232.6, -715], [-1232.6, -688], [-1232.6, -673], [-1214.5, -673], [-1214.5, -648.5]], [[-1227.6, -715], [-1227.6, -688], [-1222, -680.6], [-1174, -680.6], [-1174, -649]], [[-1241.2, -714], [-1241.2, -688], [-1241.2, -650], [-1216, -647.6], [-1178, -647.6]], [[-1246, -679.6], [-1176, -679.6]], [[-1180.5, -675], [-1180.5, -648], [-1220, -661]], [[-1255, -660], [-1222, -667], [-1180, -672.5]]].map((p) => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, c, L: c[c.length - 1] }; }), TSTAND = [[-1200.4, -662.2, .3, 'talk'], [-1199.5, -661.5, 3.6, 'phone'], [-1190.2, -656.5, 1.9, 'wait'], [-1208.5, -674.6, -1.4, 'phone'], [-1226.2, -662.5, .8, 'wait'], [-1225.3, -661.8, 4.0, 'talk'], [-1176.8, -666, 2.6, 'phone']];
  function drawTerrace(hr, now, cx, cy) { if (low || Math.hypot(cx + 1214, cy + 672) > 170) return; const o = OUT[Math.floor(hr) % 24]; for (let i = 0; i < TWALK.length * 2; i++) { if (h(i, 51) > o * .95) continue; const W = TWALK[i % TWALK.length], sp = 1.05 + h(i, 52) * .35, T = now * sp + h(i, 53) * 2 * W.L, u = T % (2 * W.L), back = u > W.L, s = back ? 2 * W.L - u : u; let k = 1; while (k < W.c.length - 1 && W.c[k] < s) k++; const a = W.p[k - 1], b = W.p[k], l = W.c[k] - W.c[k - 1], t = (s - W.c[k - 1]) / l, sg = back ? -1 : 1, dx = (b[0] - a[0]) / l * sg, dy = (b[1] - a[1]) / l * sg, off = i >= TWALK.length ? .45 : -.1, x = a[0] + (b[0] - a[0]) * t + dy * off, y = a[1] + (b[1] - a[1]) * t - dx * off, z = TZ(x, y); kit.walk(Math.floor(h(i, 54) * walkM.length), x, y, dx, dy, T, h(i, 55), Math.max(.001, z)); } }
  // ---- cafe tables in front of real cafes and restaurants, inside the depth the pavement can spare; a strip of 1.9 m stays clear
  const cafes = ctx.shops.filter((s) => s.kind === 'food'), nearCafe = hash(cafes, 60), nearStop = hash(ctx.stops, 60), nearCross = hash(ctx.crossings.filter((p) => p.w >= 3), 60);
  const PARA = [[.80, .76, .66], [.86, .85, .82], [.80, .76, .66], [.09, .16, .12], [.45, .06, .05], [.10, .10, .11]], CHAIRP = [[.03, .03, .03], [.55, .56, .55], [.06, .13, .10], [.03, .03, .03]];
  function terrace(s) { if (s.sets) return s.sets; s.sets = []; const id = s.x * 1.3 + s.y * 2.1; if (h(id) > 0.72) return s.sets; const ux = -s.ny, uy = s.nx, yaw = Math.atan2(uy, ux), style = Math.floor(h(id, 1) * 6), para = h(id, 2) < 0.6, n = 1 + Math.floor(h(id, 3) * 3.4);
    for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * 2.5 + 0.9, x = s.x + ux * u + s.nx * 1.32, y = s.y + uy * u + s.ny * 1.32; let ok = !isTaken(x, y) && !ctx.lawn(x, y); for (const a of [-1.15, -0.55, 0, 0.55, 1.15]) for (const b of [-0.78, 0, 0.8]) { const px = x + ux * a + s.nx * b, py = y + uy * a + s.ny * b; if (ok && (solid(px, py, 0.55) || X.gap(px, py) < 0.6 || !X.pave(px, py, 0.6))) ok = false; } if (ok && (ctx.doorNear(x, y) < 2.3 || !X.pave(x + s.nx * 0.8, y + s.ny * 0.8, 1.7) || X.gap(x + s.nx * 0.8, y + s.ny * 0.8) < 1.9 || solid(x + s.nx * 2.2, y + s.ny * 2.2, 0.3) || ctx.stopNear(x, y, 7) || near20(x, y, 5).length || pathNear(x, y))) ok = false; if (!ok) continue; // the back wall must really be behind it
      s.sets.push({ x, y, yaw, para: para && [-1.1, 1.1].every((a) => [-1.1, 1.1].every((b) => !X.solid(x + ux * a + s.nx * b, y + uy * a + s.ny * b))), col: PARA[style], ch: CHAIRP[Math.floor(h(id, 4) * 4)], id: id + k * 3.7 }); for (const a of [-0.8, 0, 0.8]) mark(x + ux * a, y + uy * a); } return s.sets; }
  const pathNear = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of foot.get(key(x + i * 2, y + j * 2, 2)) || []) if (Math.hypot(p[0] - x, p[1] - y) < 1.5) return true; return false; }; // a mapped path stays free
  const setCells = new Set(), blocksAt = (x, y) => { const k = key(x, y, 6); if (!setCells.has(k)) { setCells.add(k); for (const s of nearCafe(x, y, 14)) terrace(s); for (const w of nearWork(x, y, 14)) workOf(w); } return isTaken(x, y); }; // the tables are set before anybody walks there, so that people go round them
  // ---- cyclists: a closed run along a bike path, out on the right, back on the other side
  await ctx.yieldBatch();
  let roadIndex = 0;
  const { markPath, onBikePath } = bikePathGrid(), foot = ctx.grids.foot;
  const shared = (x, y, w) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of foot.get(key(x + i * 2, y + j * 2, 2)) || []) if (Math.hypot(p[0] - x, p[1] - y) < 1.7 && Math.abs(Math.cos(p[2] - w)) > 0.8) return true; return false; }; // a path people walk along is left to them
  // This query also builds nearby furniture cells, so it must run in
  // the original order even when the tree and lamp plans are present.
  function obstructed(x, y, angle) {
    return solid(x, y, .9) || X.gap(x, y) < 1 || ctx.stopNear(x, y, 3) || shared(x, y, angle);
  }
  const loops = [];
  if (!low) for (const r of ctx.roads) {
    if (++roadIndex % 500 === 0) await ctx.yieldBatch();
    if (ctx.cls(r) !== 'cycleway' || !r.pts || r.w < 1.4) continue; let run = []; const end = () => { if (run.length >= 26) { const f = run, n = f.length, P = [], nrm = (i) => { const a = f[Math.max(0, i - 1)], b = f[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }; for (let i = 0; i < n; i++) { const q = nrm(i), off = f[i][2]; P.push([f[i][0] + q[0] * off, f[i][1] + q[1] * off]); } const cap = (i, sg) => { const q = nrm(i), off = f[i][2], t = [-q[1] * sg, q[0] * sg]; for (const a of [0.4, 0.9, 1.57, 2.24, 2.74]) P.push([f[i][0] + (q[0] * sg * Math.cos(a) + t[0] * Math.sin(a) * 1.5) * off, f[i][1] + (q[1] * sg * Math.cos(a) + t[1] * Math.sin(a) * 1.5) * off]); }; cap(n - 1, 1); for (let i = n - 1; i >= 0; i--) { const q = nrm(i), off = f[i][2]; P.push([f[i][0] - q[0] * off, f[i][1] - q[1] * off]); } cap(0, -1); const cum = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const mid = f[n >> 1]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let s = 0; s < L; s += 0.4) markPath(a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L); } loops.push({ x: mid[0], y: mid[1], P, cum, L: cum[cum.length - 1], half: n, id: mid[0] * 1.1 + mid[1], slow: [cum[n - 1], cum[n + 5]] }); } run = []; };
    riderSamples(ctx.cycleLine(r),(x,y,angle,d)=>{
      if(obstructed(x,y,angle))end();
      else run.push([x,y,d]);
    });
    end();
  }
  ctx.releaseLines();
  const nearLoop=hash(loops,120);
  // time round a loop: slower through the two turns
  const loopAt = (l, u) => { const P = l.P, C0 = l.cum; let lo = 1, hi = C0.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (C0[m] < u) lo = m + 1; else hi = m; } const a = P[lo - 1], b = P[lo % P.length], c = P[(lo + 1) % P.length], d = C0[lo] - C0[lo - 1] || 1, f = (u - C0[lo - 1]) / d, y0 = Math.atan2(b[1] - a[1], b[0] - a[0]), y1 = Math.atan2(c[1] - b[1], c[0] - b[0]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, y0 + wrap(y1 - y0) * Math.max(0, f - 0.5)]; };
  // ---- people at crossings: they wait at the kerb, take the crossing when it is safe, and own it while they are on it
  await ctx.yieldBatch();
  const riding = []; let crossers = [], crossN = 0; const walkM = kit.people;
  // where people wait on either side of a crossing: the first place outwards that is pavement by the mapped and by the measured kerb
  const waitAt = (p, s) => { const nx = -Math.sin(p.a) * s, ny = Math.cos(p.a) * s; for (let e = p.w / 2 + 0.95; e < p.w / 2 + 6; e += 0.25) { const x = p.x + nx * e, y = p.y + ny * e; if (X.gap(x, y) > 0.45 && X.pave(x, y, 0.4)) return solid(x, y, 0.6) || onBikePath(x, y) ? 0 : e; } return 0; };
  const crossT = (c) => (c.p.e1 + c.p.e2) / c.sp, crossAt = (c) => { const l = ((c.sd > 0 ? c.p.e1 : c.p.e2) - (c.st ? c.sp * c.t : 0)) * c.sd; return [c.p.x - Math.sin(c.p.a) * l, c.p.y + Math.cos(c.p.a) * l]; };
  function gatherCross(x, y) { const keep = new Map(crossers.map((c) => [c.p, c])); const L = nearCross(x, y, R0 - 20).filter((p) => { if (p.okc != null) return p.okc; p.okc = !p.dup && X.depth(p.x, p.y) > 1 && (p.e1 = waitAt(p, 1)) > 0 && (p.e2 = waitAt(p, -1)) > 0; return p.okc; }).filter((p) => ![1, -1].some((s) => { const e = s > 0 ? p.e1 : p.e2; return ctx.street.onWalk(p.x - Math.sin(p.a) * s * e, p.y + Math.cos(p.a) * s * e, -.12); })).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 14);
    const S = new Set(L); for (const c of crossers) if (!S.has(c.p) && c.st === 1) off(c); crossers = L.map((p) => keep.get(p) || { p, id: -(1 + Math.floor(h(p.x, p.y) * 1e8)), st: 0, sd: h(p.x) < 0.5 ? 1 : -1, t: -h(p.y) * 14, who: Math.floor(h(p.x, p.y) * walkM.length), sp: 1.25 + h(p.y, 3) * 0.25, late: h(p.x, 5) }); }
  const strip = (c, fn, t) => traffic[fn](c.p.x, c.p.y, c.p.a, 1.1, Math.max(c.p.e1, c.p.e2) - 0.65, c.id, t), off = (c) => { strip(c, 'unstrip'); c.st = 0; c.t = 0; };
  const sigNear = (p) => { if (p.g !== undefined) return p.g; p.g = null; for (const g of traffic.groups) if (Math.hypot(g.x - p.x, g.y - p.y) < 48 && g.pts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 30)) { p.g = g; break; } return p.g; };
  function stepCross(dt) { for (const c of crossers) { c.t += dt; const p = c.p, T = crossT(c); if (c.st === 0) { if (c.t < 2.5) continue; const g = sigNear(p); if (g) { const ax = Math.abs(Math.sin(p.a - g.ref)) > 0.7 ? 1 : 0; if (traffic.light(g, ax) || traffic.now() - g.t0 > 13) continue; } if ((c.next || 0) > traffic.now()) continue; c.next = traffic.now() + 0.4; if (strip(c, 'strip', T + 0.5)) { c.st = 1; c.t = 0; crossN++; } } else if (c.t >= T) { off(c); c.sd = -c.sd; c.t = -4 - h(p.x, traffic.now()) * 16; } } }
  // Both heads and the pedestrian lens share the actual simulation phase.
  const lens = new THREE.InstancedMesh(new THREE.CircleGeometry(.093,low?7:12),
    new THREE.MeshBasicMaterial({toneMapped:false}), low?240:640);
  lens.count=0; lens.frustumCulled=false; lens.raycast=()=>{};
  lens.setColorAt(0,C.setRGB(1,1,1)); world.add(lens);
  const nearPole=hash(X.signalPoles,60);
  const lampsOn=[[1.52,.038,.018],[1.6,.55,.015],[.025,1.46,.33]];
  const lampsOff=[[.064,.014,.01],[.057,.042,.012],[.009,.052,.024]];
  function drawSignals(x,y){
    let n=0,base,ca,sa;
    function emit(dx,h,dz,k,on,reverse){
      Q.setFromAxisAngle(UP,base.rot+(reverse?Math.PI:0));
      const m=V.set(base.x+ca*dx+sa*dz,h,-base.y-sa*dx+ca*dz);
      lens.setMatrixAt(n,M4.compose(m,Q,S1));
      const q=(on?lampsOn:lampsOff)[k];
      lens.setColorAt(n++,C.setRGB(q[0],q[1],q[2],THREE.LinearSRGBColorSpace));
    }
    for(const p of nearPole(x,y,low?91:158)){
      if(n>lens.instanceMatrix.count-8)break;
      const g=p.source?.g;
      if(!g && !p.beacon)continue;
      base=p;
      ca=Math.cos(p.rot);sa=Math.sin(p.rot);
      const ax=g && Math.abs(Math.cos(p.rot-g.ref))>.7?1:0;
      signalLenses(p,g?traffic.light(g,ax):0,traffic.now(),emit);
    }
    lens.count=n;
    uploadInstances(lens);
  }

  // ---- lamplight at night: glows at the lamps, and the pool a pair of headlights throws on the road
  const glowT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), NG = 700, gp = new Float32Array(NG * 3), gc = new Float32Array(NG * 3), gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); const glows = new THREE.Points(gg, new THREE.PointsMaterial({ map: glowT, vertexColors: true, size: 0.9, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glows.frustumCulled = false; glows.raycast = () => {}; world.add(glows);
  const beam = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { uK: un }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; uniform float uK; void main(){ float u = vP.x + 0.5, s = 0.13 + u * 0.3, l = vP.y / s, a = smoothstep(0.0, 0.07, u) * pow(max(0.0, 1.0 - u), 1.7) * exp(-l * l * 1.6) * smoothstep(0.5, 0.34, abs(vP.y)); gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * a * uK * 0.5, 1.0); }' }), 60); m.count = 0; m.userData.ride = 'x'; m.renderOrder = 3; m.frustumCulled = false; m.raycast = () => {}; world.add(m); return m; })(), BS = new THREE.Vector3(15, 1, 8);
  function drawLights(cx, cy) { const on = un.value > .012; glows.visible = beam.visible = on; if (!on) return; let n = 0, b = 0; const put = (x, y, z, r, g, u, w = 0) => { if (n >= NG) return; gp.set([x, z + X.lev(x, y, w), -y], n * 3); gc.set([r * un.value, g * un.value, u * un.value], n * 3); n++; };
    for (const a of traffic.cars) { const two = models[a.mi].kind, L = two ? null : kit.ch[a.mi].lamps, e = L ? L[0][0] + 0.08 : a.hl + 0.03, eb = L ? 0.08 - L[1][0] : e, l = L ? L[0][2] : 0, lb = L ? L[1][2] : 0, zf = L ? L[0][1] : 0.86, zb = L ? L[1][1] : 0.68, k = a.brake ? 1 : 0.4; for (const s of two ? [0] : [1, -1]) { let q = along(a.x, a.y, a.yaw, two ? 0.66 : e, l * s); put(q[0], q[1], zf, 0.95, 0.86, 0.66, a.yaw); q = along(a.x, a.y, a.yaw, -eb, lb * s); put(q[0], q[1], zb, k, 0.03 * k, 0.02 * k, a.yaw); } if (b < 60 && Math.hypot(a.x - cx, a.y - cy) < 200) { const q = along(a.x, a.y, a.yaw, a.hl + 7.4, 0); Q.setFromAxisAngle(UP, a.yaw); beam.setMatrixAt(b++, M4.compose(V.set(q[0], .012, -q[1]), Q, BS)); } } gg.setDrawRange(0, n); uploadPrefix(gg.attributes.position, n); uploadPrefix(gg.attributes.color, n); beam.count = b; uploadInstances(beam); }
  // ---- what is around the viewer
  let gx = 1e9, gy = 1e9, near = { works: [], cafes: [], stops: [], benches: [], bays: [], loops: [] }, on = false, still = [], hourN = -1;
  let seats=null;
  function clearTables() {
    seats=null;
    still=[];
    for(const m of goodsM)m.count=0;
    for(const k of ['chair','chairF','table','parasol']) {
      stk[k].reset();
      stk[k].flush();
    }
  }
  function finishSeats(hr,immediate) {
    const ready=seats(immediate ? Infinity : low ? .48 : .72);
    if(!ready)return;
    seats=null;
    near.benches=ready;
    ctx.wild?.gather(gx, gy);
    drawStill(hr, gx, gy);
  }
  function gather(x, y, hr) {
    const jump=(gx-x)**2+(gy-y)**2>225**2;
    gx=x;gy=y;hourN=Math.floor(hr*4);
    near={works:low?[]:nearWork(x, y, 130), cafes:nearCafe(x, y, R0),
      stops:nearStop(x, y, R0), benches:[], bays:nearBays(x, y, R0+40), loops:nearLoop(x,y,R0+120)};
    // Never postpone the crossing reservations, traffic lights or vehicles.
    if(jump)clearTables();
    seats=seatSurvey(ctx.furniture,x,y,Math.min(R0,95));
    if(!jump)finishSeats(hr,true);
    gatherCross(x, y);
  }
  const paveC = new Map(), onPave = (x, y) => { const k = Math.round(x * 5) * 4194304 + Math.round(y * 5); let v = paveC.get(k); if (v === undefined) { if (paveC.size > 6000) paveC.clear(); paveC.set(k, (v = X.pave(x, y, 0.2) && X.gap(x, y) > 0.1)); } return v; }; // nobody sits or stands on asphalt
  const clearFeet=(x,y,r)=>X.gap(x,y)>r && !ctx.fence(x,y) &&
    ctx.seatFree(x,y,r) && !ctx.street.onWalk(x,y,r-.08);
  function drawStill(hr,cx,cy) {
    still=[];
    for(const k of ['chair','chairF','table','parasol'])stk[k].reset();
    const H=Math.floor(hr)%24,eat=EAT[H],out=OUT[H];
    const sit=(i,pose,x,y,z,yaw,d,up,seat)=>{
      if(!up && z<=.9 && (!onPave(x,y) || ctx.street.onWalk(x,y,.3) ||
          (/wait|phone/.test(pose) && ctx.taken(x,y))))return;
      if(seat) {
        if(!feetClear(x,y,yaw,clearFeet))return;
        const a=seat.bench||seat.stop;
        seat.lift=a?level(a.x,a.y)-X.lev(x,y,yaw):0;
        if(Math.abs(seat.lift)>.08)return;
      }
      if(still.some(q=>Math.abs(q[2]-x)<.36 && Math.abs(q[3]-y)<.36 && Math.abs(q[4]-z)<1))return;
      const row=[i,pose,x,y,z,yaw,d,up,seat];
      if(seat)varySeat(row,still,seated.length);
      still.push(row);
    };
    const shades=[];
    for(const s of near.cafes)for(const t of terrace(s)) {
      if(eat<.05 || !stk.table.add(t.x,t.y,0,t.yaw,WHITE))continue;
      if(t.para && hr>7 && hr<20)shades.push(t);
      const d=Math.hypot(t.x-cx,t.y-cy);
      for(const sd of [1,-1]){
        const [x,y]=along(t.x,t.y,t.yaw,sd*TABLE_OFFSET,0);
        const f=t.yaw+(sd>0?Math.PI:0)+(h(t.id,sd)-.5)*.15;
        if(!placeChair(stk,d,x,y,f,t.ch))continue;
        if(h(t.id,sd,9)<eat*.78 && d<95)
          sit(Math.floor(h(t.id,sd,5)*8),h(t.id,sd,6)<.5?'sit':'talk',x,y,CHAIR,f,null,false,{});
      }
    }
    const size=new THREE.Vector3();
    for(const {t,scale} of cafeShades(shades,stk.parasol.cap))
      stk.parasol.add(t.x,t.y,0,t.yaw,t.col,0,0,0,0,size.set(scale,1,scale));
    for (const k of ['chair', 'chairF', 'table', 'parasol']) stk[k].flush();
    drawPlatforms(hr, cx, cy, sit); if (!low && Math.hypot(cx + 1214, cy + 672) < 170) TSTAND.forEach(([x, y, f, pose], i) => { if (h(i, H, 61) < out * .8) sit(Math.floor(h(i, H, 62) * 8), pose, x, y, TZ(x, y), f); });
    for (const m of goodsM) m.count = 0; if (goodsM.length && hr >= 7.5 && hr < 18) { for (const w of near.works) { const d = Math.hypot(w.x - cx, w.y - cy); if (d > 130) continue; for (const [x, y, yaw, k] of workOf(w)) { const m = goodsM[k]; if (m.count < 26) { Q.setFromAxisAngle(UP, yaw); m.setMatrixAt(m.count++, M4.compose(V.set(x, 0, -y), Q, S1)); } }
        const id = w.x * 2.1 + w.y; if (d < 105) for (let k = 0; k < 2; k++) if (h(id, k, H) < (k ? .3 : .62)) { const u = (h(id, k, 5) - .5) * w.w * .7, v = .75 + .5 * h(id, k, 6), x = w.x - w.ny * u + w.nx * v, y = w.y + w.nx * u + w.ny * v; if (!isTaken(x, y) && X.gap(x, y) > .5) sit(Math.floor(h(id, k, 3) * 8), ['wait', 'phone', 'talk'][Math.floor(h(id, k, 4) * 3)] === 'talk' ? 'wait' : ['wait', 'phone'][k], x, y, 0, Math.atan2(w.ny, w.nx) + (h(id, k, 7) - .5) * 1.8); } } } for (const m of goodsM) uploadInstances(m);
    ctx.guests?.still(out, cx, cy, sit); // the people of Habima Square
    ctx.wild?.still(out, cx, cy, (i, pose, x, y, z, f, d, up, stall) => { if (stall && (ctx.taken(x, y) || ctx.fence(x, y))) return; if (stall === 1 || !ctx.street.onWalk(x, y, .3)) {
      if(low && stall) return true; // Mobile market poses use spare instances after all transport and seats.
      sit(i, pose, x, y, z, f, d, up || (stall ? 1 : 0));
    } });
    for(const p of near.stops){
      if(Math.hypot(p.x-cx,p.y-cy)>105)continue;
      const id=p.x+p.y*2,f=p.rot-Math.PI/2;
      for(let k=0;k<5;k++){
        if(h(id,k,H)>out*.62 || (p.poleOnly && k<2))continue;
        const who=Math.floor(h(id,k,H+3)*8);
        if(k<2){
          const [x,y]=along(p.x,p.y,p.rot,-1.25+k*1.05,.47);
          sit(who,'sit',x,y,STOP,f,null,false,{stop:p});
        } else {
          const q=waitingSpot(p,k,h(id,k),clearFeet);
          if(q)sit(who,h(id,k,7)<.6?'phone':'wait',q[0],q[1],0,f+(h(id,k,8)-.5)*1.6);
        }
      }
    }
    for(const p of near.benches){
      const r=p.rot||0,id=p.x*3+p.y,f=r-Math.PI/2;
      for(const k of [-.45,.45])if(h(id,k,H)<out*.5){
        const [x,y]=along(p.x,p.y,r,k,-.062);
        sit(Math.floor(h(id,k,3)*8),h(id,k,4)<.7?'sit':'talk',x,y,BENCH,f,null,false,{bench:p});
      }
    }
  }
  const DOT = { d: 0 }; let fnum = 0;
  function step(dt, x, y, hr) { traffic.set({ hour: hr }); if (!low || kit.models.carsLoaded) { pm.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); fru.setFromProjectionMatrix(pm); traffic.step(dt, x, y); for (const a of traffic.cars) a.roll = ((a.roll || 0) + a.v * dt) % 628.3185; stepCross(dt); } }
  const SPOTS = [[-1819, -1056, 'Dizengoff Square'], [-1335, -1695, 'Habima'], [-1208, -811, 'Rabin Square'], [-2100, -2100, 'Allenby'], [700, -1700, 'HaShalom'], [-300, -300, 'Arlozorov'], [-3300, -4000, 'Jaffa'], [0, 2500, 'Ramat Aviv'], [-1700, -2700, 'Neve Shaanan'], [-900, -3600, 'Florentin'], [-1300, 600, 'north Dizengoff'], [1700, -900, 'Nahalat Yitzhak'], [600, -3300, 'Yad Eliyahu'], [300, 4200, 'Ramat Aviv Gimel'], [3600, 2600, 'Ramat HaHayal'], [-1500, -5200, 'south Jaffa']];
  function audit({ simulate, sec, spots = SPOTS, look }) { const T = { offDeck: 0, worstDeck: 0, onBridges: 0, places: 0, carFrames: 0, carCar: 0, carParked: 0, carBus: 0, carTrain: 0, carWalker: 0, carBuilding: 0, wheelsOff: 0, reversed: 0, jumped: 0, personBus: 0, standOnRoad: 0, raisedSeen: 0, standSeen: 0, walkOnRoad: 0, walkSeen: 0, crossSeen: 0, bikeWalker: 0, bikeCar: 0, bikeOnRoad: 0, removedBeforeBus: 0, vanishedInView: 0, vanishedInFrame: 0, avgKmh: 0, examples: [] }, ex = (k, x, y, m) => { T[k]++; if (T.examples.length < 20) T.examples.push([k, Math.round(x), Math.round(y), m]); }; let sp = 0;
    for (const [x, y, name] of spots) { T.places++; look(x, y); const s0 = { ...traffic.stats }, prev = new Map(); let f = 0; simulate(sec, (t) => { ctx.street.tick(x, y, true, t + 1000, 0); this_tick(x, y, t); if (f++ % 3) return; const L = traffic.cars, near = ctx.street.cars().filter((p) => Math.hypot(p[0] - x, p[1] - y) < 260), pg = new Map(); for (const p of near) { const k = key(p[0], p[1], 8); (pg.get(k) || pg.set(k, []).get(k)).push(p); } const B = X.busNow().filter((b) => Math.hypot(b[0] - x, b[1] - y) < 420), men = []; for (let i = 0; i < ctx.street.spots.length; i += 2) men.push([ctx.street.spots[i], ctx.street.spots[i + 1], ctx.street.spotYaw[i >> 1]]); const men0 = men.length; for (const s of still) men.push([s[2], s[3]]); for (const s of still) if (s[7] || s[4] > 1.4) T.raisedSeen++; else if (!X.pave(s[2], s[3], 0.05) || X.gap(s[2], s[3]) < 0) ex('standOnRoad', s[2], s[3], name); if (f % 30 === 1) for (let i = 0; i < men0; i++) { const m = men[i]; if (crossers.some((c) => { if (!c.st) return false; const q = [0, 1 / 60, -1 / 60].map((d) => { c.t += d; const r = crossAt(c); c.t -= d; return r; }); return q.some((r) => Math.hypot(r[0] - m[0], r[1] - m[1]) < 0.02); })) { T.crossSeen++; continue; } /* on a crossing, where a person may be on the road */ T.walkSeen++; if ((!X.pave(m[0], m[1], 0.05) || X.gap(m[0], m[1]) < 0) && !(X.deck && X.deck(m[0], m[1], m[2]))) ex('walkOnRoad', m[0], m[1], name); } T.standSeen += still.length; for (const c of crossers) { const q0 = crossAt(c); men.push(q0); if (!c.st) { T.standSeen++; if (!X.pave(q0[0], q0[1], 0.05) || X.gap(q0[0], q0[1]) < 0) ex('standOnRoad', q0[0], q0[1], name); } if (c.st) for (const b of B) { const q = men[men.length - 1]; if (obb(q[0], q[1], 0, 0.25, 0.25, b[0], b[1], b[2], b[3], 1.27)) ex('personBus', q[0], q[1], name); } }
        for (const q of riding) { for (const m of men) if (Math.abs(m[0] - q[0]) < 2 && obb(q[0], q[1], q[2], 0.88, 0.28, m[0], m[1], 0, 0.2, 0.2)) ex('bikeWalker', q[0], q[1], name); for (const p of L) if (Math.abs(p.x - q[0]) < 5 && obb(q[0], q[1], q[2], 0.88, 0.28, p.x, p.y, p.yaw, p.hl, p.hw)) ex('bikeCar', q[0], q[1], name); if (X.depth(q[0], q[1]) > 0) ex('bikeOnRoad', q[0], q[1], name); }
        const seen = new Set(); for (let i = 0; i < L.length; i++) { const p = L[i]; seen.add(p.id); T.carFrames++; sp += p.v; for (let j = i + 1; j < L.length; j++) { const q = L[j]; if (Math.abs(q.x - p.x) < 7 && obb(p.x, p.y, p.yaw, p.hl, p.hw, q.x, q.y, q.yaw, q.hl, q.hw)) ex('carCar', p.x, p.y, name); } for (const b of B) if (obb(p.x, p.y, p.yaw, p.hl, p.hw, b[0], b[1], b[2], b[3], 1.27)) ex(b[3] > 7 ? 'carTrain' : 'carBus', p.x, p.y, name); for (const m of men) if (Math.abs(m[0] - p.x) < 4 && obb(p.x, p.y, p.yaw, p.hl, p.hw, m[0], m[1], 0, 0.22, 0.22) && (m[2] == null || Math.abs(X.lev(p.x, p.y, p.yaw) - X.lev(m[0], m[1], m[2])) < 3)) ex('carWalker', p.x, p.y, name);
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of pg.get(key(p.x + a * 8, p.y + b * 8, 8)) || []) if (obb(p.x, p.y, p.yaw, p.hl, p.hw, q[0], q[1], q[2], kit.ch[q[3]].len / 2, kit.ch[q[3]].w / 2)) ex('carParked', p.x, p.y, name);
          if (traffic.net.wheels(p.x, p.y, p.yaw) < -0.02) ex('wheelsOff', p.x, p.y, name); { const d = X.offDeck(p.x, p.y, p.yaw, 1.35); if (Math.abs(d) > 0.05) ex('offDeck', p.x, p.y, d.toFixed(2)); if (Math.abs(d) > Math.abs(T.worstDeck)) T.worstDeck = +d.toFixed(3); if (Math.abs(X.lev(p.x, p.y, p.yaw)) > 0.05) T.onBridges++; } for (const u of [-p.hl, p.hl]) for (const v of [-p.hw, p.hw]) { const q = along(p.x, p.y, p.yaw, u, v); if (X.solid(q[0], q[1])) { ex('carBuilding', p.x, p.y, name); break; } }
          const o = prev.get(p.id); if (o) { const dx = p.x - o[0], dy = p.y - o[1]; if (dx * Math.cos(o[2]) + dy * Math.sin(o[2]) < -0.02) ex('reversed', p.x, p.y, name); if (Math.hypot(dx, dy) > 2.2) ex('jumped', p.x, p.y, name); } prev.set(p.id, [p.x, p.y, p.yaw]); }
        for (const [id, o] of prev) if (!seen.has(id)) { if (Math.hypot(o[0] - x, o[1] - y) < 300) { if (inView(o[0], o[1])) T.vanishedInView++; if (fru.containsPoint(V.set(o[0], 0.8+hillAt(o[0],o[1]), -o[1]))) T.vanishedInFrame++; } prev.delete(id); } }); T.removedBeforeBus += traffic.stats.popped - s0.popped; } T.avgKmh = +(sp / T.carFrames * 3.6).toFixed(1); return T; }
  const this_tick = (x, y, t) => api.tick(x, y, true, 1 / 60, t, 13, 0), api = { seated(i){return folk[i] && {mesh:folk[i].m,row:rows[i].sit,low:pj[i].sit.low}}, wild: ctx.wild, platforms: PF, traffic, arterial, audit, inLane(x, y, dx, dy) { // would a car parked here stand in the way of a driving lane?
      const w = Math.atan2(dy, dx), N = traffic.net, S = new Set(); for (const q of X.nearEdges(x, y, 9)) for (const L of N.byEdge.get(q.e) || []) S.add(L); for (const L of S) for (let j = 0; j < L.n; j++) { const l = N.lane(L, j), P = l.P; if (l.bad) continue; for (let i = 0; i < l.n; i++) { const z = i * 4; if (Math.abs(P[z] - x) < 5 && Math.abs(P[z + 1] - y) < 5 && obb(P[z], P[z + 1], P[z + 2], 2.4, 1.1, x, y, w, 2.45, 1.08)) return true; } } return false; }, bays, loops, terrace, folk, stk, near: () => near, crossers: () => crossers, crossAt, crossCount: () => crossN, still: () => still, step, obb, blocks: blocksAt, onBikePath,
    tick(x, y, show, dt, t, hr, night, distance=0, visible=true) {
      if (!show) arterial.tick(x,y,false,dt,hr,night,distance,visible);
      if (!show) { if (on) { seats=null; still=[]; for(const m of goodsM)m.count=0; contact(x,y,false); close?.tick(false); for (const m of [...cars.flat(), ...Object.values(stk)]) { m.reset(); m.flush(); } for (const f of folk) f.m.count = 0; glows.visible = beam.visible = false; if (lens) lens.count = 0; on = false; gx = 1e9; } return; } on = true; fnum++; un.value = night;
      if (Math.hypot(x - gx, y - gy) > 12 || hourN !== Math.floor(hr * 4)) gather(x, y, hr);
      else if(seats)finishSeats(hr,false);
      step(dt, x, y, hr);
      arterial.tick(x,y,true,dt,hr,night,distance,visible);
      for (const k of ['box', 'boxF', 'plain', 'plainF', 'bike', 'bikeB', 'kick', 'helmet']) stk[k].reset(); for (const f of folk) f.m.count = 0; drawCars(x, y);
      for (const b of near.bays) stk[(b.box ? 'box' : 'plain') + (Math.hypot(b.x - x, b.y - y) < 26 ? '' : 'F')].add(b.x, b.y, 0, b.yaw, b.box ? BOXP[Math.floor(b.id) % 5 < 0 ? 0 : Math.floor(b.id) % 5] : b.col);
      soles.length=0;
      for(const s of still)if(low || ctx.street.seen(s[2],s[3])){
        const [i,pose,x,y,z,yaw,,,seat]=s;
        if(!seat){person(i,pose,x,y,z,yaw);continue;}
        const support=seatHeight(seat,ctx.furniture.seatShown,ctx.stopSeat);
        const fit=seated[i][pose]?.[support];
        if(fit && person(i,pose,x,y,fit.z+seat.lift,yaw,fit.target,fit.blend)){
          seat.fit=fit;
          soles.push(s);
        }
      }
      ctx.guests?.walk(t, OUT[Math.floor(hr) % 24], x, y, kit.walk);
      ctx.craft?.draw(x,y,t,person,ctx.street.seen);
      drawTerrace(hr, traffic.now(), x, y);
      for (const c of crossers) { if (c.late > OUT[Math.floor(hr) % 24] + 0.1) continue; const p = c.p, nx = -Math.sin(p.a), ny = Math.cos(p.a), [qx, qy] = crossAt(c); if (c.st === 0) person(c.who, h(c.id) < 0.4 ? 'phone' : 'wait', qx, qy, 0, Math.atan2(-ny * c.sd, -nx * c.sd), null, 0, h(c.who, fr(c.p.x))); else { kit.walk(c.who, qx, qy, -nx * c.sd, -ny * c.sd, c.sp * c.t, fr(c.p.x)); } }
      riding.length = 0; for (const l of near.loops) { const n = Math.min(4, Math.max(h(l.id) < 0.7 ? 1 : 0, Math.floor(l.L / 90))), k0 = h(l.id, 1); for (let k = 0; k < n; k++) { if (h(l.id, k, 2) > OUT[Math.floor(hr) % 24]) continue; const u = fr(k0 + k / n + t * 4.1 / l.L) * l.L, [px, py, yw] = loopAt(l, u); if (Math.hypot(px - x, py - y) > R0) continue; riding.push([px, py, yw]); const kind = h(l.id, k, 4); if (kind < 0.42) { const w = KICKERS[Math.floor(h(l.id, k, 5) * KICKERS.length)]; stk.kick.add(px, py, 0, yw, BIKEP[k % 7], t * 4.1, 0, 0, 1); rider(w, px, py, yw, -0.06, 0.176, 'kick', h(l.id, k, 6) < 0.35 ? [.02, .02, .02] : null, null, 0, h(l.id, k, 11)); } else { const w = CYCLISTS[Math.floor(h(l.id, k, 5) * CYCLISTS.length)], ph = fr(t * 0.95 + k0 + k * 0.37) * 6, f0 = Math.floor(ph); stk[kind < 0.7 ? 'bike' : 'bikeB'].add(px, py, 0, yw, BIKEP[Math.floor(h(l.id, k, 7) * 7)], t * 4.1, 0, 0, 1); rider(w, px, py, yw, -0.25, 1.03, 'bike' + f0, h(l.id, k, 6) < 0.4 ? [.7, .7, .68] : null, 'bike' + (f0 + 1) % 6, ph - f0, h(l.id, k, 11)); } } }
      if(low)ctx.wild?.supplement?.(person,still,x,y);
      for (const k of ['box', 'boxF', 'plain', 'plainF', 'bike', 'bikeB', 'kick', 'helmet']) stk[k].flush();
      contact(x,y,true);
      for (const f of folk) { uploadInstances(f.m, f.at); f.m.visible = f.m.count > 0; } if (fnum % 5 === 1) drawSignals(x, y); drawLights(x, y); } };
  return api;
}
