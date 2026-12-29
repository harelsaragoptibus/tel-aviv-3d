// The look of the city: scanned materials, light from the sky, and contact shadows.
// Materials are detail layers: each pixel says how much lighter or darker (and which way the surface leans) than the
// average of the real thing, so a building keeps its own colour and gains the grain of real plaster, concrete or stone.
import * as THREE from 'three';
import { SCANS, surfU, SURF_GLSL } from './surf.js?v=142';

export const LAYER = { asphalt: 0, pavers: 1, slabs: 2, yard: 3, grass: 4, sand: 5, gravel: 6, plaster: 7, concrete: 8, stained: 9, tiles: 10, bark: 11, palm: 12, plane: 13, clean: 14 };
const N = 15;
const blank = (a, b, c) => { const t = new THREE.DataArrayTexture(new Uint8Array([a, b, c, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
export const matU = { uMC: { value: blank(128, 128, 128) }, uMN: { value: blank(128, 128, 230) }, uMOn: { value: 0 }, ...(SCANS ? surfU : {}) };

export const MAT_GLSL = `
uniform sampler2DArray uMC, uMN; uniform float uMOn;
float mH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1., 0.)), f.x), mix(mH(i + vec2(0., 1.)), mH(i + vec2(1., 1.)), f.x), f.y); }
vec3 mDetail(vec4 t){ return pow(t.rgb * 2.0, vec3(2.2)); }
// one material at uv; free = no regular pattern in it, so a second, turned copy can be blended in to hide the repeat
void mSample(float layer, vec2 uv, bool free, out vec3 detail, out vec3 nr){
  vec4 c = texture(uMC, vec3(uv, layer)), n = texture(uMN, vec3(uv, layer));
  if (free) { vec2 u2 = mat2(0.819, 0.574, -0.574, 0.819) * uv * 0.83 + 0.37; float k = smoothstep(0.35, 0.65, mV(uv * 0.55));
    c = mix(c, texture(uMC, vec3(u2, layer)), k); vec4 n2 = texture(uMN, vec3(u2, layer)); n2.xy = (mat2(0.819, -0.574, 0.574, 0.819) * (n2.xy - 0.5)) + 0.5; n = mix(n, n2, k); }
  detail = mix(vec3(1.0), mDetail(c), uMOn); nr = mix(vec3(0.0, 0.0, 0.88), vec3(n.xy * 2.0 - 1.0, n.z), uMOn);
}` + (SCANS ? SURF_GLSL : '');

export async function loadMaterials(lowq, renderer) {
  const S = lowq ? 512 : 1024, bytes = S * S * 4, C = new Uint8Array(N * bytes), R = new Uint8Array(N * bytes);
  // Reuse one scratch canvas, releasing its backing store immediately.
  // Network requests overlap but only one bitmap is decoded at a time.
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d', { willReadFrequently:true });
  const jobs = [];
  for (let i = 0; i < N; i++) for (const kind of ['c','n']) {
    const body = fetch(`tex/${kind}${i}_${S}.webp`).then(r => r.blob());
    body.catch(() => {});
    jobs.push({ body, out:kind === 'c' ? C : R, i });
  }
  try {
    for (const { body, out, i } of jobs) {
      const im = await createImageBitmap(await body, { colorSpaceConversion:'none', premultiplyAlpha:'none' });
      try {
        x.clearRect(0,0,S,S);
        x.drawImage(im,0,0);
        out.set(x.getImageData(0,0,S,S).data, i*bytes);
      } finally { im.close(); }
    }
  } finally { cv.width = cv.height = 0; }
  const tex = (d) => { const t = new THREE.DataArrayTexture(d, S, S, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(lowq ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  matU.uMC.value = tex(C); matU.uMN.value = tex(R); matU.uMOn.value = 1;
}

// ---- drawing with contact shadows: the scene goes to an off-screen picture with its depth, and corners, ledges and the
// foot of every wall are darkened by how closed in they are
export function createPost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) }); // the stencil keeps the flat town out of the Ayalon's channel
  const aoRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const ao = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tD: { value: rt.depthTexture }, uP: { value: new THREE.Matrix4() }, uPI: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } }, vertexShader: vs,
    fragmentShader: `varying vec2 vUv; uniform highp sampler2D tD; uniform mat4 uP, uPI; uniform vec2 uPx;
      vec3 at(vec2 u){ vec4 q = uPI * vec4(vec3(u, texture2D(tD, u).x) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
      void main(){ vec3 p = at(vUv); float z = -p.z; if (z > 900.0) { gl_FragColor = vec4(1.0); return; }
        vec3 a = at(vUv + vec2(uPx.x, 0.)) - p, b = p - at(vUv - vec2(uPx.x, 0.)), c = at(vUv + vec2(0., uPx.y)) - p, d = p - at(vUv - vec2(0., uPx.y));
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
        float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831, occ = 0.0;
        float R = mix(1.3, 7.0, smoothstep(30.0, 400.0, z)); vec2 s = R * vec2(uP[0][0], uP[1][1]) * 0.5 / z; s = min(s, vec2(0.12));
        for (int i = 0; i < 14; i++) { float f = (float(i) + 0.5) / 14.0, r = f * f * 0.9 + 0.06, t = ang + float(i) * 2.39996; vec3 q = at(vUv + vec2(cos(t), sin(t)) * s * r) - p; float l = length(q);
          occ += max(0.0, dot(q / max(l, 1e-4), n) - 0.09) * (1.0 - smoothstep(R * 0.6, R * 1.4, l)); }
        gl_FragColor = vec4(vec3(1.0 - clamp(occ / 14.0 * 2.1, 0.0, 0.85) * (1.0 - smoothstep(500.0, 900.0, z))), 1.0); }` });
  const mixM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: rt.texture }, tA: { value: aoRT.texture }, uPx: { value: new THREE.Vector2() } }, vertexShader: vs,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tC, tA; uniform vec2 uPx;
      void main(){ float a = 0.0; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) a += texture2D(tA, vUv + (vec2(float(i), float(j)) - 0.5) * uPx).r; a /= 16.0;
        vec3 c = texture2D(tC, vUv).rgb; c *= mix(vec3(a), vec3(1.0), 0.12 + 0.35 * smoothstep(0.8, 2.5, max(c.r, max(c.g, c.b)))); // what the sun or a lamp hits directly keeps its light
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.22; gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const sz = new THREE.Vector2();
  return { rt, render() {
    renderer.getDrawingBufferSize(sz); if (rt.width !== sz.x || rt.height !== sz.y) { rt.setSize(sz.x, sz.y); aoRT.setSize(sz.x, sz.y); }
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    ao.uniforms.uP.value.copy(camera.projectionMatrix); ao.uniforms.uPI.value.copy(camera.projectionMatrixInverse); ao.uniforms.uPx.value.set(1 / sz.x, 1 / sz.y); mixM.uniforms.uPx.value.copy(ao.uniforms.uPx.value);
    const su = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    quad.material = ao; renderer.setRenderTarget(aoRT); renderer.render(qs, qc); quad.material = mixM; renderer.setRenderTarget(null); renderer.render(qs, qc); renderer.shadowMap.autoUpdate = su; } };
}
