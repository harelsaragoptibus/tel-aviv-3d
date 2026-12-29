// Pictures gathered over time, light by place, metered exposure. Everything here is for desktops; phones keep look.js's plain drawing.
// 1 taa: the camera moves by a part of a pixel each frame and the pictures are laid over each other, following what moved
// 2 place: how much sky each place sees and what its walls and ground throw back (place.js)
// 3 meter: exposure read from the picture, a softer tone curve, and glare round bright things
// Switches: ?gfx=0 turns all off (the old drawing), ?gfx=taa,meter only those; at run time __city.gfx.set({ taa: false }).
// How it hooks in: every built-in shader of three.js passes through the chunks fog_pars_* and fog_*, which carry the motion of each point;
// numbers that all materials share are plain Float32Arrays, because three.js copies vectors and matrices for each material but not those.
import { motionRows } from './motion-rows.mjs?v=142';
import { occlusion } from './occlusion.mjs?v=142';
import * as THREE from 'three';
import { SHADE_GLSL } from './shade.js?v=142';
import { surfU } from './surf.js?v=142';
const Q = new URLSearchParams(location.search).get('gfx');
export const SW = { taa: 1, place: 1, meter: 1, surf: 1, shade: 1, mirror: 1, glass: 1, walls: 1, hide: 1 }; // hide: what stands behind the houses is not drawn (occlusion.mjs) // mirror: invented houses in glass and lacquer; glass: the real ones, once a module hands them over (street)
if (Q != null) for (const k in SW) SW[k] = Q.split(',').includes(k) ? 1 : 0;
export const wanted = Q !== '0';
const F = (n) => new Float32Array(n), U = { gfRe: F(16), gfJ: F(2), gfF: F(4), gfMi: F(1), gfT: F(4) }; // from this view to the last picture; the shift inside the pixel; [gather, frame, place, meter]; soft light: [from walls and ground, from the sky, mirrored sky, how much of its blue is lost]
export const placeU = { gfS: { value: null }, gfB: { value: null }, gfD: { value: null }, gfO: { value: new THREE.Vector4() }, gfK: { value: new THREE.Vector4() } };
export const shadeU = { gfSN: { value: null }, gfSF: { value: null }, gfNM: { value: new THREE.Matrix4() }, gfFM: { value: new THREE.Matrix4() }, gfSK: { value: new THREE.Vector4() } };
export const street = { uniforms: null, glsl: '' }; // a drawing of the real street for glass and lacquer: gfMirror(place, ray, roughness) and mrS, whose w says that it is there. Set before the first shader is made
let on = false;
export function install(renderer) { // once, before anything is compiled
  on = true; const C = THREE.ShaderChunk;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'toon', 'matcap', 'points', 'dashed', 'sprite', 'physical']) if (THREE.ShaderLib[k]) for (const u in U) THREE.ShaderLib[k].uniforms[u] = { value: U[u] };
  C.fog_pars_vertex += `
uniform mat4 gfRe; uniform vec2 gfJ; varying vec3 gfA, gfP; vec3 gfLocal = vec3(0.0); // gfLocal: how far a point moved within its own object since the last picture
#ifdef USE_INSTANCING
attribute vec4 gfM; // how far this copy moved, and 1 + how far it turned (1 where nobody keeps track)
#endif`;
  C.fog_vertex += `
{ vec3 d = vec3(0.0);
#ifdef USE_INSTANCING
  { float t = gfM.w - 1.0; d = gfM.xyz + mat3(instanceMatrix) * gfLocal;
    if (t != 0.0) { vec3 r = mat3(instanceMatrix) * transformed; float c = cos(t), s = sin(t);
      d += r - vec3(c * r.x - s * r.z, r.y, s * r.x + c * r.z); } }
#else
  d = gfLocal;
#endif
  vec4 q = gfRe * (mvPosition - vec4(mat3(viewMatrix) * d, 0.0)); gfP = q.xyw; gfA = vec3(gl_Position.xy - gfJ * gl_Position.w, gl_Position.w); }`;
  C.fog_pars_fragment += `
varying vec3 gfA, gfP; uniform vec4 gfF, gfT; uniform float gfMi;
float gfNoise(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * gfF.y, vec2(0.06711056, 0.00583715)))); }`;
  C.fog_fragment += `
#ifdef OPAQUE
  gfOut.xy = (gfA.xy / gfA.z - gfP.xy / gfP.z) * 0.5;
  #if defined(STANDARD) || defined(PHONG) || defined(LAMBERT)
  gfOut.zw = normal.xy;
  #if defined(GF_MIRROR) || defined(GF_SHORE)
  if(mrMovement>.02) gfOut.z=4.72;
  #endif
  #endif
#endif`;
  C.shadowmap_pars_fragment = '#if defined(GF_PLACE) && defined(USE_SHADOWMAP)\n#define GF_SUN\n#endif\n' + C.shadowmap_pars_fragment + '\n#ifdef GF_SUN\n' + SHADE_GLSL + '\n#endif\n';
  C.lights_fragment_begin = C.lights_fragment_begin.replace('? getShadow( directionalShadowMap[ i ],', `
#ifdef GF_SUN
 ? gfSun( inverseTransformDirection( geometryNormal, viewMatrix ), directionalShadowMap[ i ],
#else
 ? getShadow( directionalShadowMap[ i ],
#endif
`);
  // soft light by place: what the sky gives is counted only as far as the sky is seen, the rest comes from sunlit ground and walls
  C.lights_fragment_maps = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `
#ifdef GF_PLACE
  iblIrradiance += getIBLIrradiance( gfF.z > 0.5 ? normalize( geometryNormal * 0.8 + ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) : geometryNormal );
#else
  iblIrradiance += getIBLIrradiance( geometryNormal );
#endif`);
  C.lights_fragment_end = `
#if defined(GF_PLACE) && defined(RE_IndirectDiffuse) && NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
if (gfF.z > 0.5) { vec3 gN = inverseTransformDirection( geometryNormal, viewMatrix ), gW = cameraPosition - vViewPosition * mat3( viewMatrix ); float gV; vec3 gB; gfAt( gW, gN, gV, gB );
  #ifdef GF_LEAF
  if ( vLuv.x >= 0.0 ) { float gI = 0.42 + 0.58 * smoothstep( -0.5, 0.9, gN.y ); gV *= gI; gB *= gI * vec3( 0.55, 0.62, 0.40 ); } // inside a crown the light comes from other leaves
  #endif
  vec3 gS = directionalLights[ 0 ].color * gfT.x; irradiance = hemisphereLights[ 0 ].skyColor * ( gV + 0.16 * ( 1.0 - gV ) ) * gfT.y + gB * gS;
  #ifdef RE_IndirectSpecular
  iblIrradiance = mix( iblIrradiance, vec3( dot( iblIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * vec3( 1.04, 1.0, 0.95 ), gfT.w ); // pale walls and haze take most of the blue out of a street's shade
  #ifndef GF_LEAF
  { vec3 gR = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ); float rV; vec3 rB; gfAt( gW + gN * 0.5, gR, rV, rB ); float rO = clamp( rV / ( 0.5 + 0.5 * gR.y + 0.08 ), 0.0, 1.0 );
    #ifdef GF_GLASS
    rO = mix( rO, 1.0, fcGlass );
    #endif
    radiance = radiance * mix( rO, 1.0, 0.12 ) + ( rB * gS * RECIPROCAL_PI ) * ( 1.0 - rO ) + ( iblIrradiance * RECIPROCAL_PI ) * 0.14 * ( 1.0 - rO );
  #ifdef GF_PAINT
  if ( gfMi > 0.5 && gR.y < 0.75 && GF_NOMIR ) { // lacquer and car glass: houses of uneven height all round, their windows, trees, and the road below
    float az = atan( gR.z, gR.x ) * 4.3, id = floor( az ), up = gR.y / max( length( gR.xz ), 0.05 ), ln = 0.34 + 0.38 * mGh( id ) , sf = 0.03 + 0.5 * material.roughness; float w = 1.0 - smoothstep( ln - sf, ln + sf, up ); vec3 to = mix( vec3( 0.46, 0.41, 0.34 ), vec3( 0.60, 0.58, 0.53 ), mGh( id + 7.0 ) );
    vec2 g = vec2( fract( az * 3.0 ), fract( up * 9.0 ) ); float wn = smoothstep( 0.2, 0.3, g.x ) * smoothstep( 0.8, 0.7, g.x ) * smoothstep( 0.25, 0.4, g.y ) * smoothstep( 0.85, 0.7, g.y ); to = mix( to, vec3( 0.12 ), wn * 0.75 ); float tr = smoothstep( 0.45, 0.62, mGh( floor( az * 2.0 ) + 3.0 ) ) * ( 1.0 - smoothstep( 0.18, 0.30, abs( up - 0.22 ) + 0.10 * sin( az * 23.0 ) ) ); to = mix( to, vec3( 0.06, 0.085, 0.035 ), tr );
    vec3 sh = gS * ( 0.045 + 0.14 * step( 0.5, fract( ( az + 2.0 ) / 13.5 ) ) ) + iblIrradiance * 0.28; to = mix( vec3( 0.15 ), to, smoothstep( -0.02, 0.05, up ) ); radiance = mix( radiance, to * sh, w ); }
  #endif
  #if defined(GF_MIRROR) && !defined(GF_VEHICLE)
  if ( material.roughness < 0.45 && mrS.w > 0.5 ) { vec4 gM = gfMirror( cameraPosition - vViewPosition * mat3(viewMatrix) + gN * 0.03, gR, material.roughness ); radiance = mix( radiance, gM.rgb, gM.a * ( 1.0 - smoothstep( 0.30, 0.45, material.roughness ) ) ); }
  #endif
  }
  #else
  radiance *= 0.45 * gV;
  #endif
  iblIrradiance *= ( gV + 0.16 * ( 1.0 - gV ) ) * gfT.z;
  #endif
}
#endif
` + C.lights_fragment_end;
  // a second picture beside the colour: motion and the way the surface looks. Every shader must name it, or the card refuses to draw
  const gl = renderer.getContext(), src = gl.shaderSource.bind(gl); gl.shaderSource = (s, t) => { if (t.includes('out highp vec4 pc_fragColor;')) t = t.replace('out highp vec4 pc_fragColor;', 'out highp vec4 pc_fragColor;\nlayout(location = 1) out highp vec4 gfOut;').replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{(?![\s\S]*void\s+main\s*\()/, 'void main() { gfOut = vec4(0.0);'); src(s, t); };
}
export const lively = (k, least = 0.3) => (on ? ` gfOut = vec4(0.0, 0.0, ${(4 + k).toFixed(2)}, step(${least.toFixed(2)}, gl_FragColor.a));` : ''); // the last line of a see-through shader of our own whose picture is not to be gathered: k: how much of each new picture counts
export function moves(mat) { // a shader of our own on copies that ride along: say how it moves
  if (!on) return mat; for (const u in U) mat.uniforms[u] = { value: U[u] }; mat.vertexShader = '#include <fog_pars_vertex>\n' + mat.vertexShader.replace(/(gl_Position = projectionMatrix \* )(modelViewMatrix \* instanceMatrix \* vec4\((\w+), 1\.0\));/, 'vec3 transformed = $3; vec4 mvPosition = $2; $1mvPosition;\n#include <fog_vertex>\n'); mat.fragmentShader = '#include <fog_pars_fragment>\n' + mat.fragmentShader.replace(/\}\s*$/, '\n#include <fog_fragment>\n}'); return mat; }
const PLACE_GLSL = `
#define GF_PLACE
#ifdef GF_MIRROR
#define GF_NOMIR mrS.w < 0.5
#else
#define GF_NOMIR true
#endif
float mGh( float n ){ return fract( sin( n * 12.9898 + 4.1 ) * 43758.5453 ); }
uniform highp sampler3D gfS, gfB, gfD; uniform vec4 gfO, gfK; // sky seen and its side; light thrown back; its side. gfO: corner and side of the box; gfK: height, fade, open ground
void gfAt(vec3 p, vec3 n, out float sky, out vec3 back){
  float hi = smoothstep(0.0, 16.0, p.y); sky = (0.5 + 0.5 * n.y) * mix(0.62, 1.0, hi); back = vec3(0.17, 0.155, 0.13) * (0.75 - 0.45 * n.y) * mix(1.0, 0.45, hi); // beyond the box: a street like any other
  vec3 q = p + n * 1.15 + vec3(0.0, 0.25, 0.0), u = vec3((q.x - gfO.x) / gfO.w, (q.y - gfO.y) / gfK.x, (q.z - gfO.z) / gfO.w); vec2 e = abs(u.xz - 0.5) * 2.0; float f = gfK.y * (1.0 - smoothstep(0.78, 0.97, max(e.x, e.y))) * (1.0 - smoothstep(0.80, 0.98, u.y)); if (f <= 0.001) return;
  u.y = max(u.y, 0.5 / 20.0); vec4 s = texture(gfS, u), b = texture(gfB, u), d =
  #ifdef GF_GROUND
    // Ground only needs the integrated bounce. Leave a texture unit for wet reflections.
    vec4(0.);
  #else
    texture(gfD,u);
  #endif
  float w = max(b.a, 1e-3); s /= w; b.rgb /= w; d /= w;
  float v = clamp(s.x + 2.0 * dot(s.yzw, n), 0.0, 1.0); vec3 k = b.rgb * max(0.25, 1.0 + 2.0 * dot(d.xyz, n) / max(dot(b.rgb, vec3(0.333)), 0.004)); sky = mix(sky, v, f); back = mix(back, k, f); }
`;
// The water has its own Fresnel term and analytic sun. Share the street
// sampler with it without installing the PBR environment term a second time.
export function reflectedShore(sh) {
  if(!on || !SW.glass || !street.uniforms || sh.uniforms.mrT) return;
  Object.assign(sh.uniforms,street.uniforms);
  sh.fragmentShader='#define GF_SHORE\n'+sh.fragmentShader.replace(
    '#include <fog_pars_fragment>','#include <fog_pars_fragment>\n'+street.glsl);
}

export const mirrors = (m) => !!street.uniforms && m && m.userData.mirror !== false && (m.userData.mirror === true || m.roughness < 0.45); // which materials get the real street
export function litPatch(sh, mat) { if (!on || !sh.fragmentShader.includes('#include <lights_fragment_end>') || sh.uniforms.gfS) return; Object.assign(sh.uniforms, placeU, shadeU); sh.fragmentShader = (sh.fragmentShader.includes('float cGl = 0.0;') ? '#define GF_PAINT\n' : '') + (sh.uniforms.uFront ? '#define GF_GLASS\n' : '') + (sh.uniforms.uLeaf ? '#define GF_LEAF\n' : '') + (sh.uniforms.uCarInk || sh.uniforms.danHorizon ? '#define GF_VEHICLE\n' : '') + (sh.uniforms.uWet ? '#define GF_GROUND\n' : '') + PLACE_GLSL + sh.fragmentShader; if (SW.glass && street.uniforms && (mirrors(mat) || sh.uniforms.uFront)) { Object.assign(sh.uniforms, street.uniforms); sh.fragmentShader = '#define GF_MIRROR\n' + sh.fragmentShader.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + street.glsl); } }

// ---- what moves: copies are put into their lists anew every frame, in any order; each finds its own last place, the nearest one.
// The lists themselves change too: models come and go with the distance, and close-visibility.mjs hands the card a shorter list
function tracker(roots) { const T = new Map(), write = motionRows(); let n = 0;
  const wrap = (m, s) => { const f = m.geometry, g = new THREE.BufferGeometry(); // its own shell round the shared corners
    for (const k in f.attributes) if (k !== 'gfM') g.setAttribute(k, f.attributes[k]); g.setIndex(f.index); g.boundingBox = f.boundingBox; g.boundingSphere = f.boundingSphere; for (const q of f.groups) g.addGroup(q.start, q.count, q.materialIndex); g.drawRange = f.drawRange; g.userData = f.userData; g.setAttribute('gfM', s.a); m.geometry = g; };
  const look = (m) => { if (!m.isInstancedMesh || !m.userData.ride || T.has(m) || !m.instanceMatrix.array) return; const cap = m.instanceMatrix.count, a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < cap; i++) a.array[i * 4 + 3] = 1;
    T.set(m, { a, p: new Float32Array(cap * 4), q: new Float32Array(cap * 4), n: 0, v: -1, im: null, live: false, moved: 0 }); };
  const find = (all) => { for (const r of roots()) if (all) r.traverse(look); else for (const g of r.children) { look(g); for (const m of g.children) look(m); } }; // a new model stands near the top of the tree and must be known at once: without its motion it leaves a trail
  return { meshes: T, tick(dt) { if (n % 3 === 0) find(n % 240 === 0); n++; const reach = Math.max(0.6, 40 * Math.min(dt, 0.25)); for (const [m, s] of T) { const im = m.instanceMatrix, e = im.array, c = m.visible ? m.count : 0; if (!c) { s.n = 0; continue; } if (m.geometry.attributes.gfM !== s.a) { if (!m.geometry.attributes.position) continue; wrap(m, s); }
        if (im === s.im && im.version === s.v && c === s.n) {
          if (s.live) {
            const out = s.a.array;
            for (let i = 0; i < c*4; i += 4) {
              out[i] = out[i+1] = out[i+2] = 0;
              out[i+3] = 1;
            }
            s.a.clearUpdateRanges(); s.a.addUpdateRange(0, c * 4); s.a.needsUpdate = true; s.live = false;
          }
          continue;
        }
        const P = s.p, q = s.q, any = write(e, c, P, s.n, q, s.a.array, reach);
        s.p = q; s.q = P; s.n = c; s.v = im.version; s.im = im; s.live = true; if (any) s.moved = n; s.a.clearUpdateRanges(); s.a.addUpdateRange(0, c * 4); s.a.needsUpdate = true; } },
    moving() {
      const result = [];
      for (const [mesh, state] of T) if (state.moved > n - 200) result.push(mesh);
      return result;
    } }; }


export function createGfx(renderer, scene, camera, roots, place, shade, mainView) {
  const HF = THREE.HalfFloatType, vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const pass = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: vs, fragmentShader: 'varying vec2 vUv;\n' + frag, ...o }), V2 = () => ({ value: new THREE.Vector2() }), M4 = () => ({ value: new THREE.Matrix4() }), tex = (t = null) => ({ value: t });
  const target = (type = HF, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(4, 4, { type, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const main = (samples) => { const r = new THREE.WebGLMultipleRenderTargets(4, 4, 2, { type: HF, samples, stencilBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) }); r.texture[1].minFilter = r.texture[1].magFilter = THREE.NearestFilter; return r; };
  let rt = main(SW.taa ? 0 : 4), was = SW.taa; const aoRT = target(THREE.UnsignedByteType, THREE.RedFormat), litRT = target(), hist = [target(), target()], chain = [0, 1, 2, 3, 4, 5].map(() => target()), up = [0, 1, 2, 3, 4].map(() => target()), ex = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  const ao = pass(`uniform highp sampler2D tD; uniform mat4 uP, uPI; uniform vec2 uPx; uniform float uF, uN; // uN: how many looks round about (pace.js)
      vec3 at(vec2 u){ vec4 q = uPI * vec4(vec3(u, texture2D(tD, u).x) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
      void main(){ vec3 p = at(vUv); float z = -p.z; if (z > 3200.0) { gl_FragColor = vec4(1.0); return; }
        vec3 a = at(vUv + vec2(uPx.x, 0.)) - p, b = p - at(vUv - vec2(uPx.x, 0.)), c = at(vUv + vec2(0., uPx.y)) - p, d = p - at(vUv - vec2(0., uPx.y)); vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
        float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uF, vec2(0.06711056, 0.00583715)))) * 6.2831, occ = 0.0, R = mix(1.3, 7.0, smoothstep(30.0, 400.0, z)) + 9.0 * smoothstep(400.0, 1600.0, z); /* from the air: the narrow gaps between houses */ vec2 s = min(R * vec2(uP[0][0], uP[1][1]) * 0.5 / z, vec2(0.12));
        for (int i = 0; i < 10; i++) { if (float(i) >= uN) break; float f = (float(i) + 0.5) / uN, r = f * f * 0.9 + 0.05, t = ang + float(i) * 2.39996; vec3 q = at(vUv + vec2(cos(t), sin(t)) * s * r) - p; float l = length(q); occ += max(0.0, dot(q / max(l, 1e-4), n) - 0.09) * (1.0 - smoothstep(R * 0.6, R * 1.4, l)); }
        gl_FragColor = vec4(vec3(1.0 - clamp(occ / uN * 2.1, 0.0, 0.85) * (1.0 - smoothstep(1500.0, 3200.0, z))), 1.0); }`, { tD: tex(), uP: M4(), uPI: M4(), uPx: V2(), uF: { value: 0 }, uN: { value: 10 } });
  // AO is a scalar on the same pixel grid. Four half-texel taps per axis
  // give [1,2,2,2,1]/8. One centre and two bilinear taps give the same
  // weights at the edges too, with nine reads in place of sixteen.
  const lit = pass(`uniform sampler2D tC, tA; uniform vec2 uPx; void main(){
      float a = 0.0;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 offset = vec2(float(i), float(j)) * (4.0 / 3.0) * uPx;
        a += texture2D(tA, vUv + offset).r * (i == 0 ? 2.0 : 3.0) * (j == 0 ? 2.0 : 3.0);
      }
      a /= 64.0;
      vec3 c = min(texture2D(tC, vUv).rgb, vec3(200.0)); c *= mix(a, 1.0, 0.12 + 0.35 * smoothstep(0.8, 2.5, max(c.r, max(c.g, c.b)))); gl_FragColor = vec4(c, 1.0); }`, { tC: tex(), tA: tex(aoRT.texture), uPx: V2() });
  const taa = pass(`uniform sampler2D tC, tH; uniform highp sampler2D tV, tD; uniform mat4 uFar; uniform vec2 uPx, uJ, uHx, uHistoryPx; uniform float uNew, uEx, uThin; // uPx: a pixel of the drawing, uHx: a pixel of the screen (the drawing may be smaller; the shifts fill in what lies between)
      vec3 Y(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); } vec3 R(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
      vec3 sq(vec3 c){ c *= uEx; return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 un(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.003) / uEx; }
      vec3 old(vec2 u){ vec2 s = 1.0 / uHistoryPx, p = u * s, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2, o = w2 / w; vec2 a = (c - 1.0) * uHistoryPx, b = (c + o) * uHistoryPx, d = (c + 2.0) * uHistoryPx;
        vec4 r = vec4(texture2D(tH, vec2(b.x, a.y)).rgb, 1.0) * (w.x * w0.y) + vec4(texture2D(tH, vec2(a.x, b.y)).rgb, 1.0) * (w0.x * w.y) + vec4(texture2D(tH, b).rgb, 1.0) * (w.x * w.y) + vec4(texture2D(tH, vec2(d.x, b.y)).rgb, 1.0) * (w3.x * w.y) + vec4(texture2D(tH, vec2(b.x, d.y)).rgb, 1.0) * (w.x * w3.y); return max(r.rgb / r.a, 0.0); }
      void main(){ float z = texture2D(tD, vUv).x, zb = z; vec2 at = vUv; for (int i = 0; i < 4; i++) { vec2 o = vUv + vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0) * uPx; float d = texture2D(tD, o).x; if (d < zb) { zb = d; at = o; } }
        vec2 v; if (zb >= 1.0) { vec4 q = uFar * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); v = vUv - (q.xy / q.w * 0.5 + 0.5); } else v = texture2D(tV, at).xy;
        vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0); float ws = 0.0, wm = 0.0; vec2 p0 = vUv / uPx, c0 = floor(p0) + 0.5; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)); vec3 c = sq(texture2D(tC, (c0 + o) * uPx).rgb); vec2 e = c0 + o - uJ - p0; float w = exp(-dot(e, e) * uPx.x * uPx.x / (uHx.x * uHx.x) * 2.29); wm = max(wm, w); sum += c * w; ws += w; c = Y(c); m1 += c; m2 += c * c; }
        vec3 cur = sum / max(ws, 1e-4); vec2 u = vUv - v; if (uNew > 0.5 || u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) { gl_FragColor = vec4(un(cur), 1.0); return; }
        // paint and wires thinner than a pixel are met only by some of the pictures: what was gathered of them may stay, but not where something drives or walks, or just did (kept in the fourth number)
        float own = texture2D(tV, vUv).z - 4.0, go = step(0.0, own); if (zb < 1.0) { vec4 q = uFar * vec4(vec3(at, zb) * 2.0 - 1.0, 1.0); go = smoothstep(0.1, 0.4, length((v - at + (q.xy / q.w * 0.5 + 0.5)) / uPx)); } for (int i = 0; i < 4; i++) go = max(go, 0.88 * texture2D(tH, u + vec2(i < 2 ? -1.5 : 1.5, i % 2 == 0 ? -1.5 : 1.5) * uHx).a);
        float px = length(v / uPx); m1 /= 9.0; vec3 dev = sqrt(max(m2 / 9.0 - m1 * m1, 0.0)) * mix(1.35, 0.9, clamp(px / 4.0, 0.0, 1.0)), h = Y(sq(old(u))), e = h - m1, k; dev += vec3(uThin, uThin * 0.3, uThin * 0.3) * (1.0 - smoothstep(0.02, 0.4, go)); k = abs(e / max(dev, 1e-4)); float f = max(k.x, max(k.y, k.z)); if (f > 1.0) h = m1 + e / f; h = R(h);
        float a = max(mix(0.07, 0.16, clamp(px / 12.0, 0.0, 1.0)) * mix(0.35, 1.0, smoothstep(0.05, 0.6, wm)), own); gl_FragColor = vec4(un(max(mix(h, cur, a), 0.0)), go); }`, { tC: tex(litRT.texture), tH: tex(), tV: tex(), tD: tex(), uFar: M4(), uPx: V2(), uJ: V2(), uHx: V2(), uHistoryPx: V2(), uNew: { value: 1 }, uEx: { value: 1 }, uThin: { value: 0.1 } });
  const down = pass(`uniform sampler2D tC; uniform vec2 uPx; uniform float uK; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0) * uPx; vec3 c = texture2D(tC, vUv + o).rgb; float k = uK > 0.5 ? 1.0 / (1.0 + 0.15 * max(c.r, max(c.g, c.b))) : 1.0; s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }`, { tC: tex(), uPx: V2(), uK: { value: 0 } });
  // A [1,2,1]/4 filter at fractional texel f has four contributions
  // [1-f,2-f,1+f,f]/4. Pair them for the bilinear sampler. Keep f explicit
  // because rounding a pyramid level down need not halve it exactly.
  const rise = pass(`uniform sampler2D tC, tB; uniform vec2 uPx; void main(){
      vec2 p = vUv / uPx, c = floor(p - 0.5) + 0.5, f = p - c;
      vec2 w = 1.0 + 2.0 * f;
      vec2 a = (c - (1.0 - f) / (4.0 - w)) * uPx, b = (c + 1.0 + f / w) * uPx;
      w *= 0.25;
      vec3 s = mix(mix(texture2D(tB, a).rgb, texture2D(tB, vec2(b.x, a.y)).rgb, w.x),
                   mix(texture2D(tB, vec2(a.x, b.y)).rgb, texture2D(tB, b).rgb, w.x), w.y);
      gl_FragColor = vec4(mix(texture2D(tC, vUv).rgb, s, 0.62), 1.0);
    }`, { tC: tex(), tB: tex(), uPx: V2() });
  const meter = pass(`uniform sampler2D tC; uniform highp sampler2D tE; uniform float uDt, uNight; void main(){ float s = 0.0, w = 0.0; for (int i = 0; i < 20; i++) for (int j = 0; j < 10; j++) { vec2 u = (vec2(float(i), float(j)) + 0.5) / vec2(20.0, 10.0); vec3 c = texture2D(tC, u).rgb; float l = clamp(log2(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4)), -9.0, 1.2), k = exp(-dot(u - vec2(0.5, 0.45), u - vec2(0.5, 0.45)) * 3.0); s += l * k; w += k; }
        float l = s / w, want = clamp(mix(-1.02, -1.42, uNight) - l * mix(0.62, 0.45, uNight), -1.4, 2.2); /* a dark street is lifted, but not all the way: night stays night */ float was = texture2D(tE, vec2(0.5)).r, t = uDt < 0.0 ? 1.0 : 1.0 - exp(-uDt * (want < was ? 3.2 : 1.6)); gl_FragColor = vec4(mix(was, want, t), l, 0.0, 1.0); }`, { tC: tex(), tE: tex(), uDt: { value: -1 }, uNight: { value: 0 } });
  const out = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: tex(), tB: tex(), tL: tex(), tE: tex(), uPx: V2(), uMeter: { value: 1 }, uSharp: { value: 1 }, uNight: { value: 0 }, uF: { value: 0 }, uAir: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform float uAir; varying vec2 vUv; uniform sampler2D tC, tB, tL; uniform highp sampler2D tE; uniform vec2 uPx; uniform float uMeter, uSharp, uNight, uF;
      float L(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      float tc(float x){ const float m = 0.24, l = 0.30, c = 1.38, S0 = m + l * 0.8, S1 = m + 0.8 * l; float w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(S0, x), w1 = 1.0 - w0 - w2, C2 = 1.0 / (1.0 - S1); return m * pow(max(x, 0.0) / m, c) * w0 + x * w1 + (1.0 - (1.0 - S1) * exp(-C2 * (x - S0))) * w2; } // straight in the middle, a short toe, a long shoulder
      void main(){ vec3 c = texture2D(tC, vUv).rgb;
        if (uSharp > 0.0) { vec3 a = texture2D(tC, vUv + vec2(uPx.x, 0.)).rgb, b = texture2D(tC, vUv - vec2(uPx.x, 0.)).rgb, d = texture2D(tC, vUv + vec2(0., uPx.y)).rgb, e = texture2D(tC, vUv - vec2(0., uPx.y)).rgb, lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c - (a + b + d + e) * 0.25) * 0.55 * uSharp, lo, hi); }
        vec2 q = vUv - 0.5; float vg = 1.0 - dot(q, q) * 0.22;
        if (uMeter < 0.5) { gl_FragColor = vec4(c * vg, 1.0);
          #include <tonemapping_fragment>
        } else { vec4 E = texture2D(tE, vec2(0.5)); c = mix(c, texture2D(tB, vUv).rgb, mix(0.035, 0.075, uNight)); /* glare */
          float near = log2(max(L(texture2D(tL, vUv).rgb), 1e-4)), gain = clamp((E.g - near) * mix(0.10, 0.08, uNight), -0.3, 0.55); c *= exp2(E.r + gain) * vg; /* the eye settles on each part of the view */
          if (uAir > 0.0) { float lm = L(c), sun = smoothstep(0.16, 0.5, lm), wa = mix(0.25, 1.0, smoothstep(-0.12, 0.12, (c.r - c.b) / max(c.r + c.g + c.b, 1e-4))), lf = smoothstep(0.02, 0.12, (c.g - max(c.r, c.b)) / max(lm, 1e-4)); vec3 air = mix(vec3(1.18, 1.44, 1.86), vec3(1.39, 1.50, 1.48), sun); air = mix(air, vec3(.93, .91, 1.31), lf * wa); c *= mix(vec3(1.0), air, uAir * wa); } /* sunlit walls cream, shade cool, crowns deep */ /* Preserve the warm tints of sunlit stucco. */
          float l = L(c), t = tc(l); vec3 one = vec3(tc(c.r), tc(c.g), tc(c.b)), all = c * (t / max(l, 1e-4)); all = mix(all, vec3(t), smoothstep(0.55, 1.4, l) * (0.5-.19*uAir)); c = clamp(mix(all, one, 0.62-.1*uAir), 0.0, 1.0); gl_FragColor = vec4(c, 1.0); }
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uF, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      }` });
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, qc); };
  const sz = new THREE.Vector2(), unseen = occlusion(renderer, scene, camera), track = tracker(roots), P0 = new THREE.Matrix4(), P1 = new THREE.Matrix4(), prevPV = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(); let f = 0, last = 0, fresh = true, h = 0, ei = 0, cold = 3;
  const halton = (i, b) => { let r = 0, q = 1; while (i > 0) { q /= b; r += q * (i % b); i = Math.floor(i / b); } return r; };
  const preparePicture=()=>{
    // Query setup can reset GL state. Always bind the picture target last.
    if (SW.hide) unseen.hide();
    renderer.setRenderTarget(rt);
  };
  const G = { SW, out: out.uniforms, taa: taa.uniforms, outputScale: 1, scale: 0.8, /* of the screen's pixels each way: the gathering makes up for it */ looks: 10, set(o) { Object.assign(SW, o); if ('surf' in o) surfU.uPOn.value = o.surf && surfU.uPC.value.image.width > 1 ? 1 : 0; fresh = true; }, U, track, place, sunMaps: shade, unseen, night: 0, cloud: 0, reset() { fresh = true; cold = 3; }, get exposure() { const p = new Float32Array(4); renderer.readRenderTargetPixels(ex[ei], 0, 0, 1, 1, p); return [...p]; }, get rt() { return rt; },
    casters() { if (SW.place) place.plan(); shade.plan(SW.shade); return { all: shade.needsAll, ball: SW.place ? place.casters() : null }; }, // asked before the picture: what must not be left out of it, though nobody sees it
    render() { const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now; f++;
      if (was !== SW.taa) { rt.dispose(); rt.depthTexture.dispose(); rt = main(SW.taa ? 0 : 4); was = SW.taa; fresh = true; sz.set(0, 0); }
      renderer.getDrawingBufferSize(sz); const W = Math.max(1,Math.round(sz.x * G.outputScale)), Ht = Math.max(1,Math.round(sz.y * G.outputScale)), sc = SW.taa ? G.scale : 1, w = Math.max(1, Math.round(W * sc)), ht = Math.max(1, Math.round(Ht * sc));
      if (rt.width !== w || rt.height !== ht) {
        for (const r of [rt, aoRT, litRT]) r.setSize(w, ht);
      }
      // The history read target keeps its original texel grid until the
      // gather samples it. Resize the write target alone. On the following
      // frame the two roles swap. No copy pass or extra shader on a size step.
      const history = hist[h], next = hist[h ^ 1];
      if (SW.taa) {
        if (history.width <= 4 || Math.abs(history.width/history.height - W/Ht) >= .02) fresh = true;
        next.setSize(W,Ht);
      }
      if (chain[0].width !== Math.max(2,W >> 1) || chain[0].height !== Math.max(2,Ht >> 1)) {
        let a = W, b = Ht;
        chain.forEach((c, i) => {
          a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
          c.setSize(a, b); if (up[i]) up[i].setSize(a, b);
        });
      }
      if (G.mirror) { G.mirror.on = SW.glass; G.mirror.step(G.night); } const px = [1 / w, 1 / ht]; track.tick(dt); camera.updateMatrixWorld();
      P0.copy(camera.projectionMatrix); P1.copy(camera.projectionMatrixInverse); A.multiplyMatrices(P0, camera.matrixWorldInverse); if (fresh) prevPV.copy(A); B.multiplyMatrices(prevPV, camera.matrixWorld); U.gfRe.set(B.elements); taa.uniforms.uFar.value.multiplyMatrices(B, P1);
      const i = f % 24 + 1, jx = SW.taa ? halton(i, 2) - 0.5 : 0, jy = SW.taa ? halton(i, 3) - 0.5 : 0; U.gfJ[0] = jx * 2 / w; U.gfJ[1] = jy * 2 / ht; U.gfF[0] = SW.taa; U.gfF[1] = SW.taa ? f % 64 : 0; U.gfF[2] = SW.place; U.gfF[3] = SW.meter; { const k = Math.max(G.night, G.cloud * 0.7), m = (a, b) => a + (b - a) * k; U.gfT[0] = m(0.85, 1.35); U.gfT[1] = U.gfT[2] = m(0.72, 1); U.gfT[3] = m(0.19, 0.6); } // by day the shade is deep, as in a photograph
      camera.projectionMatrix.elements[8] -= U.gfJ[0]; camera.projectionMatrix.elements[9] -= U.gfJ[1]; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (SW.place) place.before(track); shade.before(); place.drawn = shade.after; U.gfMi[0] = SW.mirror;
      mainView(preparePicture); unseen.show(); if (SW.hide) { unseen.ask(); renderer.setRenderTarget(rt); } if (place && SW.place) place.after(track);
      const su = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const u = ao.uniforms; u.uP.value.copy(camera.projectionMatrix); u.uPI.value.copy(camera.projectionMatrixInverse); u.uPx.value.set(...px); u.uF.value = U.gfF[1]; u.uN.value = G.looks; u.tD.value = rt.depthTexture; draw(ao, aoRT);
      camera.projectionMatrix.copy(P0); camera.projectionMatrixInverse.copy(P1); lit.uniforms.tC.value = rt.texture[0]; lit.uniforms.uPx.value.set(...px); draw(lit, litRT); let pic = litRT;
      if (SW.taa) { const t = taa.uniforms; t.tV.value = rt.texture[1]; t.tD.value = rt.depthTexture; t.tH.value = fresh ? litRT.texture : history.texture; t.uHistoryPx.value.set(1/history.width,1/history.height); t.uPx.value.set(...px); t.uHx.value.set(1 / W, 1 / Ht); t.uJ.value.set(jx, jy); t.uNew.value = fresh ? 1 : 0; h ^= 1; draw(taa, hist[h]); pic = hist[h]; }
      const o = out.uniforms; if (SW.meter) { let s = pic; chain.forEach((c, k) => { down.uniforms.tC.value = s.texture; down.uniforms.uPx.value.set(0.5 / s.width * 1.6, 0.5 / s.height * 1.6); down.uniforms.uK.value = k === 0 ? 1 : 0; draw(down, c); s = c; }); let b = chain[5]; for (let k = 4; k >= 0; k--) { rise.uniforms.tC.value = chain[k].texture; rise.uniforms.tB.value = b.texture; rise.uniforms.uPx.value.set(1 / b.width, 1 / b.height); draw(rise, up[k]); b = up[k]; }
        meter.uniforms.tC.value = chain[4].texture; meter.uniforms.tE.value = ex[ei].texture; meter.uniforms.uDt.value = cold > 0 ? (cold--, -1) : dt; meter.uniforms.uNight.value = G.night; ei ^= 1; draw(meter, ex[ei]); o.tB.value = up[0].texture; o.tL.value = up[4].texture; o.tE.value = ex[ei].texture; }
      o.tC.value = pic.texture; o.uPx.value.set(1 / W, 1 / Ht); o.uMeter.value = SW.meter; o.uSharp.value = SW.taa; o.uNight.value = G.night; { const a = Math.max(0, Math.min(1, (camera.position.y - 14) / 80)); o.uAir.value = a * a * (3 - 2 * a) * (1 - G.night); } o.uF.value = f % 64; draw(out, null); renderer.shadowMap.autoUpdate = su; prevPV.copy(A); fresh = false; if (G.done) G.done(); } };
  return G; }
