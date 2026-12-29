// Breakwater stone split along three pairs of bedding planes. Independent
// cuts take off the corners. All LODs sample the same shape at a given seed.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const fr = (v) => v - Math.floor(v), rnd = (n) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453);

export function rockGeometry(k, detail) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3(), planes = [], faces = [];
  const wear = rnd(17.5 * k + .3), bevel = .035 + .115 * wear;
  function cut(x, y, z, distance) {
    const s = 43 * k + planes.length * 4;
    const tilt = i => (rnd(s + i) - .5) * .56;
    const n = new THREE.Vector3(x + tilt(1), y + tilt(2), z + tilt(3)).normalize();
    planes.push({ n, distance });
  }
  for (const sign of [-1, 1]) {
    cut(sign, 0, 0, .66 + .24 * rnd(k * 23 + sign));
    cut(0, sign, 0, .68 + .23 * rnd(k * 23 + sign + 4));
    cut(0, 0, sign, .67 + .25 * rnd(k * 23 + sign + 8));
  }
  for (let i = 0; i < 8; i++) {
    const d = .79 + .29 * rnd(k * 19 + i + .3) - wear * .045;
    cut(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, d);
  }

  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let first = 0, second = 0, face;
    for (const { n, distance } of planes) {
      const t = v.dot(n) / distance;
      if (t > first) {
        second = first;
        first = t;
        face = n;
      } else if (t > second) second = t;
    }
    // Intersect the ray with the nearest face. Ease only the ridge between
    // adjacent planes. Small chips break that ridge at irregular intervals.
    const ridge = Math.max(0, 1 - (first - second) / bevel);
    const r = 1 / (first + .25 * bevel * ridge * ridge);
    const chip = Math.max(0, Math.sin(v.x * 13 + v.z * 9 + k) * Math.sin(v.y * 15 - v.z * 7));
    const broken = .62 * ridge + .38 * Math.max(0, 1 - (first - second) * 5);
    v.multiplyScalar(Math.min(r, 1.12) - (.012 + .059 * broken) * chip);
    p.setXYZ(i, v.x, v.y, v.z);
    const flat = (detail > 1 ? .88 - .35 * wear : .26) * (1 - ridge) * (1 - .42 * chip * broken);
    faces.push([face, r > 1.12 ? 0 : flat]);
  }
  // Pull interior normals toward their fracture planes. Sharing the worn
  // edges keeps both the silhouette and the original indexed mesh budget.
  g.computeVertexNormals();
  const normals = g.attributes.normal;
  faces.forEach(([n, t], i) => {
    v.fromBufferAttribute(normals, i).lerp(n, t).normalize();
    normals.setXYZ(i, v.x, v.y, v.z);
  });
  g.name = 'stones';
  return g;
}

// grain() already supplies the scanned relief on desktop. Add the mineral
// grain only once and let it fade as its pits approach a pixel in size.
export function rockMaterial(mat, sea = -2.4) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = function (sh, renderer) {
    was.call(this, sh, renderer);
    // A fracture runs in the stone's local frame. Its tilt and the colour
    // of the split vary per block and stay fixed through LOD changes.
    const joint = 'varying vec2 vJoint;\n';
    sh.vertexShader = joint + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float sJoint = fract(dot(instanceMatrix[3].xyz, vec3(.317, .711, .571)));
        vJoint = vec2(dot(position, vec3(.58, sJoint - .28, .64)) + .86 * sJoint - .43, sJoint);
      #else
        vJoint = vec2(.7, .5);
      #endif`);
    // Phones use Lambert, whose shader has no roughness stage.
    const lit = sh.fragmentShader.includes('#include <roughnessmap_fragment>');
    const afterColour = lit ? '#include <roughnessmap_fragment>' : '#include <alphamap_fragment>';
    sh.fragmentShader = joint + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float px = length(fwidth(vGW));
        vec3 grit = vec3(mV(vGW.yz * 18.), mV(vGW.xz * 18. + 9.), mV(vGW.xy * 18. + 4.)) - .5;
        vec3 pit = vec3(mV(vGW.yz * 53.), mV(vGW.xz * 53. + 9.), mV(vGW.xy * 53. + 4.)) - .5;
        float fine = 1. - smoothstep(.008, .027, px);
        vec3 relief = mat3(viewMatrix) * (.42 * grit * (1. - smoothstep(.025, .08, px))
          + .58 * pit * fine);
        // Porous faces have scattered dark inclusions and a pale rim.
        float pore = dot(pit, vec3(.42, .27, .31)) + .24 * grit.x;
        diffuseColor.rgb *= 1. + fine * (.17 * smoothstep(.13, .22, pore)
          - .42 * smoothstep(.16, .26, -pore));
        normal = normalize(normal + relief - normal * dot(normal, relief));
      }`)
      .replace(afterColour, `${afterColour}
      {
        float h = vGW.y - (${sea.toFixed(2)}), w = mV(vGW.xz * 1.7) * .35;
        float wet = (1. - smoothstep(.16 + w, .52 + w, h)) * step(-.5, h);
        ${lit ? 'roughnessFactor = mix(.92, .38, wet);' : ''}
        float fleck = mV(vGW.xz * 31. + vGW.y * 23.);
        float bed = mV(vGW.xy * 3.1 + vGW.z * 2.3);
        vec3 mineral = mix(vec3(.75, .73, .69), vec3(1.16, 1.21, 1.39), vJoint.y);
        diffuseColor.rgb *= .84 * mineral * (.83 + .33 * mV(vGW.xz * .9 + vGW.y))
          * (.76 + .48 * bed) * (.72 + .56 * fleck);

        // A shallow, interrupted hairline, antialiased and subpixel faded.
        float line = vJoint.x + .096 * (bed - .5) + .021 * (fleck - .5);
        float footprint = max(.001, fwidth(line));
        float width = .003 + .006 * vJoint.y;
        float fissure = (1. - smoothstep(0., width + footprint, abs(line))) * width / (width + footprint);
        float saltPatch = mV(vGW.xz * 2.3 + 5.);
        diffuseColor.rgb *= 1. - .54 * fissure * (1. - smoothstep(.42, .64, saltPatch));
        vec3 salt = vec3(.62, .59, .50) * dot(diffuseColor.rgb, vec3(.9));
        diffuseColor.rgb = mix(diffuseColor.rgb, salt, .35 * smoothstep(.55, .8, saltPatch) * (1. - wet));
        vec3 weed = mix(vec3(.050, .052, .030), vec3(.075, .105, .028), smoothstep(.35, .7, mV(vGW.xz * 2.1)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * .50, weed, .50 * (1. - smoothstep(.10, .42, h))), wet);
      }`);
  };
  mat.customProgramCacheKey = () => key + '|rock-' + sea;
  return mat;
}
// list: rows of [x, y, height, turn, [size], , tilt, tilt] as in coast.js; each square of ground gets a fine and a coarse copy
export function layStones({ list, colours, chunks, mat, lowq, reach, cell = 60, shadow = true, seed = 0, coarseOnly = false }) {
  const fine = lowq || coarseOnly ? null : [0, 1, 2, 3, 4].map((k) => rockGeometry(k + seed, 5)), rough = [0, 1].map((k) => rockGeometry(k + seed, lowq ? 0 : 1)), o = new THREE.Object3D(), by = new Map();
  list.forEach((q, i) => { const k = Math.floor(q[0] / cell) + '_' + Math.floor(q[1] / cell); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(i); });
  const make = (geo, a, lod) => { if (!a.length) return; const m = new THREE.InstancedMesh(geo, mat, a.length); let sx = 0, sy = 0; a.forEach((i, k) => { const [x, y, h, yaw, s, , rx = 0, rz = 0] = list[i]; o.position.set(x, h, -y); o.rotation.set(rx, yaw, rz); o.scale.set(...s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, colours[i]); sx += x; sy += y; });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.raycast = () => {}; m.visible = false; m.userData.noPhoto = true; chunks.push({ m, x: sx / a.length, y: sy / a.length, reach, ...lod }); };
  for (const a of by.values()) { let cx = 0, cy = 0; for (const i of a) { cx += list[i][0] / a.length; cy += list[i][1] / a.length; } const lod = { cx, cy }; if (fine) fine.forEach((g, k) => make(g, a.filter((i) => i % 5 === k), { ...lod, max: 74 })); rough.forEach((g, k) => make(g, a.filter((i) => i % 2 === k), fine ? { ...lod, min: 74 } : lod)); }
}
