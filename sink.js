import { vertexStage } from './shader-stage.mjs?v=142';
// The road lies one kerb lower than the pavement. The map stays flat: places, routes, walkers and picking know nothing of it.
// Only the picture does, near the viewer and far away alike:
// - the asphalt (SK_ROAD) keeps its outline in the plane of the pavement, which is the hole one looks into, but each of its points is taken
//   from where the line of sight meets the road surface below. So it never covers the near pavement, leaves no gap at the far side,
//   and light, shadow and paint lie on it as on a surface 12 cm down. No mesh, no draw call and no depth test is added;
// - paint (SK_PAINT) and all that stands or drives sink by what a map of the drawn asphalt round the viewer says about their place;
// - all other flat layers (SK_OFF) stay where they are; streets.js draws the kerb stones between the two levels.
import * as THREE from 'three';
import { DEPTH } from './kerb-profile.mjs?v=142';
export const SINK = DEPTH; // metres from the top of a kerb to the road
const SIDE = 192, PX = 1536, STEP = 12, UNIT = 31; // the map: 12.5 cm a pixel, moved on every 12 m; a texture unit of its own
export const sinkFor = (dist, on = true) => { if (!on) return 0; const t = Math.max(0, Math.min(1, (dist - 120) / 140)); return SINK * (1 - t * t * (3 - 2 * t)); }; // from the air 12 cm are less than a pixel
export const mark = (mat, mode) => { const d = mat.defines || (mat.defines = {}); if (d.SK_ROAD === undefined && d.SK_PAINT === undefined && d.SK_OFF === undefined) d[mode] = ''; return mat; };

const HEAD = `
uniform vec4 skP; uniform highp sampler2D skT; // corner of the map (x, z), one over its side, depth of the road
float skAt(vec2 p){ vec2 u = (p - skP.xy) * skP.z; if (skP.w <= 0.0 || u.x <= 0.002 || u.y <= 0.002 || u.x >= 0.998 || u.y >= 0.998) return 0.0; return textureLod(skT,u,0.).r * (1.-smoothstep(.42,.50,max(abs(u.x-.5),abs(u.y-.5)))); }
`;
let done = false, gl = null, boundProgram = null; const known = new WeakMap(), now = new Float32Array(4); let version = 1, unit = false;
function give(p) { let k = known.get(p); if (k === undefined) { const at = gl.getUniformLocation(p, 'skP'); k = at ? { at, t: gl.getUniformLocation(p, 'skT'), v: 0 } : null; known.set(p, k); } if (!k || k.v === version) return; if (!k.v && k.t) gl.uniform1i(k.t, UNIT); k.v = version; gl.uniform4fv(k.at, now); }
export function install() { // once, after hill.js and before anything is compiled
  if (!done) return; const K = THREE.ShaderChunk;
  K.project_vertex = K.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `vec4 skW = modelMatrix * mvPosition; float skUp = 0.0;
#if !defined(SK_OFF) && !defined(SK_ROAD) && !defined(LEVEL_TRACK)
#ifdef USE_INSTANCING
	{ vec3 a = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; if (a.y > -3.0 && a.y < 2.5) skUp = -skP.w * skAt(a.xz) * (1.0 - smoothstep(1.2, 2.5, a.y)); } // a copy sinks whole, by the place it stands on
#else
	if (skW.y > -3.0 && skW.y < 0.6) skUp = -skP.w * skAt(skW.xz); // of a fixed thing only the foot goes down
#endif
#endif
mvPosition = modelViewMatrix * mvPosition;`).replace('viewMatrix[1].xyz * hillUp;', `viewMatrix[1].xyz * (hillUp + skUp);`) + `
#ifdef SK_ROAD
	vec3 skS = vec3(0.0); if (skP.w > 0.0) { float d = max(cameraPosition.y - skW.y - hillUp, 0.35); skS = vec3((skW.x - cameraPosition.x) * skP.w / d, -skP.w, (skW.z - cameraPosition.z) * skP.w / d); vSW.xz += skS.xz; mvPosition.xyz += mat3(viewMatrix) * skS; }
#endif`;
  K.worldpos_vertex = K.worldpos_vertex.replace('worldPosition.y += hillUp;', `worldPosition.y += hillUp + skUp;
#ifdef SK_ROAD
	worldPosition.xyz += skS;
#endif`);
}
export function hook(renderer, on) { // once, before hill.js: so this one is handed what that one has made
  if (done || !on) return; done = true; gl = renderer.getContext(); const src = gl.shaderSource.bind(gl), use = gl.useProgram.bind(gl);
  const isVertex = vertexStage(gl);
  gl.shaderSource = (s, t) => { const vs = isVertex(s); let add = vs && t.includes('skP');
    if (vs && !add) t = t.replace(/viewMatrix\[1\]\.xyz \* (hillAt\(\(modelMatrix \* instanceMatrix \* vec4\(\w+, 1\.0\)\)\.xz\))/, (_, h) => { add = true; return `viewMatrix[1].xyz * (${h} - skP.w * skAt((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz) * (1.0 - smoothstep(1.2, 2.5, instanceMatrix[3].y)))`; }); // light pools and signs: shaders of our own
    if (!vs && /#define SK_PAINT\b/.test(t) && t.includes('varying vec3 vSW')) { add = true; const extra = t.includes('varying vec3 vHl') ? '' : 'varying vec3 vHl;\n'; t = t.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, extra + `void main() {
	if (skP.w > 0.0) { vec2 a = vSW.xz, q = a + (cameraPosition.xz - a) * skP.w / max(cameraPosition.y - vHl.z + skP.w, 0.4); if (skAt(q) < 0.5 && skAt(a) > 0.5) discard; } // the near pavement stands before it`); }
    if (add) { const k = /precision \w+ int;/.exec(t), q = k ? k.index + k[0].length : 0; t = t.slice(0, q) + '\n' + HEAD + t.slice(q); }
    src(s, t); };
  const release=gl.deleteProgram.bind(gl);
  gl.useProgram = (p) => { use(p); boundProgram=p; if (p) give(p); };
  gl.deleteProgram = (p) => {
    if (boundProgram===p) boundProgram=null;
    if (p) known.delete(p);
    release(p);
  };
  gl.canvas.addEventListener('webglcontextlost',()=>{ boundProgram=null; unit=false; });
}
function push(x, z, w, side) { if (now[0] === x && now[1] === z && now[3] === w) return; now[0] = x; now[1] = z; now[2] = 1 / side; now[3] = w; version++; if(boundProgram) give(boundProgram); }

export function createSink(renderer, { meshes, materials, ramps, lowq = false }) { // meshes(): the layers of asphalt now drawn; materials(): which of them count
  if (!done) return { tick() {}, depth: 0 };
  // A shorter working radius keeps the phone's pixel pitch close to the desktop's.
  // A single R8 buffer costs 0.56 MiB and needs no multisample resolve.
  const side=lowq ? 116 : SIDE, px=lowq ? 768 : PX;
  const rt = new THREE.WebGLRenderTarget(px, px, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, samples: lowq ? 0 : 4, generateMipmaps: false });
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { o: { value: new THREE.Vector3() } }, vertexShader: 'in vec3 position; uniform vec3 o; void main(){ gl_Position = vec4((position.x - o.x) * o.z * 2.0 - 1.0, (position.z - o.y) * o.z * 2.0 - 1.0, 0.0, 1.0); }', fragmentShader: 'precision highp float; out vec4 c; void main(){ c = vec4(1.0); }' });
  // Use the actual ramp triangles in this map too. The height of the paving is
  // interpolated in the very same triangles as the colour seen on screen.
  const grade=mat.clone();grade.uniforms=mat.uniforms;
  grade.vertexShader='out float drop; '+mat.vertexShader.replace('gl_Position =','drop = clamp(-position.y / 0.12,0.,1.); gl_Position =');
  grade.fragmentShader='precision highp float; in float drop; out vec4 c;void main(){c=vec4(drop);}';
  const sc = new THREE.Scene(), cam = new THREE.Camera(), pool = []; sc.matrixAutoUpdate = false; let kx = 1e9, ky = 1e9, sig = '', wait = 0, drawn = 0; const col = new THREE.Color();
  function draw(x, y, list, priming=false) { kx = x; ky = y; const ox = Math.round(x) - side / 2, oz = Math.round(-y) - side / 2; mat.uniforms.o.value.set(ox, oz, 1 / side);
    const count=list.length;
    if (priming) list.push(list[0]);
    else for(const r of ramps())if(r.visible)list.push(r.geometry);
    list.forEach((g, i) => { const m = pool[i] || (pool[i] = new THREE.Mesh(g, mat)); m.material=i>=count?grade:mat;m.renderOrder=i>=count?1:0;m.geometry = g; m.frustumCulled = false; m.visible = true; if (!m.parent) sc.add(m); }); for (let i = list.length; i < pool.length; i++) pool[i].visible = false;
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, a = renderer.getClearAlpha(); renderer.getClearColor(col); renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(was); renderer.setClearColor(col, a); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh; drawn++;
    if (!unit) { const t = renderer.properties.get(rt.texture).__webglTexture, k = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0 + UNIT); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(k); unit = true; }
    for (const m of pool) if (!m.visible) m.geometry = pool[0].geometry; return [ox, oz]; }
  let corner = [0, 0];
  // Allocate the street-height buffer and compile both the asphalt
  // and ramp passes while the first city frame is still being prepared.
  // They must not become an active map or change the first real refresh.
  function prime() {
    if (unit || drawn) return;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 1,0,1, 0,-SINK,1],3));
    const savedX=kx, savedY=ky;
    draw(0,0,[tri],true);
    kx=savedX; ky=savedY; drawn--;
    for (const m of pool) { m.visible=false; m.geometry=null; }
    tri.dispose();
  }
  return { rt, prime, get drawn() { return drawn; }, get depth() { return now[3]; },
    tick(x, y, dist, on) { const w = sinkFor(dist, on); if (w > 0 && --wait <= 0) { wait = 8; const M = materials(), list = []; let s = ''; for (const m of meshes()) if (M.has(m.material) && m.geometry) { list.push(m.geometry); s += m.geometry.id + ','; for (const c of m.children) if (c.userData.hill && c.geometry) { list.push(c.geometry); s += c.geometry.id + ','; } } for(const r of ramps())if(r.visible)s+='r'+r.geometry.id;
      if (list.length && (s !== sig || Math.hypot(x - kx, y - ky) > STEP)) { sig = s; corner = draw(x, y, list); } }
      push(corner[0], corner[1], unit ? w : 0, side); return now[3]; } };
}
