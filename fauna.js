// The animals of the street: dogs on their leads, street cats, pigeons and hooded crows. One skin per shape (scripts/fauna.mjs), many
// coats, legs that walk in the four-beat order of a real walk. Drawn as instances, only near the viewer, never on phones.
import * as THREE from 'three';
import { uploadInstances } from './dynamic-buffers.mjs?v=143';

const lin = (hex) => new THREE.Color(hex);
// coat: first colour, second colour, pattern (0 plain, 1 pale belly and paws, 2 tabby, 3 patches)
export const DOGS = [['dogFlop', 0xb98548, 0xe6d3b0, 1, 1.02], ['dogPrick', 0x8a5c34, 0xd9bf98, 1, 1], ['dogFlop', 0x1b1816, 0x1b1816, 0, 1.08], ['dogShort', 0xb8733a, 0xeee4d2, 3, .78], ['dogPrick', 0xe9e3d6, 0x3a2d24, 3, .9], ['dogShort', 0xd8cbb4, 0xf0eadf, 1, .62], ['dogFlop', 0xe8d9b8, 0xf2e9d6, 1, 1.12], ['dogPrick', 0x2a2420, 0xa8713c, 1, 1.05], ['dogShort', 0x3a322c, 0x8a7c6c, 1, .66], ['dogFlop', 0x6b4326, 0xe9e2d6, 3, .86]];
export const CATS = [[0xc4742c, 0x8a4516, 2], [0x8d8376, 0x4a4138, 2], [0x1a1716, 0x1a1716, 0], [0xe9e4da, 0x2b2623, 3], [0xe8e1d4, 0xc27a35, 3], [0x7c7f82, 0x5a5d60, 2], [0xa38a68, 0x5c4a35, 2]];
const BIRD = { pigeon: [[0x7f868e, 0x565d66, 4], [0x6d747c, 0x3e444c, 4], [0x8e949a, 0x6a7077, 4], [0x6b5146, 0x8a766b, 4]], crow: [[0x15161a, 0x9a978f, 1]] };
const CAP = { dogFlop: 10, dogPrick: 10, dogShort: 10, catWalk: 8, catSit: 16, catLoaf: 16, pigeon: 60, crow: 14 };

export async function createFauna(ctx) { // { world, Lit, v }
  const [js, bin] = await Promise.all([fetch('mdl/fauna.json' + ctx.v).then((r) => r.json()), fetch('mdl/fauna.bin' + ctx.v).then((r) => r.arrayBuffer())]);
  const M = {}, C = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (const [k, J] of Object.entries(js)) {
    let o = J.o; const g = new THREE.BufferGeometry(), al = (n) => Math.ceil(n / 4) * 4, pos = new Float32Array(J.v * 3), raw = new Int16Array(bin, o, J.v * 4); for (let i = 0; i < J.v; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = raw[i * 4 + a] / 4000; o += al(J.v * 8);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const n = new THREE.InterleavedBuffer(new Int8Array(bin.slice(o, o + J.v * 4)), 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(n, 3, 0, true)); o += J.v * 4; g.setAttribute('aLimb', new THREE.BufferAttribute(new Uint8Array(bin.slice(o, o + J.v * 4)), 4)); o += J.v * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(o, o + J.i * 2)), 1));
    const n1 = CAP[k], gait = new THREE.InstancedBufferAttribute(new Float32Array(n1 * 4), 4), coat = new THREE.InstancedBufferAttribute(new Float32Array(n1 * 4), 4); g.setAttribute('aGait', gait); g.setAttribute('aCoat', coat);
    // Keep the original four-decimal rig dimensions. Each material owns
    // its uniforms, even when drawing another animal leaves the same
    // GL program bound. Body and shadow use the same joint locations.
    const L = J.legs, rig = (...v) => ({value:new THREE.Vector4(...v.map(x=>+x.toFixed(4)))});
    const head = `uniform vec4 faLeg, faBend, faHead;
      attribute vec4 aLimb, aGait, aCoat; varying vec4 vCoat; varying vec3 vObj; varying float vPart;
      vec3 rx(vec3 p, vec2 c, float a){ float s = sin(a), k = cos(a); p.yz -= c; p = vec3(p.x, k * p.y - s * p.z, s * p.y + k * p.z); p.yz += c; return p; }
      vec3 ry(vec3 p, vec2 c, float a){ float s = sin(a), k = cos(a); p.xz -= c; p = vec3(k * p.x + s * p.z, p.y, k * p.z - s * p.x); p.xz += c; return p; }
      vec3 limb(vec3 p, bool dir){ float w = aLimb.y / 255.0, l = aLimb.x; vec2 o = dir ? vec2(0.0) : vec2(1.0);
        if (l > 0.5 && l < 4.5) { bool hind = l > 2.5; float ph = 6.28318 * (aGait.x + (l < 1.5 ? 0.25 : l < 2.5 ? 0.75 : l < 3.5 ? 0.0 : 0.5)), z = hind ? faLeg.x : faLeg.y; float up = max(0.0, sin(ph)), kn = smoothstep(faBend.x, faBend.y, position.y);
          p = rx(p, vec2(faLeg.z, z) * o, (hind ? 0.75 : 0.95) * up * aGait.y * kn); p = rx(p, vec2(faLeg.w, z) * o, 0.42 * cos(ph) * aGait.y * smoothstep(faBend.z, faBend.w, position.y)); }
        else if (l > 5.5) p = rx(p, vec2(faHead.x, faHead.y) * o, aGait.z * w); else if (l > 4.5) p = ry(p, vec2(0.0, faHead.z) * o, aGait.w * w);
        return p; }\n`;
    const vs = (sh, colour) => {
      sh.uniforms.faLeg = rig(L.zh,L.zf,L.knee,L.top);
      sh.uniforms.faBend = rig(L.knee*1.15,L.knee*.8,L.top*1.12,L.top*.72);
      sh.uniforms.faHead = rig(J.neck[0],J.neck[1],J.tail[1],L.top < 5 ? .012 : 0);
      sh.vertexShader = head + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = limb(normal, true);').replace('#include <begin_vertex>', `vec3 transformed = limb(position, false); transformed.y += faHead.w * cos(12.566 * aGait.x) * aGait.y;` + (colour ? ' vCoat = aCoat; vObj = position; vPart = aLimb.z;' : '')); };
    const mat = new ctx.Lit({ roughness: .85 }), size = k.startsWith('dog') ? 1 : k.startsWith('cat') ? 2 : 4;
    mat.onBeforeCompile = (sh) => { vs(sh, true); sh.fragmentShader = `varying vec4 vCoat; varying vec3 vObj; varying float vPart;
      float fH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float fN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fH(i), fH(i + vec3(1,0,0)), f.x), mix(fH(i + vec3(0,1,0)), fH(i + vec3(1,1,0)), f.x), f.y), mix(mix(fH(i + vec3(0,0,1)), fH(i + vec3(1,0,1)), f.x), mix(fH(i + vec3(0,1,1)), fH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n` + sh.fragmentShader.replace('#include <color_fragment>', `
      { vec3 a = vColor, b = vCoat.rgb, p = vObj * ${size.toFixed(1)}; float t = vPart, k = 0.0, near = 1.0 - smoothstep(0.15, 0.5, fwidth(p.x) * 90.0 + fwidth(p.z) * 45.0);
        if (vCoat.w < 0.5) k = 0.0; else if (vCoat.w < 1.5) k = t > 0.5 && t < 3.5 ? 1.0 : 0.35 * smoothstep(0.42, 0.30, p.y); else if (vCoat.w < 2.5) k = smoothstep(0.1, 0.7, sin(p.z * 62.0 + 5.0 * fN(p * 9.0) + abs(p.x) * 14.0)) * smoothstep(0.12, 0.3, p.y) * 0.85; else if (vCoat.w < 3.5) k = smoothstep(0.50, 0.56, fN(p * vec3(6.0, 5.0, 5.0) + a * 40.0)); else k = max(smoothstep(-0.10, -0.42, p.z) * 0.6, step(0.75, sin(p.z * 34.0)) * step(p.z, -0.05) * step(0.4, p.y));
        vec3 c = mix(a, b, k); if (vCoat.w > 1.5 && vCoat.w < 2.5 && t > 0.5 && t < 2.5) c = mix(c, vec3(0.72, 0.66, 0.56), 0.55);
        if (vCoat.w > 3.5 && t > 2.5 && t < 3.5) c = vec3(0.48, 0.13, 0.10); if (t > 6.5) c = mix(vec3(0.05, 0.16, 0.10), vec3(0.17, 0.07, 0.17), fN(p * 14.0));
        c *= 0.86 + near * 0.42 * (fN(p * vec3(150.0, 90.0, 46.0)) - 0.3) + 0.22 * (fN(p * 12.0) - 0.5);
        if (t > 4.5 && t < 5.5) c = vec3(0.022, 0.016, 0.010); else if (t > 5.5 && t < 6.5) c = vec3(0.02, 0.018, 0.018); else if (t > 3.5 && t < 4.5 && ${size < 4 ? 'true' : 'false'}) c *= 0.8;
        diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPart > 4.5 && vPart < 6.5 ? 0.12 : 0.85;'); };
    mat.customProgramCacheKey = () => 'fauna' + size; const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (sh) => vs(sh, false); dm.customProgramCacheKey = () => 'faunad';
    dm.userData.previewDepth = 'fauna';
    const m = (M[k] = new THREE.InstancedMesh(g, mat, n1)); m.customDepthMaterial = dm; m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.setColorAt(0, C); m.userData.ride = 'z'; m.userData.gait = gait; m.userData.coat = coat; ctx.world.add(m);
  }
  return { M, meta: js, reset() { for (const k in M) M[k].count = 0; }, flush() { for (const k in M) { const m = M[k]; m.visible = m.count > 0; if (m.count) { uploadInstances(m, m.userData.gait); uploadInstances({ count: m.count, instanceMatrix: m.userData.coat }); } } },
    // facing: map angle; gait: share of the four-beat cycle, how strong, head up or down, tail to the side
    add(k, x, y, z, facing, s, coat, ph = 0, amp = 0, headUp = 0, tail = 0, roll = 0) { const m = M[k]; if (!m || m.count >= CAP[k]) return false; const n = m.count++; e.set(roll, facing + Math.PI / 2, 0); q.setFromEuler(e); m.setMatrixAt(n, m4.compose(P.set(x, z, -y), q, S.set(s, s, s))); m.setColorAt(n, lin2(coat[0])); const b = lin2(coat[1]); m.userData.coat.setXYZW(n, b.r, b.g, b.b, coat[2]); m.userData.gait.setXYZW(n, ph, amp, headUp, tail); return true; }, BIRD };
}
const memo = new Map(), lin2 = (h) => memo.get(h) || memo.set(h, lin(h)).get(h);
