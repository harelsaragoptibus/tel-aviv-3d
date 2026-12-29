import {onLanding} from './boathouse.mjs?v=141';
import {phoneField} from './glass-field.mjs?v=141';
import {boatGLSL,boatReflection,boatMirror,boatImage} from './river-reflection.mjs?v=141';
import {riverFleet} from './river-boats.mjs?v=141';
import {mobileBanks} from './river-bank.mjs?v=141';
import {outletEdge,estuaryGLSL} from './estuary.mjs?v=141';
import {scatteredLight} from './water-base.mjs?v=141';
// On desktop, the outline on the map is the top of the bank. Inside it the ground falls to water that lies 80 cm lower, and both are
// worked out in one shader from the distance to the bank, so that the river needs no geometry of its own; what it leaves behind is the
// true depth, and boats and reeds stand in it as they should. The water mirrors the sky and, from a small picture of how high the
// trees and houses round it stand, its own banks. Reeds and boats are typical, not surveyed.
import { reflectedShore } from './gfx.js?v=141';
import * as THREE from 'three';
import { waveTexture, waterGLSL } from './ocean.js?v=141';
import * as K from './beachkit.js?v=141';
const fr = (v) => v - Math.floor(v), rnd = (n) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453);
export const FALL = 0.8, SLOPE = 1.9;
const X0 = -1700, Y0 = 680, W = 4860, H = 1680, C = 2, NX = W / C, NY = H / C, CC = 5, MX = Math.ceil(W / CC), MY = Math.ceil(H / CC), U = { uRv: { value: null }, uRc: { value: null }, uRvOn: { value: 0 }, uRcOn: { value: 0 } };
let field = null; const at = (x, y) => { if (!field) return -16; const u = Math.max(0, Math.min(NX - 1.001, (x - X0) / C - .5)), v = Math.max(0, Math.min(NY - 1.001, (y - Y0) / C - .5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * NX + i; return ((field[q] * (1 - a) + field[q + 1] * a) * (1 - b) + (field[q + NX] * (1 - a) + field[q + NX + 1] * a) * b - 128) / 8; };
const tex = (d, w, h, f) => { const t = new THREE.DataTexture(d, w, h, f); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
function survey(polygons) { // metres to the bank, inside positive, up to 16
  const inn = new Uint8Array(NX * NY), rings = []; for (const a of polygons) { const r = a.r.map((q) => { const o = []; for (let i = 0; i < q.length; i += 2) o.push([q[i], q[i + 1]]); return o; }); if (!r[0].some((q) => q[0] > X0 && q[0] < X0 + W && q[1] > Y0 && q[1] < Y0 + H)) continue; rings.push(r); }
  for (const R of rings) for (let j = 0; j < NY; j++) { const y = Y0 + (j + .5) * C, c = []; for (const p of R) for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) c.push(p[i][0] + (y - p[i][1]) / (p[k][1] - p[i][1]) * (p[k][0] - p[i][0])); c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) for (let k = Math.max(0, Math.ceil((c[i] - X0) / C - .5)); k <= Math.min(NX - 1, (c[i + 1] - X0) / C - .5); k++) inn[j * NX + k] = 1; }
  const edges = [], E = new Float32Array(NX * NY).fill(16); for (const [ri, R] of rings.entries()) for (const p of R) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .05 && !outletEdge(a,b)) edges.push([a, b, ri]); }
  const inR = (x, y, R) => { let c = false; for (const p of R) for (let i = 0, k = p.length - 1; i < p.length; k = i++) { const [a, b] = p[i], [d, e] = p[k]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  const shore = edges.filter(([a, b, ri]) => { const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * .6, ny = (b[0] - a[0]) / l * .6; return !rings.some((R, k) => k !== ri && inR(x + nx, y + ny, R) && inR(x - nx, y - ny, R)) && !rings.some((R, k) => k !== ri && (inR(x + nx, y + ny, rings[ri]) ? inR(x - nx, y - ny, R) : inR(x + nx, y + ny, R))); }); // where two pieces of water meet there is no bank
  for (const [a, b] of shore) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - 16 - Y0) / C)); j <= Math.min(NY - 1, (Math.max(a[1], b[1]) + 16 - Y0) / C); j++) for (let i = Math.max(0, Math.floor((Math.min(a[0], b[0]) - 16 - X0) / C)); i <= Math.min(NX - 1, (Math.max(a[0], b[0]) + 16 - X0) / C); i++) { const x = X0 + (i + .5) * C, y = Y0 + (j + .5) * C, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), q = j * NX + i; if (d < E[q]) E[q] = d; } }
  field = new Uint8Array(NX * NY); for (let q = 0; q < field.length; q++) field[q] = Math.max(0, Math.min(255, 128 + (inn[q] ? E[q] : -E[q]) * 8)); U.uRv.value = tex(field, NX, NY, THREE.RedFormat); U.uRvOn.value = 1; return shore; }
let shore = null, phoneWater = null;
export function riverWater(mat, seaU, lowq, skyU, polygons) {
  mat.userData.riverMouth = true;
  if (lowq) phoneWater = polygons;
  else shore = survey(polygons);
  seaU.uWaves ??= { value: waveTexture() };
  if (!lowq) for (const [k, v] of [['depthTest', true], ['depthWrite', true]]) Object.defineProperty(mat, k, { get: () => v, set() {}, enumerable: true }); // flatLayer() turns both off for flat ground; this one leaves the depth of the lowered water
  if (!lowq) mat.userData.insetRiver=true;
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, boatImage, { uT: seaU.uT, uWaves: seaU.uWaves, rHor: skyU.uHor, rTop: skyU.uTop, rSun: skyU.uSun, rSunC: skyU.uSunCol, rNight: skyU.uNight }); sh.vertexShader = 'varying vec3 vRW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `${boatGLSL} varying vec3 vRW; uniform float uT, rNight, uRvOn, uRcOn; uniform vec3 rHor, rTop, rSun, rSunC; uniform sampler2D uRv, uRc; ${lowq ? '' : 'uniform mat4 projectionMatrix;'} vec3 rN = vec3(0.0, 1.0, 0.0), rP, rV; float rBank = 0.0, rRough = 0.0; ${waterGLSL(lowq)}
      ${estuaryGLSL(lowq)}
      float rvAt(vec2 p){ vec2 q = (p - vec2(${X0.toFixed(1)}, ${Y0.toFixed(1)})) / vec2(${W.toFixed(1)}, ${H.toFixed(1)}); if (uRvOn < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 16.0; return (textureLod(uRv, q, 0.0).r * 255.0 - 128.0) / 8.0; }
      vec2 highAt(vec2 p){ return textureLod(uRc, (p - vec2(${X0.toFixed(1)}, ${Y0.toFixed(1)})) / vec2(${(MX * CC).toFixed(1)}, ${(MY * CC).toFixed(1)}), 0.0).rg * vec2(32.0, 110.0); }
      float riverDrop(vec2 p){
        vec2 a=p-vec2(-1613.5,1590.25);
        float behind=dot(a,vec2(.6033,-.7975));
        return .80+1.60*(1.-smoothstep(2.,106.,behind))*(1.-smoothstep(74.,159.,abs(dot(a,vec2(.7975,.6033))-61.)));
      }
      float fallAt(float d, vec2 p){ return riverDrop(p) * pow(clamp((d + 0.25 * (texture2D(uWaves, p / 7.0).b - 0.5)) / ${SLOPE.toFixed(2)}, 0.0, 1.0), 0.72) * 1.06; }\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { rP = vRW; rV = normalize(cameraPosition - vRW); rV.y = max(rV.y, 0.004); vec2 p = vec2(vRW.x, -vRW.z); vec3 col; float px = length(fwidth(p)), hgt;
      ${lowq ? '' : `
        float low = vRW.y > -1.0 && rvAt(p) < 15.9 || vRW.y > -1.0 && uRvOn > 0.5 && p.x > ${(X0 + 60).toFixed(1)} && p.x < ${(X0 + W - 20).toFixed(1)} && p.y > ${(Y0 + 20).toFixed(1)} && p.y < ${(Y0 + H - 20).toFixed(1)} ? riverDrop(p) : 0.0;
        if (low > 0.0) { vec2 dir = vec2(-rV.x, rV.z); float t = min(low / rV.y, 90.0); // down the line of sight to the level of the water, unless the bank is met before
          if (rvAt(p + dir * t) < ${(SLOPE + 0.3).toFixed(2)}) { float a = 0.0, b = t; for (int i = 0; i < 7; i++) { float m = 0.5 * (a + b); vec2 q = p + dir * m; if (rV.y * m > fallAt(rvAt(q), q)) b = m; else a = m; } if (b < t * 0.985) { t = b; rBank = 1.0; } }
          rP = vRW - rV * t; vec4 c = projectionMatrix * viewMatrix * vec4(rP, 1.0); gl_FragDepth = c.z / c.w * 0.5 + 0.5; p = vec2(rP.x, -rP.z); } else gl_FragDepth = gl_FragCoord.z;`}
        vec2 s = seaSlope(p * 1.35, px * 1.35, hgt, rRough); float wind = smoothstep(0.42, 0.66, texture2D(uWaves, p / 190.0 + uT * vec2(-0.0012, 0.0004)).b); s *= mix(0.09, 0.34, wind); rRough *= mix(0.02, 0.10, wind); rN = normalize(vec3(-s.x, 1.0, s.y));
        col = vec3(0.034, 0.046, 0.024) * (0.86 + 0.5 * (texture2D(uWaves, p / 71.0).b - 0.5)) * ${lowq ? '1.6' : '1.0'};
      ${lowq ? '' : `
        if (rBank > 0.5) { float d = rvAt(p), k = clamp(-rP.y / ${FALL.toFixed(2)}, 0.0, 1.0), n = texture2D(uWaves, p / 3.1).b, m = texture2D(uWaves, vec2(p.x + p.y, rP.y * 6.0) / 1.9).b; vec2 g = vec2(rvAt(p + vec2(1.0, 0.0)) - rvAt(p - vec2(1.0, 0.0)), rvAt(p + vec2(0.0, 1.0)) - rvAt(p - vec2(0.0, 1.0))) * 0.5; rN = normalize(vec3(g.x * 0.55 + (n - 0.5) * 0.9, 1.0, -g.y * 0.55 + (m - 0.5) * 0.9)); // earth with roots and stones, grass hanging over its upper edge, a dark wet hem
          col = mix(vec3(0.150, 0.108, 0.062), vec3(0.090, 0.066, 0.040), m) * (0.7 + 0.6 * n); col = mix(col, mix(vec3(0.060, 0.090, 0.020), vec3(0.135, 0.140, 0.045), m), smoothstep(0.80, 0.30, k + (n - 0.5) * 0.9)); col *= mix(1.0, 0.34, smoothstep(0.78, 0.97, k)); }`}
        if(rBank<.5)outflow(p,px,rNight,col,rN,rRough);
        diffuseColor.rgb = col; }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(rN, 0.0)).xyz);').replace('#include <opaque_fragment>', `
      ${scatteredLight}
      if (rBank < 0.5) { vec3 r = reflect(-rV, rN); r.y = abs(r.y) + 0.6 * sqrt(rRough); r = normalize(r); float f = schlick(rN, rV, rRough); vec3 m = mirroredSky(r, rHor, rTop) * 0.92; ${lowq ? 'm = mix(m, vec3(0.05, 0.075, 0.03) * (1.0 - 0.9 * rNight), 0.55 * (1.0 - smoothstep(0.10, 0.45, r.y)));' : `
        { float open = 1.0, t = 2.2, day = dot(rHor, vec3(0.34)) * 1.5; vec2 p = vec2(rP.x, -rP.z), g = vec2(r.x, -r.z); vec3 seen = vec3(0.0); if (uRcOn > 0.5 && r.y < 0.9) for (int i = 0; i < 11; i++) { vec2 q = p + g * t; float y = r.y * t, d = rvAt(q); vec2 h = highAt(q); float grass = d < 0.6 ? 1.0 - smoothstep(0.8, 1.9, y) : 0.0, leaf = smoothstep(h.x + 0.6, h.x * 0.80 - 0.4, y) * smoothstep(1.0, 3.0, h.x) * (0.45 + 0.55 * smoothstep(1.2, 3.0, y)), wall = smoothstep(h.y + 1.5, h.y - 1.0, y) * smoothstep(2.0, 4.0, h.y); float n = texture2D(uWaves, q / 23.0 + y * 0.06).b;
            vec3 c = vec3(0.034, 0.054, 0.016) * (0.45 + 1.3 * n); float a = max(max(grass, leaf), wall); if (wall > max(leaf, grass)) c = mix(vec3(0.34, 0.31, 0.26) * (0.8 + 0.25 * n), vec3(1.6, 1.05, 0.55) * smoothstep(0.55, 0.75, n), rNight); seen += open * a * c * day * (1.0 - 0.88 * rNight); open *= 1.0 - a; t *= 1.46; }
          m = seen + m * open; f = max(f, 0.03); m += rSunC * sunOn(rV, normalize(rSun), vec2(-rN.x, rN.z) / rN.y, max(rRough, 0.0002)) * 0.35 * open * (1.0 - rNight) / max(f, 0.03) * 0.2; }`}
        #ifdef GF_SHORE
          float reach=1.-smoothstep(52.,209.,distance(cameraPosition,rP));
          if(reach>.02 && mrS.w>.5){
            // The river's own survey already resolves its banks and tree crowns.
            // Sampling both it and the distant city grid squares off the canopy.
            vec4 seen=gfTrace(rP+vec3(0.,.05,0.),r,.095,uRcOn<.5||rP.y>-.5);
            m=mix(m,seen.rgb,.78*seen.a*reach);
          }
        #endif
        ${lowq?`
        float nearWater=1.-smoothstep(64.,156.,distance(cameraPosition,rP));
        if(nearWater>.01 && f>.012){
          vec2 flicker=texture2D(uWaves,vec2(rP.x*1.1,rP.z*.41)+vec2(uT*.041,-uT*.022)).rg-.5;
          vec3 treeRay=normalize(r+vec3(flicker.x*.025,flicker.y*.045,0.));
          vec4 shore=blockRay(rP+vec3(0.,.06,0.),treeRay,normalize(rSun),rNight,rP.y-.14);
          m=mix(m,shore.rgb,.78*shore.a*nearWater);
        }`:''}
        ${boatReflection}
        vec3 currentLight=outgoingLight*(1.-f)+m*f;
        outgoingLight=inletLight(outgoingLight,currentLight,rV,rN,rRough,rHor,rTop,rSun,rSunC,rNight); }
      #include <opaque_fragment>`); if(!lowq) reflectedShore(sh); else {
        phoneField().attach(sh);
        sh.fragmentShader='#define RIVER_STEMS\n'+sh.fragmentShader;
      } };
  mat.customProgramCacheKey = () => 'river'; return mat; }

// what stands in the water and on its edge; coast.js hands over many(): copies in squares that show within reach
export async function buildRiver({ many, Lit, world, lowq, roadGap, pathGap, yieldBatch, chunks, bankFinish = mat => mat }) {
  if (lowq) {
    if (!phoneWater) return null;
    const {pages, reeds} = await mobileBanks(phoneWater, {roadGap, pathGap, yieldBatch});
    const mat = bankFinish(new Lit({vertexColors: true, side: THREE.DoubleSide}));
    let n = 0;
    for (const {x, y, pos, col, idx} of pages.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('color', new THREE.Uint8BufferAttribute(col,3,true));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.userData.flatBase = m.userData.noPhoto = true;
      m.userData.coast = 'riverbank';
      m.raycast = () => {};
      chunks.push({m, x, y, reach: 335});
      if (++n % 12 === 0) await yieldBatch();
    }
    if (reeds.length) many(K.reeds(2, 14), new Lit({vertexColors: true, side: THREE.DoubleSide}), reeds, 155, null, false, 120);
    // The light fleet follows the same chart at the phone waterline.
    // No desktop distance field or elevated reflection texture is needed.
    return {high:true,at,mirror:boatMirror(true,0),count:reeds.length,...riverFleet({world,Lit,chunks,lowq},FALL)};
  }
  if (!shore) return null;
  const list = [[], [], []], tone = [[], [], []]; let k = 0;
  for (const [a, b] of shore) { if (k++ % 200 === 0) await yieldBatch(); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (a[0] < -1480 || a[0] > X0 + W - 60) continue; let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; if (at((a[0] + b[0]) / 2 + nx * 2.4, (a[1] + b[1]) / 2 + ny * 2.4) < 0) { nx = -nx; ny = -ny; }
    for (let s = rnd(k) * .8; s < L; s += .55 + rnd(k * 3 + s) * .9) { const x0 = a[0] + (b[0] - a[0]) * s / L, y0 = a[1] + (b[1] - a[1]) * s / L, bed = Math.sin(x0 / 19 + Math.sin(y0 / 13) * 2) + Math.sin(x0 / 47 + y0 / 31 + 2) * .8, q = rnd(k * 7.7 + s * 3.1); if (bed < -.25 && q > .16) continue; const u = .15 + q * 10 % 1 * 1.75, x = x0 + nx * u, y = y0 + ny * u; if (onLanding(x,y) || roadGap(x, y) < 2.4 || pathGap(x, y) < 1.4) continue; const d = at(x, y); if (d < -.2) continue; const v = Math.floor(rnd(k + s * 9) * 3), z = -FALL * Math.min(1, Math.pow(Math.max(0, d) / SLOPE, .72)) - .04, big = (.70 + .75 * rnd(k * 5 + s)) * (bed < -.25 ? .55 : 1); list[v].push([x, y, z, q * 63, [big, big * (.85 + .4 * rnd(s + k)), big]]); const g = .75 + rnd(k + s * 5) * .5; tone[v].push(new THREE.Color().setRGB(g * (1 + .5 * rnd(s * 3 + k)), g, g * .9, THREE.LinearSRGBColorSpace)); } }
  const mat = new Lit({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }); list.forEach((l, i) => { if (l.length) many(K.reeds(i), mat, l, 150, tone[i], false, 90); });
  return { at, mirror:boatMirror(false,-FALL), ...riverFleet({world,Lit,chunks,lowq},FALL), count: list.reduce((s, l) => s + l.length, 0),
    // how high the trees and houses near the river stand, once they are there
    heights(tgrid, blist) { const d = new Uint8Array(MX * MY * 2), cell = (x, y) => [Math.floor((x - X0) / CC), Math.floor((y - Y0) / CC)]; for (const a of tgrid.values()) for (const tr of a) { const [x, y] = tr; if (x < X0 || x > X0 + W || y < Y0 || y > Y0 + H || tr[7] === 0) continue; const h = 8.4 * Math.max(.45, Math.min(1.7, tr[8] || 1)), [i, j] = cell(x, y), r = (tr[7] || 1) > .8 ? 1 : 0; for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) { if (i + u < 0 || j + v < 0 || i + u >= MX || j + v >= MY) continue; const q = ((j + v) * MX + i + u) * 2, w = Math.min(255, h * (u || v ? .72 : 1) / 32 * 255); if (d[q] < w) d[q] = w; } }
      for (const b of blist) { if (!b.pts || b.cx < X0 || b.cx > X0 + W || b.cy < Y0 || b.cy > Y0 + H) continue; const xs = b.pts.map((q) => q[0]), ys = b.pts.map((q) => q[1]), [i0, j0] = cell(Math.min(...xs), Math.min(...ys)), [i1, j1] = cell(Math.max(...xs), Math.max(...ys)); for (let j = Math.max(0, j0); j <= Math.min(MY - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(MX - 1, i1); i++) { const q = (j * MX + i) * 2 + 1, w = Math.min(255, b.h / 110 * 255); if (d[q] < w) d[q] = w; } }
      U.uRc.value = tex(d, MX, MY, THREE.RGFormat); U.uRcOn.value = 1; },
  };
}
