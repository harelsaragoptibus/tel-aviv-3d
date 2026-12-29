import { beachPlay } from './timber-play.mjs?v=141';
import {phoneField} from './glass-field.mjs?v=141';
import {levelMaterial,berthTexture,basinMaterial} from './berth-field.mjs?v=141';
import {berthWater,basinGLSL} from './harbour.mjs?v=141';
import {estuaryGLSL} from './estuary.mjs?v=141';
import { coastalBridges, readingRockHeight, mouthBanks } from './coastal-bridges.mjs?v=141';
import {wavePatch,waterBody,scatteredLight} from './water-base.mjs?v=141';
import { reflectedShore } from './gfx.js?v=141';
import { lampU } from './light.js?v=141';
import { surfaceWeather } from './daylight.mjs?v=141';
import { fixtureTiles } from './fixture-tiles.mjs?v=141';
import { uploadInstances } from './dynamic-buffers.mjs?v=141';
// The shoreline: water with surf, wet sand, breakwaters of heaped stone, lifeguard stations, parasols, the promenade, the
// marina and Jaffa Port. Outlines and places were read from the municipal aerial of 2022 and OpenStreetMap (see README).
import { canopyLights } from './showplaces.js?v=141';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { level, buildEdges, DROP } from './level.js?v=141';
import { OWN, buildOldJaffa } from './oldjaffa.js?v=141';
import { buildShore } from './shore.js?v=141';
import { waveTexture, waterGLSL } from './ocean.js?v=141';
import { layStones, rockMaterial } from './rocks.js?v=141';
import * as KIT from './beachkit.js?v=141';
import { createBeach, tracks, trackMaterial } from './beach.js?v=141';
import { beachFurniture, footprint, hireParasols, loungerLayout } from './beach-space.mjs?v=141';
import {coastalPages} from './coastal-pages.mjs?v=141';
import { addMoorings } from './moorings.mjs?v=141';
import { closeJaffaCells, jaffaBerm } from './jaffa-berm.mjs?v=141';
import { buildRiver } from './river.js?v=141';
const fr = (v) => v - Math.floor(v), rnd = (n) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const inP = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const pairs = (f, k = 10) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i] / k, f[i + 1] / k]); return o; };
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

// ---- before the city is built: the real outline of the sea, and what the survey's boxes on the beach really are
export function prepareCoast(D) {
  const C = D.coast, sea = D.areas.find((a) => a.k === 'sea'); for (let i = (D.shops || []).length - 1; i >= 0; i--) if ([34548, 34779, 5265, 34978, 45638, 77116, 4521].includes(D.shops[i][4])) D.shops.splice(i, 1); /* no front to hang a sign on */ sea.r = C.sea.map((r) => r.map((v) => v / 10));
  berthWater(sea.r[0]);
  const osm = new Set(D.areas.slice(0, 8000));
  for (const a of D.areas) {
    if (a.k === 'water' && /מרינה/.test(a.n || '')) a.k = 'none'; // the marina basin is part of the sea now
    else if (a.k === 'garden_tlv' && /^חוף (ירושלים|גאולה)$/.test(a.n || '')) a.k = 'none'; // beach plots registered as gardens: sand in the aerial
    else if (a.k === 'beach' && a.r[0].length < 34 && a.r[0][0] < 0 && /^(צוק (צפון|דרום)|תל ברוך (צפון|דרום)|המציצים|נפרד|הילטון (צפון|דרום)|גורדון|פרישמן|בוגרשוב|טרומפלדור|ירושלים|גאולה|אביב|צ'רלס קלור|גבעת עליה|מפרץ יפו)?$/.test(a.n || '') && !osm.has(a)) a.k = 'none'; // the municipal activity zones are coarse boxes: they painted sand over quays and lawns
  }
  const I = C.ids, kind = new Map(), put = (l, k) => l.forEach((q) => Array.isArray(q) ? kind.set(q[0], [k, q[1]]) : kind.set(q, [k, 0]));
  put(I.drop, 'drop'); put(I.lifeguard, 'guard'); put(I.batyam_guard, 'guard'); put(I.service, 'service'); put(I.cafe, 'cafe'); put(I.cafe_hip, 'cafeHip'); put(I.commercial, 'commercial'); put(I.utility, 'utility'); put(I.shed, 'shed'); put(I.bunker, 'bunker'); put(I.height, 'height'); put(I.etzel, 'etzel');
  const guards = C.guard, beaches = D.areas.filter((a) => (a.k === 'beach' || a.k === 'sand') && a.r[0].length >= 16 && a.r[0][0] < 0).map((a) => pairs(a.r[0], 1)), log = {}, extra = [], lowSide = [];
  const nearShore = (() => { const g = new Set(), r = sea.r; for (const q of r) for (let i = 0; i + 3 < q.length; i += 2) { const n = Math.ceil(Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) / 8); if (n > 90) continue; for (let t = 0; t <= n; t++) g.add(Math.floor((q[i] + (q[i + 2] - q[i]) * t / n) / 12) * 100003 + Math.floor((q[i + 1] + (q[i + 3] - q[i + 1]) * t / n) / 12)); } return (x, y) => { const a = Math.floor(x / 12), b = Math.floor(y / 12); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (g.has((a + i) * 100003 + b + j)) return true; return false; }; })();
  const TONE = { service: [226, 220, 206], cafe: [232, 227, 215], cafeHip: [214, 198, 172], commercial: [222, 217, 206], utility: [186, 183, 176], shed: [178, 176, 168], bunker: [150, 143, 130] };
  const NAME = { service: 'Beach services', cafe: 'Beach café', cafeHip: 'Beach café', commercial: 'Marina building', utility: 'Pump or plant room', shed: 'Sheds', bunker: 'Bunker' };
  const count = (k) => { log[k] = (log[k] || 0) + 1; };
  return { extra, log, lowSide,
    seaGeometry() { // the sea cut into 256 m tiles: long thin triangles over kilometres left hairlines in the water
      const T = 256, cut = (p, ax, v, keep) => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], A = keep * (a[ax] - v) >= 0, Bq = keep * (b[ax] - v) >= 0; if (A) o.push(a); if (A !== Bq) { const t = (v - a[ax]) / (b[ax] - a[ax]), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; q[ax] = v; o.push(q); } } return o; };
      const ring = pairs(sea.r[0], 1), gs = []; let y0 = 1e9, y1 = -1e9; for (const q of ring) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const add = (p) => { const q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1e-6; }); if (q.length < 3) return; const v = q.map((a) => new THREE.Vector2(a[0], a[1])), pos = new Float32Array(q.length * 3), f = THREE.ShapeUtils.triangulateShape(v, []); q.forEach((a, i) => pos.set([a[0], a[1], 0], i * 3)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(f.flat()); if (f.length) gs.push(g); };
      for (let y = Math.floor(y0 / T) * T; y < y1; y += T) { const s = cut(cut(ring, 1, y, 1), 1, y + T, -1); if (s.length < 3) continue; let x0 = 1e9, x1 = -1e9; for (const q of s) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); } let rest = s; for (let x = Math.floor(x0 / T) * T; x < x1; x += T) { add(cut(rest, 0, x + T, -1)); rest = cut(rest, 0, x + T, 1); if (rest.length < 3) break; } }
      return mergeGeometries(gs); },
    trim(r, sea) { // footpaths mapped along the water's edge, some of them now in the water: only the longest dry stretch stays
      if (!r.pts || r.layer > 0 || r.flags & 2 || r.pts[0][0] > 400) return; const p = []; for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = r.pts[i], [c, d] = r.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 12)); for (let t = 0; t < n; t++) p.push([a + (c - a) * t / n, b + (d - b) * t / n]); } p.push(r.pts[r.pts.length - 1]);
      const wet = p.map((q) => sea(q[0] - 0.8, q[1])); if (!wet.some(Boolean)) return; let best = [0, 0], s = -1; for (let i = 0; i <= p.length; i++) { if (i < p.length && !wet[i]) { if (s < 0) s = i; } else if (s >= 0) { if (i - s > best[1] - best[0]) best = [s, i]; s = -1; } } r.pts = best[1] - best[0] > 1 ? p.slice(best[0], best[1]) : [p[0]]; r.n = r.pts.length; count('paths trimmed'); },
    building(b) { // true: nothing is built here. Otherwise the building may get a plain body instead of an apartment front
      if (b.cx > 400) return false; const k = kind.get(b.i); if (!(k && k[0] === 'drop') && b.pts.some((q) => level(q[0], q[1]) < -0.05)) lowSide.push(b);
      if (k && k[0] === 'drop') { count('removed'); return true; }
      if (b.i === 37254) { b.lm='Carousel'; b.vols=[]; b.h=6.34; return false; }
      if (b.i === 12920) { b.lm = 'Manta Ray'; b.vols = []; b.h = 4.4; return false; } // drawn by shore.js
      if (OWN[b.i]) { b.lm = OWN[b.i][0]; b.h = OWN[b.i][1]; b.vols = []; return false; } // drawn by oldjaffa.js
      let t = k && k[0], h = (k && k[1]) || 0;
      if (guards.some((g) => Math.hypot(g[0] - b.cx, g[1] - b.cy) < 6)) t = 'guard';
      if (t === 'guard') { count('guard'); b.lm = 'Lifeguard station'; b.vols = []; b.h = 5.6; return false; } // drawn as a station by build()
      if (t === 'height') { b.h = h; b.floors = Math.max(1, Math.min(b.floors, Math.round(h / 3.4))); return false; }
      if (t === 'etzel') { b.lm = 'Etzel Museum'; b.vols = [{ pts: b.pts, y0: 0, y1: 3.4, variant: 6, tint: [203, 180, 143], wrap: true }]; extra.push({ kind: 'etzel', b }); return false; }
      if (!t && b.i !== 45575 && ((b.i >= 78375 && b.i <= 78470) || b.i === 78489 || b.i === 45528) && b.cx > -1560 && b.cx < -1180 && b.cy > 1700 && b.cy < 2180) { // Reading power station: plain halls, the newer block clad in ochre panels
        const ochre = b.i === 78414 || b.i === 78420 || b.i === 78407; b.lm = 'Reading Power Station'; b.vols = [{ pts: b.pts, y0: 0, y1: b.h, variant: 6, tint: ochre ? [192, 158, 122] : b.h > 10 ? [222, 219, 210] : [196, 194, 187], wrap: true }]; if (b.h > 12) extra.push({ kind: 'reading', b, ochre }); count('reading'); return false; }
      if (b.i === 16580 || (b.i >= 77702 && b.i <= 77704)) { b.lm = 'Atarim Square'; b.vols = []; b.h = b.i === 16580 ? 10 : 5; return false; } // the round building and the concrete saucers, drawn by build()
      if (b.cx > -1560 && b.cx < -950 && b.cy > 1400 && b.cy < 1900 && b.pts.length > 9) { const R = b.pts.map((q) => Math.hypot(q[0] - b.cx, q[1] - b.cy)), m = R.reduce((a, c) => a + c, 0) / R.length; if (R.every((q) => Math.abs(q - m) < m * 0.12)) { b.lm = 'Tank'; b.vols = [{ pts: b.pts, y0: 0, y1: b.h, variant: 6, tint: [214, 206, 186], wrap: true }]; count('tank'); return false; } } // the round fuel tanks by Reading
      // the rule: whatever else stands on the sand or at the water's edge never gets a flat's windows, balconies, air conditioners or tanks
      if (!t && !b.name && nearShore(b.cx, b.cy) && beaches.some((p) => inP(b.cx, b.cy, p))) { let A = 0; b.pts.forEach((p, i) => { const q = b.pts[(i + 1) % b.pts.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (Math.abs(A) / 2 < 12) { count('removed by rule'); return true; } t = 'service'; h = Math.min(b.h, 4.2); count('plain by rule'); }
      if (!t) return false; count(t);
      h = h || { cafe: 4, cafeHip: 4, commercial: Math.min(b.h, 8), utility: Math.min(b.h, 3), shed: 4, bunker: Math.min(b.h, 4.5) }[t] || Math.min(b.h, 4);
      b.h = h; b.floors = 1; b.lm = NAME[t]; b.vols = [{ pts: b.pts, y0: 0, y1: h, variant: 6, tint: TONE[t], wrap: true }]; extra.push({ kind: t, b, h }); return false;
    } };
}

// ---- how far each point is from the water's edge, how dark the seabed is and how open the water: read from one small picture
export function shoreLookup(C) {
  const S = C.strip, n = Math.ceil(S.xc.length / 4), xc = []; for (let i = 0; i < n; i++) xc.push(new THREE.Vector4(...[0, 1, 2, 3].map((k) => S.xc[Math.min(S.xc.length - 1, i * 4 + k)])));
  const U = { uShore: { value: null }, uShoreOn: { value: 0 }, uXc: { value: xc }, uT: { value: 0 } };
  new THREE.TextureLoader().load('coast_shore.webp?v=1', (t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; U.uShore.value = t; U.uShoreOn.value = 1; });
  const f = (v) => Number(v).toFixed(4);
  const GLSL = `uniform sampler2D uShore; uniform float uShoreOn; uniform vec4 uXc[${n}];
    float shXc(float y){ float q = clamp((y - ${f(S.Y0)}) / ${f(S.RW * 25)}, 0.0, ${f(S.xc.length - 1.001)}); int i = int(q); float a = uXc[i / 4][i % 4]; int j = i + 1; return mix(a, uXc[j / 4][j % 4], fract(q)); }
    // x: metres from the water's edge (land negative), y: seabed tone or, on land, natural sand, z: open to the swell
    vec3 shoreAt(vec2 p){ float k = (p.y - ${f(S.Y0)}) / ${f(S.RW)} - 0.5, c = (p.x - shXc(p.y) - ${f(S.U0)}) / ${f(S.RW)} - 0.5;
      if (uShoreOn < 0.5 || k < 0.0 || k > ${f(S.rows - 1)}) return vec3(-99.0, 0.5, 1.0); if (c < 0.0) return vec3(-99.0, 0.5, 1.0); if (c > ${f(S.cols - 1)}) return vec3(-12.8, 0.0, 0.0);
      float t = step(${f(S.h - 0.5)}, k), v = (k - t * ${f(S.h - 1)} + 0.5) / ${f(S.H)}, u = c + 1.5 + t * ${f(S.cols + 2)};
      float d = textureLod(uShore, vec2(u / ${f(S.W * 3)}, v), 0.0).r * 255.0, g = textureLod(uShore, vec2((u + ${f(S.W)}) / ${f(S.W * 3)}, v), 0.0).r, b = textureLod(uShore, vec2((u + ${f(S.W * 2)}) / ${f(S.W * 3)}, v), 0.0).r;
      g = mix(0.5, g, smoothstep(0.0, 24.0, c)); b = mix(1.0, b, smoothstep(0.0, 24.0, c));
      return vec3(d > 124.0 ? 12.0 + pow((d - 124.0) / 9.5, 2.0) : (d - 64.0) / 5.0, g, b); }
    float cH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1., 0.)), f.x), mix(cH(i + vec2(0., 1.)), cH(i + vec2(1., 1.)), f.x), f.y); }
    // 0 in the mouth of the river, where nothing breaks
    float mouthOf(vec2 p){ vec2 q = p - vec2(-1651.0, 1888.0), g = vec2(-17.0, -231.0); return smoothstep(4.0, 22.0, length(q - g * clamp(dot(q, g) / dot(g, g), 0.0, 1.0))); }
    float alongTo(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, g = b - a; return length(q - g * clamp(dot(q, g) / dot(g, g), 0.0, 1.0)); }
    ${basinGLSL}
    // The cycle index changes only in the quiet interval between crests.
    float phaseOffset(vec2 p) {
      return .43*(cN(p*.034)-.5) + .13*(cN(p*.13+9.)-.5);
    }
    vec3 breaker(vec2 p, float dS, float open) {
      float w = dS/14. + phaseOffset(p) + uT*.2;
      float n = floor(w+.3), q = w-n;
      float beach = 1.-smoothstep(54.,130.,shXc(p.y)-p.x);
      float zone = (1.-smoothstep(19.,55.,dS))*smoothstep(.4,5.,dS)*smoothstep(.34,.92,open)*beach; // behind a breakwater nothing breaks
      float patchiness = cN(vec2(p.y*.046,mod(n,2.)*5.7));
      float run = smoothstep(.31,.71,patchiness+.21*(1.-smoothstep(5.,28.,dS)));
      return vec3(q,zone,run);
    }
    float ridge(vec2 p) {
      vec3 S = shoreAt(p);
      if (S.x<0. || S.x>60.) return 0.;
      vec3 b = breaker(p,S.x,S.z);
      float h = smoothstep(-.16,0.,b.x)*(1.-smoothstep(.0,.38,b.x));
      return h*b.y*(.36+.64*b.z)*(.19+.56*smoothstep(2.,23.,S.x))*smoothstep(3.2,7.,S.x);
    }
    // Evaluate the previous excursions analytically so the wet trail survives
    // camera changes and is independent of frame rate.
    vec2 swash(vec2 p,float exposure) {
      float w = uT*.2 + phaseOffset(p), t = fract(w);
      float a = cN(vec2(p.y*.068,0.)), b = cN(vec2(p.y*.068,5.7));
      vec2 reach = (.6+2.6*vec2(a,b))*(.25+.75*exposure);
      if (mod(floor(w),2.)>0.) reach=reach.yx;
      float rise=smoothstep(0.,.28,t);
      float run=reach.x*rise*(1.-smoothstep(.28,1.,t));
      float last=reach.y*(1.-smoothstep(.28,2.,1.+t));
      return vec2(run,max(last,reach.x*rise*(1.-smoothstep(.28,2.,t))));
    }`;
  return { U, GLSL };
}

function oceanUniforms(sh, sea, sky) {
  sea.uWaves ??= { value: waveTexture() };
  Object.assign(sh.uniforms, { swellWind:sea.swellWind, uT: sea.uT, uWaves: sea.uWaves, uHor: sky.uHor,
    waterSky: sky.uTop, waterSun: sky.uSun, waterLight: sky.uSunCol, waterNight: sky.uNight, coastLamps: lampU.uLampT, coastRect: lampU.uLampR });
}

const ocean = lowq => `
  uniform float uT, waterNight;
  uniform sampler2D coastLamps;
  uniform vec3 coastRect;
  uniform vec3 uHor, waterSky, waterSun, waterLight;
  varying vec2 vSeaP; varying float vSeaH;
  vec3 cNrm = vec3(0.,1.,0.);
  float cFoam = 0., coastGlow = 0., coastView = 0., cRough = .001;
  ${waterGLSL(lowq)}
  ${estuaryGLSL(lowq)}
  // Long currents turn a patch of swell independently from the next.
  // World-space phase is continuous across the two hydrographic meshes.
  uniform vec2 swellWind;
  vec2 seaCurrent(vec2 p) {
    vec2 phase=vec2(dot(p,vec2(.0191,.0138)),dot(p,vec2(.012,-.026)));
    vec2 drift=vec2(sin(phase.x+.01885*uT),cos(phase.y+.012566*uT));
    ${lowq ? '' : 'drift+=.61*sin(phase.yx*1.79+vec2(.007539,-.005026)*uT);'}
    return p+drift*5.1;
  }
  vec2 coastalSlope(vec2 p, float px, out float h, out float rough) {
    vec2 q=seaCurrent(p);
    vec2 slope=seaSlope(q,px,h,rough);
    float wind=clamp(length(swellWind)*.095,0.,1.);
    float strength=mix(.82,1.22,wind);
    ${lowq ? '' : `vec2 longWave=wL(p+q*.24,171.3,.71,-.704,vec2(-.0174,.0034),.027,h);
    float density=texture2D(uWaves,q*.00042+uT*vec2(-.0006,.0002)).b;
    strength*=.79+.40*density;
    slope+=longWave*(.65+wind*.7);`}
    rough*=strength*strength;
    return slope*strength;
  }

  vec3 deepSea(float basin) {
    return vec3(.0036,.057,.125) * (1.+basin*.79) * ${lowq ? '1.5' : '1.0'};
  }
  float basinTone(vec2 p) { return (texture2D(uWaves, p*.00061+.4).b-.5)*.55 + (texture2D(uWaves, p.yx*.0017).b-.5)*.35; }`;

// What the water mirrors: the sky, the sun on its slopes, at night the lights of the town.
const seaLight = `
  ${scatteredLight}
  {
    vec3 v = normalize(cameraPosition-vec3(vSeaP.x,vSeaH,-vSeaP.y)); v.y = max(v.y,.004); v = normalize(v);
    vec3 r = reflect(-v,cNrm); r.y = abs(r.y)+1.5*sqrt(cRough); r = normalize(r); // from afar only the sides of the waves that face the eye are seen: they mirror higher sky
    float f = schlick(cNrm,v,cRough);
    // At grazing angles, unresolved waves mask the sky-facing facets.
    f *= .72+.28*smoothstep(.08,.44,v.y);
    vec3 field = mirroredSky(r,uHor,waterSky);
    float measured=0.;
    #ifdef PHONE_BLOCKS
      vec3 pos=vec3(vSeaP.x,vSeaH,-vSeaP.y);
      float reach=coastView*(1.-smoothstep(96.,153.,distance(pos,cameraPosition)));
      if(reach>.02) {
        vec3 dir=reflect(-v,cNrm); dir.y=abs(dir.y);
        vec4 q=blockRay(pos+vec3(0.,.07,0.),dir,waterSun,waterNight,pos.y-.14);
        field=mix(field,q.rgb,reach*q.a);
      }
    #elif defined(GF_SHORE)
      vec3 pos=vec3(vSeaP.x,vSeaH,-vSeaP.y);
      float reach=coastView*(1.-smoothstep(175.,480.,distance(pos,cameraPosition)));
      if(reach>.02 && mrS.w>.5){
        vec3 dir=reflect(-v,cNrm); dir.y=abs(dir.y);
        vec4 city=gfMirror(pos+vec3(0.,.07,0.),dir,.08+sqrt(cRough));
        measured=reach*city.a;
        field=mix(field,city.rgb,measured);
      }
    #endif
    #ifdef BERTH_LIGHT
      basinLight(vSeaP,v,cNrm,waterSun,waterNight,clamp((berthCloud-.28)/.72,0.,1.),
        distance(cameraPosition,vec3(vSeaP.x,vSeaH,-vSeaP.y)), length(fwidth(vSeaP)),measured,field,outgoingLight,f);
    #endif
    vec3 mirror = field*f + waterLight*sunOn(v,normalize(waterSun),vec2(-cNrm.x,cNrm.z)/cNrm.y,cRough)*mix(.60,.10,waterNight);
    if (waterNight>.2 && coastGlow>.0) {
      // Project the reflected ray onto the same local light field as the street.
      vec2 uv = (vec2(vSeaP.x,-vSeaP.y) + r.xz*min(145.,10./max(.06,r.y))-coastRect.xy)/288.;
      float fade = 1.-smoothstep(.4,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
      float local = texture2D(coastLamps,uv).r*fade;
      // A light's reflection lies straight below it on the screen: one place
      // along the horizon for each bearing from the eye, broken by the ripples.
      float bearing = atan(-v.z,-v.x) + .16*cNrm.z;
      float skyLine = texture2D(uWaves,vec2(bearing*1.05,.21+r.y*.012)).b;
      float glow = .19*local + .075*smoothstep(.58,.80,skyLine);
      mirror += vec3(1.,.63,.32)*glow*coastGlow*waterNight*waterNight*(.16+1.3*f);
    }
    vec3 coastalLight=mix(outgoingLight,outgoingLight*(1.-f)+mirror,1.-cFoam);
    outgoingLight=inletLight(outgoingLight,coastalLight,v,cNrm,cRough,uHor,waterSky,waterSun,waterLight,waterNight);
  }
  #include <opaque_fragment>`;
const seaNormal = '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(cNrm, 0.0)).xyz);';
export function openWater(mat, skyU, seaU, lowq) {
  levelMaterial(mat);
  mat.onBeforeCompile = sh => {
    oceanUniforms(sh,seaU,skyU);
    sh.vertexShader = 'varying vec2 vSeaP; varying float vSeaH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 seaWorld = modelMatrix * vec4(transformed,1.);
      vSeaP = vec2(seaWorld.x,-seaWorld.z); vSeaH = seaWorld.y;`);
    sh.fragmentShader = ocean(lowq) + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float hgt;
      vec2 slope = coastalSlope(vSeaP,length(fwidth(vSeaP)),hgt,cRough);
      cNrm = normalize(vec3(-slope.x,1.,slope.y));
      diffuseColor.rgb = deepSea(basinTone(vSeaP));`)
      .replace('#include <normal_fragment_maps>',seaNormal)
      .replace('#include <opaque_fragment>',seaLight);
  };
  mat.customProgramCacheKey = () => 'openwater';
  return mat;
}
export function seaMaterial(mat, seaU, SH, lowq, skyU, ridge = false) { seaU.uHor = skyU.uHor;
  levelMaterial(mat);
  seaU.uBerths ??= { value:null };
  mat.onBeforeCompile = (sh) => { oceanUniforms(sh,seaU,skyU);
    if(!ridge) sh.uniforms.berthCloud=skyU.uCloud;
    Object.assign(sh.uniforms, seaU, SH.U, { uT: seaU.uT, uHor: skyU.uHor });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSeaP; varying float vSeaH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec4 wp = modelMatrix * vec4(transformed, 1.0); vSeaP = vec2(wp.x, -wp.z); vSeaH = wp.y; ${ridge ? `float rim = 1.0 - smoothstep(48.0, 60.0, max(abs(position.x), abs(position.z))), h0 = ridge(vSeaP) * rim, hx = ridge(vSeaP + vec2(0.8, 0.0)) * rim, hy = ridge(vSeaP + vec2(0.0, 0.8)) * rim; transformed.y += h0 * 1.25 + .02; vSeaH = wp.y+h0*1.25+.02; vRN = normalize(vec3(-(hx - h0) / 0.8, 1.0, (hy - h0) / 0.8)); vRN.y *= 1.0;` : ''} }`);
    if (ridge) sh.vertexShader = sh.vertexShader.replace('varying vec2 vSeaP;', 'varying vec2 vSeaP; varying vec3 vRN; uniform float uT; ' + SH.GLSL);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${ocean(lowq)}
      ${ridge?'':'uniform float berthCloud;'+basinMaterial(lowq)}
      ${ridge ? 'varying vec3 vRN;' : ''} uniform sampler2D uSeaMap; uniform vec4 uSeaRect; ${SH.GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 S = shoreAt(vSeaP);
        // Only replace pixels with raised, breaking water. The static
        // surface underneath remains continuous as the patch recentres.
        ${ridge ? 'if (S.x<3.2 || S.x>55. || S.z<.34 || shXc(vSeaP.y)-vSeaP.x>130.) discard;' : ''}
        float far = texture2D(uSeaMap,(vSeaP-uSeaRect.xy)/uSeaRect.zw).r*400.;
        // The west border of the survey is not a beach.
        far = mix(400.,far,smoothstep(410.,510.,vSeaP.x-uSeaRect.x));
        float dS = S.x < -90. ? far : mix(max(S.x,0.),far,smoothstep(95.,195.,S.x));
        float still = shelterDistance(vSeaP);
        float open = S.z*smoothstep(30.,62.,still), px = length(fwidth(vSeaP));
        float near = 1.-smoothstep(.16,1.2,px), mid = 1.-smoothstep(3.,14.,px);
        float hgt, basin = basinTone(vSeaP);
        vec2 slope = coastalSlope(vSeaP,px,hgt,cRough)*mix(.34,1.,open)*mix(.60,1.,smoothstep(1.,45.,dS));
        cRough *= mix(.22,1.,open);
        cNrm = normalize(vec3(-slope.x,1.,slope.y));
        vec3 eye = normalize(cameraPosition-vec3(vSeaP.x,vSeaH,-vSeaP.y));
        coastView = (1.-smoothstep(135.,370.,dS))*mix(1.,.68,open);
        coastGlow = (1.-smoothstep(0.,240.,dS))*smoothstep(.0,.65,-eye.x);
        float bed = (S.y-.5)*(1.-smoothstep(100.,170.,dS));
        float offshore = max(0.,shXc(vSeaP.y)-vSeaP.x);
        float depth = max(dS, min(offshore*.6,190.)*smoothstep(50.,165.,offshore))*(1.+basin*.5);
        depth = mix(depth,far, smoothstep(235.,300.,offshore));
        // metres of water over the sand, the way the light takes through it and back to the eye, and what is lost on the way: red first
        float D = mix(4.2,.034*depth+.040*max(0.,depth-55.),smoothstep(30.,62.,still)), way = D*(1.+1./sqrt(1.-(1.-eye.y*eye.y)*.56));
        vec2 bp = vSeaP+slope*min(D,3.)*1.1; float rip = texture2D(uWaves,bp*vec2(.62,.21)).b-.5, weed = smoothstep(.05,.30,-bed);
        vec3 c = mix(vec3(.275,.215,.138),vec3(.440,.375,.245),smoothstep(.02,.42,D))*(1.+rip*.5*near)*mix(vec3(1.),vec3(.17,.23,.16),weed);
        if (px < .35 && D < 5.) c *= 1.+1.7*(gathered(bp)-.16)*exp(-D*.75)*smoothstep(.04,.30,D)*(1.-smoothstep(.05,.35,px))*(1.-waterNight);
        vec3 veil = mix(vec3(.018,.120,.122),deepSea(basin),smoothstep(2.2,12.5,D)); veil = mix(veil,vec3(.100,.185,.140),.62*exp(-D*1.15)); // sand stirred up by the last waves
        veil *= mix(vec3(.80,.92,.72),vec3(1.),open)*(1.-.30*weed); veil = mix(vec3(.016,.066,.058),veil,smoothstep(30.,62.,still));
        c = c*exp(-vec3(.50,.150,.125)*way*mix(1.5,1.,open))+veil*(1.-exp(-.80*way))*(1.+.5*hgt);
        // surf: lines of breakers roll in, steep in front with foam trailing behind, broken into stretches; each fades as the next comes
        float foam = 0.0;
        if (dS < 90.0) { vec3 B = breaker(vSeaP, dS, open);
          { vec2 ax = dFdx(vSeaP), ay = dFdy(vSeaP); float sx = dFdx(dS), sy = dFdy(dS), det = ax.x*ay.y-ax.y*ay.x; vec2 g = vec2(sx*ay.y-sy*ax.y, sy*ax.x-sx*ay.x)/(abs(det)<1e-9 ? 1e-9 : det); // which way the shore faces: the swell comes from the west, so no rows of surf run round a pocket of water or a pier's head
            B.y *= smoothstep(.12,.72,-g.x/max(length(g),.35)); }
          float zone = B.y, run = B.z, q = B.x;
          float lip = smoothstep(-.080,-.030,q)*(1.-smoothstep(.004,.075,q)), tail = smoothstep(-.030,.02,q)*(1.-smoothstep(.03,.46,q));
          foam = zone * (.25+.75*run) * run * (1.12*lip + .60*tail);
          c *= 1.0 - 0.28 * zone * (0.5 + 0.5 * run) * smoothstep(-0.18, -0.09, q) * (1.0 - smoothstep(-0.09, -0.02, q)); c += vec3(.02,.075,.06) * zone * smoothstep(-0.10, -0.03, q) * (1.0 - smoothstep(-0.03, 0.05, q)); // the dark face, and light through the lip
          float mouth = mouthOf(vSeaP);
          float edge = mouth * (1.0 - smoothstep(0.3, 2.6 + 3.0 * open, dS + (cN(vSeaP*.35+sin(.62831853*uT)*.21) - 0.5) * 2.4)) * (0.30 + 0.70 * open); // the last of it at the sand, and white water at the foot of the stones
          foam = max(foam, edge * (.16+.64*open));
          foam = max(foam, open * smoothstep(0.20, 0.42, bed) * 0.72 * (0.55 + 0.45 * sin(uT * .62831853 + cN(vSeaP * 0.05) * 9.0))); } // shoals where the aerial shows it breaking
        // White water where the swell strikes the seaward face of the breakwaters.
        if (dS < 20. && offshore > 45.) {
          float beat = .5+.5*sin(.62831853*uT*2.+9.*cN(vSeaP*.021));
          float reach = 1.8+(4.+7.*beat)*cN(vSeaP*.09+3.);
          float white = smoothstep(45.,80.,offshore)*smoothstep(.45,.95,open)*mouthOf(vSeaP)*(1.-smoothstep(reach*.35,reach,dS));
          foam = max(foam,white*(.5+.4*beat));
        }
        ${lowq ? '' : 'if (offshore > 150.) foam = max(foam, (.15-.12*waterNight)*open*smoothstep(150.,420.,offshore)*smoothstep(.67,.78,texture2D(uWaves,seaCurrent(vSeaP)/37.+uT*vec2(-.0540,-.0090)).b)*smoothstep(.52,.66,texture2D(uWaves,vSeaP/211.+uT*.002).b));' /* here and there a small crest breaks out at sea */}
        foam = foam > .01 ? foamOf(clamp(foam,0.,1.),vSeaP+slope*2.,px)*smoothstep(.01,.12,foam) : 0.;
        cFoam = clamp(foam, 0.0, 1.0) * mix(0.75, 1.0, mid) * mid;
        c *= 1.-.5*waterNight;
        diffuseColor.rgb = mix(c${lowq ? '*1.5' : ''},vec3(.74,.80,.80),cFoam*.96);
        outflow(vSeaP,px,waterNight,diffuseColor.rgb,cNrm,cRough);
        cFoam=mix(cFoam,inletSurf,inletMix);
        ${ridge ? 'if(vSeaH< -' + (DROP-.021).toFixed(3) + ' && length(vRN.xz)<.006)discard; if (S.x < 3.2 + 2.4*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uT*7.7) || S.x > 66.0) discard; /* its rim is scattered, so that no line shows where it ends */ cNrm = normalize(vec3(vRN.x / vRN.y + cNrm.x / cNrm.y, 1.0, vRN.z / vRN.y + cNrm.z / cNrm.y));' : ''} }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(cNrm, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', seaLight);
    if(!lowq) reflectedShore(sh);
    else phoneField().attach(sh);
  };
  mat.customProgramCacheKey = () => 'coastsea' + ridge; return mat;
}

export async function buildCoast(ctx) { const tB = performance.now(); // { D, prep, SH, world, Lit, grain, LAYER, surface, flatLayer, lowq, roadGap, inside, groundKind, pathGap }
  const { world, Lit, lowq, grain, LAYER, surface, flatLayer } = ctx, C = ctx.D.coast, SH = ctx.SH, o3 = new THREE.Object3D(), chunks = coastalPages(world), counts = {};
  const col = (g, c) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const k = c.isColor ? c : new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const box = (w, h, d, x, y, z, c, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return col(g, c); };
  const cyl = (r0, r1, h, x, y, z, c, n = 6) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return col(g, c); };
  const tris = (P, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.computeVertexNormals(); return col(g, c); };
  const hip = (w, d, y, rise, c) => { const X = w / 2, Z = d / 2, r = Math.max(0, X - Z), q = Math.max(0, Z - X), a = [-X, y, -Z], b = [X, y, -Z], e = [X, y, Z], f = [-X, y, Z], s = [-r, y + rise, -q], t = [r, y + rise, q]; return tris(r >= q ? [a, t, b, a, s, t, e, s, f, e, t, s, b, t, e, f, s, a] : [a, f, t, a, t, s, b, t, e, b, s, t, a, s, b, e, t, f], c); };
  const place = (g, x, y, a, h = 0) => { g.rotateY(a); g.translate(x, h, -y); return g; };
  const paint = new Lit({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  const sink = (g, lv) => { const p = g.attributes.position; if (lv === undefined) { g.computeBoundingBox(); const B = g.boundingBox; if (B.min.x > 700) return g; const far = Math.max(B.max.x - B.min.x, B.max.z - B.min.z) > 16; if (far) { for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + level(p.getX(i), -p.getZ(i))); return g; } lv = level((B.min.x + B.max.x) / 2, -(B.min.z + B.max.z) / 2); } if (lv) for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lv); return g; };
  const solid = (list, name, shadow = true, lv) => { if (!list.length) return null; for (const g of list) sink(g, g.userData.lv === undefined ? lv : g.userData.lv);
    for (const geo of fixtureTiles(list, lowq)) {
      const m = new THREE.Mesh(geo, paint);
      m.castShadow = shadow; m.receiveShadow = true; m.userData.coast = name;
      world.add(m);
    }
  };
  // many copies, split into 160 m squares; only the squares within reach are drawn
  const many = (geo, mat, list, reach, colours, shadow = true, cell = 160, min = 0, max = 0, phonePair = false) => { const by = new Map(); list.forEach((q, i) => { const k = Math.floor(q[0] / cell) + '_' + Math.floor(q[1] / cell); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(i); });
    for (const a of by.values()) { const m = new THREE.InstancedMesh(geo, mat, a.length); let sx = 0, sy = 0; a.forEach((i, k) => { const [x, y, h, yaw, s, sy2] = list[i]; o3.position.set(x, h, -y); o3.rotation.set(list[i][6] || 0, yaw, list[i][7] || 0); if (Array.isArray(s)) o3.scale.set(...s); else o3.scale.set(s, sy2 || s, s); o3.updateMatrix(); m.setMatrixAt(k, o3.matrix); if (colours) m.setColorAt(k, colours[i]); sx += x; sy += y; });
      m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.raycast = () => {}; m.visible = false; m.userData.noPhoto = true; chunks.push({ m, x: sx / a.length, y: sy / a.length, reach, min: lowq && !phonePair ? 0 : min, max }); } counts[geo.name || 'x'] = list.length; };
  const flat = (ps, y, mat, high) => { const gs = []; for (const p of ps) { let g; try { g = new THREE.ShapeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1])))); } catch { continue; } g.deleteAttribute('uv'); g.rotateX(-Math.PI / 2); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 1; i < a.length; i += 3) a[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); gs.push(g); }
    if (!gs.length) return null; const m = new THREE.Mesh(mergeGeometries(gs), mat); m.receiveShadow = true; m.userData.kind = 'area'; m.userData.noPhoto = true; if (high) m.userData.high = true; flatLayer(m, y); world.add(m); return m; };

  // ---- wet sand and the film of water that runs up it, drawn on the land side of the edge
  { const S = C.strip, pos = [], idx = []; for (let k = 0; k < S.xc.length - 1; k++) { const y0 = S.Y0 + k * 50, y1 = y0 + 50, a = Math.min(S.xc[k], S.xc[k + 1]) - 300, b = Math.max(S.xc[k], S.xc[k + 1]) + 58, o = pos.length / 3; pos.push(a, 0, -y0, b, 0, -y0, b, 0, -y1, a, 0, -y1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const mat = new Lit({ color: 0xffffff, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...(lowq ? {} : { roughness: 0.42, envMapIntensity: 0.25 }) }); mat.userData.mirror = false;
    mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, SH.U, { uT: ctx.seaU.uT, wetSky: ctx.skyU.uHor, wetTop: ctx.skyU.uTop, wetNight: ctx.skyU.uNight, uWaves: { value: waveTexture() } }); sh.vertexShader = 'varying vec2 vCP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCP = vec2(transformed.x, -transformed.z);');
      sh.fragmentShader = `varying vec2 vCP; uniform float uT, wetNight; uniform vec3 wetSky, wetTop; float sheenWet = 0.; vec2 wetSl = vec2(0.); ${SH.GLSL} ${waterGLSL(lowq)}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 S = shoreAt(vCP); float d = -S.x; if (S.x < -90.0 || d < -5.6 || d > 9.0) discard; { vec2 q = vCP - vec2(-1651.0, 1888.0), g = vec2(-17.0, -231.0); if (length(q - g * clamp(dot(q, g) / dot(g, g), 0.0, 1.0)) < 14.0) discard; } /* no beach where the river meets the sea */ float over = smoothstep(-5.6, -3.4, d); d = max(d, 0.0); float px = length(fwidth(vCP));
          float sand = smoothstep(.38,.72,S.y)*smoothstep(32.,50.,shelterDistance(vCP));
          if(sand<.006)discard;
          vec2 reach = swash(vCP,S.z);
          float w = clamp(.07+px*.45,.07,.46);
          float run = reach.x;
          float film = (1.-smoothstep(run-w,run+w,d))*sand;
          float wet = (1.-smoothstep(reach.y-.12,reach.y+1.45,d))*sand;
          // the edge of the sheet is a rim of foam; what it leaves behind on its way back is a thin net
          float lip = film*(1.-smoothstep(w,.30+2.*w,abs(d-run)))*S.z, left = film*(1.-smoothstep(.3,2.6,run-d))*.52*S.z;
          lip = foamOf(clamp(max(lip*.92,left),0.,1.),vCP,px);
          float hw, rw; wetSl = seaSlope(vCP*1.7,px,hw,rw)*(.10+.42*film); sheenWet = (.62*wet+.38*film)*(1.-lip);
          vec3 c = mix(vec3(.215,.158,.093),vec3(.262,.206,.132)*(1.+.9*(gathered(vCP)-.16)*(1.-smoothstep(.05,.3,px))),film);
          float alpha = max(max(.88*wet,.97*film),lip);
          diffuseColor = vec4(mix(c,vec3(.78,.81,.79),lip),alpha*over);
          if (diffuseColor.a<.01) discard;
        }`).replace('#include <opaque_fragment>',`
          { vec3 v = normalize(cameraPosition - vec3(vCP.x, -2.4, -vCP.y)), n = normalize(vec3(-wetSl.x, 1., wetSl.y)), r = reflect(-v, n); r.y = abs(r.y); float f = schlick(n, v, .0012) * sheenWet; vec3 reflection=mirroredSky(r,wetSky,wetTop);
            #ifdef GF_SHORE
              if(f>.02 && mrS.w>.5){
                vec4 shore=gfMirror(vec3(vCP.x,-2.32,-vCP.y),r,.16);
                reflection=mix(reflection,shore.rgb,shore.a*.7);
              }
            #endif
            outgoingLight=mix(outgoingLight,reflection,f); }
          #include <opaque_fragment>`); if(!lowq) reflectedShore(sh); };
    mat.customProgramCacheKey = () => 'coastwet'; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.kind = 'area'; m.userData.noPhoto = true; flatLayer(m, 0.031); world.add(m); }

  const line = (p, step) => { const o = []; let c = 0; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = p[i], [d, e] = p[i + 1], L = Math.hypot(d - a, e - b); while (c < L) { o.push([a + (d - a) * c / L, b + (e - b) * c / L]); c += step; } c -= L; } o.push(p[p.length - 1]); return o; };
  await ctx.yieldBatch();
  // ---- breakwaters: a rough body from the measured outline, and single stones over it near the viewer
  const V = new DataView(ctx.D.coastb), nR = V.getUint32(0, true), nC = V.getUint32(4, true), nP = V.getUint32(8, true); let off = 12;
  const stones = [], sc = []; for (let i = 0; i < nR; i++, off += 7) {
    if (i % 4000 === 0) await ctx.yieldBatch();
    const x = V.getUint16(off, true) / 10 - 5800, y = V.getUint16(off + 2, true) / 4 - 7700, s = V.getUint8(off + 4) / 100, l = V.getUint8(off + 5), h = V.getUint8(off + 6) / 80; if (ctx.inside(x, y)) continue;
    // The walkways on the Namal breakwater are concrete. Only the
    // seaward armour belongs on the surveyed walking level.
    if(y>1020&&y<1188&&x>-1993&&x< -1937&&level(x,y)>-1.4)continue;
    stones.push([x, y, readingRockHeight(x, y, s, h - s * 0.12, level), rnd(i) * 6.28, [s * (0.75 + rnd(i + .3) * 0.5), s * (0.5 + rnd(i + .6) * 0.35), s * (0.7 + rnd(i + .9) * 0.45)], 0, (rnd(i + .2) - .5) * 0.7, (rnd(i + .4) - .5) * 0.7]);
    const low = Math.min(1, Math.max(0, (h - 0.35) / 0.7)), k = (0.62 + 0.38 * Math.min(1, l / 150)) * (0.55 + 0.45 * low) * (0.85 + rnd(i + .7) * 0.3); sc.push(lin(0.46 * k, 0.40 * k, 0.29 * k)); }
  if (ctx.levels) { const { P, T } = ctx.levels, n = P.length; for (let i = 0; i < n; i++) { if (T[i] !== 4 || P[i][1] > 7000 || P[i][1] < -7000) continue; const [a, b] = P[i], [c, d] = P[(i + 1) % n], L = Math.hypot(c - a, d - b); if (L < 0.3 || L > 9) continue; for (let k = 0; k < L * (lowq ? 0.7 : 2.6); k++) { const r = (q) => rnd(i * 7.13 + k * 3.31 + q), t = r(.1), u = 0.5 + r(.2) * 4.6, x = a + (c - a) * t - (d - b) / L * u, y = b + (d - b) * t + (c - a) / L * u, s = 0.36 + r(.3) ** 2 * 0.62, m = 0.75 + r(.7) * 0.4; if (ctx.inside(x, y)) continue; stones.push([x, y, readingRockHeight(x, y, s, s * 0.12, level), r(.4) * 6.28, [s * (0.8 + r(.5) * .5), s * (0.55 + r(.6) * .3), s * (0.75 + r(.8) * .4)], 0, (r(.9) - .5) * .7, (r(.95) - .5) * .7]); sc.push(lin(0.46 * m, 0.40 * m, 0.29 * m)); } } }
  { const B = [], bc = [], add = (x, y, s, h, i) => { if (ctx.inside(x, y) || ctx.pathGap(x, y) < 0.8 || ctx.roadGap(x, y) < 0.6) return; const r = (q) => rnd(i * 5.13 + q), k = 0.78 + r(.7) * 0.42; B.push([x, y, h, r(.1) * 6.28, [s * (0.9 + r(.2) * .6), s * (0.55 + r(.3) * .35), s * (0.75 + r(.4) * .5)], 0, (r(.5) - .5) * .8, (r(.6) - .5) * .8]); bc.push(r(.8) > 0.72 ? lin(0.36 * k, 0.31 * k, 0.24 * k) : lin(0.54 * k, 0.39 * k, 0.285 * k)); };
    if (ctx.levels) { const { P, T } = ctx.levels, n = P.length; let q = 0; for (let i = 0; i < n; i++) { if (T[i] !== 4 || P[i][1] > -4150 || P[i][1] < -5150) continue; const [a, b] = P[i], [c, d] = P[(i + 1) % n], L = Math.hypot(c - a, d - b); if (L < 0.3 || L > 9) continue; for (let u = 0.7; u < 16; u += 1.35) for (let t = 0; t < L; t += 1.5) { const k = ++q, x = a + (c - a) * (t + rnd(k)) / L - (d - b) / L * (u + rnd(k + .3) * .7), y = b + (d - b) * (t + rnd(k)) / L + (c - a) / L * (u + rnd(k + .3) * .7); if (ctx.groundKind(x, y) === 'water' && ctx.groundKind(x + (d - b) / L * 3, y - (c - a) / L * 3) === 'water') continue; add(x, y, 0.62 + rnd(k + .6) ** 2 * 0.62, 0.15, k); } } }
    const A = [[-2721, -1105], [-2700, -1110], [-2676, -1118]], Z = [[-2721, -1111.5], [-2708, -1118.5], [-2690, -1125]]; let q = 9000; for (const l of [A, Z, [[-2721, -1105], [-2724, -1108], [-2721, -1111.5]]]) for (const [x, y] of line(l, 0.8)) for (let k = 0; k < 3; k++) { q++; add(x + (rnd(q) - .5) * 2.6, y + (rnd(q + .5) - .5) * 2.6, 0.45 + rnd(q + .2) * 0.55, 0.2 + rnd(q + .9) * 0.35, q); }
    layStones({ list: B, colours: bc, chunks, mat: rockMaterial(grain(new Lit({ color: 0xffffff }), LAYER.concrete, 1.9, 0.8)), lowq, reach: lowq ? 140 : 420, seed: 9 }); counts.blocks = B.length; }
  await ctx.yieldBatch();
  const stoneFinish = rockMaterial(grain(new Lit({ color: 0xffffff }), LAYER.concrete, 1.9, 0.9));
  counts.stones = stones.length;
  await ctx.yieldBatch();
  { const H = new Map(), key = (i, j) => i * 10007 + j; for (let i = 0; i < nC; i++, off += 6) H.set(key(V.getUint16(off, true), V.getUint16(off + 2, true)), [V.getUint8(off + 4) / 80, V.getUint8(off + 5), V.getUint16(off, true), V.getUint16(off + 2, true)]);
    const ring=ctx.D.areas[2455]?.r?.[0], spur=ctx.D.areas[1021]?.r?.[0];
    closeJaffaCells(H,key,ring,spur);
    const pos = [], cl = [], idx = [], id = new Map(), rock = lin(0.27, 0.235, 0.17), wet = lin(0.075, 0.075, 0.055), road = lin(0.40, 0.37, 0.31), c = new THREE.Color();
    const vert = (i, j) => { const k = key(i, j); if (id.has(k)) return id.get(k); let s = 0, n = 0, full = true, rd = 0; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const q = H.get(key(i + a, j + b)); if (q) { s += q[0]; n++; rd += q[1]; } else full = false; } const r = rnd(i * 3.7 + j * 1.3), isR = rd > 0, h = isR ? (full ? s / n : s / n - 0.12) : full ? s / n + (r - 0.62) * 0.75 : -0.24, v = pos.length / 3; pos.push(i * 2 - 5800 + (full && !isR ? (rnd(i + j * 7.1) - .5) * 1.1 : 0), h, -(j * 2 - 7700 + (full && !isR ? (rnd(i * 5.3 + j) - .5) * 1.1 : 0))); c.copy(isR ? road : rock).multiplyScalar(isR ? 1 : 0.75 + r * 0.5); if (h < 0.55) c.lerp(wet, isR ? 0.2 : 0.8 * (1 - Math.max(0, h) / 0.55)); cl.push(c.r, c.g, c.b); id.set(k, v); return v; };
    for (const [, , i, j] of H.values()) { const a = vert(i, j), b = vert(i + 1, j), d = vert(i + 1, j + 1), e = vert(i, j + 1); if (rnd(i * 1.9 + j) > .5) idx.push(a, b, d, a, d, e); else idx.push(a, b, e, b, d, e); }
    await ctx.yieldBatch();
    const fill = jaffaBerm({cells:H,ring,spur,position:pos,colour:cl,indices:idx,stones,random:rnd});
    await ctx.yieldBatch();
    layStones({ list: stones, colours: sc, chunks, mat: stoneFinish, lowq, reach: lowq ? 140 : 340 });
    const armour = [], mineral = [];
    for (const [x,y,h,s] of fill) {
      const a = rnd(x+3.6*y), b = rnd(1.7*x+y), k = (.71+.48*b)*(.65+.35*Math.min(1,h/.73));
      armour.push([x,y,h,a*6.28,[s*(.85+.37*b),s*(.53+.28*a),s*(1.14-.42*b)],0,(a-.5)*.77,(b-.5)*.65]);
      mineral.push(lin(.37*k,.34*k,.28*k));
    }
    if (armour.length) layStones({list:armour,colours:mineral,chunks,mat:stoneFinish,lowq,reach:lowq?120:265,
      coarseOnly:true,cell:105,seed:23});
    counts.stones += armour.length;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); sink(g, undefined); g.computeVertexNormals();
    const m = new THREE.Mesh(g, grain(new Lit({ vertexColors: true, side: THREE.DoubleSide }), LAYER.concrete, 2.4, 0.9)); m.castShadow = m.receiveShadow = true; m.userData.noPhoto = true; world.add(m); }

  await ctx.yieldBatch();
  // ---- lifeguard stations: a boarded two-storey hut under a hipped roof, a glazed look-out to the sea, an outside stair, flag and floodlights, a white rail round the yard, rescue boards on the sand
  { const L = [], cream = 0xe9ddb9, trim = 0xcdbf97, dark = 0x26343c, white = 0xf0f0ec;
    C.guard.forEach(([x, y, a, w, d, south], n) => { w = Math.min(8, Math.max(5, w * 0.82)); d = Math.min(7.5, Math.max(4.6, d * 0.82)); const g = [], X = d / 2, Z = w / 2, roof = south ? 0x2f9c92 : n % 3 === 1 ? 0x6b6a5d : 0x4c3d33;
      g.push(box(d - 0.7, 2.5, w - 0.7, -0.1, 1.25, 0, cream), box(d, 0.22, w, 0, 2.6, 0, trim), box(d - 0.1, 2.3, w - 0.1, 0, 3.85, 0, cream), hip(d + 1.7, w + 1.7, 5.0, 1.35, roof), box(d + 1.7, 0.16, w + 1.7, 0, 4.98, 0, 0xd8cfb4));
      for (let k = 0; k < 7; k++) g.push(box(d - 0.05, 0.03, w - 0.05, 0, 2.95 + k * 0.29, 0, trim)); for (let k = 0; k < 8; k++) g.push(box(d - 0.65, 0.03, w - 0.65, -0.1, 0.3 + k * 0.29, 0, trim));
      g.push(box(0.1, 1.15, w - 1.1, X, 4.15, 0, dark)); for (let k = 0; k <= 4; k++) g.push(box(0.14, 1.2, 0.09, X + 0.02, 4.15, -Z + 0.55 + k * (w - 1.1) / 4, white)); g.push(box(0.35, 0.08, w - 0.9, X + 0.12, 3.52, 0, white));
      for (const s of [-1, 1]) g.push(box(d * 0.42, 1.0, 0.1, d * 0.12, 4.15, s * Z, dark), box(d * 0.45, 0.07, 0.16, d * 0.12, 3.62, s * Z, white));
      g.push(box(0.08, 2.0, 0.95, -X + 0.22, 1.05, Z * 0.3, 0x3b4a52), box(0.08, 0.9, 1.3, X - 0.4, 1.5, -Z * 0.3, 0x3b4a52)); // door and a shuttered hatch
      const zS = Z + 0.65; for (let k = 0; k < 11; k++) g.push(box(0.36, 0.07, 1.0, -X - 1.2 + k * 0.33, 0.24 + k * 0.235, zS, 0xcab98c)); g.push(box(1.5, 0.1, 1.05, X - 0.75, 2.78, zS, 0xcab98c)); // stair up the side to a landing
      for (const s of [-0.5, 0.5]) { g.push(box(4.3, 0.06, 0.06, -X + 0.45, 2.45, zS + s, white, 0, 0.615), box(1.5, 0.06, 0.06, X - 0.75, 3.75, zS + 0.5, white)); for (let k = 0; k < 4; k++) g.push(box(0.05, 1.0, 0.05, -X - 1.1 + k * 1.1, 0.85 + k * 0.78, zS + s, white)); }
      g.push(cyl(0.035, 0.045, 4.2, -X + 0.3, 7.4, -Z + 0.3, 0xd6d8d8), box(0.03, 0.62, 0.95, -X + 0.3, 9.1, -Z + 0.82, rnd(n) < 0.5 ? 0xf4f4f0 : 0xc4202a)); // the bathing flag
      for (const s of [-1, 1]) { g.push(cyl(0.05, 0.06, 2.0, X * 0.2, 6.7, s * (Z - 0.2), 0xb9bcbc), box(0.08, 0.08, 1.5, X * 0.2, 7.6, s * (Z - 0.2), 0xb9bcbc)); for (let k = 0; k < 4; k++) g.push(box(0.22, 0.28, 0.28, X * 0.2 + 0.12, 7.75, s * (Z - 0.2) - 0.57 + k * 0.38, 0x6d7376)); }
      const ca = Math.cos(a * Math.PI / 180), sa = Math.sin(a * Math.PI / 180), dry = (u, v) => ctx.groundKind(x + ca * u + sa * v, y + sa * u - ca * v) !== 'water', fx = X + 2.2, bx = -X - 2.4, fz = Z + 2.6; for (const [x0, z0, x1, z1] of [[bx, -fz, fx, -fz], [bx, fz, fx, fz], [bx, -fz, bx, -1.2], [bx, 1.2, bx, fz]]) { if (!dry(x0, z0) || !dry(x1, z1) || !dry((x0 + x1) / 2, (z0 + z1) / 2)) continue; const l = Math.hypot(x1 - x0, z1 - z0), r = Math.atan2(-(z1 - z0), x1 - x0), m = Math.ceil(l / 1.8); for (const h of [0.55, 1.05]) g.push(box(l, 0.05, 0.05, (x0 + x1) / 2, h, (z0 + z1) / 2, white, r)); for (let k = 0; k <= m; k++) g.push(box(0.06, 1.1, 0.06, x0 + (x1 - x0) * k / m, 0.55, z0 + (z1 - z0) * k / m, white)); }
      for (let k = 0; k < 2; k++) { const side = dry(fx + 4.5, 0) ? 0 : 1; if (side && !dry(-X, Z + 4)) continue; const b = new THREE.SphereGeometry(1, 8, 5); b.scale(2.1, 0.17, 0.42); b.rotateY(0.12 * (k ? 1 : -1)); b.translate(side ? -X : fx + 2.0, 0.24, side ? Z + 3.6 + k * 1.3 : (k ? 1.4 : -0.6)); g.push(col(b, k ? 0xf2f2ee : 0x2f7fc0)); }
      L.push(place(mergeGeometries(g), x, y, a * Math.PI / 180)); });
    solid(L, 'guards'); counts.guards = C.guard.length; }

  await ctx.yieldBatch();
  // ---- fixed shades: six dark sides on posts, in rows behind the parasols; and the coloured canopies at Hilton beach
  { const six = (r, y0, rise, cs) => { const P = []; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, b = a + Math.PI / 3; P.push(tris([[Math.cos(a) * r, y0, Math.sin(a) * r], [0, y0 + rise, 0], [Math.cos(b) * r, y0, Math.sin(b) * r]], cs[k % cs.length])); } return P; };
    const g = mergeGeometries([...six(2.95, 2.45, 0.95, [0x4d5552]), ...[0, 1, 2, 3, 4, 5].map((k) => box(0.13, 2.45, 0.13, Math.cos(k * 1.0472) * 2.5, 1.22, Math.sin(k * 1.0472) * 2.5, 0x6d5a45)), ...[0, 1, 2, 3, 4, 5].map((k) => { const a = (k + .5) * 1.0472; return box(0.09, 0.16, 2.95, Math.cos(a) * 2.52, 2.42, Math.sin(a) * 2.52, 0x5d4c3b, -a); }), box(1.7, 0.08, 0.7, 0, 0.72, 0, 0x7d6a52), box(1.7, 0.06, 0.3, 0, 0.44, 0.7, 0x7d6a52), box(1.7, 0.06, 0.3, 0, 0.44, -0.7, 0x7d6a52), box(0.1, 0.72, 0.5, 0.6, 0.36, 0, 0x6d5a45), box(0.1, 0.72, 0.5, -0.6, 0.36, 0, 0x6d5a45)]); g.name = 'shades';
    many(g, paint, C.shade.filter((q) => !q[2]).map(([x, y], i) => [x, y, 0, 0.3, 1]), 1400);
    const h = mergeGeometries([...six(4.4, 2.6, 1.6, [0xd9b53a, 0x3f73ad, 0xc4473c]), cyl(0.08, 0.1, 4.2, 0, 2.1, 0, 0xc9cccc), ...[0, 1, 2, 3, 4, 5].map((k) => cyl(0.05, 0.05, 2.6, Math.cos(k * 1.0472) * 4.2, 1.3, Math.sin(k * 1.0472) * 4.2, 0xc9cccc))]); h.name = 'canopies'; many(h, paint, C.shade.filter((q) => q[2]).map(([x, y], i) => [x, y, 0, i, 1]), 1400); }

  await ctx.yieldBatch();
  // ---- parasols: each one is a white disc in the aerial of August 2022; close by, two loungers under each
  const para = []; for (let i = 0; i < nP; i++, off += 4) { const x = V.getUint16(off, true) / 10 - 5800, y = V.getUint16(off + 2, true) / 4 - 7700; if (ctx.inside(x, y) || ctx.roadGap(x, y) < 1.2 || ctx.groundKind(x, y) || (ctx.levels && level(x, y) > 0.1 - DROP)) continue; para.push([x, y, 0, rnd(i) * 6.28, 0.95 + rnd(i + .5) * 0.2]); }
  const soft = new Lit({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }); // cloth and wicker: soft shading, unlike paint
  const hired = hireParasols(para, C.mat, lowq);
  many(KIT.parasolFar(), soft, hired, lowq ? 500 : 1300, null, !lowq, 70, 80);
  if (!lowq) many(KIT.parasol(), soft, hired, 1300, null, true, 70, 0, 80);
  const pgrid = new Map(); hired.forEach(q => { const k = Math.floor(q[0] / 20) * 100003 + Math.floor(q[1] / 20); let a = pgrid.get(k); if (!a) pgrid.set(k, (a = [])); a.push(q); });
  const bed = lowq ? KIT.loungerFar() : KIT.lounger(), LN = lowq ? 60 : 700;
  const beds = new THREE.InstancedMesh(bed, paint, LN), bedRows = []; beds.count = 0; beds.frustumCulled = false; beds.receiveShadow = true; beds.castShadow = true; beds.raycast = () => {}; world.add(beds); const cA = lin(0.62, 0.13, 0.05), cB = lin(0.10, 0.28, 0.50), cW = lin(0.72, 0.72, 0.69); beds.setColorAt(0, cW);
  const bedsFar = lowq ? null : new THREE.InstancedMesh(KIT.loungerFar(), paint, LN); if (bedsFar) { bedsFar.count = 0; bedsFar.frustumCulled = false; bedsFar.receiveShadow = bedsFar.castShadow = true; bedsFar.raycast = () => {}; world.add(bedsFar); bedsFar.setColorAt(0, cW); }
  let bx = 1e9, by = 1e9;
  const layBeds = (x, y) => {
    let n = 0, nf = 0;
    bedRows.length = 0;
    for (const {seat: {px, py, a, u}, far, y: anchorY} of seatsNear(x, y, lowq ? 40 : 110)) {
      const B = bedsFar && far > 26 ? bedsFar : beds;
      if ((B === beds ? n : nf) >= LN) continue;
      const at = B === beds ? n++ : nf++;
      o3.position.set(px, 0, -py); o3.rotation.set(0, a, 0); o3.scale.setScalar(1); o3.updateMatrix();
      B.setMatrixAt(at, o3.matrix);
      B.setColorAt(at, u > .82 ? cW : Math.floor((anchorY + 9000) / 260) % 2 ? cA : cB);
      bedRows.push([px, py, a]);
    }
    beds.count = n; uploadInstances(beds);
    if (bedsFar) { bedsFar.count = nf; uploadInstances(bedsFar); }
    beach.beds(bedRows);
  };

  await ctx.yieldBatch();
  // ---- the central promenade: grey paving with rings set in it, terraces of concrete and timber down to the sand, timber look-outs, square sun roofs
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const planks = canvas(256, 256, (x) => { for (let i = 0; i < 16; i++) { const v = 0.78 + 0.3 * rnd(i * 3.1); x.fillStyle = `rgb(${128 * v | 0},${102 * v | 0},${80 * v | 0})`; x.fillRect(0, i * 16, 256, 16); for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(40,28,20,${0.05 + rnd(i * 17 + k) * 0.09})`; x.fillRect(rnd(i + k * 7) * 256, i * 16 + rnd(k * 3 + i) * 15, 30 + rnd(k) * 80, 1); } x.fillStyle = 'rgba(25,18,14,.75)'; x.fillRect(0, i * 16, 256, 1.6); x.fillRect((i * 97) % 256, i * 16, 1.5, 16); } });
  const plankMat = (dir, tint = 0xffffff) => { const m = new Lit({ map: planks, color: tint, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n { vec4 wq = modelMatrix * vec4(position, 1.0); vMapUv = vec2(wq.x * ${Math.cos(dir).toFixed(4)} - wq.z * ${Math.sin(dir).toFixed(4)}, -wq.x * ${Math.sin(dir).toFixed(4)} - wq.z * ${Math.cos(dir).toFixed(4)}) / 2.2; }`); }; m.customProgramCacheKey = () => 'plank' + dir; return m; };
  const dedupe = (p) => p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 0.5);
  const smooth = (p) => { for (let n = 0; n < 2; n++) { const o = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = p[i], [c, d] = p[i + 1]; o.push([a * .75 + c * .25, b * .75 + d * .25], [a * .25 + c * .75, b * .25 + d * .75]); } o.push(p[p.length - 1]); p = o; } return p; };
  const normals = (p) => p.map((q, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }); // the lines run south, so the land is on the left
  const edges = C.edge.map((e) => line(smooth(dedupe(e)), 2)), stepped = (y) => (y > -742 && y < -604) || (y > -1058 && y < -826) || (y > -1292 && y < -1136), pav = [], curb = [];
  const strip = (list, p, N, a, b, ha, hb, i0, i1) => { for (let i = i0; i < i1; i++) { const q = (k, d, h) => [p[k][0] + N[k][0] * d, h, -(p[k][1] + N[k][1] * d)]; const A = q(i, a, ha), B = q(i, b, hb), D2 = q(i + 1, b, hb), E = q(i + 1, a, ha); list.push(A, D2, B, A, E, D2); } };
  for (const p of edges) {
    await ctx.yieldBatch();
    const N = normals(p), n = p.length - 1; const W = p.map((q, i) => { let w = 4; while (w < 24 && ctx.roadGap(q[0] + N[i][0] * w, q[1] + N[i][1] * w) > 0.2 && !ctx.inside(q[0] + N[i][0] * (w + 1), q[1] + N[i][1] * (w + 1))) w += 1; return w + 1.2; });
    for (let i = 0; i < n; i++) { const q = (k, d) => [p[k][0] + N[k][0] * d, p[k][1] + N[k][1] * d]; pav.push([q(i, 0), q(i + 1, 0), q(i + 1, W[i + 1]), q(i, W[i])]); }
    for (let i = 0; i < n; i++) { const y = p[i][1], q = (k, d) => [p[k][0] + N[k][0] * d, p[k][1] + N[k][1] * d], st = stepped(y), w = st ? 5.0 : 0; curb.push([q(i, w), q(i + 1, w), q(i + 1, w + 1.6), q(i, w + 1.6)]);
    } }
  flat(pav, 0.1015, surface(new Lit({ color: 0x7f8587, side: THREE.DoubleSide }), 2), true); flat(curb, 0.103, surface(new Lit({ color: 0xcfcbc0, side: THREE.DoubleSide }), 9), true);
  { const ring = (cx, cy, r, w) => { const P = []; for (let k = 0; k < 40; k++) { const a = k / 40 * 6.2832, b = (k + 1) / 40 * 6.2832; P.push([[cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(b) * r, cy + Math.sin(b) * r], [cx + Math.cos(b) * (r - w), cy + Math.sin(b) * (r - w)], [cx + Math.cos(a) * (r - w), cy + Math.sin(a) * (r - w)]]); } return P; };
    flat(C.circle.flatMap(([x, y, r]) => ring(x, y, r, Math.min(1.3, r * 0.42))), 0.102, surface(new Lit({ color: 0x62676a, side: THREE.DoubleSide }), 2), true); }
  await ctx.yieldBatch();
  const E2 = ctx.levels ? buildEdges({ E: ctx.levels, world, Lit, grain, LAYER, lowq, gate: (x, y) => ctx.pathGap(x, y, true) < 1.2 }) : null; counts.edge = E2 && E2.metres; for (const m of world.children) if (m.userData.coast === 'edge stones') m.material.color.setRGB(.42, .40, .37, THREE.LinearSRGBColorSpace); // the hollows under the heaped stones
  await ctx.yieldBatch();
  const nightly = [];
  // square sun roofs: a flat grid of slats held by four steel posts that stand towards the street
  const tangentAt = (x, y) => { let bd = 1e9, a = 1.3; for (const p of edges) for (let i = 0; i + 1 < p.length; i++) { const d = Math.hypot(p[i][0] - x, p[i][1] - y); if (d < bd) { bd = d; a = Math.atan2(p[i][1] - p[i + 1][1], p[i][0] - p[i + 1][0]); } } return a; };
  { const slat = canvas(256, 256, (x) => { x.clearRect(0, 0, 256, 256); for (let i = 0; i < 32; i++) { const v = 0.8 + 0.3 * rnd(i); x.fillStyle = `rgb(${166 * v | 0},${122 * v | 0},${84 * v | 0})`; x.fillRect(0, i * 8, 256, 6); } for (let i = 0; i < 8; i++) { x.fillStyle = 'rgb(104,78,56)'; x.fillRect(i * 32, 0, 5, 256); } }), G = [], T = [];
    const sunLight = canopyLights({ world, lowq, canvas }); nightly.push((k) => sunLight.night(k)); // the big ones on the central promenade are lit from their posts (photograph of April 2019)
    for (const [x, y, w, d] of C.pav) { const a = tangentAt(x, y), big = w > 8, H = big ? 4.5 : 3.4, g = []; g.push(box(d, 0.2, 0.14, 0, H, -w / 2, 0x7d6247), box(d, 0.2, 0.14, 0, H, w / 2, 0x7d6247), box(0.14, 0.2, w, -d / 2, H, 0, 0x7d6247), box(0.14, 0.2, w, d / 2, H, 0, 0x7d6247));
      for (let k = 1; k < 4; k++) g.push(box(d, 0.24, 0.1, 0, H - 0.12, -w / 2 + w * k / 4, 0x7d6247)); for (const [px, pz] of big ? [[-2.6, 2.3], [2.6, 2.3], [-2.6, -2.2], [2.6, -2.2]] : [[-2, -1.8], [2, -1.8], [-2, 1.8], [2, 1.8]]) { const X = px + (big ? 1.6 : 0); { const u = X * Math.cos(a) + pz * Math.sin(a), v = X * Math.sin(a) - pz * Math.cos(a); if (ctx.roadGap(x + u, y + v) < 0.4) continue; } const f = level(x + X * Math.cos(a) + pz * Math.sin(a), y + X * Math.sin(a) - pz * Math.cos(a)); g.push(box(0.24, H - f, 0.62, X, (H + f) / 2, pz, 0x7a5f47)); if (big) sunLight.post(x, y, a, X, pz, H); }
      if (big) for (const z of [-3.4, 3.4]) g.push(box(2.6, 0.09, 0.5, 3.6, 0.45, z, 0x8a6f56), box(0.1, 0.45, 0.45, 2.7, 0.22, z, 0x44484a), box(0.1, 0.45, 0.45, 4.5, 0.22, z, 0x44484a)); if (big) sunLight.roof(x, y, a, w, d, H); G.push(place(mergeGeometries(g), x, y, a - Math.PI / 2)); const t = new THREE.PlaneGeometry(d, w); t.rotateX(-Math.PI / 2); const uv = t.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * d / 3, uv.getY(i) * w / 3); T.push(place(t, x, y, a - Math.PI / 2, H + 0.06)); }
    solid(G, 'sunroofs', true, 0); const m = new THREE.Mesh(mergeGeometries(T), sunLight.ceiling = new Lit({ map: slat, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0xffa860, emissiveMap: slat, emissiveIntensity: 0 })); sunLight.done(); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: slat, alphaTest: 0.4, side: THREE.DoubleSide }); world.add(m); counts.sunroofs = C.pav.length; }
  await ctx.yieldBatch();
  // timber look-outs with a rail to the sea, white disc umbrellas in groups, grey pebble seats
  { const G = [], tops = [], sides = []; for (const { p } of C.deck) { const q = smooth([...p, p[0]]).slice(0, -1); let A = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; A += a[0] * b[1] - b[0] * a[1]; }); if (A < 0) q.reverse(); tops.push(q);
      const bad = q.some((a) => ctx.roadGap(a[0], a[1]) < 0.2); if (bad) { tops.pop(); continue; }
      for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (L < 0.05) continue; G.push(place(box(L + 0.05, 0.34, 0.16, 0, 0.17, 0, 0x4a3d33), mx, my, r));
        const west = (b[1] - a[1]) / L < -0.35; if (west) { for (const h of [0.55, 0.85, 1.15]) G.push(place(box(L + 0.03, 0.035, 0.035, 0, h + 0.3, 0, 0x9aa0a2), mx, my, r)); G.push(place(box(0.05, 1.15, 0.07, 0, 0.87, 0, 0x7c8385), a[0], a[1], r)); } } }
    const gs = tops.map((q) => { const g = new THREE.ShapeGeometry(new THREE.Shape(q.map((a) => new THREE.Vector2(a[0], a[1])))); g.rotateX(-Math.PI / 2); g.translate(0, 0.33, 0); return g; }); if (gs.length) { const m = new THREE.Mesh(mergeGeometries(gs), plankMat(0.3)); m.receiveShadow = true; m.userData.noPhoto = true; world.add(m); }
    C.disc.forEach(([x, y], i) => { const c = new THREE.ConeGeometry(1.35, 0.28, 20, 1); c.translate(0, 3.05, 0); G.push(place(mergeGeometries([col(c, 0xf2f1ec), cyl(0.045, 0.045, 3.0, 0, 1.5, 0, 0xd9d9d4)]), x, y, i, 0.1)); if (i % 3 === 0) { const s = new THREE.SphereGeometry(1, 10, 6); s.scale(1.0 + rnd(i) * 0.5, 0.42, 0.62); s.translate(0.9, 0.55, 0.7); G.push(place(col(s, 0x9b9d9a), x, y, i)); } });
    solid(G, 'decks', true, 0); counts.decks = tops.length; }
  await ctx.yieldBatch();
  // the beach restaurants below the look-outs: square cloth roofs over tables
  const bars = []; { const pts = []; for (const p of C.sail) { let sxx = 0, sxy = 0, syy = 0, cx = 0, cy = 0; for (const q of p) { cx += q[0] / p.length; cy += q[1] / p.length; } for (const q of p) { sxx += (q[0] - cx) ** 2; sxy += (q[0] - cx) * (q[1] - cy); syy += (q[1] - cy) ** 2; } const a = 0.5 * Math.atan2(2 * sxy, sxx - syy); for (let u = -30; u <= 30; u += 4.1) for (let v = -30; v <= 30; v += 4.1) { const x = cx + u * Math.cos(a) - v * Math.sin(a), y = cy + u * Math.sin(a) + v * Math.cos(a); if (inP(x, y, p) && !ctx.inside(x, y) && ctx.roadGap(x, y) > 2) pts.push([x, y, 0, a, 1]); } }
    many(KIT.barRoof(3.95,2.42,.78,true),soft,pts,1100,null,!lowq,105,160);
    if(!lowq)many(KIT.barRoof(),soft,pts,1100,null,true,105,0,160);
    bars.push(...pts);
    many(KIT.setOfFour(), soft, pts, lowq ? 60 : 200); }
  const furniture = beachFurniture(C, bars);
  // tension roofs: a peaked cloth on masts
  { const G = []; for (const { c, r, h, n, t } of C.tent) { if (ctx.groundKind(c[0], c[1]) === 'water') continue; const big = r > 14, P = []; for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, m = (a + b) / 2, e = [Math.cos(a) * r, big ? 3.6 : 2.8, Math.sin(a) * r], f = [Math.cos(b) * r, big ? 3.6 : 2.8, Math.sin(b) * r], q = [Math.cos(m) * r * (big ? 0.97 : 0.72), big ? 3.8 : 3.3, Math.sin(m) * r * (big ? 0.97 : 0.72)], top = [0, h, 0]; P.push(tris([e, top, q, q, top, f], k % 2 && big ? new THREE.Color(t).multiplyScalar(0.9) : t), cyl(0.09, 0.12, big ? 3.7 : 2.9, e[0], big ? 1.85 : 1.45, e[2], 0xb9bcbc)); } if (!big) P.push(cyl(0.1, 0.14, h, 0, h / 2, 0, 0xb9bcbc)); G.push(place(mergeGeometries(P), c[0], c[1], 0.2)); } solid(G, 'tents'); }
  // hard mats across the sand for wheelchairs
  flat(C.mat.map(([a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L * 0.9, ny = (b[0] - a[0]) / L * 0.9; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; }), 0.032, new Lit({ color: 0x4f86b0, side: THREE.DoubleSide }));
  // ---- the wave mosaic of the Charles Clore promenade: the dark bands exactly as they lie
  flat([pairs(C.wavep)], 0.106, surface(new Lit({ color: 0xa99f8b, side: THREE.DoubleSide }), 9), true); flat(C.wave.map((r) => pairs(r)), 0.1065, surface(new Lit({ color: 0x5c605f, side: THREE.DoubleSide }), 9), true);
  flat(C.paint.map(({ c, r }) => Array.from({ length: 48 }, (_, k) => [c[0] + Math.cos(k / 48 * 6.2832) * r, c[1] + Math.sin(k / 48 * 6.2832) * r])), 0.0565, new Lit({ color: 0x5b9fa8, side: THREE.DoubleSide }));

  // ---- things people use: volleyball, showers, fitness frames, playgrounds, coolers, benches to the sea
  const ok = (x, y, g = 0.6) => !ctx.inside(x, y) && ctx.roadGap(x, y) > g && !ctx.groundKind(x, y);
  { const net = [box(0.12, 2.5, 0.12, 0, 1.25, -4.6, 0x8c7350), box(0.12, 2.5, 0.12, 0, 1.25, 4.6, 0x8c7350), box(0.03, 0.07, 9.1, 0, 2.42, 0, 0xf2e23c), box(0.03, 0.07, 9.1, 0, 1.5, 0, 0xf2e23c)]; for (let k = 0; k <= 22; k++) net.push(box(0.012, 0.9, 0.012, 0, 1.96, -4.5 + k * 0.41, 0xdadada)); for (let k = 1; k < 5; k++) net.push(box(0.012, 0.012, 9, 0, 1.5 + k * 0.18, 0, 0xdadada)); for (const [w, d, x, z] of [[16, 0.06, 0, 4], [16, 0.06, 0, -4], [0.06, 8, 8, 0], [0.06, 8, -8, 0]]) net.push(box(w, 0.015, d, x, 0.012, z, 0x2f63a8));
    const g = mergeGeometries(net); g.name = 'courts'; const L = [...C.court, [-2945, -2132, -27], [-2964, -2142, -27], [-2954, -2151, -27]].filter(([x, y]) => ok(x, y, 5)); many(g, paint, L.map(([x, y, a]) => [x, y, 0, a * Math.PI / 180, 1]), 700);
    for (const [x, y, a] of L) furniture.add(footprint(x, y, a * Math.PI / 180, 8.1, 4.75));
  }
  const item = (name, parts, L, reach) => {
    const g = mergeGeometries(parts); g.name = name;
    const places = L.filter(([x, y]) => ok(x, y)).map(([x, y, a = 0]) => [x, y, 0, a, 1]);
    many(g, paint, places, reach);
    g.computeBoundingBox();
    const {min, max} = g.boundingBox, dx = (max.x + min.x) / 2, dy = -(max.z + min.z) / 2;
    for (const [x, y, , a] of places) furniture.add(footprint(
      x + dx*Math.cos(a) - dy*Math.sin(a), y + dy*Math.cos(a) + dx*Math.sin(a),
      a, (max.x - min.x) / 2 + .1, (max.z - min.z) / 2 + .1));
  };
  item('showers', [box(0.16, 2.3, 0.16, 0, 1.15, 0, 0x9ea5a7), ...[0, 1, 2, 3].map((k) => box(0.45, 0.05, 0.05, Math.cos(k * 1.571) * 0.22, 2.2, Math.sin(k * 1.571) * 0.22, 0x9ea5a7, k * 1.571)), cyl(1.5, 1.5, 0.06, 0, 0.03, 0, 0xc9c5ba, 16)], C.shower, 500);
  item('playgrounds', beachPlay(box,hip), C.play.filter((_, i) => i !== 1), 600);

  await ctx.yieldBatch();
  // ---- boats: a berth is taken where the aerial shows a boat beside the pier
  { const hull = (L, W, H, c, deck) => { const n = 7, P = [], D3 = [], half = (t) => W / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t), 2.4)), 0.8) * (t < -0.7 ? 1 - (-0.7 - t) * 0.5 : 1); const at = (i, s, low) => { const t = -1 + 2 * i / n, w = half(t) * (low ? 0.62 : 1); return [t * L / 2 - (low && i === n ? L * 0.08 : 0), low ? -0.15 : H + Math.max(0, t) ** 2 * 0.28, s * w]; };
      for (let i = 0; i < n; i++) { for (const s of [-1, 1]) P.push(at(i, s, 1), at(i + 1, s, 1), at(i + 1, s, 0), at(i, s, 1), at(i + 1, s, 0), at(i, s, 0)); D3.push(at(i, -1, 0), at(i + 1, 1, 0), at(i + 1, -1, 0), at(i, -1, 0), at(i, 1, 0), at(i + 1, 1, 0)); } P.push(at(0, -1, 1), at(0, 1, 1), at(0, 1, 0), at(0, -1, 1), at(0, 1, 0), at(0, -1, 0)); return [tris(P, c), tris(D3.map((q) => [q[0], q[1] - 0.12, q[2]]), deck)]; };
    const yacht = KIT.yacht, motor = KIT.motorYacht, fish = KIT.fishingBoat;
    const scout = mergeGeometries([...hull(6.4, 2.0, 0.75, 0xd9982a, 0xc8602c), box(0.3, 0.08, 1.8, 0.6, 0.72, 0, 0xc8602c), box(0.3, 0.08, 1.8, -1.2, 0.72, 0, 0xc8602c), cyl(0.05, 0.06, 7, 0.8, 3.9, 0, 0xc6cacc)]); scout.name = 'training boats';
    const Y = [], M = [], F = [], S = []; const jetty = C.pier.flatMap((f) => { const p = pairs(f.slice(0, -1)); return p.slice(1).map((q, i) => [...p[i], ...q, f[f.length - 1] / 20]); }); C.boat.forEach(([x, y, a, L, k, j], i) => { if (ctx.groundKind(x, y) !== 'water') return; const yaw = a * Math.PI / 180; { let nx = 0, ny = 0, most = 0; for (const [a0, b0, a1, b1, w] of jetty) for (const s of [-.46, 0, .46]) { const X = x + Math.cos(yaw) * L * s, Y = y + Math.sin(yaw) * L * s, dx = a1 - a0, dy = b1 - b0, t = Math.max(0, Math.min(1, ((X - a0) * dx + (Y - b0) * dy) / (dx * dx + dy * dy))), qx = a0 + dx * t, qy = b0 + dy * t, need = w + .4 + (s ? 0 : L * .16) - Math.hypot(X - qx, Y - qy); if (need > most) { const l = Math.hypot(x - qx, y - qy) || 1; most = need; nx = (x - qx) / l; ny = (y - qy) / l; } } x += nx * most; y += ny * most; } /* beside the pier, not through it */ const r = rnd(i * 1.7); if (j && y > -3730 && L < 9) S.push([x, y, 0.02, yaw, L / 6.4]); else if (j ? k === 1 || r < 0.45 : false) F.push([x, y, 0.02, yaw, L / 9]); else if (j ? r < 0.7 : r < 0.68) Y.push([x, y, 0.02, yaw, L / 10]); else M.push([x, y, 0.02, yaw, L / 8]); });
    const tint = (l) => l.map((_, i) => lin(...[[1, 1, 1], [1, 1, 1], [0.9, 0.93, 0.95], [0.95, 0.9, 0.8]][Math.floor(rnd(i * 2.3) * 4)])); const hulls = levelMaterial(new Lit({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.42 })); for(const [name,build,boats] of [['sail',yacht,Y],['power',motor,M],['fish',fish,F]]){
      const colors=tint(boats);
      // Both levels use the same boats, groups and centres. Only one
      // silhouette is ever visible, even when following a moving vehicle.
      const close=lowq ? 148 : 233;
      many(KIT.boatFar(name),hulls,boats,1500,colors,!lowq,120,close,0,true);
      many(lowq?KIT.boatFar(name,true):build(),hulls,boats,1500,colors,!lowq,120,0,close);
    } many(scout, hulls, S, 1500);
    const spans=addMoorings({terrain:ctx.terrain,piers:C.pier, boats:{sail:Y,power:M,fish:F}, level, drop:DROP, chunks, lowq, Lit,
      finish: m => grain(m,LAYER.concrete,1.9,.85)});
    ctx.seaU.uBerths ??= { value:null };
    ctx.seaU.uBerths.value=berthTexture({sail:Y,power:M,fish:F,scout:S},spans);
  }

  await ctx.yieldBatch();
  // ---- single things people know
  { const G = [];
    { const g = [], a = 1.95, b0 = 2.55, H = 7.2; // Jaffa lighthouse: a ribbed tower, white, red and white again, two galleries, a green lantern
      for (const [k0, k1, c] of [[0, 0.3, 0xf1efe9], [0.3, 0.72, 0xc93a34], [0.72, 1, 0xf1efe9]]) { const r = (k) => b0 + (a - b0) * k; g.push(cyl(r(k1), r(k0), H * (k1 - k0), 0, H * (k0 + k1) / 2, 0, c, 20)); for (let q = 0; q < 4; q++) g.push(box(0.55, H * (k1 - k0), 0.5, Math.cos(q * 1.571 + .78) * (r((k0 + k1) / 2) + 0.12), H * (k0 + k1) / 2, Math.sin(q * 1.571 + .78) * (r((k0 + k1) / 2) + 0.12), c, -(q * 1.571 + .78))); }
      const rail = (r, y) => { for (let k = 0; k < 20; k++) g.push(box(0.04, 1.0, 0.04, Math.cos(k * .314) * r, y + 0.5, Math.sin(k * .314) * r, 0x23282a)); for (const h of [0.5, 1.0]) { const t = new THREE.TorusGeometry(r, 0.025, 4, 28); t.rotateX(Math.PI / 2); t.translate(0, y + h, 0); g.push(col(t, 0x23282a)); } };
      g.push(cyl(2.9, 2.3, 0.45, 0, H + 0.2, 0, 0xf1efe9, 20), cyl(1.5, 1.6, 2.3, 0, H + 1.5, 0, 0xf1efe9, 20), cyl(1.95, 1.7, 0.25, 0, H + 2.7, 0, 0xe4e2db, 20), cyl(0.55, 0.55, 1.5, 0, H + 3.5, 0, 0x4d6a5e, 10), cyl(0.05, 0.6, 0.7, 0, H + 4.6, 0, 0x4d6a5e, 10)); rail(2.7, H + 0.42); rail(1.8, H + 2.8); g.push(box(7.6, 6.5, 7.6, 0, -3.25, 0, 0xc9b48a), box(8.0, 0.35, 8.0, 0, 0.05, 0, 0xdccba4)); G.push(place(mergeGeometries(g), -4059.8, -3761.4, 0.5, 6.5)); /* the town here stands on a hill the flat ground does not show: a plinth lifts the tower to its place above the houses */ }
    { const g = []; for (let k = 0; k < 6; k++) g.push(cyl(1.0 - (k + 1) * 0.08, 1.0 - k * 0.08, 1.15, 0, 2.2 + 0.57 + k * 1.15, 0, k % 2 ? 0x1f8a55 : 0xf2f2ee, 14)); g.push(cyl(0.9, 0.7, 0.2, 0, 9.2, 0, 0x1f8a55, 14), cyl(0.18, 0.2, 0.8, 0, 9.7, 0, 0x1f8a55, 8), cyl(3.4, 3.8, 2.4, 0, 1.2, 0, 0xb9a47c, 18)); g.push(cyl(0.95, 1.05, 3.0, -4.6, 3.4, 1.2, 0x4a3527, 9), cyl(2.0, 2.2, 2.2, -4.6, 1.1, 1.2, 0xb9a47c, 12)); G.push(place(mergeGeometries(g), -4092.9, -3528.7, 1.2)); } // the green light on the Jaffa breakwater, beside the rusted stump of its predecessor
    G.push(place(mergeGeometries([cyl(0.5, 0.8, 7.2, 0, 5.2, 0, 0x2a8d5c, 12), cyl(0.95, 0.95, 0.2, 0, 8.9, 0, 0xe9e9e5, 12), cyl(0.2, 0.2, 0.7, 0, 9.4, 0, 0x2a8d5c, 8)]), -2528.8, 40.1, 0)); // the light of the marina
    for (const [x, y, c, s] of [[-4082.9, -3521.4, 0x1f8a55, 1], [-4042.4, -3516.8, 0xc42a2a, 0], [-4072.1, -3502.7, 0xc42a2a, 0]]) G.push(place(mergeGeometries([cyl(0.55, 0.7, 0.8, 0, 0.35, 0, c, 10), s ? cyl(0.05, 0.4, 1.5, 0, 1.5, 0, c, 8) : cyl(0.35, 0.35, 1.2, 0, 1.3, 0, c, 8)]), x, y, 0)); // harbour buoys
    // Andromeda's rocks: low brown reef in the surf, one boulder with the flag
    G.push(place(mergeGeometries([cyl(0.05, 0.07, 10.3, 0, 5.4, 0, 0xdedede), box(1.6, 1.1, 0.02, 0.82, 9.9, 0, 0xf6f6f4), box(1.6, 0.16, 0.03, 0.82, 10.25, 0, 0x1f4fa8), box(1.6, 0.16, 0.03, 0.82, 9.55, 0, 0x1f4fa8), ...[0, 1, 2].flatMap((k) => [0, 1].map((m) => { const a = k * 2.0944 + (m ? Math.PI : 0) + Math.PI / 2, s = box(0.3, 0.035, 0.03, 0, 0, 0, 0x1f4fa8, 0, a + Math.PI / 2); s.translate(0.82 + Math.cos(a) * 0.088, 9.9 + Math.sin(a) * 0.088, 0); return s; }))]), -4048.6, -3478.7, 0.4));
    G.push(...coastalBridges(box));
    const banks = mouthBanks(ctx.D.areas[297], DROP);
    if (banks) G.push(banks);
    await ctx.yieldBatch();
    // Gordon Pool: an oval timber deck round the pools, square cream parasols, a mesh fence
    { const cx = -2334, cy = -151, A = 40, Bq = 27, t = 1.24, at = (u, v) => [cx + Math.cos(t) * u - Math.sin(t) * v, cy + Math.sin(t) * u + Math.cos(t) * v], el = (k, n = 64) => Array.from({ length: n }, (_, i) => at(Math.cos(i / n * 6.2832) * A * k, Math.sin(i / n * 6.2832) * Bq * k)); flat([el(1)], 0.0605, plankFlat()); const U = []; for (const k of [0.92, 0.80]) { const n = k > .9 ? 44 : 30; el(k, n).forEach(([x, y], i) => { if (i % 11 !== 3 && ctx.groundKind(x, y) !== 'water' && ok(x, y, 0.5) && [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => ctx.groundKind(x + a, y + b) !== 'water')) U.push([x, y, 0, i, 1]); }); }
      const g = mergeGeometries([hip(3.2, 3.2, 2.35, 0.5, 0xeae1cb), cyl(0.05, 0.05, 2.7, 0, 1.35, 0, 0x7a6248), box(1.9, 0.08, 0.6, 0.2, 0.35, 0.9, 0x4a3b30), box(1.9, 0.08, 0.6, 0.2, 0.35, -0.9, 0x4a3b30)]); g.name = 'pool parasols'; many(g, paint, U, 700); const e = el(1.0, 72); e.forEach((p, i) => { const q = e[(i + 1) % 72], l = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (!ok(mx, my, 0.4)) return; const r = Math.atan2(q[1] - p[1], q[0] - p[0]); G.push(place(mergeGeometries([box(l, 0.05, 0.05, 0, 2.1, 0, 0x5c6467), box(l, 0.9, 0.02, 0, 0.55, 0, 0x3f7f55), box(0.06, 2.1, 0.06, -l / 2, 1.05, 0, 0x5c6467)]), mx, my, r)); }); }
    // Atarim Square: stone paving, concrete saucers on stems, the round building that widens upwards, the small amphitheatre
    { const q = [[-2289, -176], [-2275, -125], [-2244, -140], [-2191, -160], [-2207, -222], [-2215, -226], [-2260, -262], [-2275, -300], [-2296, -286], [-2332, -291]]; flat([q], 0.0521, surface(new Lit({ color: 0xc0b195, side: THREE.DoubleSide }), 7));
      for (const [x, y, R, h] of [[-2291, -207, 6.4, 5.2], [-2295.5, -224, 6.4, 4.6], [-2301.5, -242, 7, 5.6], [-2278.5, -210, 3.4, 4.0], [-2283.5, -228, 3.4, 4.4], [-2289.5, -244.5, 3.2, 3.8]]) { const g = [cyl(0.55, 0.75, h, 0, h / 2, 0, 0xd9d2c1, 14), cyl(R, 0.7, 1.1, 0, h + 0.3, 0, 0xddd6c6, 32), cyl(R, R, 0.35, 0, h + 1.0, 0, 0xe6e0d2, 32), cyl(R * 0.3, R * 0.3, 0.1, 0, h + 1.2, 0, 0x9c968a, 20)]; G.push(place(mergeGeometries(g), x, y, 0)); }
      { const g = [cyl(10.2, 10.2, 5.2, 0, 2.6, 0, 0x2f3d44, 36), cyl(14.6, 10.6, 3.6, 0, 6.9, 0, 0x8c8779, 36), cyl(14.8, 14.6, 1.1, 0, 9.2, 0, 0xa39d8d, 36), cyl(4.6, 4.8, 0.7, 0, 9.95, 0, 0xc3bcac, 24)]; for (let k = 0; k < 24; k++) { const a = k * 0.2618; g.push(box(0.35, 5.2, 0.7, Math.cos(a) * 10.3, 2.6, Math.sin(a) * 10.3, 0xb5ae9d, -a)); if (k % 2) g.push(box(8.6, 0.12, 1.5, Math.cos(a) * 9.8, 9.8, Math.sin(a) * 9.8, 0x4c4f4d, -a)); } G.push(place(mergeGeometries(g), -2246, -260, 0)); }
      for (let k = 0; k < 5; k++) for (let t = 0; t < 16; t++) { const a = 1.75 + t * 0.155, R = 6.4 + k * 1.05; G.push(place(box(R * 0.158, 0.16 + k * 0.16, 0.9, 0, 0.08 + k * 0.08, 0, 0xc9bfa8), -2243.5 + Math.cos(a) * R, -232.5 + Math.sin(a) * R, a + 1.571)); } }
    await ctx.yieldBatch();
    for (const b of ctx.prep.lowSide) { const p = b.pts, l = p.map((q) => level(q[0], q[1])), low = Math.min(...l), base = level(b.cx, b.cy); if (low >= base - 0.05) continue; for (let i = 0; i < p.length; i++) { const c = p[i], d = p[(i + 1) % p.length], L = Math.hypot(d[0] - c[0], d[1] - c[1]); if (L < 0.2) continue; const g = place(box(L, base - low + 0.1, 0.16, 0, (base + low) / 2, 0, 0xc4bca9), (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, Math.atan2(d[1] - c[1], d[0] - c[0])); g.userData.lv = 0; G.push(g); } }
    for (const { kind, b, h, ochre } of ctx.prep.extra) { const from = G.length, done = () => { const lv = level(b.cx, b.cy); for (let k = from; k < G.length; k++) G[k].userData.lv = lv; }; const p = b.pts, n = p.length; let A = 0; p.forEach((q, i) => { const r = p[(i + 1) % n]; A += q[0] * r[1] - r[0] * q[1]; }); const area = Math.abs(A) / 2, sg = Math.sign(A) || 1;
      if (kind === 'etzel') { // a dark glass box on the stone ruin
        const k = 0.9, q = p.map(([x, y]) => [b.cx + (x - b.cx) * k, b.cy + (y - b.cy) * k]); for (let i = 0; i < q.length; i++) { const c = q[i], d = q[(i + 1) % q.length], L = Math.hypot(d[0] - c[0], d[1] - c[1]); if (L < 0.3) continue; const r = Math.atan2(d[1] - c[1], d[0] - c[0]), g = [box(L, 4.6, 0.12, 0, 5.6, 0, 0x1f2b30)]; for (let s = -L / 2; s <= L / 2; s += 1.6) g.push(box(0.07, 4.6, 0.2, s, 5.6, 0, 0x3a464a)); for (const y of [4.6, 6.0]) g.push(box(L, 0.07, 0.2, 0, y, 0, 0x3a464a)); G.push(place(mergeGeometries(g), (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, r)); }
        const s = new THREE.Shape(q.map((v) => new THREE.Vector2(v[0], v[1]))), t = new THREE.ShapeGeometry(s); t.rotateX(-Math.PI / 2); t.translate(0, 7.95, 0); G.push(col(t, 0x55595a)); done(); continue; }
      if (kind === 'reading') { for (let i = 0; i < n; i++) { const c = p[i], d = p[(i + 1) % n], L = Math.hypot(d[0] - c[0], d[1] - c[1]); if (L < 14) continue; const r = Math.atan2(d[1] - c[1], d[0] - c[0]), g = [], step = ochre ? 5.5 : 3.6; for (let y = 5; y < b.h - 2; y += ochre ? 6 : 3.7) for (let q = -L / 2 + 2.5; q < L / 2 - 2; q += step) g.push(ochre ? box(3.6, 0.5, 0.1, q, y, sg * 0.06, 0x7c6a58) : box(1.0, 1.0, 0.1, q, y, sg * 0.06, 0x4a555b)); if (g.length) G.push(place(mergeGeometries(g), (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, r)); } done(); continue; }
      if (kind === 'bunker' || kind === 'utility' || kind === 'shed') continue;
      if (kind === 'cafeHip') { let bx0 = b.bb; G.push(place(hip(bx0[2] - bx0[0] - 1, bx0[3] - bx0[1] - 1, 0, 2.2, 0x5f6e78), (bx0[0] + bx0[2]) / 2, (bx0[1] + bx0[3]) / 2, 0, h)); }
      // a beach building: a shaded front of openings and roller shutters, a flat canopy; nothing of a flat's windows
      let best = -1, bl = 0; for (let i = 0; i < n; i++) { const c = p[i], d = p[(i + 1) % n], L = Math.hypot(d[0] - c[0], d[1] - c[1]), nx = (d[1] - c[1]) / L * sg, sc2 = L * (0.55 - nx * 0.6); if (L > 3 && sc2 > bl) { bl = sc2; best = i; } } if (best < 0) { done(); continue; }
      const c = p[best], d = p[(best + 1) % n], L = Math.hypot(d[0] - c[0], d[1] - c[1]), r = Math.atan2(d[1] - c[1], d[0] - c[0]), out = sg, g = [], m = Math.max(1, Math.floor(L / 3.2)), open = kind !== 'service'; for (let k = 0; k < m; k++) { const x = -L / 2 + (k + .5) * L / m, w = L / m - 0.6; g.push(box(w, open ? 2.3 : 2.05, 0.08, x, open ? 1.2 : 1.05, out * 0.05, open ? 0x2c3a41 : k % 3 ? 0x8fa3ab : 0x5d7480)); if (!open) for (let q = 1; q < 7; q++) g.push(box(w, 0.02, 0.11, x, q * 0.3, out * 0.05, 0x748891)); else g.push(box(0.07, 2.3, 0.14, x, 1.2, out * 0.05, 0xd9d6cc)); }
      if (area > 25 && ctx.roadGap((c[0] + d[0]) / 2 + Math.sin(r) * out * 1.6, (c[1] + d[1]) / 2 - Math.cos(r) * out * 1.6) > 0.5) g.push(box(L + 0.2, 0.12, 1.7, 0, Math.min(h - 0.5, 2.75), out * 0.85, 0xe4dfd2)); G.push(place(mergeGeometries(g), (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, r)); done(); }
    await ctx.yieldBatch();
    solid(G, 'landmarks');
    await ctx.yieldBatch();
    buildShore.reefs = C.andro.map((f) => pairs(f)).filter((p) => p[0][1] > -3900); counts.shore = buildShore({ pathFree: ctx.pathFree, world, Lit, grain, LAYER, lowq, flat, surface, inside: ctx.inside, roadGap: ctx.roadGap, groundKind: ctx.groundKind, pathGap: ctx.pathGap, many, paint }); counts.oldJaffa = buildOldJaffa({ world, Lit, grain, LAYER, lowq, list: ctx.list, open: (x, y) => ctx.roadGap(x, y) > 0.3 }); }
  function plankFlat() { return plankMat(1.24, 0xc2b09c); }

  await ctx.yieldBatch();
  // ---- the park where the Dolphinarium stood (opened December 2023): outlines from OpenStreetMap; shades, seats and planting laid out as the reports count them
  { const G = [], S = (P, y, mat) => flat([P], y, mat, false), dol = [[-2961.2, -2210.8], [-2915.3, -2187.6], [-2923.9, -2170.7], [-2969.8, -2193.9]];
    S([[-3007.4, -2141.1], [-3002.9, -2151.2], [-2998.1, -2149.6], [-2989.8, -2170.6], [-2972.3, -2181.2], [-2945.9, -2170.1], [-2944.2, -2160.7], [-2933.2, -2150.4], [-2928.9, -2147], [-2923.5, -2138.5], [-2927.6, -2128.6], [-2925.9, -2116], [-2939.2, -2113.1], [-2950.9, -2112.5], [-2959.3, -2114], [-2964.7, -2115.9], [-2996.9, -2132.2]], 0.0865, surface(new Lit({ color: 0xe3d5b0, side: THREE.DoubleSide }), 5));
    S([[-3028.4, -2303], [-3032.2, -2305.9], [-3033.1, -2309.3], [-3033.4, -2313.3], [-3032.3, -2316.3], [-3030.4, -2319], [-3028.1, -2321.3], [-2977.2, -2297.5], [-2975.8, -2295.9], [-2974.7, -2293.7], [-2974.7, -2291.6], [-2977.3, -2288.3], [-2980.6, -2287.1], [-2983.4, -2287.1], [-2985.3, -2289.6], [-2987.5, -2293.5], [-2989.3, -2296.8], [-2991, -2299.7], [-2993.8, -2301.1], [-2996.6, -2302.3], [-2998.8, -2302.3], [-3000.9, -2301.2], [-3008.6, -2298.6], [-3013.8, -2297.6], [-3018.8, -2298.4], [-3023.8, -2300.1]], 0.0865, surface(new Lit({ color: 0xc9c6bf, side: THREE.DoubleSide }), 9));
    // the pump track: a loop of asphalt 2 m wide that rolls up and down and leans in its bends
    { const c = smooth([[-2958.5, -2256.5], [-2971.6, -2255.7], [-2983.9, -2262.1], [-2985.6, -2268.2], [-2995.2, -2270.7], [-3003, -2275.2], [-3005.7, -2282], [-3004.2, -2287.8], [-2998.5, -2289.4], [-2994.8, -2285.7], [-2989.1, -2282], [-2985.6, -2279.4], [-2976.8, -2277.1], [-2968.8, -2278.8], [-2961.8, -2280.6], [-2956.1, -2282.9], [-2952.6, -2282.7], [-2951.1, -2277.5], [-2951.6, -2273.8], [-2955.4, -2271.8], [-2957.7, -2268.2], [-2956.9, -2261.7], [-2958.5, -2256.5]]), q = line(c, 1), N = normals(q), n = q.length - 1, P = [], B = [], hh = (i) => 0.30 + 0.24 * Math.sin((i % n) * 0.78); for (let i = 0; i < n; i++) { const v = (k, d, h) => [q[k][0] + N[k][0] * d, h, -(q[k][1] + N[k][1] * d)], a = hh(i), b = hh(i + 1); P.push(v(i, -1, a), v(i, 1, a), v(i + 1, 1, b), v(i, -1, a), v(i + 1, 1, b), v(i + 1, -1, b)); for (const s of [-1, 1]) B.push(v(i, s, a), v(i, s * 1.7, 0), v(i + 1, s * 1.7, 0), v(i, s, a), v(i + 1, s * 1.7, 0), v(i + 1, s, b)); } G.push(tris(P, 0x4b4d50), tris(B, 0x9b8f6e)); }
    for (const [x, y, r, w] of [[-3012, -2308, 0.45, 5], [-3002, -2306, 0.45, 4], [-2984, -2293, 0.9, 4]]) G.push(place(mergeGeometries([box(w, 0.5, 1.2, 0, 0.25, 0, 0xb9b6ae), box(1.4, 0.12, 1.2, w / 2 + 0.6, 0.22, 0, 0xc4c1b9, 0, -0.36), box(1.4, 0.12, 1.2, -w / 2 - 0.6, 0.22, 0, 0xc4c1b9, 0, 0.36), box(w, 0.06, 0.06, 0, 0.53, 0.6, 0x5d6468)]), x, y, r)); // blocks and banks of the skating ground
    // the marine sports centre: a raised terrace over the stores and class rooms, two low blocks on it, and a wide pergola
    { const cx = -2942.5, cy = -2190.7, r = Math.atan2(23.2, 45.9), W = 51.4, D3 = 19, z0 = level(cx, cy), g = [box(W, 1.0, D3, 0, 0.5, 0, 0xd6d1c5), box(W + 0.3, 0.12, D3 + 0.3, 0, 1.04, 0, 0x9c8468)]; for (let k = 0; k < 3; k++) for (const s of [-1, 1]) g.push(box(9, 0.33 * (3 - k), 0.4, -4 + s * 14, 0.165 * (3 - k), -D3 / 2 - 0.2 - k * 0.4, 0xc9c4b8));
      for (let i = 0; i <= 8; i++) for (const z of [-D3 / 2 + 0.5, 0, D3 / 2 - 0.5]) { const X = -W / 2 + 0.6 + i * (W - 1.2) / 8, wx = cx + X * Math.cos(r) + z * Math.sin(r), wy = cy + X * Math.sin(r) - z * Math.cos(r); if (!ctx.inside(wx, wy)) g.push(box(0.16, 5.0, 0.16, X, 3.5, z, 0xe9e8e3)); }
      for (const z of [-D3 / 2 + 0.5, 0, D3 / 2 - 0.5]) g.push(box(W, 0.24, 0.14, 0, 6.05, z, 0xe9e8e3)); for (let i = 0; i <= 84; i++) g.push(box(0.07, 0.16, D3, -W / 2 + 0.4 + i * (W - 0.8) / 84, 6.22, 0, 0xc7a983)); for (let i = 0; i <= 26; i++) g.push(box(0.05, 1.05, 0.05, -W / 2 + i * W / 26, 1.6, -D3 / 2 + 0.1, 0x9aa0a2)); g.push(box(W, 0.05, 0.05, 0, 2.12, -D3 / 2 + 0.1, 0x9aa0a2), box(W, 0.03, 0.03, 0, 1.75, -D3 / 2 + 0.1, 0x9aa0a2)); void z0; void dol; G.push(place(mergeGeometries(g), cx, cy, r)); }
    // the memorial to the victims of the attack of June 2001: a pale stone slab with a slanting top on a rough foot
    G.push(place(mergeGeometries([box(0.95, 2.0, 0.42, 0, 1.15, 0, 0xd9ccb0), box(0.9, 0.3, 0.4, 0.08, 2.2, 0, 0xd9ccb0, 0, -0.35), box(1.5, 0.5, 0.9, 0.1, 0.2, 0, 0xb7a684)]), -2913, -2218, 0.4));
    // shades, benches and loungers along the paths (their number is reported, their places are not: typical)
    const sail = mergeGeometries([tris([[-2.6, 3.3, -2.2], [0, 2.7, 0], [2.6, 3.6, -2.2], [2.6, 3.6, -2.2], [0, 2.7, 0], [2.6, 3.1, 2.2], [2.6, 3.1, 2.2], [0, 2.7, 0], [-2.6, 3.5, 2.2], [-2.6, 3.5, 2.2], [0, 2.7, 0], [-2.6, 3.3, -2.2]], 0xf0ede4), ...[[-2.6, -2.2, 3.4], [2.6, -2.2, 3.7], [2.6, 2.2, 3.2], [-2.6, 2.2, 3.6]].map(([x, z, h]) => cyl(0.06, 0.07, h, x, h / 2, z, 0xb9bcbc))]); sail.name = 'park shades';
    const seat = mergeGeometries([box(1.8, 0.08, 0.5, 0, 0.45, 0, 0xa98662), box(0.12, 0.45, 0.45, -0.7, 0.22, 0, 0xb9b5aa), box(0.12, 0.45, 0.45, 0.7, 0.22, 0, 0xb9b5aa)]); seat.name = 'park benches'; const recl = mergeGeometries([box(1.3, 0.1, 0.65, 0.2, 0.34, 0, 0xc9c4b8), box(0.8, 0.1, 0.65, -0.72, 0.56, 0, 0xc9c4b8, 0, -0.6), box(0.9, 0.3, 0.6, 0.1, 0.15, 0, 0xb0aca2)]); recl.name = 'park loungers';
    const way = line([[-2905, -2161], [-2985.5, -2200.3], [-2996, -2206.6], [-3007.4, -2215.6], [-3018.5, -2228.2], [-3027.8, -2247.2], [-3032.7, -2267.7], [-3035.9, -2288.3]], 5), way2 = line([[-2980.7, -2249], [-2957.2, -2249], [-2940, -2249], [-2920.8, -2236]], 5), A1 = [], B1 = [], C1 = [], free = (x, y, r) => ok(x, y, 1) && ctx.pathGap(x, y) > r && level(x, y) === 0 && !(Math.abs((x + 2942.5) * 0.892 + (y + 2190.7) * 0.451) < 28 && Math.abs(-(x + 2942.5) * 0.451 + (y + 2190.7) * 0.892) < 12); for (const w of [way, way2]) { const N = normals(w); w.forEach(([x, y], i) => { const a = Math.atan2(N[i][0], -N[i][1]); for (const s of [-1, 1]) { const at = (d) => [x + N[i][0] * d * s, y + N[i][1] * d * s]; if (i % 4 === 1 && A1.length < 13 && free(...at(7), 3.4) && ctx.treeGap(...at(7)) > 3.6) A1.push([...at(7), 0, a, 1]); if (i % 2 === 0 && B1.length < 29 && free(...at(2.6), 0.9)) B1.push([...at(2.6), 0, a, 1]); if (i % 2 && C1.length < 34 && free(...at(3.6), 1.4)) C1.push([...at(3.6), 0, a + 1.571, 1]); } }); }
    many(sail, paint, A1, 700); many(seat, paint, B1, 320); many(recl, paint, C1, 320); solid(G, 'dolphinarium park'); counts.dolph = [A1.length, B1.length, C1.length]; }

  // ---- breakers with real height around the viewer
  let ridge = null;
  if(!lowq){
    const surface=waterBody(false,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-160});
    ridge=wavePatch(seaMaterial(surface,ctx.seaU,SH,false,ctx.skyU,true));
    world.add(ridge);
  }
  // The Yarkon bar and its wet fringe are now part of the water surface (estuary.mjs).
  // the concrete wall along the inner side of the Jaffa breakwater, and the sea wall of the Tel Aviv Port deck with its slanting rail
  { const W = [], inner = line([[-4086, -3546], [-4126, -3632], [-4167, -3710], [-4207.5, -3785], [-4239, -3860], [-4257, -3910], [-4266, -3975]], 6), N = normals(inner), e = inner.map(([x, y], i) => { let d = 1; while (d < 14 && ctx.groundKind(x + N[i][0] * d, y + N[i][1] * d) !== 'water') d += 0.5; return [x + N[i][0] * d, y + N[i][1] * d]; }); const sm = e.map((q, i) => { const a = e[Math.max(0, i - 2)], b = e[Math.max(0, i - 1)], c = e[Math.min(e.length - 1, i + 1)], d = e[Math.min(e.length - 1, i + 2)]; return [(a[0] + b[0] + q[0] + c[0] + d[0]) / 5, (a[1] + b[1] + q[1] + c[1] + d[1]) / 5]; });
    for (let i = 0; i + 1 < sm.length; i++) { const [a, b] = sm[i], [c, d] = sm[i + 1], L = Math.hypot(c - a, d - b), r = Math.atan2(d - b, c - a), t = i % 3 ? 0xb8ab8e : 0xa99c80; W.push(place(mergeGeometries([box(L + 0.1, 1.3, 3.4, 0, 0.4, 0, t), box(L - 0.06, 1.0, 1.3, 0, 1.55, -1.1 * 1, i % 2 ? 0xbfb294 : 0xb3a688)]), (a + c) / 2, (b + d) / 2, r)); }
    const port = line([[-1949, 1257], [-1880, 1352], [-1815, 1441], [-1783, 1494]], 3), port2 = line([[-1747, 1556], [-1722, 1600], [-1697, 1641]], 3); for (const p of [port, port2]) for (let i = 0; i + 1 < p.length; i++) { const [a, b] = p[i], [c, d] = p[i + 1], L = Math.hypot(c - a, d - b), r = Math.atan2(d - b, c - a), x = (a + c) / 2, y = (b + d) / 2; if (ctx.pathGap(x, y) < 1) continue; W.push(place(mergeGeometries([box(L + 0.02, 0.75, 0.55, 0, 0.37, 0, 0xa3947b), box(0.06, 0.6, 0.06, 0, 1.0, 0.12, 0xb59a4e), box(L + 0.02, 0.07, 0.07, 0, 1.28, 0.22, 0xc4a44f)]), x, y, r)), W[W.length - 1].userData.lv = 0; } solid(W, 'sea walls'); }

  await ctx.yieldBatch();
  // ---- people on the sand and in the water, tracks, the river
  const beach = createBeach({ world, Lit, lowq, furniture, groundKind: ctx.groundKind, inside: ctx.inside, roadGap: ctx.roadGap, pathGap: ctx.pathGap, areas: ctx.D.areas, para: (x, y, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of pgrid.get((Math.floor(x / 20) + i) * 100003 + Math.floor(y / 20) + j) || []) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; } });
  const seatsNear = loungerLayout(pgrid, furniture, beach.sand, rnd);
  if (!lowq) { const m = new THREE.Mesh(tracks(beach, [[-2400, 700], [2350, 3600]]), trackMaterial(Lit)); m.receiveShadow = true; m.userData.kind = 'area'; m.userData.noPhoto = true; flatLayer(m, 0.0135); world.add(m); }
  await ctx.yieldBatch(); const river = await buildRiver({ many, Lit, world, lowq, chunks, bankFinish: m => grain(m, LAYER.grass, 2.4), roadGap: ctx.roadGap, pathGap: lowq ? ctx.pathGap : () => 9, yieldBatch: ctx.yieldBatch }); if (river) counts.reeds = river.count;
  const atBars = (out, cx, cy, sit) => { if (Math.hypot(cx + 2700, cy + 1000) > 2600) return; for (const [x, y, , a] of bars) { if (Math.hypot(x - cx, y - cy) > 60) continue; for (const [k, lx, lz] of [[0, 1.84, .2], [1, .36, .2], [2, 1.1, .94], [3, 1.1, -.54]]) { if (rnd(x * 3 + y + k * 7) > out * .62) continue; const X = lx * Math.cos(a) + lz * Math.sin(a), Z = lz * Math.cos(a) - lx * Math.sin(a), tx = 1.1 * Math.cos(a) + .2 * Math.sin(a), tz = .2 * Math.cos(a) - 1.1 * Math.sin(a); sit(Math.floor(rnd(x + y * 2 + k) * 8), rnd(x + k * 3) < .5 ? 'sit' : 'talk', x + X, y - Z, .53, Math.atan2(Z - tz, tx - X), 0, 1); } } };

  chunks.publish();
  let tk = 0; counts.ms = Math.round(performance.now() - tB); return { beach, river, run(t, x, y, dist, on) { if (on && dist < 170) beach.play(t); if (!river) return;
      if (!on || dist >= (lowq ? 245 : 700) || x < -1900 || x > 1500 || y < 300 || y > 2700) {
        river.tick(t,x,y,false,beach);
        return;
      }
      if (!river.high && this.trees) { river.high = true; river.heights(this.trees(), ctx.list); } { const h=this.hour?.() ?? 13, rain=surfaceWeather.uDrops.value; river.tick(t,x,y,h>6 && h<19.5 && rain<.25,beach,ctx.skyU.uNight?.value ?? 0,rain,dist); } }, still(out, cx, cy, sit) { beach.still(out, cx, cy, sit); atBars(out, cx, cy, sit); }, night(k) { if (E2) E2.night(k); for (const f of nightly) f(k); }, counts, log: ctx.prep.log, para: para.length, edges,
    tick(x, y, dist, on) { if (tk++ % 2) return; chunks.tick(x,y,dist,on);
      const near = on && dist < 170; if (!near) { if (beds.count || bedsFar?.count) { beds.count = 0; if (bedsFar) bedsFar.count = 0; bx = 1e9; } } else if (Math.hypot(x - bx, y - by) > 9) { bx = x; by = y; layBeds(x, y); }
      beach.tick(x, y, near, this.hour?.() ?? 13, surfaceWeather.uDrops.value);
      if (ridge) { ridge.visible = on && dist < 260; ridge.position.set(Math.round(x), -DROP, -Math.round(y));  } } };
}
