// Light of the phone edition: time of day, sky with clouds and stars, haze, sea, ground, and one sun with one small shadow map.
import { daylight, weatherState, smooth, cityHour } from './daylight.mjs?v=143';
import { previewSea } from './preview-sea.js?v=143';
import { seaSheet } from './sky.js?v=143';
import { HILL } from './phone-hill.js?v=143';

const DAY = daylight(Date.UTC(2026, 2, 22, 6, 35)).dir; // the fixed day of the full map: a spring morning, the sun still low and warm
// The same light as the full map on a phone (TOD in app.js): colour and strength of the sun, of the sky and of the light from the ground; ACES tone curve.
const TOD = {
  day: { top: 0x3778bf, hor: 0xb6d0e2, sun: [0xffeacc, 4.2], sky: [0xdee4ec, 1.26], gnd: [0xd9cfc0, 1.04], dir: DAY, night: 0, lamps: 0 },
  dusk: { top: 0x46619b, hor: 0xe9c6a8, sun: [0xffb27a, 1.5], sky: [0xf0d8c8, .75], gnd: [0x7a6f74, .75], dir: [-.9, .22, -.3], night: .45, lamps: .6 },
  night: { top: 0x080d1a, hor: 0x232b44, sun: [0x8fa8d8, .4], sky: [0x75799a, 1.3], gnd: [0x6a5642, 1.3], dir: [.4, .8, -.3], night: 1, lamps: 1 },
};

// The haze takes the colour of the sky just above the horizon in the same direction, so that land and sky meet without a line.
export const SKY_GLSL = `
  uniform vec3 uSun, uSunC, uSky, uGnd, uHor, uTop, uGlow; uniform float uNight, uLamps, uFog, uCloud, uTime, uEnvOn; uniform samplerCube uEnv;
  vec3 skyAt(vec3 d) { float k = 1. - exp(-max(d.y, 0.) * 4.6), s = max(dot(d, uSun), 0.), s4 = s * s * s * s; return mix(uHor, uTop, k) + uGlow * (s4 * s4 * .5 + s4 * .16) * (1. - .7 * k); }
  // what is seen in that direction from where the viewer stands: the real street (phone-mirror.js), or only the sky where it was not taken
  vec3 envAt(vec3 d, float rough) { vec3 s = skyAt(vec3(d.x, abs(d.y), d.z)); if (uEnvOn < .5) return s; vec3 e = textureLod(uEnv, d, rough * 6.).rgb; e = pow(e, vec3(2.2)); return e * (1. + .5 * e); }
  vec3 haze(vec3 c, vec3 p, vec3 eye) { vec3 v = p - eye; float d = length(v), f = d * uFog; return mix(c, skyAt(vec3(v.x / d, .012, v.z / d)), 1. - exp(-f * f)); }
  vec3 leafTone(vec3 c) { float g = dot(c, vec3(.3, .59, .11)); return mix(vec3(g), c, .66) * vec3(1.04, .90, .80); }
  float h21(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

// Shadow lookup for every material of the page: four taps with smooth steps between them instead of the seventeen of the library, and a
// soft end where the shadow map ends.
const TAPS = `
  float getShadow( sampler2D m, vec2 size, float bias, float radius, vec4 c ) {
    if (size.x < 2.) return 1.; c.xyz /= c.w; c.z += bias; vec2 e = min(c.xy, 1. - c.xy); float in_ = smoothstep(0., .07, min(e.x, e.y)); if (in_ <= 0. || c.z > 1.) return 1.;
    vec2 t = 1. / size, q = c.xy * size - .5, f = fract(q), u = (floor(q) + .5) * t;
    float a = texture2DCompare(m, u, c.z), b = texture2DCompare(m, u + vec2(t.x, 0.), c.z), d = texture2DCompare(m, u + vec2(0., t.y), c.z), g = texture2DCompare(m, u + t, c.z);
    return mix(1., mix(mix(a, b, f.x), mix(d, g, f.x), f.y), in_); }`;

export function createLight(THREE, { scene, camera, renderer, level, hill }) {
  const chunk = THREE.ShaderChunk; if (!chunk.shadowmap_pars_fragment.includes('getShadowSlow')) chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace('float getShadow(', 'float getShadowSlow(').replace(/#endif\s*$/, TAPS + '\n#endif\n');
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
  const C = () => new THREE.Color(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const U = { uSun: { value: V(0, 1, 0) }, uSunC: { value: C() }, uSky: { value: C() }, uGnd: { value: C() }, uHor: { value: C() }, uTop: { value: C() }, uGlow: { value: C() }, uNight: { value: 0 }, uLamps: { value: 0 }, uFog: { value: .00016 }, uCloud: { value: .25 }, uTime: { value: 0 }, uEnv: { value: null }, uEnvOn: { value: 0 }, uHill: { value: null }, uHillAt: { value: new THREE.Vector4(hill.x0, hill.y0, hill.step, 0) } };
  { const t = new THREE.DataTexture(hill.data, hill.w, hill.h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; U.uHill.value = t; }
  const lit = (extra) => Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), U, extra);

  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(sun, sun.target, hemi); scene.fog = new THREE.FogExp2(0xffffff, U.uFog.value);
  renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.enabled = level < 1; sun.castShadow = level < 1; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0012;
  let bare = false, sx = 1e9, sy = 0, sr = 0, sdir = V();
  // Follow the view in steps, so that a slow pan reuses the same shadow map for many frames.
  function shadows(x, y, dist, force) {
    if (bare || !sun.castShadow) return false; const want = Math.max(165, Math.min(1500, dist * .95)), moved = Math.hypot(x - sx, y - sy) > sr * .22 || want > sr * 1.12 || want < sr * .6;
    if (!moved && !force && sdir.dot(U.uSun.value) > .99997) return false;
    sr = want * 1.05; const texel = sr * 2 / sun.shadow.mapSize.x, cam = sun.shadow.camera; sx = x; sy = y; sdir.copy(U.uSun.value);
    sun.target.position.set(Math.round(x / texel) * texel, 0, -Math.round(y / texel) * texel); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 3000); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    cam.left = cam.bottom = -sr; cam.right = cam.top = sr; cam.near = 3000 - sr * 1.3 - 260; cam.far = 3000 + sr * 1.3 + 60; sun.shadow.bias = -(.35 + texel * .8) / (cam.far - cam.near); cam.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; return true;
  }

  // ---- sky: one triangle behind everything, paid for only where nothing covers it
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const sky = new THREE.Mesh(tri, new THREE.ShaderMaterial({ depthWrite: false, uniforms: { ...U, uInv: { value: new THREE.Matrix4() }, uPx: { value: .001 } },
    vertexShader: `uniform mat4 uInv; varying vec3 vD; void main() { vec4 a = uInv * vec4(position.xy, 1., 1.); vD = a.xyz / a.w; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: `varying vec3 vD; uniform float uPx; ${SKY_GLSL}
      float puffs(vec2 p) { float a = .5 * vnoise(p) + .27 * vnoise(p * 2.13 + 7.1) + .15 * vnoise(p * 4.41 + 3.7) + .08 * vnoise(p * 9.1); return a; }
      void main() { vec3 d = normalize(vD); if (d.y < -cameraPosition.y / 26000.) discard; vec3 c = skyAt(d); float s = max(dot(d, uSun), 0.);
        if (d.y > .004) {
          vec2 p = d.xz / (d.y + .11); p = p * 1.55 + vec2(uTime * .0011, 3.); float n = puffs(p), far = smoothstep(.0, .11, d.y);
          float edge = mix(.66, .26, uCloud), a = smoothstep(edge, edge + .17, n) * far * .93;
          if (a > .01) { float up = puffs(p + normalize(uSun.xz + 1e-4) * .16), l = clamp(.62 + (n - up) * 3.1 - a * .16 * uCloud, 0., 1.);
            vec3 shade = mix(uHor, uTop, .3) * .82 + uGnd * .12, lightc = uSunC * .74 + uHor * .42; c = mix(c, mix(shade, lightc, l) + uGlow * pow(s, 9.) * .6, a * mix(1., .5, uNight)); }
          float st = uNight * (1. - a); if (st > .3) { vec2 g = vec2(atan(d.z, d.x) * 60., d.y * 90.); vec2 i = floor(g), f = fract(g) - .5; float r = h21(i); c += st * step(.965, r) * smoothstep(.13, .0, length(f - .3 * vec2(r * 40. - 39.2, fract(r * 91.) - .5))) * smoothstep(.05, .4, d.y) * .55; }
        }
        float disc = smoothstep(.99982, .99992, dot(d, uSun)); c += uGlow * disc * 9. * (1. - uCloud * .8);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = 900; sky.matrixAutoUpdate = false; scene.add(sky);

  // ---- ground: the small aerial picture; grain up close hides how coarse it is. It writes no depth, so nothing can flicker against it.
  const blank = new THREE.DataTexture(new Uint8Array([201, 193, 170, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const SHADE = `#if NUM_DIR_LIGHT_SHADOWS > 0
      float sunlit() { return getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, 1., vDirectionalShadowCoord[0]); }
      #else
      float sunlit() { return 1.; }
      #endif`;
  const PARS_V = `#include <common>
      ${HILL}
      #include <shadowmap_pars_vertex>`, PARS_F = `#include <common>
      #include <packing>
      #include <shadowmap_pars_fragment>
      ${SKY_GLSL}
      ${SHADE}`, COORD = `
      #if NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(w, 1.);
      #endif`;
  const AIR = `uniform sampler2D uMap; vec3 aerial(vec2 p, out float in_) { vec2 uv = vec2((p.x + 6144.) / 12288., (p.y + 6144.) / 13824.), e = min(uv, 1. - uv); in_ = smoothstep(-.002, .03, min(e.x, e.y)); vec4 t = texture2D(uMap, vec2(clamp(uv.x, .001, .999), clamp(1. - uv.y, .001, .999))); in_ *= smoothstep(.4, 1., t.a); return t.rgb; }
      float grid(vec2 q, float w) { vec2 a = abs(fract(q) - .5), f = fwidth(q); vec2 l = smoothstep(.5 - w - f, vec2(.5 - w * .5), a); return max(l.x, l.y) * (1. - smoothstep(.12, .5, max(f.x, f.y))); }`, uMap = { value: blank };
  const OUT = `#include <tonemapping_fragment>
        #include <colorspace_fragment>`;
  // ---- ground between everything else: worn concrete, earth and dry grass, toned by the small aerial picture. It writes no depth, so nothing can flicker against it.
  const groundMat = new THREE.ShaderMaterial({ lights: true, depthWrite: false, uniforms: lit({ uMap }),
    vertexShader: `${PARS_V}
      varying vec3 vW; void main() { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; w.y += hillUp(vec2(w.x, -w.z)); vW = w; ${COORD}
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 vW; ${AIR}
      ${PARS_F}
      void main() { vec2 p = vec2(vW.x, -vW.z); float in_, d = distance(vW, cameraPosition), k = 1. - smoothstep(500., 2200., d); vec3 a = aerial(p, in_), c = mix(vec3(.36, .335, .29), a * vec3(1.05, 1.1, 1.18), in_ * .92);
        float big = (vnoise(p * .31) - .5) * .6 + (vnoise(p * .07 + 3.7) - .5) * .4; c *= mix(vec3(1.), vec3(.93, .9, .83), smoothstep(.45, .7, vnoise(p * .11 + 21.)));
        c *= 1. + k * (big * .34 + .22 * (vnoise(p * 1.7) - .5) * (1. - smoothstep(120., 500., d)) + .14 * (vnoise(p * 9.) - .5) * (1. - smoothstep(40., 140., d)));
        c *= uSky + uSunC * max(uSun.y, 0.) * sunlit(); c += uLamps * vec3(1., .57, .24) * .006 * (.5 + vnoise(p * .02));
        gl_FragColor = vec4(haze(c, vW, cameraPosition), 1.);
        ${OUT}
      }` });
  // Four plain sheets around the hills, and between them a net of 40 m that follows the ground (160 m when seen from high up).
  const ground = new THREE.Group(), [hx0, hy0, hx1, hy1] = hill.box, FARLAND = 30000, sheet = (x0, y0, x1, y1, g, u, v) => { g = g || new THREE.PlaneGeometry(x1 - x0, y1 - y0, u, v).rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, groundMat); m.position.set((x0 + x1) / 2, 0, -(y0 + y1) / 2); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = -30; ground.add(m); return m; };
  sheet(-FARLAND, -FARLAND, hx0, FARLAND, null, 4, 6); sheet(hx1, -FARLAND, FARLAND, FARLAND, null, 4, 6); sheet(hx0, -FARLAND, hx1, hy0, null, 2, 4); sheet(hx0, hy1, hx1, FARLAND, null, 2, 4);
  const NX = 8, NY = 10, gw = (hx1 - hx0) / NX, gh = (hy1 - hy0) / NY, nets = [32, 8].map((k) => { const g = new THREE.PlaneGeometry(gw, gh, k, k).rotateX(-Math.PI / 2); g.boundingSphere = new THREE.Sphere(V(0, 20, 0), Math.hypot(gw, gh) / 2 + 25); return g; }), net = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) net.push(sheet(hx0 + i * gw, hy0 + j * gh, hx0 + (i + 1) * gw, hy0 + (j + 1) * gh, nets[0]));
  ground.material = groundMat; scene.add(ground);

  // ---- lawns, sand, paving, car parks, pitches, pools and paths: exact outlines from phone/land.bin, one material for all of them
  const landMat = new THREE.ShaderMaterial({ lights: true, depthWrite: false, side: THREE.DoubleSide, uniforms: lit({ uMap, uUnit: { value: .25 } }),
    vertexShader: `${PARS_V}
      attribute vec2 aP, aK; uniform float uUnit; varying vec3 vW; varying vec4 vC; varying float vK; flat varying vec2 vT;
      vec3 hex(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
      void main() { vec3 w = vec3(modelMatrix[3].x + aP.x * modelMatrix[0].x, .01, modelMatrix[3].z - aP.y * modelMatrix[0].x); w.y += hillUp(vec2(w.x, -w.z)); vW = w; float k = aK.x, z = aK.y / 255.; vec3 c; float t, m; // t: pattern 0 grass 1 sand 2 paving 3 asphalt 4 earth 5 water 6 plain; m: how much of the aerial tone
        if (k < 3.) { c = hex(226., 208., 166.); t = 1.; m = .3; }
        else if (k < 10.5) { c = hex(88., 104., 62.); t = 0.; m = .55; } else if (k < 12.5) { c = hex(128., 128., 84.); t = 0.; m = .65; } else if (k < 13.5) { c = hex(134., 142., 84.); t = 0.; m = .6; }
        else if (k < 16.5) { c = hex(104. + 14. * z, 126. + 8. * z, 66.); t = 0.; m = .45; } else if (k < 17.5) { c = hex(142., 146., 98.); t = 0.; m = .5; } else if (k < 18.5) { c = hex(160., 162., 140.); t = 4.; m = .5; }
        else if (k < 30.5) { c = hex(186., 168., 138.); t = 4.; m = .6; } else if (k < 31.5) { c = hex(150., 142., 130.); t = 4.; m = .4; } else if (k < 32.5) { c = hex(200., 172., 128.); t = 4.; m = .2; } else if (k < 33.5) { c = hex(124., 112., 98.); t = 4.; m = 0.; }
        else if (k < 41.5) { c = hex(176., 168., 154.); t = 2.; m = .5; } else if (k < 42.5) { c = hex(84., 84., 87.); t = 3.; m = .12; } else if (k < 43.5) { c = hex(168., 158., 142.); t = 2.; m = .2; } else if (k < 44.5) { c = hex(164., 158., 150.); t = 2.; m = .25; } else if (k < 45.5) { c = hex(122., 82., 74.); t = 3.; m = 0.; }
        else if (k < 50.5) { c = z < .7 ? hex(92., 124., 62.) : z < .85 ? hex(150., 88., 66.) : hex(78., 112., 124.); t = z < .7 ? 0. : 6.; m = z < .7 ? .15 : 0.; } else if (k < 51.5) { c = hex(160., 82., 62.); t = 6.; m = 0.; }
        else if (k < 61.5) { c = hex(172., 166., 154.); t = 2.; m = .3; } else if (k < 70.5) { c = hex(44., 66., 58.); t = 5.; m = 0.; } else { c = hex(72., 168., 196.); t = 5.; m = 0.; }
        vC = vec4(c, m); vT = vec2(t, z); vK = k; ${COORD}
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 vW; varying vec4 vC; varying float vK; flat varying vec2 vT; ${AIR}
      ${PARS_F}
      void main() { vec2 p = vec2(vW.x, -vW.z); float in_, d = distance(vW, cameraPosition), near = 1. - smoothstep(60., 260., d), k = 1. - smoothstep(400., 1800., d); vec3 c = vC.rgb, a = aerial(p, in_);
        c = mix(c, a * (vT.x < .5 ? 1.02 : 1.15), vC.a * in_); float big = (vnoise(p * .31) - .5) * .6 + (vnoise(p * .07 + 3.7) - .5) * .4, fine = 0.;
        if (vT.x < .5) { c *= vec3(.46, .62, .5); fine = big * .42 + ((vnoise(p * 7.) - .5) * .3 + (vnoise(p * 2.1) - .5) * .22) * near; c *= mix(vec3(1.), vec3(1.14, 1.02, .74), smoothstep(.5, .8, vnoise(p * .23 + 2.)) * .6 * k); }
        else if (vT.x < 1.5) { fine = big * .14 + (.05 * sin((p.x * .7 - p.y * 1.9) * 2.2 + vnoise(p * .6) * 5.) + .12 * (vnoise(p * 3.) - .5)) * near; }
        else if (vT.x < 2.5) { fine = big * .2 - .16 * grid(p / 1.2, .035) * near - .1 * grid(p / 6., .012); }
        else if (vT.x < 3.5) { fine = big * .3 + .16 * (vnoise(p * 5.) - .5) * near; }
        else if (vT.x < 4.5) { fine = big * .45 + .2 * (vnoise(p * 3.1) - .5) * near; }
        c *= 1. + fine; vec3 l = uSky + uSunC * max(uSun.y, 0.) * sunlit(); c = c * l + (c * .5 + .02) * uLamps * vec3(1., .6, .28) * (vT.x > 1.5 && vT.x < 3.5 ? .16 : .03) * (.4 + 1.2 * vnoise(p * .05));
        if (vT.x > 4.5 && vT.x < 5.5) { vec3 v = (cameraPosition - vW) / d; vec2 s = vec2(vnoise(p * .6 + uTime * .4) - .5, vnoise(p * .55 - uTime * .33 + 7.) - .5) * .09 * k; vec3 r = reflect(-v, normalize(vec3(s.x, 1., s.y))); r.y = abs(r.y); c = mix(c, envAt(r, .05), min(.8, .04 + .96 * pow(1. - max(v.y, 0.), 5.))) + uGlow * pow(max(dot(r, uSun), 0.), 120.) * .8; }
        gl_FragColor = vec4(haze(c, vW, cameraPosition), 1.);
        ${OUT}
      }` });

  // ---- sea: the colours of the full map (coast.js): depth from the distance to the waterline, clear over sand, turquoise, deep blue; swell, foam on the beach, the sky at a low angle, a path of light under the sun
  const shore = { uShore: { value: blank }, uXc: { value: null }, uOn: { value: 0 }, uS0: { value: new THREE.Vector4() }, uS1: { value: new THREE.Vector4() } };
  const seaMat = new THREE.ShaderMaterial({ depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...shore },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform highp sampler2D uShore, uXc; uniform float uOn; uniform vec4 uS0, uS1; // Y0, metres a row, U0, corners of the line;  rows, columns, half the rows, width of one of three pictures side by side
      ${SKY_GLSL}
      float line(float y) { float q = clamp((y - uS0.x) / (uS0.y * 25.), 0., uS0.w - 1.001); int i = int(q); return mix(texelFetch(uXc, ivec2(i, 0), 0).r, texelFetch(uXc, ivec2(i + 1, 0), 0).r, fract(q)); }
      vec3 shoreAt(vec2 p, float xc) { float k = (p.y - uS0.x) / uS0.y - .5, c = (p.x - xc - uS0.z) / uS0.y - .5; if (uOn < .5 || k < 0. || k > uS1.x - 1. || c < 0.) return vec3(-99., .5, 1.); if (c > uS1.y - 1.) return vec3(-12.8, 0., 0.);
        float t = step(uS1.z - .5, k), v = (k - t * (uS1.z - 1.) + .5) / (uS1.z + 1.), u = c + 1.5 + t * (uS1.y + 2.), W = uS1.w; float e = smoothstep(0., 24., c);
        float d = textureLod(uShore, vec2(u / (W * 3.), v), 0.).r * 255., g = textureLod(uShore, vec2((u + W) / (W * 3.), v), 0.).r, b = textureLod(uShore, vec2((u + W * 2.) / (W * 3.), v), 0.).r; return vec3(d > 124. ? 12. + pow((d - 124.) / 9.5, 2.) : (d - 64.) / 5., mix(.5, g, e), mix(1., b, e)); }
      void main() { vec2 p = vec2(vW.x, -vW.z); float r = distance(vW, cameraPosition), xc = line(p.y), t = uTime; vec3 v = (cameraPosition - vW) / r, S = shoreAt(p, xc); float off = max(0., xc - p.x), dS = S.x < -90. ? max(off, 30.) : mix(max(S.x, 0.), max(off, S.x), smoothstep(95., 195., S.x)), open = S.x < -90. ? 1. : S.z;
        float k = 1. - smoothstep(300., 2600., r), k2 = 1. - smoothstep(90., 600., r), basin = (vnoise(p * .0021 + .4) - .5) * .5 + (vnoise(p * .006) - .5) * .35;
        float bed = (S.y - .5) * (1. - smoothstep(100., 170., dS)), depth = max(dS, min(off * .6, 190.) * smoothstep(50., 165., off)) * (1. + basin * .5); depth = mix(depth, off, smoothstep(235., 300., off));
        float D = max(.05, .034 * depth + .04 * max(0., depth - 55.)), way = D * (1. + 1. / sqrt(1. - (1. - v.y * v.y) * .56)), weed = smoothstep(.05, .3, -bed);
        vec3 deep = vec3(.0036, .057, .125) * (1. + basin * .79) * 1.5, c = mix(vec3(.275, .215, .138), vec3(.44, .375, .245), smoothstep(.02, .42, D)) * mix(vec3(1.), vec3(.17, .23, .16), weed);
        vec3 veil = mix(vec3(.018, .12, .122), deep, smoothstep(2.2, 12.5, D)); veil = mix(veil, vec3(.1, .185, .14), .62 * exp(-D * 1.15)); veil *= mix(vec3(.8, .92, .72), vec3(1.), open) * (1. - .3 * weed);
        c = c * exp(-vec3(.5, .15, .125) * way * mix(1.5, 1., open)) + veil * (1. - exp(-.8 * way));
        // waves: three sizes of ripple, each gone before it is smaller than a pixel
        vec2 a = p * .16 + vec2(t * .3, t * .1), b = p * .055 + vec2(t * .14, -t * .05), e = p * vec2(.62, .4) + vec2(-t * .5, t * .4), g = p * vec2(1.7, 1.05) + vec2(-t * .9, t * .35); float px = length(fwidth(p)), n4 = vnoise(g), n1 = vnoise(b), n2 = vnoise(a), n3 = vnoise(e);
        vec2 s = vec2(vnoise(b + vec2(.35, 0.)) - n1, vnoise(b + vec2(0., .35)) - n1) * .07 * (1. - smoothstep(3., 12., px)) + vec2(vnoise(a + vec2(.35, 0.)) - n2, vnoise(a + vec2(0., .35)) - n2) * .13 * (1. - smoothstep(1., 4.5, px)) + vec2(vnoise(e + vec2(.35, 0.)) - n3, vnoise(e + vec2(0., .35)) - n3) * .17 * (1. - smoothstep(.3, 1.4, px)) + vec2(vnoise(g + vec2(.35, 0.)) - n4, vnoise(g + vec2(0., .35)) - n4) * .15 * (1. - smoothstep(.12, .5, px)); s *= mix(.35, 1., open);
        float rough = smoothstep(.5, 9., px); vec3 n = normalize(vec3(-s.x, 1., s.y)); float up = max(dot(n, v), 0.), f = (.02 + .98 * pow(1. - up, 5.)) * mix(1., .34, rough) * (.72 + .28 * smoothstep(.08, .44, v.y)); vec3 l = reflect(-v, n); l.y = abs(l.y) + .16 * rough; l = normalize(l);
        c *= uSky * 1.05 + uSunC * max(uSun.y, 0.) * .95; c = mix(c, skyAt(l), min(f, .8)); c += uGlow * pow(max(dot(l, uSun), 0.), mix(260., 60., rough)) * mix(1.6, .5, rough) * (1. - .8 * uNight);
        if (dS < 60. && S.x > -90.) { float w = dS / 14. + .43 * (vnoise(p * .034) - .5) + .13 * (vnoise(p * .13 + 9.) - .5) + t * .2, q = fract(w + .3) - .3, zone = (1. - smoothstep(19., 48., dS)) * smoothstep(.2, 3., dS) * smoothstep(.34, .92, open), run = smoothstep(.34, .7, vnoise(vec2(p.y * .046, mod(floor(w + .3), 2.) * 5.7)) + .2 * (1. - smoothstep(5., 28., dS)));
          float foam = zone * run * smoothstep(-.12, .0, q) * exp(-max(q, 0.) * 6.) * (.55 + .6 * vnoise(p * .9 + t * .3)); foam = max(foam, smoothstep(3.4, .3, dS + 1.6 * sin(t * .5 + p.y * .05)) * mix(.25, .8, open) * (.4 + .8 * vnoise(p * .6))); c = mix(c, vec3(.78, .8, .8) * (uSky * 1.1 + uSunC * max(uSun.y, .1)), clamp(foam * .8, 0., .85)); }
        c += uLamps * vec3(1., .6, .3) * .035 * exp(-dS / 90.) * uNight * (.4 + .9 * n2);
        gl_FragColor = vec4(haze(c, vW, cameraPosition), 1.);
        ${OUT}
      }` });
  const sea = previewSea(false); for (const m of sea.children) m.material.dispose(); sea.children[1].geometry.dispose(); sea.children[1].geometry = seaSheet(-8800); const thinSea = sea.children[0].geometry; for (const m of sea.children) { m.material = seaMat; m.renderOrder = -18; /* over the ground of every part, which is painted without depth */ m.position.y = 0; m.frustumCulled = false; } scene.add(sea);

  // The exact ground arrives a moment after the first picture, unpacked by phone-tile-worker.js; the thin sea outline above serves until then.
  const landMeshes = []; function land(d, trimmed) {
    for (const q of d.parts) { const g = new THREE.BufferGeometry(), own = (x) => { x.onUploadCallback = function () { this.array = null; }; return x; };
      if (q.name === 'sea') { const P = new Float32Array(q.nv * 3); for (let i = 0; i < q.nv; i++) { P[3 * i] = q.P[2 * i] * q.unit; P[3 * i + 1] = q.P[2 * i + 1] * q.unit; } g.setAttribute('position', own(new THREE.BufferAttribute(P, 3))); g.setIndex(own(new THREE.BufferAttribute(q.I, 1))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14000); const m = sea.children[0]; if (m.geometry !== thinSea) m.geometry.dispose(); m.geometry = g; continue; }
      g.setAttribute('aP', own(new THREE.BufferAttribute(q.P, 2))); g.setAttribute('aK', own(new THREE.BufferAttribute(q.K, 2))); if (!trimmed) g.setIndex(own(new THREE.BufferAttribute(q.I, 1))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), (q.r + 45) / q.unit);
      const m = new THREE.Mesh(g, landMat); trimmed?.(m, q); m.position.set(q.x, 0, -q.y); m.scale.setScalar(q.unit); m.updateMatrix(); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = q.name === 'under' ? -28 : q.name === 'top' ? -17 : -22; landMeshes.push(m); scene.add(m); }
    // stones of the breakwaters and the boats of the harbours: simple bodies, one draw each
    const put = (g, mat, n, set) => { const m = new THREE.InstancedMesh(g, mat, n), o = new THREE.Object3D(), c = C(); for (let i = 0; i < n; i++) { set(o, c, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); } m.computeBoundingSphere(); m.userData.all = m.instanceMatrix.array.slice(); m.userData.off = new Uint8Array(n); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; landMeshes.push(m); scene.add(m); return m; }, r1 = (i) => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
    const st = d.stones, bt = d.boats, stone = new THREE.MeshLambertMaterial({ flatShading: true }), hull = new THREE.MeshLambertMaterial({ vertexColors: true });
    put(new THREE.OctahedronGeometry(1.15, 0), stone, st.length / 2, (o, c, i) => { const s = 1.5 + 1.3 * r1(i); o.position.set(st[2 * i] / 10 + r1(i + .3) * 2 - 1, s * .28, -st[2 * i + 1] / 10 + r1(i + .6) * 2 - 1); o.rotation.set(r1(i + .1) * 6, r1(i + .2) * 6, 0); o.scale.set(s * 1.15, s * .8, s); c.setHex(0x9b9284).multiplyScalar(.62 + .5 * r1(i + .8)); }).castShadow = false;
    { const P = [], K = [], box = (x0, x1, w0, w1, y0, y1, r, g, b) => { const v = [[x0, y0, -w0], [x1, y0, -w1], [x1, y0, w1], [x0, y0, w0], [x0, y1, -w0], [x1, y1, -w1], [x1, y1, w1], [x0, y1, w0]]; for (const f of [[4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]]) for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[f[i]]); K.push(r, g, b); } };
      box(-.5, .12, .13, .15, 0, .11, .86, .88, .9); box(.12, .5, .15, .01, 0, .13, .86, .88, .9); box(-.5, .1, .1, .12, .112, .114, .42, .3, .2); box(-.18, .14, .085, .07, .11, .19, .93, .93, .92); box(-.02, 0, .006, .006, .1, 1.15, .8, .8, .8); box(-.38, 0, .02, .02, .26, .3, .1, .2, .4);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); put(g, hull, bt.length, (o, c, i) => { const [x, y, a, L] = bt[i], l = Math.max(5, L > 60 ? L / 10 : L); o.position.set(x, .1, -y); o.rotation.set(0, a * Math.PI / 180, 0); o.scale.set(l, bt[i][4] ? l * .5 : l, l); c.setScalar(.85 + .15 * r1(i)); }); }
    const S = d.shore, xc = new THREE.DataTexture(new Float32Array(S.xc), S.xc.length, 1, THREE.RedFormat, THREE.FloatType); xc.needsUpdate = true; shore.uXc.value = xc; shore.uS0.value.set(S.Y0, S.RW, S.U0, S.xc.length); shore.uS1.value.set(S.rows, S.cols, S.h, S.W); shore.uOn.value = shore.uShore.value === blank ? 0 : 1;
  }
  // Where a closer view has its own stones and boats, these step aside.
  function yield_(all_, near_ = all_) { for (const m of landMeshes) { if (!m.isInstancedMesh) continue; const taken = m.material.vertexColors ? all_ : near_; /* the middle view has the boats, not the stones */ const { all, off } = m.userData, a = m.instanceMatrix.array; let changed = false; for (let i = 0, k = 0; i < off.length; i++, k += 16) { const t = taken(all[k + 12], -all[k + 14]) ? 1 : 0; if (t !== off[i]) { off[i] = t; changed = true; for (let q = 0; q < 12; q++) a[k + q] = t ? 0 : all[k + q]; } } if (changed) m.instanceMatrix.needsUpdate = true; } }
  const depths = (img) => { const t = new THREE.Texture(img); t.format = THREE.RedFormat; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.unpackAlignment = 1; t.needsUpdate = true; shore.uShore.value = t; if (shore.uXc.value) shore.uOn.value = 1; return t; };

  // ---- rain: thin streaks in a box that travels with the eye, one draw, only while it rains
  const RN = 420, rg = new THREE.BufferGeometry(), rp = new Float32Array(RN * 6); for (let i = 0; i < RN; i++) { const h = (k) => { const v = Math.sin(i * 91.7 + k * 13.1) * 43758.5; return v - Math.floor(v); }, x = h(1), y = h(2), z = h(3); rp.set([x, y, z, x + 2, y, z], i * 6); } rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const uRain = { value: 0 }, drops = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uRain },
    vertexShader: `uniform float uTime; varying float vA; void main() { float tail = step(1.5, position.x); vec3 q = vec3(position.x - tail * 2., position.y, position.z), B = vec3(26., 18., 26.); float v = 13. + 5. * fract(q.x * 91.); vec3 w = q * B; w.y -= uTime * v; w.x += uTime * 1.6; w = mod(w - cameraPosition, B) - B * .5; w.y += tail * .75; w.x -= tail * .09; vA = 1. - smoothstep(5., 13., length(w)); gl_Position = projectionMatrix * viewMatrix * vec4(w + cameraPosition, 1.); }`,
    fragmentShader: 'uniform vec3 uSky, uSunC; uniform float uRain; varying float vA; void main() { gl_FragColor = vec4(vec3(.75, .8, .86) * (.35 + length(uSky)), vA * .34 * uRain);\n#include <colorspace_fragment>\n }' })); drops.frustumCulled = false; drops.visible = false; drops.renderOrder = 940; scene.add(drops);
  // Is there open sea in the picture, near enough to see it move? Asked by phone.js a few times a second.
  const line = (y) => { const x = shore.uXc.value, S = shore.uS0.value; if (!x) return -1e9; const a = x.image.data, q = Math.max(0, Math.min(a.length - 1.001, (y - S.x) / (S.y * 25))), i = Math.floor(q); return a[i] + (a[i + 1] - a[i]) * (q - i); };

  // ---- state
  let fog = .0001, mode = 'now', weather = null, showWeather = true; const a = C(), b = C(), mix = (x, y, k) => a.set(x).lerp(b.set(y), k).getHex(), mixS = (p, q, k) => [mix(p[0], q[0], k), p[1] + (q[1] - p[1]) * k];
  const blend = (p, q, k) => ({ top: mix(p.top, q.top, k), hor: mix(p.hor, q.hor, k), sun: mixS(p.sun, q.sun, k), sky: mixS(p.sky, q.sky, k), gnd: mixS(p.gnd, q.gnd, k) });
  function now() { const q = daylight(), T = blend(blend(TOD.night, TOD.dusk, q.twilight), TOD.day, q.day); T.sun = [T.sun[0], (TOD.dusk.sun[1] + (TOD.day.sun[1] - TOD.dusk.sun[1]) * q.day) * q.direct + TOD.night.sun[1] * q.moon]; T.dir = q.dir; T.night = q.night; T.lamps = q.lamps; T.glow = q.direct + .05 * q.moon; return T; }
  // Between the houses a street throws light back into its own shade; seen from above the roofs less of it (streetBounce in app.js)
  const base = { sun: C(), sky: C(), gnd: C() }; let filled = -1, below = 0; function fill() { const f = (1 - U.uNight.value) * (1 - .88 * smooth(18, 148, camera.position.y - below)); if (Math.abs(f - filled) < .01) return; filled = f; U.uSunC.value.copy(base.sun).multiplyScalar(1 - .086 * f); U.uSky.value.copy(base.sky).multiplyScalar(1 + .22 * f); U.uGnd.value.copy(base.gnd).multiplyScalar(1 + .30 * f); sun.color.copy(U.uSunC.value); hemi.color.copy(U.uSky.value); hemi.groundColor.copy(U.uGnd.value); }
  const live = () => showWeather && mode === 'now'; // the chosen hours show a clear sky; 'now' shows the weather of now
  function apply() {
    const T = mode === 'now' ? now() : TOD[mode], w = weatherState(live() ? weather : null), o = smooth(.15, 1, w.cloud), kc = o * (1 - T.night), grey = C().set(0x98a5b1).multiplyScalar(.86 - .25 * w.rain);
    U.uSun.value.set(...T.dir).normalize(); U.uTop.value.set(T.top).lerp(grey, kc * .93); U.uHor.value.set(T.hor).lerp(grey, kc * .81);
    base.sun.set(T.sun[0]).lerp(b.set(0xe7eef3), kc * .62).multiplyScalar(T.sun[1] / Math.PI * (1 - .91 * o)); base.sky.set(T.sky[0]).lerp(b.set(0xdce6f2), kc * .5).multiplyScalar(T.sky[1] / Math.PI * (1 + .42 * o)); base.gnd.set(T.gnd[0]).lerp(b.set(0x878888), kc * .62).multiplyScalar(T.gnd[1] / Math.PI * (1 + .42 * o)); U.uGlow.value.set(T.sun[0]).multiplyScalar((T.glow ?? (T.night === 1 ? .05 : 1)) * (1 - .97 * o) * (T.night > .2 && T.night < 1 ? .85 : .5));
    U.uNight.value = T.night; U.uLamps.value = T.lamps; U.uCloud.value = weather && live() ? .28 + .72 * w.cloud : .28; fog = .0001 + .00005 * o + .00022 * w.rain + .00003 * T.night; U.uLate.value = mode === 'now' ? smooth(21.5, 25, (cityHour() + 18) % 24 + 6) : 0;
    // the same light for the materials of the other parts
    sun.intensity = hemi.intensity = Math.PI; scene.fog.color.copy(U.uHor.value); filled = -1; fill();
  }
  U.uLate = { value: 0 }; apply();
  return { SKY: SKY_GLSL, U, lit, PARS_V, PARS_F, COORD, sun, shadows, apply, HILL, hill, ground, sea, sky, uMap, shore, get mode() { return mode; }, get rain() { return live() ? weatherState(weather).rain : 0; },
    set(m) { mode = TOD[m] ? m : 'now'; apply(); }, setWeather(w, on) { weather = w; showWeather = on; apply(); },
    land, depths, yield: yield_, clearLand(forget) { for (const m of landMeshes) { forget?.(m); scene.remove(m); m.geometry.dispose(); m.dispose?.(); } landMeshes.length = 0; { const m = sea.children[0]; if (m.geometry !== thinSea) { m.geometry.dispose(); m.geometry = thinSea; } } shore.uOn.value = 0; shore.uShore.value = blank; uMap.value = blank; if (shore.uXc.value) shore.uXc.value.needsUpdate = true; blank.needsUpdate = true; }, wet: (x, y) => x < line(y) - 4, landMeshes, seaMat, bytes: () => landMeshes.length ? 7e6 : 0, picture(t) { uMap.value = t; }, noShadows() { if (bare) return; bare = true; if (!sun.castShadow) return; sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(1, 1); /* the lookup answers at once: no program has to be made again */ },
    frame(now, dist, up = 0) { below = up; fill(); const g = nets[dist > 3500 ? 1 : 0]; const e = camera.position, low = e.y - up < 170, away = (m) => Math.hypot(m.position.x - e.x, m.position.z - e.z); for (const m of landMeshes) m.visible = m.isInstancedMesh ? dist < 4500 : !low || away(m) < 5200 || m.renderOrder === -28; /* near the ground nobody sees lawns five kilometres off */ for (const m of net) { const w = g === nets[1] || away(m) > 2600 ? nets[1] : nets[0]; if (m.geometry !== w) m.geometry = w; } const wx = this.rain; uRain.value = Math.min(1, wx * 1.6); drops.visible = wx > .04 && level < 1 && camera.position.y < 420; U.uFog.value = scene.fog.density = Math.min(fog, Math.max(fog * .2, fog * 1500 / dist)); U.uTime.value = now / 1000 % 4000; sky.material.uniforms.uInv.value.copy(camera.matrixWorld).setPosition(0, 0, 0).multiply(camera.projectionMatrixInverse); } };
}
