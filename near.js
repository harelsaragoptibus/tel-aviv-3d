import { TREE_SURFACE, BARK, WOOD_NORMAL, LEAF_ROUGH } from './material-detail.js?v=142';
import { seatField } from './hill.js?v=142';
import { uploadInstances, uploadSpan } from './dynamic-buffers.mjs?v=142';
import { notNear, shadowShape } from './casters.mjs?v=142';
// Detail that exists only around the viewer: full tree crowns with trunks and branches, and street-lamp posts.
// Far away the city keeps its light stand-ins; within a short radius of the camera those are swapped for these, so
// the cost follows what is on screen and nothing heavy is built for the whole city up front.
import * as THREE from 'three';
import { matU, MAT_GLSL } from './look.js?v=142';
import { mergeGeometries as mergeG } from 'three/addons/utils/BufferGeometryUtils.js';
import { leafSheet, nearModels, oldModel } from './trees.js?v=142';
import { grows, growTree, formOf, sprayCells, plants } from './grow.js?v=142';

// every piece carries uv: leaves and fronds point into the leaf sheet, wood is marked with a negative u
function mergeGeometries(list) { for (const g of list) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2)); return mergeG(list.map((g) => (g.index ? g.toNonIndexed() : g))); }
export function lampPostGeometry() { // a tapered post, an arm over the road and the lamp head (+x points at the road)
  const col = (g, hex) => { g.deleteAttribute('uv'); const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const post = new THREE.CylinderGeometry(0.055, 0.1, 7.6, 8); post.translate(0, 3.8, 0);
  const base = new THREE.CylinderGeometry(0.14, 0.16, 0.5, 8); base.translate(0, 0.25, 0);
  const arm = new THREE.CylinderGeometry(0.04, 0.045, 1.3, 6); arm.rotateZ(-Math.PI / 2 + 0.16); arm.translate(0.62, 7.62, 0);
  const head = new THREE.BoxGeometry(0.62, 0.1, 0.24); head.translate(1.38, 7.68, 0);
  const lens = new THREE.BoxGeometry(0.44, 0.03, 0.17); lens.translate(1.4, 7.62, 0);
  return mergeGeometries([col(post, 0x8f9498), col(base, 0x70757a), col(arm, 0x8f9498), col(head, 0x5c6166), col(lens, 0xf3efdc)]);
}


// ctx: { world, tgrid, TCELL, lamps: [[x, y, rot]], lowq }. With the picture engine of gfx.js also gather: true, and addFar(mesh) of place.js.
// Phones draw the models of trees.js; desktops the trees of grow.js, whose leaves are shaded by leafLook below.
// ---- shading of the grown trees (desktops)
const COVER = `{ vec2 lq = vLuv * 2048.0, lx = dFdx(lq), ly = dFdy(lq); t.rgb /= max(t.a, 0.08); t.a *= 1.0 + 0.24 * clamp(0.5 * log2(max(max(dot(lx, lx), dot(ly, ly)), 1.0)), 0.0, 6.0); } /* small pictures of leaves neither thin out nor darken */`;
const LEAN = `vec3 fN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(fN, normal) < 0.0) fN = -fN; normal = normalize(normal * 0.8 + fN * 0.4); /* each twig catches the light at its own angle */`;
const LEAF_LIGHT = `#include <lights_fragment_end>
      if (vLuv.x >= 0.0) {
        #ifndef GF_PLACE // gfx.js knows how much sky a place sees and does this itself
          float up = inverseTransformDirection(normal, viewMatrix).y, open = 0.66 + 0.40 * smoothstep(-0.5, 0.9, up); reflectedLight.indirectDiffuse *= open * vec3(0.94, 1.0, 0.86); // inside a crown the light comes from other leaves
        #endif
        reflectedLight.indirectSpecular *= 0.22; reflectedLight.directSpecular *= 0.25; // a crown is no mirror: without this its rim turns pale against the sun
        #if NUM_DIR_LIGHTS > 0 // sun through the leaf, seen from its shaded side
          float bk = max(0.0, -dot(normal, directionalLights[0].direction)), to = max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction));
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.85, 1.05, 0.30) * directLight.color * (0.09 * bk + 0.045 * to * to * to);
        #endif
      }`;
const GATHER_MOVE = `{ float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23, hgt = max(0.0, position.y - 2.2); gfLocal = vec3(sin(uTime * 1.1 + ph + position.y * 0.6) - sin(uTimeP * 1.1 + ph + position.y * 0.6), 0.0, 0.0) * 0.012 * hgt; gfLocal.z = (cos(uTime * 0.9 + ph * 1.3 + position.x * 0.5) - cos(uTimeP * 0.9 + ph * 1.3 + position.x * 0.5)) * 0.01 * hgt; }`;
const leafScan = () => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'tex/scan/leaf.webp?v=80'; }); // scanned leaves; without them the drawn ones do

import { opticalReach, crownDistance, foregroundCrowns } from './local-optics.mjs?v=142';
export async function createNear(ctx) {
  const RW = ctx.lowq ? 40 : 150, /* trees of a closed wood: full crowns only close by */ R = ctx.lowq ? 70 : 300, RL = ctx.lowq ? 120 : 260, RH = ctx.lowq ? 0 : 56, RM = 125; // full models within RH, lighter ones to RM (all the rest on phones), the lightest to R
  const uTime = { value: 0 }, uTimeP = { value: 0 }, fine = !ctx.lowq, scan = fine && await leafScan();
  const uLeaf = { value: leafSheet(scan ? (x, S) => sprayCells(x, S, scan) : null) }, sway = `if (uv.x < 0.0) { float tk = length(instanceMatrix[0].xyz); transformed.xz *= mix(pow(max(tk, 1.0), -0.6), 1.0, smoothstep(1.2, 3.2, position.y)); } /* a trunk does not thicken as fast as its crown spreads */ { float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23, hgt = max(0.0, position.y - 2.2);
        transformed.x += sin(uTime * 1.1 + ph + position.y * 0.6) * 0.012 * hgt; transformed.z += cos(uTime * 0.9 + ph * 1.3 + position.x * 0.5) * 0.01 * hgt; vLuv = uv; }`;
  const leafMat = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }); leafMat.alphaToCoverage = !ctx.lowq;
  if (ctx.lowq) leafMat.userData.leafAtlas = uLeaf;
  leafMat.onBeforeCompile = (sh) => { // leaves are cut from the sheet, let some sun through from behind, and sway a little; trunks wear scanned bark
    Object.assign(sh.uniforms, matU); sh.uniforms.uTime = uTime; sh.uniforms.uTimeP = uTimeP; sh.uniforms.uLeaf = uLeaf;
    sh.vertexShader = 'uniform float uTime, uTimeP; varying vec2 vLuv; varying vec3 vLP; varying vec3 vLN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n ${sway} vLP = position; vLN = normal; ${ctx.gather ? GATHER_MOVE : ''}`);
    sh.fragmentShader = `varying vec2 vLuv; varying vec3 vLP; varying vec3 vLN; uniform sampler2D uLeaf; float lA = 1.0; ${fine ? TREE_SURFACE : ''} ${MAT_GLSL}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vLuv.x >= 0.0) { vec4 t = texture2D(uLeaf, vLuv); ${fine ? COVER : ''} lA = clamp((t.a - 0.45) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0); ${ctx.gather ? 'if (gfF.x > 0.5) { if (lA < gfNoise() * 0.92 + 0.04) discard; lA = 1.0; } else' : ''} if (lA < ${ctx.lowq ? '0.5' : '0.04'}) discard; diffuseColor.rgb *= pow(t.rgb * 1.22, vec3(1.7)); }
      else if (diffuseColor.r > diffuseColor.g * 1.02) { ${fine ? BARK : `float bl = vLP.y > 7.0 ? 13.0 : 11.0; vec3 bw = pow(abs(normalize(vLN)), vec3(4.0)), dx, dy, dz, n1; bw /= bw.x + bw.y + bw.z; mSample(bl, vLP.zy * 0.9, true, dx, n1); mSample(bl, vLP.xz * 0.9, true, dy, n1); mSample(bl, vLP.xy * 0.9, true, dz, n1); diffuseColor.rgb *= dx * bw.x + dy * bw.y + dz * bw.z; ` } /* laid on from the side each face looks to: no smear where limbs fork */ }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n if (vLuv.x >= 0.0) { normal = normalize(vNormal); ${fine ? LEAN : ''} }`)
      .replace('#include <lights_fragment_end>', fine ? LEAF_LIGHT : `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        ${ctx.gather ? 'if (vLuv.x >= 0.0) { float bk = max(0.0, -dot(normal, directionalLights[0].direction)); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.95, 1.15, 0.32) * directLight.color * 0.11 * bk; }' : ''}
        if (vLuv.x >= 0.0) reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.15, 0.5) * directLight.color * 0.10 * pow(max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction)), 3.0) + reflectedLight.directDiffuse * 0.12;
      #endif`)
      .replace('#include <opaque_fragment>', ctx.lowq ? '#include <opaque_fragment>' : '#include <opaque_fragment>\n gl_FragColor.a = lA;' /* phones draw straight to the page: a half clear pixel let its white shine through every leaf edge */);
    if (fine) sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', LEAF_ROUGH)
      .replace('#include <normal_fragment_maps>', WOOD_NORMAL);
  };
  const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  leafDepth.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.uniforms.uLeaf = uLeaf; sh.vertexShader = 'uniform float uTime; varying vec2 vLuv;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n ${sway}`); sh.fragmentShader = 'varying vec2 vLuv; uniform sampler2D uLeaf;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (vLuv.x >= 0.0 && texture2D(uLeaf, vLuv).a < 0.45) discard;'); };
  const field = async (density, CAP) => (await nearModels(density, ctx.yieldBatch)).map((g) => { const m = new THREE.InstancedMesh(g, leafMat, CAP); m.count = 0; m.castShadow = true; m.frustumCulled = false; m.customDepthMaterial = leafDepth; m.receiveShadow = true; m.userData.kind = 'tree-near'; ctx.world.add(m); return m; });
  const mid = fine ? null : await field(0.22, 160), meshes = fine ? [] : mid;
  await ctx.yieldBatch();
  // desktop: each kind, form and weight is a mesh of its own, made when such a tree is first met; its lists grow as needed
  const MODEL = new Map(), BANK = new Map(), wait = []; let job = null;
  const model = (k, f) => { const key = k * 8 + f; if (MODEL.has(key)) return MODEL.get(key); if (job?.key !== key && !wait.some((w) => w[2] === key)) wait.push([k, f, key]); return null; };
  const make = () => { // one step of one model: a tree takes four short steps, not one long one
    if (!job) { const w = wait.shift(); if (!w) return false; job = { key: w[2], steps: grows(w[0]) ? growTree(w[0], w[1]) : oldSteps(w[0]) }; }
    const { done, value } = job.steps.next(); if (done) { MODEL.set(job.key, value); job = null; } return true; };
  function* oldSteps(k) { const o = []; for (const d of [1, 0.3, 0.13]) { o.push(oldModel(k, d)); yield; } return o; }
  const bank = (k, f, lod, need) => { const key = (k * 8 + f) * 3 + lod; let m = BANK.get(key);
    if (!m) { m = new THREE.InstancedMesh(model(k, f)[lod], leafMat, Math.max(8, Math.ceil(need * 1.5))); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.customDepthMaterial = leafDepth; m.userData.kind = 'tree-near'; m.userData.grown = true; /* heavy enough to be culled one by one */ m.setColorAt(0, tint.setRGB(1, 1, 1)); if (lod) notNear(m); if (!lod) shadowShape(m, (pass) => pass === 'near' ? null : model(k, f)[1]); /* not the lightest: its crowns are too thick, and darken the walls beside them */ if (lod) ctx.addFar?.(m); BANK.set(key, m); meshes.push(m); ctx.world.add(m); api.onMesh?.(m); }
    else if (m.instanceMatrix.count < need) { const n = Math.ceil(need * 1.5); m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); }
    return m; };
  function lay(next, D) { // the grown trees: sorted into their lists first, the nearest first, so that they hide the rest
    const S = new Map(), late = []; wait.length = 0;
    for (const tr of [...next].sort((a, b) => D.get(a) - D.get(b))) { const d = D.get(tr), lod = d < RH ? 0 : d > RM ? 2 : 1; let f = grows(tr[2]) ? formOf(tr[0], tr[1]) : 0;
      if (!model(tr[2], f)) { f = [0, 1, 2, 3].find((q) => MODEL.has(tr[2] * 8 + q)); if (f == null) { late.push(tr); continue; } } // another form stands in for a moment
      const key = (tr[2] * 8 + f) * 3 + lod; let a = S.get(key); if (!a) S.set(key, (a = [])); a.push(tr); }
    for (const tr of late) { setTile(tr, true); next.delete(tr); }
    for (const [key, a] of S) { const f = Math.floor(key / 3), m = bank(f >> 3, f & 7, key % 3, a.length); for (const tr of a) place1(m, tr); } }
  const place1 = (m, tr) => { dummy.position.set(tr[0], 0, -tr[1]); dummy.rotation.set(0, tr[9], 0); dummy.scale.set(tr[7], tr[8], tr[7]); dummy.updateMatrix(); m.setMatrixAt(m.count, dummy.matrix); { const t = tr[10] || 1, d = (tr[9] % 1 - 0.5) * 0.14; tint.setRGB(t * (1 + d), t, t * (1 - d)); } m.setColorAt(m.count, tint); m.count++; };
  const postMesh = new THREE.InstancedMesh(lampPostGeometry(), new ctx.Lit({ vertexColors: true }), ctx.lowq ? 200 : 700); postMesh.count = 0; postMesh.castShadow = !ctx.lowq; postMesh.frustumCulled = false; ctx.world.add(postMesh);
  const LC = 64, lgrid = new Map(); for (const l of ctx.lamps) { const k = Math.floor(l[0] / LC) * 100003 + Math.floor(l[1] / LC); let a = lgrid.get(k); if (!a) lgrid.set(k, (a = [])); a.push(l); }
  const dummy = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), tint = new THREE.Color();
  let active = new Set(), fx = 1e9, fy = 1e9, was = true;
  const prevEye=new THREE.Vector3(1e9,0,0), worldEye=new THREE.Vector3();let prevLens=1;
  const setTile = (tr, on) => { const m = tr[5]; if (!m) return; if (on) { dummy.position.set(tr[0], 0, -tr[1]); dummy.rotation.set(0, tr[9], 0); dummy.scale.set(tr[7] * tr[11], tr[8] * tr[12], tr[7] * tr[11]); dummy.updateMatrix(); if(ctx.ground)dummy.matrix.elements[3]=ctx.ground(tr[0],tr[1])*1e-6; m.setMatrixAt(tr[6], dummy.matrix); } else m.setMatrixAt(tr[6], zero); uploadSpan(m.instanceMatrix, tr[6], tr[6] + 1); };
  function refresh(x, y, show) {
    const next = new Set(), D=new Map();
    // camera.position drives the controls on the flat map. The world
    // matrix includes the terrain lift, just like the tree positions.
    if(ctx.camera)prevEye.copy(ctx.camera.position);else prevEye.set(x,0,-y);
    const eye=ctx.camera?.getWorldPosition(worldEye)??prevEye;
    prevLens=opticalReach(ctx.camera);
    if (show) { const c0 = Math.floor((x - R) / ctx.TCELL), c1 = Math.floor((x + R) / ctx.TCELL), d0 = Math.floor((y - R) / ctx.TCELL), d1 = Math.floor((y + R) / ctx.TCELL);
      for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) for (const tr of ctx.tgrid.get(i * 100003 + j) || []) if (tr[5] && tr[7] > 0 && ctx.treeOk(tr) && Math.hypot(tr[0] - x, tr[1] - y) < (tr[3] === 6 ? RW : R)) {
        const distance=crownDistance(tr,eye,ctx.ground?.(tr[0],tr[1])??0,prevLens);
        if(distance>(fine ? 238 : 86))continue;
        D.set(tr,distance);next.add(tr);
      }
      foregroundCrowns(ctx,x,y,eye,prevLens,active,next,D);
    }
    for (const tr of active) if (!next.has(tr)) setTile(tr, true);
    for (const tr of next) if (!active.has(tr)) setTile(tr, false);
    active = next; for (const m of meshes) m.count = 0;
    if (fine) lay(next, D);
    else {
      // A single crowded species can fill its phone batch. Preserve the
      // closest trees even when their grid cells were visited last.
      const order=next.size>mid[0].instanceMatrix.count?[...next].sort((a,b)=>D.get(a)-D.get(b)):next;
      for (const tr of order) {
        const m=mid[tr[2]]||mid[0];
        if(m.count>=m.instanceMatrix.count){setTile(tr,true);active.delete(tr);continue;}
        place1(m,tr);
      }
    }
    for (const m of meshes) { m.visible = m.count > 0; seatField(m); uploadInstances(m); } // only what is drawn is sent
    let n = 0; const cap = postMesh.instanceMatrix.count;
    if (show) { const c0 = Math.floor((x - RL) / LC), c1 = Math.floor((x + RL) / LC), d0 = Math.floor((y - RL) / LC), d1 = Math.floor((y + RL) / LC);
      for (let i = c0; i <= c1 && n < cap; i++) for (let j = d0; j <= d1 && n < cap; j++) for (const l of lgrid.get(i * 100003 + j) || []) { if (n >= cap) break; if (Math.hypot(l[0] - x, l[1] - y) > RL) continue;
        dummy.position.set(l[0], 0, -l[1]); dummy.rotation.set(0, l[2], 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); postMesh.setMatrixAt(n++, dummy.matrix); } }
    postMesh.count = n; seatField(postMesh); uploadInstances(postMesh);
  }
  const api = {
    leafMat, leafDepth, plants: fine ? plants() : null, models: MODEL, busy: () => wait.length + (job ? 1 : 0), onMesh: null, // onMesh(mesh): told of each mesh made later
    // called every frame, so that leaves do not sway by jerks; grows what is still missing
    time(t) { uTime.value = t; }, // twice in a picture does no harm: only drawn() moves the last time on
    drawn() { uTimeP.value = uTime.value; }, // for gfx.js, after a picture: the leaves have been seen where they are now
    grow() { if (fine && make() && !job && (!wait.length || MODEL.size % 5 === 0)) fx = 1e9; }, // one short step in a picture
    async prepare(x, y, tick) { if (!fine) return; refresh(x, y, true); let t = performance.now(); while (make()) if (performance.now() - t > 12) { await tick(); t = performance.now(); } fx = 1e9; refresh(x, y, true); }, // while loading: the trees round the first view
    counts: () => ({ trees: active.size, posts: postMesh.count }),
    tick(x, y, show, t) { if (!fine) uTime.value = t; if (show === was && Math.hypot(x - fx, y - fy) < 9 &&
      (!ctx.camera || !show || (prevEye.distanceToSquared(ctx.camera.position)<81 && Math.abs(prevLens-opticalReach(ctx.camera))<.08))) return; fx = x; fy = y; was = show; refresh(x, y, show); },
    reset() { fx = 1e9; },
  };
  return api;
}
