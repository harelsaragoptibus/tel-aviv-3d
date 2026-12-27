import { uploadChangedInstances as uploadInstances } from './instance-updates.mjs?v=1';
// Parked cars and people on the pavements around the viewer.
// Original logo-free fleet. Model order and sampling weights come from the packed metadata.
// People: Microsoft Rocketbox avatars (MIT), thinned, with a recorded walk stored as positions per frame.
import * as THREE from 'three';
const fr = (x) => x - Math.floor(x), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
// what is actually parked on an Israeli street: mostly white, silver and grey
export const PAINT = [[.86, .87, .87], [.88, .88, .86], [.84, .85, .86], [.55, .57, .59], [.60, .61, .62], [.28, .29, .31], [.20, .21, .23], [.03, .03, .035], [.05, .055, .07], [.05, .10, .24], [.30, .02, .02], [.45, .42, .36], [.10, .16, .17]];
export const TINT = [[0, 24], [1, 14], [3, 11], [4, 9], [5, 12], [6, 9], [7, 6], [8, 4], [9, 5], [10, 3], [11, 2], [12, 1]].flatMap(([i, n]) => Array(n).fill(i)); // white, silver and grey, then the rest
let lastCar = [-1, -1]; const other = (m, p) => { if (m === lastCar[0] && (p === lastCar[1] || h(m, p, lastCar[1]) < .6)) m = [1, 2, 0, 3][(m + p) % 4]; lastCar = [m, p]; return lastCar; }; // no two alike side by side

// eight people, many wardrobes: the shirt takes a colour of its own, the cloth keeps its folds; skin, hair and trousers stay
const SHIRT = [[0.441, 0.27, 0.5], [0.081, 0.27, 0.5], [0.202, 0.27, 0.5], [0.256, 0.27, 0.5], [0.378, 0.43, 0.6], [0.019, 0.43, 0.6], [0.087, 0.43, 0.6], [0.13, 0.43, 0.86]]; // brightness of the original cloth, and the band of the texture its sleeves lie in
const CLOTH = [null, null, [.78, .78, .75], [.78, .78, .75], [.025, .025, .028], [.025, .025, .028], [.22, .23, .24], [.03, .05, .13], [.25, .40, .58], [.52, .44, .32], [.13, .15, .08], [.26, .04, .05], [.55, .33, .06], [.50, .25, .26], [.06, .20, .22]];
export const cloth = (u, C) => { const q = CLOTH[Math.floor(fr(u) * CLOTH.length)]; return q ? C.setRGB(q[0], q[1], q[2]) : C.setRGB(-1, 1, 1); };
export function dress(sh, i) { const [ref, a, b] = SHIRT[i]; sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor = instanceColor;\n#endif');
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `if (vColor.r >= 0.0 && vMapUv.x < 0.5 && vMapUv.y < 0.5) { vec2 b = vMapUv * 2.0; vec3 s = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); float in1 = max(step(0.325, b.x) * step(b.x, 0.675) * step(b.y, 0.9), step(${a.toFixed(2)}, b.y) * step(b.y, ${b.toFixed(2)})), sk = ${i === 1 ? '1.0 - smoothstep(0.04, 0.12, s.b - s.g)' : 'smoothstep(0.1, 0.17, s.r - s.b)'}; float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${ref.toFixed(3)}; diffuseColor.rgb = mix(diffuseColor.rgb, vColor * min(l, 1.5), in1 * (1.0 - sk)); }`); }

export async function loadStreetModels(v) {
  const [ch, ph] = await Promise.all(['cars', 'people'].map(async name => {
    const r = await fetch('mdl/' + name + '.json' + v);
    if (!r.ok) throw Error('Missing ' + name + ' metadata');
    return r.json();
  }));
  return { ch, ph };
}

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
  for (let i=0; i<position.count; i++) if (aKind.getX(i) === 3) {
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
  const delivery = ch.findIndex(m => m.n === 'berlingo');
  const carMat = new ctx.Lit({ roughness: .4, side: THREE.DoubleSide });
  carMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms,ctx.probe);
    if (low) sh.fragmentShader = "#define COMPACT_CAR 1\n" + sh.fragmentShader;
    sh.vertexShader = 'attribute float aKind; varying float vKind; varying vec3 vCp, vCd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKind = aKind; vCp = position; vCd = vec3(0.0);\n#ifdef USE_INSTANCING\n { vec3 cw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition; mat3 cm = mat3(instanceMatrix); vCd = vec3(dot(cw, cm[0]), dot(cw, cm[1]), dot(cw, cm[2])); }\n#endif').replace('#include <color_vertex>', 'vColor = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\n vColor = instanceColor;\n#endif');
    sh.vertexShader = 'uniform vec3 danFrom; varying vec4 carProbe;\n' + sh.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec3 delta = cameraPosition + mvPosition.xyz * mat3(viewMatrix) - danFrom;
      carProbe = vec4(delta / 17., (1.-smoothstep(7.,20.,length(delta))) *
        (1.-smoothstep(14.,32.,length(mvPosition.xyz))));`);
    sh.fragmentShader = `
      varying vec4 carProbe;
      uniform samplerCube danStreet, danBefore;
      uniform vec3 danFrom, danFromBefore;
      uniform float danFade, streetReady;
      vec3 streetLook(vec3 ray, vec3 delta, float blur) {
        vec3 now = textureCube(danStreet,ray+delta,blur).rgb;
        if (danFade >= 1.) return now;
        vec3 old = textureCube(danBefore,ray+delta+(danFrom-danFromBefore)/17.,blur).rgb;
        return mix(old,now,danFade);
      }
    ` + 'varying float vKind; varying vec3 vCp, vCd; float cGl = 0.0;\nfloat cBx(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return 1.0 - smoothstep(-0.012, 0.012, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); float pt = clamp((tx.a * 255.0 - 128.0) / 100.0, 0.0, 1.0);
        diffuseColor.rgb = tx.rgb * mix(vec3(1.0), vColor * 1.12, pt); if (vKind > 0.5 && vKind < 1.5) { diffuseColor.rgb = vec3(0.012, 0.015, 0.016); cGl = 1.0;
          pt = 0.;
          // Glass UVs encode width and roof height in units of 1/32000 m.
          // Work in a standard cabin with the ray scaled along with the point.
          vec2 size = vMapUv * (65535./32000.);
          vec3 scale = vec3(1.,1.50/size.y,1.80/size.x);
          vec3 p = vCp*scale;
          vec3 ray = normalize(vCd*scale);
          vec3 cabin = vec3(.019,.022,.025);
          bool side = abs(ray.z) > .55;
          float dx = (ray.x < 0. ? -1. : 1.)*max(.12,abs(ray.x));
          float depth = side ? (sign(ray.z)*.72-p.z)/ray.z : (sign(dx)*1.14-p.x)/dx;
          vec3 farSide = p + ray*max(0.,depth);
          vec2 pane = vec2(side ? farSide.x : farSide.z,farSide.y);
          float light = cBx(pane,vec2(side ? -.16 : 0.,1.15),vec2(side ? 1.28 : .64,.193),.105);
          if (side) light *= smoothstep(.055,.092,abs(pane.x+.16));
          cabin += light*vec3(.14,.157,.17);
          #ifndef COMPACT_CAR
          if (dot(vCd,vCd) < 324.) {
            vec3 emptyCabin = cabin;
            // Project the near seat pair, then the dash and steering wheel.
            // Switch section planes for broadside views to avoid long streaks.
            float plane = side ? (sign(p.z)*.37-p.z)/ray.z : ((ray.x<0.?-.13:-1.01)-p.x)/dx;
            vec3 hit = p + max(plane,0.)*ray;
            float across = side ? min(abs(hit.x+.12),abs(hit.x+1.02)) : abs(abs(hit.z)-.37);
            vec2 seat = vec2(across,hit.y);
            float back = cBx(seat,vec2(0.,.83),vec2(side?.088:.224,.289),.081);
            float head = cBx(seat,vec2(0.,1.212),vec2(side?.065:.137,.092),.056);
            float bolster = smoothstep(.09,.19,across);
            vec3 cloth = mix(vec3(.043,.04,.038),vec3(.012,.014,.016),bolster);
            cabin = mix(cabin,cloth*(.68+.47*smoothstep(.93,1.28,hit.y)),max(head,back));
            if (ray.x < -.38 && p.x > .51) {
              vec3 dash = p+ray*((.54-p.x)/ray.x);
              float wheel = abs(length(dash.zy-vec2(-.37,.94))-.172);
              cabin *= .33+.67*smoothstep(.864,.91,dash.y);
              cabin = mix(cabin,vec3(.009),1.-smoothstep(.011,.022,wheel));
              float mirror = cBx(p.zy,vec2(0.,1.307),vec2(.121,.038),.021);
              cabin = mix(cabin,vec3(.012),mirror);
            }
            cabin = mix(cabin,emptyCabin,smoothstep(13.,18.,length(vCd)));
          }
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb,cabin,1.-smoothstep(13.,26.,length(vCd)));
           } if (vKind > 2.5) diffuseColor.rgb *= 0.8;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <opaque_fragment>', `
        // Approximate the surrounding block with a local probe. The world
        // position is reconstructed from the view vector, including steering.
        if (cGl + pt > .01) {
          vec3 eye = normalize(vViewPosition);
          vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float grazing = 1.-clamp(dot(eye,normal),0.,1.);
          float fresnel = grazing*grazing*grazing*grazing;
          float sky = smoothstep(-.08,.24,ray.y);
          vec3 tint = mix(vec3(.16,.19,.23),vec3(.63,.79,1.),sky);
          float mask = max(cGl,pt*.38);
          float local = streetReady * carProbe.w;
          outgoingLight += (1.-local)*mask*(.09+.34*fresnel)*tint*clamp(length(outgoingLight)*3.+.035,0.,1.);
          if (local > .001) {
            ray.y += cGl*(.055*(vCp.y-1.1)+.007*vCp.x);
            vec3 streetRGB = streetLook(ray,carProbe.xyz,mix(1.18,.18,cGl));
            vec3 coat = min(streetRGB,vec3(1.8))*mix(vec3(.91,.96,1.),vec3(.69,.77,.82),cGl);
            // Clearcoat retains the base paint at normal incidence. Tinted
            // glass retains a suggestion of the cabin even facing bright sky.
            outgoingLight *= 1. - local * (.22*cGl+.085*pt);
            // Metallic base darkens below the shoulder. Keep environmental
            // highlights bright on dark paint and attenuate washed-out sky.
            float shoulder = smoothstep(.2,.95,vCp.y);
            outgoingLight *= mix(1.,.50 + .37*shoulder,local*pt);
            float dark = 1.-vColor.g;
            float weight = mix(.135+.135*dark,.31,cGl) + fresnel*.29;
            float dome = smoothstep(.22,.92,ray.y);
            coat *= mix(1.,.42,dome*cGl);
            coat *= .73 + .50*smoothstep(.04,.55,coat.g);
            outgoingLight = mix(outgoingLight,coat,local*weight);
          }
        }
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = cGl > 0.5 ? 0.05 : pt > 0.5 ? 0.26 : vKind > 1.5 && vKind < 2.5 ? 0.15 : 0.7;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = mix(material.specularColor, vec3(0.13), max(cGl, pt * 0.4));');
  };
  const models = ctx.models;
  const CAP = low ? 24 : 90, cars = ch.map(c => c.lod.map(l => {
    const m = new THREE.InstancedMesh(undefined, carMat, CAP); m.count = 0; m.userData.ride = 'x'; m.userData.half = 1.35; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); ctx.world.add(m); models.car(m); return m; }));
  await ctx.yieldBatch();
  const PARK = new Set(['residential', 'living_street', 'unclassified', 'tertiary']), GC = 120, grid = new Map(), put = (o, x, y) => { const k = Math.floor(x / GC) * 100003 + Math.floor(y / GC); let a = grid.get(k); if (!a) grid.set(k, (a = { roads: new Set(), lots: new Set() })); return a; };
  for (const r of ctx.roads) if (r.pts) for (const p of r.pts) put(r, p[0], p[1]).roads.add(r);
  await ctx.yieldBatch();
  for (const r of ctx.roads) if (r.pts) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = GC / 2; s < L; s += GC / 2) put(r, a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L).roads.add(r); }
  for (const a of ctx.areas) if (a.k === 'parking') { const r = a.r[0]; for (let i = 0; i < r.length; i += 2) put(a, r[i], r[i + 1]).lots.add(a); }
  const mk = (x, y, yaw, id) => { const van = ctx.workAt && h(id, 31) < .34 && ctx.workAt(x, y); if (van) return [x, y, yaw, delivery, PAINT[h(id, 33) < .7 ? 0 : 2], id]; /* delivery vans where the workshops are */ const [m, p] = other(mix[Math.floor(h(id, 3) * mix.length)], TINT[Math.floor(h(id, 5) * TINT.length)]); return [x, y, yaw, m, PAINT[p], id]; };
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
        if (ok && clear(candidate) && !clash(x, y, ux, uy)) out.push(candidate); } run += L; } return out; };
  const roadCars = (r) => { if (r._cars) return r._cars; const out = (r._cars = []); if (ctx.kerb && ctx.kerb(r, 0, 1) !== undefined) return r.w < 2.5 ? out : laneCars(r, out); if (!PARK.has(ctx.cls(r)) || r.w < 5.4) return out; const both = r.w >= 7.4, base = r.pts[0][0] * 1.7 + r.pts[0][1] * 3.1; let run = 0, tot = 0; for (let i = 1; i < r.pts.length; i++) tot += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
    for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < 6) { run += L; continue; } const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
      for (const sd of both ? [1, -1] : [1]) for (let s = 2.8 + h(base, i, sd) * 2; s < L - 2.8; s += 5.5) { const id = base + i * 17.3 + s * 1.31 + sd, at = run + s; if (at < 11 || at > tot - 11 || h(id) > .74) continue;
        const j = (h(id, 1) - .5) * .5, off = r.w / 2 - 1.12 + (h(id, 2) - .5) * .12, x = x0 + dx * (s + j) + dy * off * sd, y = y0 + dy * (s + j) - dx * off * sd, ox = dy * sd, oy = -dx * sd;
        if (ctx.gap(x + ox * 1.75, y + oy * 1.75) < .15 || ctx.gap(x + ox * 1.75 + dx * 3.6, y + oy * 1.75 + dy * 3.6) < .15 || ctx.gap(x + ox * 1.75 - dx * 3.6, y + oy * 1.75 - dy * 3.6) < .15 || !okCar(x, y, dx, dy)) continue; // a side street or a junction: nobody parks across it
        const candidate = mk(x, y, Math.atan2(dy * sd, dx * sd) + (h(id, 7) - .5) * .035, id);
        if (clear(candidate)) out.push(candidate); } run += L; } return out; };
  const inRing = (r, x, y) => { let c = false; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > y) !== (by > y) && x < r[i * 2] + (r[j * 2] - r[i * 2]) * (y - ay) / (by - ay)) c = !c; } return c; };
  const lotCars = (a) => { if (a._cars) return a._cars; const out = (a._cars = []), r = a.r[0], n = r.length / 2; let b = [0, 1, 0], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], L = Math.hypot(dx, dy); if (L > b[0]) b = [L, dx / L, dy / L, r[i * 2], r[i * 2 + 1]]; }
    const [, ux, uy, bx, by] = b, vx = -uy, vy = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const px = r[i * 2] - bx, py = r[i * 2 + 1] - by, u = px * ux + py * uy, v = px * vx + py * vy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } if ((u1 - u0) * (v1 - v0) > 60000) return out;
    for (let v = v0 + 2.9, k = 0; v < v1 - 2; v += k % 2 ? 11 : 5.2, k++) for (let u = u0 + 1.6; u < u1 - 1.2; u += 2.6) { const x = bx + ux * u + vx * v, y = by + uy * u + vy * v, id = x * 1.3 + y * 2.7; if (h(id) > .66) continue; let ok = true; for (const f of [-2.5, 2.5]) for (const l of [-1, 1]) { const px = x + vx * f + ux * l, py = y + vy * f + uy * l; if (!inRing(r, px, py) || ctx.gap(px, py) < .3) ok = false; } if (ok && okCar(x, y, vx, vy)) {
        const candidate = mk(x, y, Math.atan2(vy, vx) + (h(id, 4) > .5 ? Math.PI : 0) + (h(id, 7) - .5) * .06, id);
        if (clear(candidate) && !clash(x, y, vx, vy)) out.push(candidate);
      } } return out; };
  // ---- people
  function decodeWalk(p, pb) {
    const FR = 16, n = p.v, raw = new Int16Array(pb, p.o, FR * n * 4), uv = new Uint16Array(pb.slice(p.o + FR * n * 8, p.o + FR * n * 8 + n * 4)), io = p.o + FR * n * 8 + n * 4, ix = new Uint16Array(pb.slice(io, io + p.i * 2)), d = new Float32Array(FR * n * 4);
    for (let k = 0; k < FR * n; k++) { d[k * 4] = raw[k * 4] / 12000; d[k * 4 + 1] = raw[k * 4 + 1] / 12000; d[k * 4 + 2] = raw[k * 4 + 2] / 12000; d[k * 4 + 3] = raw[k * 4 + 3] & 65535; }
    const texture = new THREE.DataTexture(d, n, FR, THREE.RGBAFormat, THREE.FloatType); texture.needsUpdate = true; const g = new THREE.BufferGeometry(), P0 = new Float32Array(n * 3), id = new Float32Array(n); for (let k = 0; k < n; k++) { P0[k * 3] = d[k * 4]; P0[k * 3 + 1] = d[k * 4 + 1]; P0[k * 3 + 2] = d[k * 4 + 2]; id[k] = k; }
    g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aId', new THREE.BufferAttribute(id, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    return { g, texture };
  }
  const people = ph.map((p, i) => {
    const animation = { value:null };
    const PC = low ? 8 : 52, ia = new THREE.InstancedBufferAttribute(new Float32Array(PC), 1);
    const vp = `attribute float aId, aCyc; uniform sampler2D uVat;
      vec4 vF(float f){ return texelFetch(uVat, ivec2(int(aId + 0.5), int(mod(f, 16.0))), 0); }
      vec3 vN(float w){ float a = floor(w / 256.0), b = w - a * 256.0; vec2 o = vec2(a > 127.5 ? a - 256.0 : a, b > 127.5 ? b - 256.0 : b) / 127.0; vec3 q = vec3(o.x, 1.0 - abs(o.x) - abs(o.y), o.y); if (q.y < 0.0) q.xz = (1.0 - abs(q.zx)) * vec2(q.x < 0.0 ? -1.0 : 1.0, q.z < 0.0 ? -1.0 : 1.0); return normalize(q); }\n`;
    const walk = (sh) => { sh.uniforms.uVat = animation; sh.vertexShader = vp + sh.vertexShader.replace('#include <beginnormal_vertex>', 'float cf = floor(aCyc * 16.0), ct = fract(aCyc * 16.0); vec4 fA = vF(cf), fB = vF(cf + 1.0); vec3 objectNormal = vN(ct < 0.5 ? fA.w : fB.w);').replace('#include <begin_vertex>', `vec3 transformed = mix(vF(floor(aCyc * 16.0)).xyz, vF(floor(aCyc * 16.0) + 1.0).xyz, fract(aCyc * 16.0));`); if (sh.fragmentShader.includes('color_fragment')) dress(sh, i); };
    const mat = new ctx.Lit({ alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }); mat.onBeforeCompile = walk; mat.customProgramCacheKey = () => 'walk' + i; // one texture of poses each
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .45 }); dm.onBeforeCompile = walk; dm.customProgramCacheKey = () => 'walkd' + i;
    const m = new THREE.InstancedMesh(undefined, mat, PC); m.customDepthMaterial = dm; m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.userData = { ride: 'z', animation, ia, dur: p.dur, tall: p.h, cap: PC }; ctx.world.add(m); models.person(m); return m; });
  const BUSY = { pedestrian: 9, primary: 17, secondary: 15, tertiary: 17, footway: 30, living_street: 26, residential: 34, unclassified: 34 };
  // how far to the left and right of the middle line of a walk the pavement is free, for each of its points; smoothed so that nobody jumps aside
  const W0 = [.5, 1, 1.5, 2]; function widen(P, blk) { const n = P.length, lo = new Float32Array(n), hi = new Float32Array(n); lo.fill(9); hi.fill(9); for (let i = 0; i + 1 < n; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, w = Math.atan2(b[1] - a[1], b[0] - a[0]); for (const [A, sg] of [[hi, 1], [lo, -1]]) { let ok = 0; for (const o of W0) { if (o > Math.min(A[i], 9)) break; if ([0, .3, .5, .7, 1].some((t) => blk(a[0] + (b[0] - a[0]) * t + nx * o * sg, a[1] + (b[1] - a[1]) * t + ny * o * sg, w))) break; ok = o; } A[i] = Math.min(A[i], ok); A[i + 1] = ok; } } // along every stretch, not only at its ends
    const sm = (A) => { const m = A.map((_, i) => { let v = 9; for (let k = -3; k <= 3; k++) v = Math.min(v, A[Math.max(0, Math.min(n - 1, i + k))]); return v; }); return m.map((_, i) => { let v = 0; for (let k = -3; k <= 3; k++) v += m[Math.max(0, Math.min(n - 1, i + k))]; return v / 7; }); }; P.lo = sm(lo).map((v) => v * .85); P.hi = sm(hi).map((v) => v * .85); }
  const roadWalk = (r) => { if (r._walk) return r._walk; const out = (r._walk = []), c = ctx.cls(r), every = BUSY[c] || (c === 'path' && (r.flags & 2) ? 24 : 0); /* the bridges over the Ayalon and the Yarkon are mapped as paths */ if (!every) return out; const crowd = ctx.crowd ? ctx.crowd(r) : 1; const blkAt = (x, y, w) => (up && ctx.deck(x, y, w) ? true : (ctx.kerbside && !ctx.kerbside(x, y)) || ctx.blocked(x, y, .75) || ctx.gap(x, y) < (foot ? .4 : .75) || (!foot && ctx.median && ctx.median(x, y)) || ctx.stopNear(x, y, 3)); const foot = c === 'footway' || c === 'pedestrian' || c === 'path', up = foot && ctx.deck && ((r.flags & 2) || r.layer > 0), /* a footbridge: what lies below does not matter; on a median people walk only where a path is mapped */ base = r.pts[0][0] * 2.3 + r.pts[0][1] * 1.9;
    for (const sd of foot ? [0] : [1, -1]) { let runP = []; const flush = () => { if (runP.length >= (up ? 6 : 9)) { // Offsetting a road around a bend stretches the outside pavement.
        // Use actual walking distance for both speed and stride.
        const dist = runP.dist = new Float64Array(runP.length);
        for (let i = 1; i < runP.length; i++) dist[i] = dist[i - 1] + Math.hypot(runP[i][0] - runP[i - 1][0], runP[i][1] - runP[i - 1][1]);
        const L = dist[dist.length - 1], n = Math.max(up || h(base, runP.length, sd) < L * crowd / every ? 1 : 0, Math.floor(L * crowd / every)); for (let k = 0; k < n; k++) out.push({ p: runP, L, s: h(base, k, sd + 4) * 2 * L, sp: 1.02 + h(base, k, sd + 6) * .42, r: h(base, k, sd + 11), blk: blkAt, mate: 0, who: Math.floor(h(base, k, sd + 9) * people.length + k * 3) % people.length, sz: .95 + h(base, k, sd + 3) * .1, late: h(base, k, sd + 5), busy: h(base, k, sd + 13) }); for (let k = out.length - n + 1; k < out.length; k++) if (h(base, k, 21) < .3 && !out[k - 1].mate) { const a = out[k - 1], b = out[k]; b.s = a.s; b.sp = a.sp; b.r = a.r; b.late = a.late; b.busy = a.busy; b.mate = 1; if (b.who === a.who) b.who = (b.who + 3) % people.length; } /* two who walk together */ } runP = []; };
      let side = 1.75; const edge = (sd, at) => ctx.kerbMax ? ctx.kerbMax(r, -sd, at) - .45 : r.w / 2; if (!foot) { let best = 1e9; for (const q of [1.75, 3.2, 4.5, 1.1]) { let bad = 0, n = 0, at = 0; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0) || 1; for (let s = 1; s < L; s += 5) { const e = edge(sd, at + s) + q, x = x0 + (x1 - x0) * s / L + (y1 - y0) / L * e * sd, y = y0 + (y1 - y0) * s / L - (x1 - x0) / L * e * sd; n++; if (ctx.blocked(x, y, .75) || ctx.gap(x, y) < .75 || (ctx.kerbside && !ctx.kerbside(x, y))) bad++; } at += L; } if (bad < best - n * .12) { best = bad; side = q; } } } // the line along the pavement with the fewest obstacles: beside a bike path, not on it
      let carry = 0, ran = 0; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (L < .1) continue; const dx = (x1 - x0) / L, dy = (y1 - y0) / L, r0 = ran; ran += L; for (let s = carry; s < L; s += 2) { const off = foot ? 0 : ctx.kerbMax ? ctx.kerbMax(r, -sd, r0 + s) + side - .45 : r.w / 2 + side, x = x0 + dx * s + dy * off * sd, y = y0 + dy * s - dx * off * sd; if (up && ctx.deck(x, y, Math.atan2(dy, dx))) { runP.push([x, y]); carry = s + 2 - L; continue; } // A clear pair of endpoints can still straddle an obstacle. Try
        // a small detour on the same pavement before splitting the run.
        const previous = runP[runP.length - 1];
        let next = null;
        for (const offset of [0, .5, -.5, 1, -1, 1.5, -1.5]) {
          if (offset && (up || (foot && Math.abs(offset) > r.w / 2))) continue;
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
    near = []; for (const r of rs) near.push(...roadCars(r)); for (const a of ls) near.push(...lotCars(a)); near = near.filter((c) => Math.hypot(c[0] - x, c[1] - y) < RC); walkers = []; for (const r of rs) for (const w of roadWalk(r)) { const q = w.p[w.p.length >> 1]; if (Math.hypot(q[0] - x, q[1] - y) < RP + w.L / 2) { if (!w.p.lo) widen(w.p, w.blk);
      // Stay in single file throughout a narrow run instead of making a
      // companion disappear whenever the available width drops below 60 cm.
      w.single = w.mate && w.p.hi.some((v, i) => v + w.p.lo[i] < .65);
      walkers.push(w); } } }
  function drawCars(x, y) { for (const l of cars) for (const m of l) m.count = 0; for (const c of ctx.more ? near.concat(ctx.more().map((q) => mk(q[0], q[1], q[2], q[3]))) : near) { const d = Math.hypot(c[0] - x, c[1] - y), m = cars[c[3]][d < (low ? 0 : 42) ? 0 : 1]; if (m.count >= CAP || ctx.busTouch(c[0], c[1])) continue; Q.setFromAxisAngle(UP, c[2]); M4.compose(V.set(c[0], .1, -c[1]), Q, SC.set(1, 1, 1)); m.setMatrixAt(m.count, M4); C.setRGB(c[4][0], c[4][1], c[4][2], THREE.LinearSRGBColorSpace); m.setColorAt(m.count, C); m.count++; } for (const l of cars) for (const m of l) uploadInstances(m); }
  let k = 0;
  const spots = [], spotYaw = []; // where every walker stands this frame, and which way it goes (of two ways above each other that tells which)
  const walk = (who, px, py, dx, dy, gone, sh = 0, up = 0) => { const m = people[who]; if (m.count >= m.userData.cap) return; const n = m.count++; Q.setFromAxisAngle(UP, Math.atan2(dx, -dy)); M4.compose(V.set(px, .1 + up, -py), Q, SC.set(1, 1, 1)); m.setMatrixAt(n, M4); m.userData.ia.array[n] = fr(gone / 1.52); if (!up) { spots.push(px, py); spotYaw.push(Math.atan2(dy, dx)); } m.setColorAt(n, cloth(h(who, sh), C)); }; // one more walker this frame, for life.js
  return { spots, spotYaw, kit: { cars, ch, carMat, people, walk, models, decodeWalk, decodeCar, ph }, rewalk() { for (const r of ctx.roads) r._walk = r._cars = null; for (const a of ctx.areas) a._cars = null; fx = 1e9; }, cars: () => near, walkers: () => walkers, roadCars, lotCars, counts: () => ({ cars: cars.flat().reduce((a, m) => a + m.count, 0), people: people.reduce((a, m) => a + m.count, 0) }),
    tick(x, y, show, t, late) { // x, y: where the viewer looks; t: seconds; late: 0 in the evening .. 1 deep at night
      if (!show) { if (on) { for (const m of [...cars.flat(), ...people]) m.count = 0; on = false; fx = 1e9; } return; } on = true;
      if (Math.hypot(x - fx, y - fy) > 12) { fx = x; fy = y; gather(x, y); drawCars(x, y); } else if (++k % 45 === 0) drawCars(x, y);
      for (const m of people) m.count = 0; spots.length = spotYaw.length = 0;
      for (const w of walkers) { if (w.late > 1 - late * .85 || (ctx.out && w.busy > ctx.out())) continue; const u = ((w.s + w.sp * t - (w.single ? 1.25 : 0)) % (2 * w.L) + 2 * w.L) % (2 * w.L), back = u > w.L, s = back ? 2 * w.L - u : u;
        const dist = w.p.dist;
        let i = 0, end = dist.length - 1;
        while (end - i > 1) {
          const mid = (i + end) >> 1;
          if (dist[mid] <= s) i = mid;
          else end = mid;
        }
        const f = (s - dist[i]) / (dist[i + 1] - dist[i] || 1), a = w.p[i], b = w.p[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, sg = back ? -1 : 1, Lo = -(w.p.lo[i] + (w.p.lo[i + 1] - w.p.lo[i]) * f), Hi = w.p.hi[i] + (w.p.hi[i + 1] - w.p.hi[i]) * f; let o = Lo + (Hi - Lo) * (.5 + (w.r - .5) * .9 + (Hi - Lo > .6 ? .05 * sg : 0)); if (Hi - Lo >= .6) { o = Math.min(o, Hi - .6); if (w.mate && !w.single) o += .6; } const px = a[0] + dx * f + dy / l * o, py = a[1] + dy * f - dx / l * o; if (Math.hypot(px - x, py - y) > RP) continue;
        const m = people[w.who]; if (m.count >= m.userData.cap) continue; const n = m.count++; spots.push(px, py); spotYaw.push(Math.atan2(b[1] - a[1], b[0] - a[0])); Q.setFromAxisAngle(UP, Math.atan2(dx * sg, -dy * sg)); M4.compose(V.set(px, .1, -py), Q, SC.set(w.sz, w.sz, w.sz)); m.setMatrixAt(n, M4); m.userData.ia.array[n] = fr((w.sp * t + w.s) / (1.52 * w.sz)); m.setColorAt(n, cloth(h(w.s, w.L), C)); }
    },
    // Crosswalk and terrace walkers are appended by life.tick after street.tick.
    flushWalkers() { for (const m of people) uploadInstances(m, m.userData.ia); }
  };
}
