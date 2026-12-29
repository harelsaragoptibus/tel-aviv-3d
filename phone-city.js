// The far city of the phone edition: the whole-city tiles in preview/, built by phone-tile-worker.js, kept only around the view.
// Every cell of 667 m is one draw call with its biggest buildings first, so a far cell draws only the beginning of its index.
import { createTrim, NEVER } from './phone-trim.js?v=142';
const TILE = 2000, HALF = 1000;

const MASKED = `uniform sampler2D uMask, uMask2; uniform vec4 uMaskAt, uMaskAt2;
  bool in_(sampler2D t, vec2 m) { return m.x >= 0. && m.y >= 0. && m.x < 1. && m.y < 1. && texture2D(t, m).r > .5; }
  bool hidden(vec2 p) { return in_(uMask, (p - uMaskAt.xy) / uMaskAt.z) || in_(uMask2, (p - uMaskAt2.xy) / uMaskAt2.z); }`;
const DECODE = `attribute vec4 aP, aC, aM; ${MASKED}`;

export function createCity(THREE, { scene, camera, light, index, onTile, onError, onStreets, onLand }) {
  const { U, lit } = light, q = index.q, [CX, CY] = index.places[0].p;
  const maskOf = () => { const t = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat); t.needsUpdate = true; return t; }, NONE = () => new THREE.Vector4(1e9, 1e9, 1, 0);
  const M = { uMask: { value: maskOf() }, uMaskAt: { value: NONE() }, uMask2: { value: maskOf() }, uMaskAt2: { value: NONE() } }; // what the near and the middle view have taken over

  const house = new THREE.ShaderMaterial({ lights: true, uniforms: lit({ ...M }),
    vertexShader: `${light.PARS_V}
      ${DECODE}
      varying vec4 vC; varying vec3 vW, vN; varying vec3 vB; varying float vSeed;
      void main() { vec3 w = modelMatrix[3].xyz + aP.xyz * vec3(.25, .1, .25); vec2 mid = vec2(modelMatrix[3].x, -modelMatrix[3].z) + (aM.zw - 128.) * 3.; float up = hillUp(mid);
        if (hidden(mid)) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float t = (aM.x / 256. - 1.) * 6.2831853; vN = aP.w < 0. ? vec3(0., 1., 0.) : vec3(cos(t), 0., -sin(t)); vC = aC / 255.; vB = vec3(aP.w, aM.y, aP.y * .1); if (aP.y > 0. || up < .3) w.y += up; else w.y += up - 6.; /* walls reach into the slope */ vW = w; vSeed = fract(aM.z * .137 + aM.w * .311 + aC.a * .0717); ${light.COORD}
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec4 vC; varying vec3 vW, vN; varying vec3 vB; varying float vSeed; uniform float uLate; 
      ${light.PARS_F}
      void main() { vec3 base = pow(vC.rgb, vec3(2.2)), n = normalize(vN), v = cameraPosition - vW; float r = length(v); v /= r; float h = max(vB.z, 0.), dn = max(dot(n, uSun), 0.), sh = dn > 0. ? sunlit() : 0.;
        vec3 amb = mix(uGnd, uSky, .5 + .5 * n.y), emit = vec3(0.), c;
        // warm light thrown back from sunny streets and walls, and the shade that gathers at the foot of a house
        float foot = smoothstep(-1., 13., h); amb = amb * mix(.62, 1., foot) + uSunC * uSun.y * vec3(.13, .12, .1) * (n.y > .5 ? 0. : 1.) * (1.2 - .5 * foot);
        if (vB.x < 0.) { // a roof: tanks, stairheads and solar boilers as small patches that fade before they flicker
          float k = 1. - smoothstep(350., 1000., r); vec2 p = vec2(vW.x, vW.z);
          if (k > .01) { vec2 a = p * .31 + vSeed * 7., i = floor(a), f = fract(a) - .5; float z = h21(i + floor(vSeed * 97.)); vec2 o = vec2(.42, .27) * (.6 + .5 * fract(z * 17.)); float box = step(.8, z) * step(abs(f.x), o.x) * step(abs(f.y), o.y), thrown = step(.8, z) * step(abs(f.x + uSun.x * .22), o.x) * step(abs(f.y + uSun.z * .22), o.y);
            base = mix(base, mix(base * .55, z > .93 ? vec3(.07, .1, .17) : vec3(.83, .83, .8), box), max(box, thrown) * k); base *= 1. + k * .2 * (vnoise(p * .23) - .5); }
          c = base * (amb * 1.02 + uSunC * dn * sh); emit = base * uLamps * vec3(1., .6, .3) * .012;
        } else {
          vec2 bay = vB.xy, cell = floor(bay), e = abs(fract(bay) - .5), aa = max(.55 * fwidth(bay), vec2(.001)); float tall = smoothstep(.7, .8, vC.a);
          vec2 open = mix(vec2(.27, .25), vec2(.46, .36), tall) + vec2(.12, 0.) * step(.62, vSeed) * (1. - tall); // some houses have long windows
          vec2 pane = 1. - smoothstep(open - aa, open + aa, e); float close = 1. - smoothstep(.2, .5, max(aa.x, aa.y)), w = mix(4. * open.x * open.y, pane.x * pane.y, close), z = h21(cell + floor(vSeed * 211.));
          // the ground floor has shops and columns; a floor slab or balcony throws a line of shade
          float ground = step(bay.y, 1.) * (1. - tall), slab = smoothstep(.36, .5, fract(bay.y)) * (1. - smoothstep(.0, .3, aa.y)); float balcony = step(.55, fract(vSeed * 7.3)) * step(.45, h21(vec2(floor(cell.x * .5), floor(vSeed * 53.)))) * (1. - tall);
          vec3 wall = base * (1. - .1 * ground - .16 * slab * (1. - tall)) * mix(1., .8 + .2 * smoothstep(.15, .45, fract(bay.y)), balcony * close);
          vec3 lightv = amb + uSunC * dn * sh; c = wall * lightv;
          vec3 ref = reflect(-v, n); ref.y = abs(ref.y); float fres = .1 + .75 * pow(1. - abs(dot(n, v)), 4.) + .16 * tall; vec3 glass = vec3(.06, .072, .08) * (.6 + .8 * z) * (amb * 1.6 + uSunC * dn * sh * .6) + skyAt(ref) * min(fres, .8) * mix(.5, .62, tall) + uGlow * pow(max(dot(ref, uSun), 0.), 90.) * 1.2 * sh;
          float shut = step(.72, z) * (1. - tall); glass = mix(glass, wall * vec3(.72, .74, .74) * lightv, shut * .8 * close + .2 * shut * (1. - close)); // blinds
          float on = step(mix(.66, .88, uLate) + .1 * tall, fract(z * 7.77 + vSeed)) * (.55 + .6 * fract(z * 53.)); vec3 lamp = mix(vec3(1., .62, .27), vec3(.86, .9, 1.), step(.78, fract(z * 31.)) * .8); float litK = mix(mix(.27, .1, uLate) - .06 * tall, on, close);
          float dark = smoothstep(.3, .85, uNight) * .85 + uLamps * .15; c = mix(c, glass, w); emit = lamp * litK * w * dark * mix(.62, .85, fract(z * 13.)); emit += ground * uLamps * vec3(1., .68, .36) * .16 * w * (1. - uLate * .6);
          emit += base * uLamps * vec3(1., .56, .24) * .17 * exp(-h / 7.5);
        }
        gl_FragColor = vec4(haze(c + emit, vW, cameraPosition), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const caster = new THREE.ShaderMaterial({ uniforms: { ...M, uHill: U.uHill, uHillAt: U.uHillAt }, vertexShader: `${DECODE} ${light.HILL} varying vec2 vZ; void main() { vec3 w = modelMatrix[3].xyz + aP.xyz * vec3(.25, .1, .25); vec2 mid = vec2(modelMatrix[3].x, -modelMatrix[3].z) + (aM.zw - 128.) * 3.; if (hidden(mid)) { gl_Position = vec4(2., 2., 2., 1.); return; } w.y += hillUp(mid); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); vZ = gl_Position.zw; }`,
    fragmentShader: `#include <packing>
      varying vec2 vZ; void main() { gl_FragColor = packDepthToRGBA(.5 * vZ.x / vZ.y + .5); }` });

  const street = new THREE.ShaderMaterial({ lights: true, depthWrite: false, side: THREE.DoubleSide, uniforms: lit({ ...M }),
    vertexShader: `${light.PARS_V}
      attribute vec4 aP, aC;  varying vec3 vW; varying vec4 vR; void main() { vec3 w = modelMatrix[3].xyz + vec3(aP.x * .25, .02, aP.y * .25); w.y += hillUp(vec2(w.x, -w.z)); vW = w; vR = vec4(aP.z, aP.w, aC.x / 255., aC.y * .25); ${light.COORD}
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 vW; varying vec4 vR; 
      ${light.PARS_F}
      void main() { float r = distance(vW, cameraPosition), side = abs(vR.y) * vR.w, k = 1. - smoothstep(250., 900., r), n = vnoise(vW.xz * .35), aw = fwidth(vR.y * vR.w) * .7 + .03; vec3 c;
        if (vR.z < .5) { c = vec3(.37, .365, .35) * (.92 + .16 * n); c *= 1. - .22 * k * smoothstep(vR.w - .35, vR.w - .1, side); }
        else { c = vec3(.068, .074, .088) * (.8 + .4 * n); float dash = step(fract(vR.x / 8.), .42) * (1. - smoothstep(.09, .09 + aw, side)) * step(3.4, vR.w); float edge = smoothstep(vR.w - .3 - aw, vR.w - .3, side); c = mix(c, vec3(.62), dash * k * .8); c = mix(c, vec3(.36, .345, .32), edge * .7); }
        vec2 g = vec2(fract(vR.x / 30.) - .5, (side - vR.w * .8) / 9.); float pool = exp(-g.x * g.x * 22. - g.y * g.y * 2.), flat_ = 1. - smoothstep(500., 1800., r);
        vec3 lit = c * (uSky + uSunC * max(uSun.y, 0.) * sunlit()) + (c * .7 + .05) * uLamps * vec3(1., .59, .25) * mix(.17, 1.5 * pool + .06, flat_);
        gl_FragColor = vec4(haze(lit, vW, cameraPosition), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });

  // A tree is one point, drawn as a lit crown with a ragged edge: no triangles, one corner each.
  const leaf = new THREE.ShaderMaterial({ uniforms: { ...U, ...M, uScale: { value: 1000 } },
    vertexShader: `${'attribute vec4 aP;'}  uniform float uScale; ${MASKED} ${light.HILL} varying vec3 vMid, vX, vY; varying vec2 vS;
      void main() { float R = aP.z * .1, s = aP.w * .001; vec3 w = modelMatrix[3].xyz + vec3(aP.x * .25, R * (1.25 + .5 * s), aP.y * .25); if (hidden(vec2(w.x, -w.z))) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; } w.y += hillUp(vec2(w.x, -w.z));
        R *= 1.12; vec4 p = viewMatrix * vec4(w, 1.); p.z += R * .5; gl_Position = projectionMatrix * p; gl_PointSize = 2. * R * uScale / gl_Position.w; vMid = w; vS = vec2(s, R);
        vX = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vY = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); }`,
    fragmentShader: `varying vec3 vMid, vX, vY; varying vec2 vS; 
      ${SKYS(light)}
      void main() { vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y; float a = length(q), rag = vnoise(q * 3.6 + vS.x * 91.) * .7 + vnoise(q * 9. + vS.x * 37.) * .3; if (a > .7 + .36 * rag) discard;
        float z = sqrt(max(0., 1. - a * a)); vec3 n = normalize(vX * q.x + vY * q.y + cross(vX, vY) * z); n = normalize(n + (rag - .5) * vec3(.9, .5, .9)); float up = n.y * .5 + .5;
        vec3 c = mix(vec3(.05, .088, .026), vec3(.095, .125, .045), fract(vS.x * 7.3)); c = mix(c, vec3(.062, .1, .055), step(.75, vS.x)); c *= vec3(.7, .85, .72) * (.62 + .75 * rag);
        vec3 l = c * (mix(uGnd * .5, uSky, up) * mix(.45, 1.15, up) + uSunC * max(dot(n, uSun) * .86 + .14, 0.) * 1.12) + c * uLamps * vec3(1., .62, .28) * .55 * (1. - up);
        gl_FragColor = vec4(haze(l, vMid, cameraPosition), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });

  // ---- triangles under a closer view are taken out of the lists (phone-trim.js); the masks above say where
  const under = (tex, at, x, y) => { const v = at.value, i = Math.floor((x - v.x) / v.z * 64), j = Math.floor((y - v.y) / v.z * 64); return i >= 0 && j >= 0 && i < 64 && j < 64 && tex.value.image.data[j * 64 + i] > 0; }, trim = createTrim(THREE, (x, z) => under(M.uMask, M.uMaskAt, x, -z) || under(M.uMask2, M.uMaskAt2, x, -z));
  // corners into 15 x 15 squares over a mesh of half width R round (X, Y); k: units a metre, step: numbers a corner
  const netOf = (P, step, k, R, never) => { const n = P.length / step, c = new Uint8Array(n), s = 15 / (2 * R); for (let i = 0; i < n; i++) { if (never && never(i)) { c[i] = NEVER; continue; } const a = Math.max(0, Math.min(14, Math.floor((P[i * step] / k + R) * s))), b = Math.max(0, Math.min(14, Math.floor((P[i * step + 1] / k + R) * s))); c[i] = b * 15 + a; } return c; }, netAt = (X, Z, R, up) => (i, o) => { const w = R / 15; o[0] = X - R + (2 * (i % 15) + 1) * w; o[1] = Z + up * (-R + (2 * Math.floor(i / 15) + 1) * w); o[2] = w; };
  const landTrim = (m, q) => { const R = q.r + 1; return trim.add(m, q.I, netOf(q.P, 2, 1 / q.unit, R, (i) => q.K[2 * i] > 60), 225, netAt(q.x, -q.y, R, -1)); };

  // ---- tiles
  const worker = new Worker(new URL('./phone-tile-worker.js?v=142', import.meta.url), { type: 'module' }), layout = [], tiles = new Map(), waiting = new Map(), queue = []; let bytes = 0, id = 0, showTrees = true, cap = 52e6, gone = false;
  for (const key of index.keys) { const [i, j] = key.split('_').map(Number); layout.push({ key, x: CX + i * TILE, y: CY + j * TILE, tries: 0, at: 0, box: new THREE.Box3(new THREE.Vector3(CX + i * TILE - HALF, 0, -(CY + j * TILE) - HALF), new THREE.Vector3(CX + i * TILE + HALF, 200, -(CY + j * TILE) + HALF)) }); }
  const free = (g) => { g.onUploadCallback(function () { this.array = null; }); return g; }; // the graphics card has it: the page need not keep a second copy
  function mesh(attrs, idx, mat, x, y, r, top) { // the list of a mesh that gets trimmed is added by trim.add
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, free(new THREE.BufferAttribute(a, 4))); if (idx) g.setIndex(free(new THREE.BufferAttribute(idx, 1)));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, top / 2 + 22, 0), Math.hypot(r, top / 2 + 24)); const m = new (idx ? THREE.Mesh : THREE.Points)(g, mat); m.position.set(x, 0, -y); m.matrixAutoUpdate = false; m.updateMatrix(); return m;
  }
  function add(t, d) {
    const g = { t, meshes: [], cells: [], bytes: 0, streets: d.road.labels, tree: null, made: [] }; tiles.set(t.key, g);
    const put = (m, n) => { g.made.push(m); g.bytes += n; bytes += n; queue.push([m, n, g]); };
    if (d.road.I.length) { const net = netOf(d.road.P, 4, 4, 1040), m = mesh({ aP: d.road.P, aC: d.road.C }, d.road.I, street, t.x, t.y, 1700, 0); g.road = m; m.userData.half = d.road.half; m.userData.all = d.road.I.length; trim.add(m, d.road.I, net, 225, netAt(t.x, -t.y, 1040, 1), { ends: [d.road.half], done: (E, k) => { m.userData.half = E[0]; m.userData.all = k; } }); m.renderOrder = -20; put(m, d.road.P.byteLength + d.road.C.byteLength + d.road.I.byteLength); }
    d.cells.sort((a, b) => near2(a) - near2(b));
    for (const c of d.cells) { const m = mesh({ aP: c.P, aC: c.C, aM: c.M }, c.I, house, c.x, c.y, c.r, c.top); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = caster; m.userData = { sizes: c.sizes, ends: c.ends, x: c.x, y: c.y }; trimHouses(m, c); g.cells.push(m); put(m, c.P.byteLength + c.C.byteLength + c.M.byteLength + c.I.byteLength); }
    if (d.tree.length) { const m = mesh({ aP: d.tree }, null, leaf, t.x, t.y, 1450, 20); m.userData.n = d.tree.length / 4; m.geometry.setDrawRange(0, m.userData.n); m.renderOrder = 5; g.tree = m; put(m, d.tree.byteLength); }
  }
  // a cell of houses: the corners of a house stand together, so the square of its middle serves for all of them; the places where each house ends move along
  function trimHouses(m, c) { const n = c.M.length / 4, cell = new Uint8Array(n); for (let i = 0; i < n; i++) cell[i] = Math.min(14, c.M[4 * i + 2] * 15 >> 8) + 15 * Math.min(14, c.M[4 * i + 3] * 15 >> 8); /* 768 m in 15 parts of 51.2 m */ trim.add(m, c.I, cell, 225, (i, o) => { o[0] = c.x + ((i % 15 + .5) * 17.0667 - 128) * 3; o[1] = -(c.y + ((Math.floor(i / 15) + .5) * 17.0667 - 128) * 3); o[2] = 26; }, { ends: c.ends, done: (E) => { m.userData.ends = E; } }); }
  const eye = { x: 0, y: 0, d: 0 }, near2 = (c) => (c.x - eye.x) ** 2 + (c.y - eye.y) ** 2;
  function drop(key) { const g = tiles.get(key); if (!g) return; tiles.delete(key); bytes -= g.bytes; for (let i = queue.length; i--;) if (queue[i][2] === g) queue.splice(i, 1); for (const m of g.made) trim.remove(m); for (const m of g.meshes) { scene.remove(m); m.geometry.dispose(); } }
  worker.onmessage = ({ data: d }) => { if (d.key === 'land') { if (!gone) onLand(d.land, d.error); return; } const w = waiting.get(d.key); if (gone || !w || w.id !== d.id) return; waiting.delete(d.key); const t = w.t;
    if (d.error) { t.tries++; t.at = performance.now() + Math.min(30000, 700 * 2 ** t.tries); onError(t.key, t.tries, d.error); return; }
    t.tries = 0; add(t, d); onStreets(); onTile(t.key); };
  worker.onerror = (e) => { e.preventDefault?.(); for (const w of waiting.values()) { w.t.tries++; w.t.at = performance.now() + 2000 * w.t.tries; } const n = waiting.size; waiting.clear(); onError('', n ? 2 : 1, e.message || 'worker'); };

  const frustum = new THREE.Frustum(), mat4 = new THREE.Matrix4();
  // Which tiles the view needs: around the point looked at, further when the camera is high, never more than the memory allows.
  function want(x, y, dist) {
    eye.x = x; eye.y = y; eye.d = dist; frustum.setFromProjectionMatrix(mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const R = Math.max(3300, Math.min(7500, dist * 1.25 + 1500)), now = performance.now();
    for (const t of layout) { const dx = Math.max(0, Math.abs(t.x - x) - HALF), dy = Math.max(0, Math.abs(t.y - y) - HALF); t.d = Math.hypot(dx, dy); t.seen = frustum.intersectsBox(t.box); t.rank = t.d + Math.hypot(t.x - x, t.y - y) * .001 + (t.seen ? 0 : 1500); }
    layout.sort((a, b) => a.rank - b.rank);
    for (const [key, g] of tiles) if (g.t.d > R + 900) drop(key);
    if (bytes > cap) for (let i = layout.length; i-- && bytes > cap;) if (tiles.has(layout[i].key) && i > 0) { layout[i].at = now + 4000; drop(layout[i].key); }
    if (waiting.size > 1) return; for (const t of layout) { if (t.d > R || (!t.seen && t.d > 700)) continue; if (tiles.has(t.key) || waiting.has(t.key) || t.at > now) continue; if (bytes > cap * .93) break; const n = ++id; waiting.set(t.key, { id: n, t }); worker.postMessage({ id: n, key: t.key, url: new URL('preview/' + t.key + '.bin?v=2', location.href).href, x: t.x, y: t.y, q }); if (waiting.size > 1) break; }
  }
  // Hand new cells to the graphics card a few at a time; returns true while there are more.
  function feed(budget = 350e3) { let n = 0; while (queue.length && n < budget) { const [m, b, g] = queue.shift(); g.meshes.push(m); scene.add(m); n += b; } return queue.length > 0; }
  // A cell that a closer view has taken over completely is not drawn at all; asked at 6 x 6 points, again whenever the masks change.
  const parts_ = [null, null]; let version = 0; const taken = (x, y) => parts_.some((p) => p && p.hides(Math.floor((x - (p.x0 || 0)) / p.tileSize) + '_' + Math.floor((y - (p.y0 || 0)) / p.tileSize)));
  const takenNear = (x, y) => { const p = parts_[0]; return !!p && p.hides(Math.floor((x - (p.x0 || 0)) / p.tileSize) + '_' + Math.floor((y - (p.y0 || 0)) / p.tileSize)); };
  function covered(m) { const u = m.userData; if (u.version === version) return u.gone; u.version = version; u.gone = true; for (let i = 0; i < 6 && u.gone; i++) for (let j = 0; j < 6; j++) if (!taken(u.x + (i / 5 - .5) * 666, u.y + (j / 5 - .5) * 666)) { u.gone = false; break; } return u.gone; }
  function lod(pixels, thrift = 0) { // pixels: CSS pixels a metre covers at a distance of one metre
    const p = camera.position, keep = 2.3 * (1 + 1.4 * thrift) / pixels;
    for (const g of tiles.values()) { for (const m of g.cells) { if (covered(m)) { m.visible = false; continue; } const { sizes, ends, x, y } = m.userData, d = Math.max(0, Math.hypot(p.x - x, p.y, -p.z - y) - 470), least = d * keep; let a = 0, b = sizes.length; while (a < b) { const c = a + b >> 1; if (sizes[c] >= least) a = c + 1; else b = c; } m.geometry.setDrawRange(0, a ? ends[a - 1] : 0); m.visible = a > 0; }
      if (g.road) { const u = g.road.userData, d = Math.hypot(Math.max(0, Math.abs(p.x - g.t.x) - HALF), p.y, Math.max(0, Math.abs(-p.z - g.t.y) - HALF)), a = d > 1700 * (1 - .4 * thrift) ? u.half : 0; g.road.geometry.setDrawRange(a, u.all - a); } // far off only the carriageways: a pavement is thinner than a point there
      if (g.tree) { const d = Math.hypot(Math.max(0, Math.abs(p.x - g.t.x) - HALF), p.y, Math.max(0, Math.abs(-p.z - g.t.y) - HALF)), k = Math.min(1, Math.max(.12, 1.25 - d / 3600)); g.tree.geometry.setDrawRange(0, Math.round(g.tree.userData.n * k)); g.tree.visible = showTrees && d < 6500; } }
  }
  // A closer view takes over whole squares: hides('i_j') with squares of tileSize metres counted from x0, y0. A building belongs to the square of the middle of its bounding box.
  const last = ['', '']; const stale = false;
  function mask(part, which, x, y) {
    const S = part && (part.tileSize || part.size), x0 = part?.x0 || 0, y0 = part?.y0 || 0, tex = M[which ? 'uMask2' : 'uMask'].value, at = M[which ? 'uMaskAt2' : 'uMaskAt'].value; if (!S || typeof part.hides !== 'function') { if (last[which]) { at.set(1e9, 1e9, 1, 0); last[which] = ''; parts_[which] = null; version++; trim.stale(); return true; } return false; }
    const i0 = Math.floor((x - x0) / S) - 32, j0 = Math.floor((y - y0) / S) - 32, a = tex.image.data, reach = Math.min(31, Math.ceil(1700 / S)), on = []; let s = i0 + ',' + j0 + ':';
    for (let j = 32 - reach; j <= 32 + reach; j++) for (let i = 32 - reach; i <= 32 + reach; i++) if (part.hides((i0 + i) + '_' + (j0 + j))) { on.push(j * 64 + i); s += j * 64 + i + ','; }
    if (s === last[which] && !stale) return false; last[which] = s; parts_[which] = part; version++; a.fill(0); for (const k of on) a[k] = 255; tex.needsUpdate = true; at.set(x0 + i0 * S, y0 + j0 * S, 64 * S, 0); trim.stale(); return true;
  }

  return { trim, landTrim, ground: () => worker.postMessage({ land: true, url: new URL('phone/land.bin?v=1', location.href).href }), taken, takenNear, want, feed, lod, mask, leaf, tiles, retry() { for (const t of layout) { t.at = 0; t.tries = 0; } }, trees(on) { showTrees = on; }, get bytes() { return bytes; }, get busy() { return waiting.size + queue.length; }, set cap(v) { cap = v; },
    streets: () => [...tiles.values()].flatMap((g) => g.streets).sort((a, b) => b.w - a.w), clear() { for (const k of [...tiles.keys()]) drop(k); waiting.clear(); M.uMask.value.needsUpdate = M.uMask2.value.needsUpdate = true; }, dispose() { gone = true; for (const k of [...tiles.keys()]) drop(k); worker.terminate(); for (const m of [house, caster, street, leaf]) m.dispose(); M.uMask.value.dispose(); M.uMask2.value.dispose(); },
    stats: () => ({ tiles: tiles.size, cells: [...tiles.values()].reduce((s, g) => s + g.cells.length, 0), bytes }) };
}
const SKYS = (light) => `#include <common>
      ${light.SKY}`;
