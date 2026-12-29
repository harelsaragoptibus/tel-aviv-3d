import {bindShape} from './instance-bindings.mjs?v=143';
// Trees beyond the near models: each is one flat card that shows a photograph of our own grown tree of that kind and form, taken from the
// height it is looked at from (four heights, melted into each other). The card carries the way each leaf looks too, so sun, shade and soft
// light fall on it as on the grown tree, and the change to the real model close by is not seen. Two triangles a tree, one mesh a tile.
// The pictures: tex/fartree_*.webp and fartrees.json, made by scripts/trees/far_bake.mjs and far_pack.py from grow.js and trees.js.
import * as THREE from 'three';
import {notNear,forgetCaster} from './casters.mjs?v=143';
import { formOf } from './grow.js?v=143';
const STEP = 4; // the number of the picture rides in the red of the copy's colour: number * STEP + red

export async function loadFarTrees(low) {
  const s = low ? '_s' : '', get = async (n) => createImageBitmap(await (await fetch(`tex/fartree_${n}${s}.webp?v=2`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const [info, colour, normal] = await Promise.all([fetch('fartrees.json?v=2').then((r) => r.json()), get('colour'), get('normal')]);
  const tex = (im) => { const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t; };
  return { info, colour: tex(colour), normal: tex(normal) };
}

export function createFarTrees({ Lit, KIND, pictures, sunDir, gather, low, solid }) { // solid: a shape in the same measures, for clicks
  const { info } = pictures, U = { uLeaf: { value: pictures.colour }, uFn: { value: pictures.normal }, uFk: { value: info.kinds.map((k) => new THREE.Vector3(...k)) }, uFs: { value: sunDir } };
  // The older 28-kind sheets represented a short fan with a scaled tall fan.
  const legacyPalm = info.kinds.length === 28;
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.25); quad.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)); // of a tree, not of the card
  const HEAD = `uniform vec3 uFk[${info.kinds.length}]; varying vec4 vFuv; varying vec3 vFv; varying vec2 vFx; vec3 fTint; float fR;\n`;
  const PLACE = `{ mat4 M = instanceMatrix; float raw = instanceColor.r, code = floor(raw / ${STEP}.0), kd = floor(code / 4.0); fTint = vec3(raw - code * ${STEP}.0, instanceColor.gb); vec3 K = uFk[int(kd + 0.5)];
      float sx = length(M[0].xyz), sy = M[1].y; vec3 mid = vec3(0.0, sy * K.z, 0.0), v = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - M[3].xyz - mid);
      vec2 fl = vec2(v.z, -v.x); float ln = length(fl); fl = ln > 1e-3 ? fl / ln : vec2(1.0, 0.0); vec3 rt = vec3(fl.x, 0.0, fl.y), up = cross(v, rt); float turn = M[0].x < 0.0 ? -1.0 : 1.0;
      float hi = sqrt(pow(sy * K.y * ln, 2.0) + pow(sx * K.x * v.y, 2.0)), wd = sx * K.x; vec3 w = mid + rt * position.x * wd + up * position.y * hi;
      transformed = sx > 1e-4 ? vec3(dot(M[0].xyz, w) / (sx * sx), w.y / sy, dot(M[2].xyz, w) / (sx * sx)) : vec3(0.0); fR = sx;
      float el = clamp((degrees(asin(clamp(v.y, -1.0, 1.0))) - ${info.el[0]}.0) / 26.6, 0.0, 2.999), e = floor(el), id = code * 4.0 + e; vec2 q = vec2(position.x * turn, position.y) * 0.488 + 0.5, S = vec2(${info.cols}.0, ${info.rows}.0);
      vec2 a = vec2(mod(id, S.x), floor(id / S.x)), b = vec2(mod(id + 1.0, S.x), floor((id + 1.0) / S.x)); vFuv = vec4((a + q) / S, (b + q) / S); vFuv.yw = 1.0 - vFuv.yw; vFv = v; vFx = vec2(smoothstep(0.15, 0.85, el - e), turn); }`;
  const CUT = gather ? 'if (gfF.x > 0.5) { if (fT.a < 0.14 + 0.36 * gfNoise()) discard; } else if (fT.a < 0.42) discard;' : 'if (fT.a < 0.38) discard;'; // the gathering of pictures turns a leafy rim into a soft one
  const mat = new Lit({ color: 0xffffff, roughness: 0.92 });
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = HEAD + 'uniform vec3 uFs; varying vec2 vLuv;\n' + sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position;\n ${PLACE} vLuv = vec2(0.5);`).replace('#include <color_vertex>', '')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vColor = fTint; if (!isOrthographic) { vec4 z = projectionMatrix * vec4(mvPosition.xyz + mat3(viewMatrix) * vFv * fR * 0.35, 1.0); gl_Position.z = z.z / z.w * gl_Position.w; } /* the near half of a crown stands before its middle */')
      .replace('vViewPosition = - mvPosition.xyz;', 'vViewPosition = - mvPosition.xyz - mat3(viewMatrix) * uFs * fR * 1.15; /* a card must not lie in its own shadow */')
      .replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\n worldPosition.xyz += uFs * fR * 1.15;\n#endif\n#include <shadowmap_vertex>');
    sh.fragmentShader = 'varying vec4 vFuv; varying vec3 vFv; varying vec2 vFx, vLuv; uniform sampler2D uLeaf, uFn;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      vec2 fU = vFx.x > ${gather ? '(gfF.x > 0.5 ? fract(gfNoise() * 7.13) : 0.5)' : '0.5'} ? vFuv.zw : vFuv.xy; vec2 fDx = dFdx(vFuv.xy), fDy = dFdy(vFuv.xy); /* the choice jumps from pixel to pixel, the size of the picture does not */ vec4 fT = textureGrad(uLeaf, fU, fDx, fDy); ${CUT} diffuseColor.rgb = vColor * fT.rgb * fT.rgb;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { vec3 n = textureGrad(uFn, fU, fDx, fDy).xyz * 2.0 - 1.0; n.x *= vFx.y; vec2 fl = vec2(vFv.z, -vFv.x); fl /= max(length(fl), 1e-3); vec3 rt = vec3(fl.x, 0.0, fl.y); normal = normalize(mat3(viewMatrix) * (rt * n.x + cross(vFv, rt) * n.y + vFv * n.z)); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectSpecular *= 0.22; reflectedLight.directSpecular *= 0.25;
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.85, 1.05, 0.30) * directLight.color * 0.09 * max(0.0, -dot(normal, directionalLights[0].direction));
      #endif`);
  };
  mat.customProgramCacheKey = () => 'fartree|lamp'; if (mat.userData) mat.userData.mirror = false;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform vec3 uFs;\n' + HEAD + sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position;\n ${PLACE.replace(/v = isOrthographic[^;]+;/, 'v = uFs;')}`); /* the card turns its face to the sun */
    sh.fragmentShader = 'varying vec4 vFuv; varying vec2 vFx; uniform sampler2D uLeaf;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (texture2D(uLeaf, vFx.x > 0.5 ? vFuv.zw : vFuv.xy).a < 0.42) discard;'); };
  const ray = new THREE.InstancedMesh(solid, new THREE.MeshBasicMaterial(), 1); ray.count = 0;
  const api = { mat, depth, trees: 0, meshes: 0, dress(tile, world) { // the tile's simple shapes become cards: one mesh for the surveyed trees, one for the guessed ones
    const old = tile.treeMeshes, next = []; if (!old.length) return;
    for (const gen of [false, true]) { const parts = old.filter((m) => !!m.userData.gen === gen), list = []; const n = Math.max(0, ...parts.map((m) => m.userData.list.length)); if (!parts.length) continue;
      for (const m of parts) m.userData.list.forEach((tr, i) => { if (tr[7] > 0 && tr[5] === m && tr[6] === i) list.push([(i + 0.5) / m.userData.list.length, tr]); else if (tr[5] === m && !(tr[7] > 0)) tr[5] = null; }); if (!list.length) continue; list.sort((a, b) => a[0] - b[0]); // any first part of it stays an even sample
      const m = new THREE.InstancedMesh(quad, mat, list.length), M4 = new THREE.Matrix4(), c = new THREE.Color(), rows = list.map((q) => q[1]);
      rows.forEach((tr, i) => { tr[5].getMatrixAt(tr[6], M4); M4.elements[3] = 0; m.setMatrixAt(i, M4); const t = tr[10] || 1, d = ((tr[9] % 1) - 0.5) * 0.14, k = legacyPalm && tr[2] === 28 ? 1 : KIND[tr[2]] && info.kinds[tr[2]] ? tr[2] : 0; c.setRGB((k * 4 + formOf(tr[0], tr[1])) * STEP + t * (1 + d), t, t * (1 - d), THREE.LinearSRGBColorSpace); m.setColorAt(i, c); });
      rows.forEach((tr, i) => { tr[5] = m; tr[6] = i; }); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.userData = { kind: 'tree', shape: 'round', gen, list: rows, card: true }; m.computeBoundingSphere();
      m.raycast = function (r, hits) { ray.instanceMatrix = this.instanceMatrix; ray.count = this.count; ray.matrixWorld.copy(this.matrixWorld); ray.boundingSphere = this.boundingSphere; const a = []; ray.raycast(r, a); for (const h of a) hits.push({ ...h, object: this }); };
      notNear(m); bindShape(m); world.add(m); next.push(m); api.trees += rows.length; api.meshes++; }
    for (const m of old) { forgetCaster(m);world.remove(m); m.dispose(); } tile.treeMeshes = next; },
  count: (n, d) => Math.ceil(n * (low ? (d < 900 ? 1 : d < 1800 ? 0.6 : 0.3) : d < 2600 ? 1 : 0.6)), reach: (d) => (low ? Math.max(1500, d * 1.4) : Math.max(3400, d * 2)) }; // how many of a tile's trees are drawn at this distance, and how far out there are any
  return api;
}
