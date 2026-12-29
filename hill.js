import {sectorise} from './ground-sectors.mjs?v=143';
import {surfaceTriangles} from './terrain-surface.mjs?v=143';
import {patches} from './terrain-faces.mjs?v=143';
import { aboveDatum, broadAt, broadBlock, broadShader, site, maxHeight } from './city-field.mjs?v=143';
import { values } from './spiegel-grid.mjs?v=143';
import { inBluff, rise, bluffShader } from './spiegel-profile.mjs?v=143';
import { vertexStage } from './shader-stage.mjs?v=143';
// Geographic relief. The simulation runs in map coordinates: streets, cars, walkers, light maps and all questions about places know nothing
// of the hill. One smooth field of heights, hillAt(x, y), is added when things are drawn, picked or looked at:
// - in every shader (install: the vertex chunks of three.js), so that whatever stands at a place is lifted by the height of that place;
//   a car leans with its street because each corner is lifted by itself, a house keeps level floors because it carries one height (aLift);
// - in the camera (raiseCamera): camera.position stays in the flat town, camera.matrixWorld is where the picture is taken from;
// - in the ground (splitPart, splitFlat): near the hill the flat layers are cut into small pieces, and one mesh gives the hill a depth.
// Old Jaffa and Ajami use a quadratic B-spline over a grid of 24 m, fitted to the ground levels of Old Jaffa and extended south on the Ajami ridge using the municipal survey of
// buildings (Tel Aviv-Yafo GIS, layer 513, min_height). It counts from the town's level, 6.3 m above the sea, is nought at the
// quays and fades out with zero slope in the north, east and south. Outside this border, the broader district spline takes over.
import * as THREE from 'three';
import { south } from './ridge.mjs?v=143';
const C = 24, X0 = -5208, Y0 = -6672, N = 84, NY = 140, STEP = 28 / 255;
const old = Uint8Array.from(atob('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'), (c) => c.charCodeAt(0));
// Keep the Old Jaffa fit unchanged in the north. Join the two surveys over 288 m.
const Q = Uint8Array.from(atob(south), c => c.charCodeAt(0));
for (let j = 96; j < NY; j++) {
  const t = Math.max(0, Math.min(1, (j-100)/12)), blend = t*t*(3-2*t);
  for (let i=0; i<N; i++) {
    const at = j*N+i, previous = i>=39 && i<83 ? old[(j-96)*44+i-39] : 0;
    Q[at] = Math.round(Q[at]*(1-blend)+previous*blend);
  }
}
export const REACH = { x0: X0 + 1.5 * C, x1: X0 + (N - 2.5) * C, y0: Y0 + 1.5 * C, y1: Y0 + (NY - 2.5) * C, top: 27 };
const O = [0, 0, 0];
const plateau=Uint8Array.from(atob(values),c=>c.charCodeAt(0));
export function townAt(x,y,o){
  const h=broadAt(x,y,o);
  return inBluff(x,y,x,y)?h+rise(plateau,x,y,o):h;
}
export function hillAt(x, y, o = O) { // height above the town's level, and how it changes to the east and to the north
  o[0] = o[1] = o[2] = 0; const u = (x - X0) / C - 0.5, v = (y - Y0) / C - 0.5; if (!(u >= 1 && v >= 1 && u < N - 3 && v < NY - 3)) return townAt(x,y,o);
  const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, a = [(1 - s) * (1 - s) / 2, 0.5 + s * (1 - s), s * s / 2], b = [(1 - t) * (1 - t) / 2, 0.5 + t * (1 - t), t * t / 2], da = [s - 1, 1 - 2 * s, s], db = [t - 1, 1 - 2 * t, t];
  for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { const c = Q[(j + q) * N + i + p] * STEP; o[0] += c * a[p] * b[q]; o[1] += c * da[p] * b[q] / C; o[2] += c * a[p] * db[q] / C; }
  return o[0];
}
const near = (x0, y0, x1, y1) => x1 > REACH.x0 && x0 < REACH.x1 && y1 > REACH.y0 && y0 < REACH.y1;
// where the ground is raised at all, in squares of 6 m
import {elevationRange} from './elevation-range.mjs?v=143';
const localRaised=elevationRange(REACH,6,hillAt);
export function raised(x0,y0,x1,y1) {
  return aboveDatum(x0,y0,x1,y1) || localRaised(x0,y0,x1,y1) || inBluff(x0,y0,x1,y1);
}
// ---- shaders
const bytes=new Uint8Array(Q.length+plateau.length);
bytes.set(Q);bytes.set(plateau,Q.length);
const words = [...hillBlock()].map(value=>value+'u'); const f = (v) => v.toFixed(1);
export const HILL_GLSL = `
const uint hlT[${words.length}] = uint[${words.length}](${words.join(',')});
float hlRaw(int k){ return float((hlT[k >> 2] >> uint((k & 3) * 8)) & 255u); }
float hlC(int k){ return hlRaw(k) * ${STEP.toFixed(8)}; }
${broadShader}
${bluffShader(N*NY)}
vec3 hillG(vec2 p){ vec2 g = vec2(p.x - (${f(X0)}), -p.y - (${f(Y0)})) / ${f(C)} - 0.5; if (g.x < 1.0 || g.y < 1.0 || g.x >= ${f(N - 3)} || g.y >= ${f(NY - 3)}) return townG(p);
  vec2 q = floor(g), t = g - q; ivec2 i = ivec2(q); vec3 a = vec3(0.5 * (1.0 - t.x) * (1.0 - t.x), 0.5 + t.x * (1.0 - t.x), 0.5 * t.x * t.x), b = vec3(0.5 * (1.0 - t.y) * (1.0 - t.y), 0.5 + t.y * (1.0 - t.y), 0.5 * t.y * t.y), e = vec3(t.x - 1.0, 1.0 - 2.0 * t.x, t.x) / ${f(C)}, d = vec3(t.y - 1.0, 1.0 - 2.0 * t.y, t.y) / ${f(C)}, o = vec3(0.0);
  for (int k = 0; k < 3; k ++) { int n = (i.y + k) * ${N} + i.x; vec3 c = vec3(hlC(n), hlC(n + 1), hlC(n + 2)); float r = dot(c, a); o += vec3(dot(c, e) * b[k], -r * d[k], r * b[k]); } return o; } // slope along x and z, height
float hillAt(vec2 p){ return hillG(p).z; }
`;
// A single std140 block instead of recompiling thousands of integer
// constants in each vertex and lighting program. A block of 951 uvec4s
// fits within WebGL2's minimum 16 KiB limit. Use the literal field if a
// context cannot bind it. The CPU samples and both shader paths are identical.
export function hillBlock(){
  const data=new Uint32Array(Math.ceil(bytes.length/16)*4);
  for(let i=0;i<bytes.length;i++) data[i>>2]|=bytes[i]<<((i&3)*8);
  return data;
}
function uploadHill(gl) {
  const slots=gl.getParameter(gl.MAX_UNIFORM_BUFFER_BINDINGS);
  const limit=gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE);
  const buffers=[['CityHeight',hillBlock()],['DistrictHeight',broadBlock]];
  function upload(data,index){
    const buffer=gl.createBuffer();
    if(!buffer) throw Error('Cannot allocate elevation data');
    gl.bindBuffer(gl.UNIFORM_BUFFER,buffer);
    gl.bufferData(gl.UNIFORM_BUFFER,data,gl.STATIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER,index,buffer);
    gl.bindBuffer(gl.UNIFORM_BUFFER,null);
  }
  const literal=()=>{
    const dh='const uint dhRaw['+broadBlock.length+']=uint['+broadBlock.length+']('+[...broadBlock].map(x=>x+'u').join(',')+');';
    return HILL_GLSL.replace(/layout\(std140\) uniform DistrictHeight .*?};/,dh)
      .replace('dhTable[k >> 4][(k >> 2)&3]','dhRaw[k >> 2]');
  };
  if(slots<3||buffers.some(([,v])=>v.byteLength>limit))return literal();
  function refresh(){buffers.forEach(([,data],i)=>upload(data,slots-1-i));}
  refresh();
  gl.canvas.addEventListener('webglcontextrestored',refresh);
  const bound=new WeakSet(), use=gl.useProgram.bind(gl);
  gl.useProgram=p=>{
    use(p);
    if(!p||bound.has(p))return;
    bound.add(p);
    buffers.forEach(([name],i)=>{
      const idx=gl.getUniformBlockIndex(p,name);
      if(idx!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,idx,slots-1-i);
    });
  };
  return HILL_GLSL.replace(/const uint hlT.*?;/,
    `layout(std140) uniform CityHeight { highp uvec4 hlPacked[${buffers[0][1].length/4}]; };`)
    .replace('hlT[k >> 2]','hlPacked[k >> 4][(k >> 2) & 3]');
}

const LIFT = `
{ vec4 hw = modelMatrix * mvPosition; if (hillUp == 0.0) { vec3 hg = hillG(hw.xz); hillUp = hg.z; vHl = hg; } else vHl = vec3(0.0, 0.0, hillUp); }`;
let done = false;
export function install(renderer) { // once, before anything is compiled and before gfx.js
  if (done) return; done = true; const K = THREE.ShaderChunk;
  // hillUp: a lift of its own (a house, or what hangs on one), else the field. Copies keep theirs in the unused fourth row of their matrix
  K.project_vertex = K.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', 'mvPosition = instanceMatrix * mvPosition; mvPosition.w = 1.0; hillUp = instanceMatrix[0][3] * 1.0e6;').replace('mvPosition = modelViewMatrix * mvPosition;', `#ifndef USE_INSTANCING
	hillUp = aLift;
#endif
${LIFT}
mvPosition = modelViewMatrix * mvPosition; mvPosition.xyz += viewMatrix[1].xyz * hillUp;`);
  K.worldpos_vertex = K.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', 'worldPosition.w = 1.0; worldPosition = modelMatrix * worldPosition; worldPosition.y += hillUp;');
  // the ground and what leans with it face another way than in the flat town; what has facets measures its own
  K.lights_fragment_begin = `
#ifndef FLAT_SHADED
if (vHl.x != 0.0 || vHl.y != 0.0) { vec3 hn = inverseTransformDirection(normal, viewMatrix); hn.xz -= hn.y * vHl.xy; normal = normalize((viewMatrix * vec4(hn, 0.0)).xyz); }
#endif
` + K.lights_fragment_begin;
  const gl = renderer.getContext(), src = gl.shaderSource.bind(gl), code = uploadHill(gl);
  const isVertex = vertexStage(gl);
  gl.shaderSource = (s, t) => { const vs = isVertex(s); let add = '';
    if (vs && !t.includes('hillUp') && /gl_Position = projectionMatrix \* modelViewMatrix \* instanceMatrix \* vec4\((\w+), 1\.0\)/.test(t)) t = t.replace(/gl_Position = projectionMatrix \* modelViewMatrix \* instanceMatrix \* vec4\((\w+), 1\.0\)/, 'gl_Position = projectionMatrix * (modelViewMatrix * instanceMatrix * vec4($1, 1.0) + vec4(viewMatrix[1].xyz * hillAt((modelMatrix * instanceMatrix * vec4($1, 1.0)).xz), 0.0))'); // shaders of our own for copies on the ground: light pools, signs on buses
    if (vs && !t.includes('hillUp')) t = t.replace(/vec4 mvPosition = modelViewMatrix \* instanceMatrix \* vec4\((\w+), 1\.0\);/, 'vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4($1, 1.0); mvPosition.xyz += viewMatrix[1].xyz * hillAt((modelMatrix * instanceMatrix * vec4($1, 1.0)).xz);');
    if (!vs && t.includes('hlEye')) t = t.replace(/hlEye/g, '(cameraPosition - vec3(0.0, vHl.z, 0.0))');
    if (/hillAt|hillG/.test(t)) add += /#define LOCAL_SPACE\b/.test(t) ?
      'vec3 hillG(vec2 p){return vec3(0.);}\nfloat hillAt(vec2 p){return 0.;}\n' : code; if (vs && /hillUp|vViewPosition|hillG/.test(t)) { add += '\nvarying vec3 vHl; float hillUp = 0.0;\n'; if (t.includes('aLift')) add += '#ifndef USE_INSTANCING\nattribute float aLift;\n#endif\n'; } else if (!vs && t.includes('vHl')) add += '\nvarying vec3 vHl;\n';
    if (add) { const at = t.search(/void\s+main\s*\(|varying /), k = /precision \w+ int;/.exec(t); if (k) { const q = k.index + k[0].length; t = t.slice(0, q) + '\n@HL@' + t.slice(q); } else t = t.slice(0, at) + '@HL@' + t.slice(at); t = t.replace('@HL@', () => add); }
    if (add.includes('hillUp')) t = t.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, 'void main() { vHl = vec3(0.0);'); src(s, t); };
  // what the flat town would leave out of the picture may stand higher
  const F = THREE.Frustum.prototype, sp = F.intersectsSphere, bx = F.intersectsBox; F.intersectsSphere = function (s) { return sp.call(this, hillBall(s)); }; F.intersectsBox = function (b) { return bx.call(this, hillBox(b)); };
}
export function light() { const K = THREE.ShaderChunk; K.lights_fragment_end = K.lights_fragment_end.replace('gW = cameraPosition - vViewPosition * mat3( viewMatrix );', 'gW = cameraPosition - vec3( 0.0, vHl.z, 0.0 ) - vViewPosition * mat3( viewMatrix );'); } // after gfx.js: the soft light of a place is kept in the flat town's measures
const S1 = new THREE.Sphere(), B1 = new THREE.Box3();
export function hillBall(s, own = false) { const c = s.center, r = s.radius; if (!raised(c.x - r, -c.z - r, c.x + r, -c.z + r)) return s; const o = own ? s : S1.copy(s); o.center.y += Math.max(REACH.top,maxHeight) / 2; o.radius += Math.max(REACH.top,maxHeight) / 2; return o; }
export function hillBox(b, own = false) { if (!raised(b.min.x, -b.max.z, b.max.x, -b.min.z)) return b; const o = own ? b : B1.copy(b); o.max.y += Math.max(REACH.top,maxHeight); return o; }

// ---- the eye. All that steers the camera goes on in the flat town; the picture is taken from the hill
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const eyeLift = (p, t) => { const a = hillAt(p.x, -p.z), b = hillAt(t.x, -t.z); if (!a && !b) return 0; const k = ss(12, 60, p.y); return Math.max(a + (b - a) * k, a + 1.2 - p.y); }; // low down one walks on the ground below, from the air one turns round what one looks at
export function raiseCamera(camera, target) {
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3();
  camera.lookAt = function (x, y, z) { if (x.isVector3) v.copy(x); else v.set(x, y, z); m.lookAt(this.position, v, this.up); this.quaternion.setFromRotationMatrix(m); };
  const put = () => { if (camera.matrixAutoUpdate) camera.updateMatrix(); const p = camera.position, h = eyeLift(p, target); camera.matrixWorld.copy(camera.matrix);
    if (h) { const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz), dy = target.y - p.y, dh = hillAt(target.x, -target.z) - h; let r = d > 0.5 ? Math.atan2(dy + dh, d) - Math.atan2(dy, d) : 0; e.setFromQuaternion(camera.quaternion); e.x = Math.max(-1.55, Math.min(1.55, e.x + r)); q.setFromEuler(e); up.set(p.x, p.y + h, p.z); camera.matrixWorld.compose(up, q, one); }
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); camera.matrixWorldNeedsUpdate = false; for (const c of camera.children) c.updateMatrixWorld(true); };
  camera.updateMatrixWorld = put; camera.updateWorldMatrix = put;
}
export const eye = (camera) => { const p = new THREE.Vector3(); return { getWorldDirection: (v) => camera.getWorldDirection(v), get position() { return p.setFromMatrixPosition(camera.matrixWorld); } }; };
// a line of sight, given as it runs over the hill, asked in the flat town: cast() looks along ray and returns what it meets
export function throughHill(ray, cast, at = (h) => h.point) {
  const o = ray.ray.origin, d = ray.ray.direction, y0 = o.y; let h = 0; for (let t = 0; t < 3000; t += 3) { const y = o.y + d.y * t, g = hillAt(o.x + d.x * t, -(o.z + d.z * t)); if (y <= g) { h = g; break; } if (y < -3) break; }
  let hit = null; for (let k = 0; k < 5; k++) { o.y = y0 - h; hit = cast(); if (!hit) break; const p = at(hit), g = hillAt(p.x, -p.z); if (Math.abs(g - h) < 0.05) break; h = g; } o.y = y0; return hit;
}

// ---- the ground: triangles that touch the hill are cut until no side is longer than L; two that share a side cut it at the same point
// Only the two local ridges call for small triangles. Elsewhere the surface
// has a much longer wavelength. Split the longest side, sharing midpoints
// between adjacent triangles. Flat pieces keep their regular draw order.
const L = 6, COAST_EDGE = 4, DISTRICT_EDGE = 23;
function* cut(tri,xy,mid) {
  const st=tri.slice();
  while(st.length){
    const c=st.pop(),b=st.pop(),a=st.pop(),P=xy(a),Q=xy(b),R=xy(c);
    const x0=Math.min(P[0],Q[0],R[0]),x1=Math.max(P[0],Q[0],R[0]);
    const y0=Math.min(P[1],Q[1],R[1]),y1=Math.max(P[1],Q[1],R[1]);
    const bluff=inBluff(x0,y0,x1,y1),local=bluff||localRaised(x0,y0,x1,y1);
    if(!local&&!aboveDatum(x0,y0,x1,y1)){
      yield [a,b,c,false]; continue;
    }
    const limit=bluff ? COAST_EDGE : local ? L : DISTRICT_EDGE;
    const dx=x1-x0,dy=y1-y0;
    if(dx*dx+dy*dy<=limit*limit){yield [a,b,c,true];continue;}
    const u=(P[0]-Q[0])**2+(P[1]-Q[1])**2;
    const v=(Q[0]-R[0])**2+(Q[1]-R[1])**2;
    const w=(P[0]-R[0])**2+(P[1]-R[1])**2;
    if(Math.max(u,v,w)<=limit*limit){yield [a,b,c,true];continue;}
    let j;
    if(u>=v&&u>=w){j=mid(a,b);st.push(a,j,c,j,b,c);}
    else if(v>=w){j=mid(b,c);st.push(b,j,a,j,c,a);}
    else {j=mid(c,a);st.push(c,j,b,j,a,b);}
  }
}

function cutter(attrs) { // attrs: { array: growing list, width }, the place first (x, y, z)
  const pos = attrs[0], seen = new Map(); return { xy: (i) => [pos.array[i * 3], -pos.array[i * 3 + 2]], mid(a, b) { const key = a < b ? a * 4194304 + b : b * 4194304 + a; let m = seen.get(key); if (m === undefined) { m = pos.array.length / 3; for (const { array, width, flat } of attrs) for (let k = 0; k < width; k++) array.push(flat ? array[a * width + k] : (array[a * width + k] + array[b * width + k]) / 2); seen.set(key, m); } return m; } }; }
// A normal city block is already finely tessellated. Keep its typed arrays
// if every existing triangle is short enough and on the same surface.
const noIndices=new Uint32Array(0);
function* wholeGrade(part,b) {
  const limit=inBluff(b.min.x,-b.max.z,b.max.x,-b.min.z) ? COAST_EDGE*COAST_EDGE :
    near(b.min.x,-b.max.z,b.max.x,-b.min.z) ? L*L : DISTRICT_EDGE*DISTRICT_EDGE;
  const p=part.pos,I=part.idx;
  for(let j=0;j<I.length;j+=3){
    if(j && j%1152===0)yield;
    const a=I[j]*3,c=I[j+1]*3,d=I[j+2]*3;
    const x0=Math.min(p[a],p[c],p[d]), x1=Math.max(p[a],p[c],p[d]);
    const z0=Math.min(p[a+2],p[c+2],p[d+2]),z1=Math.max(p[a+2],p[c+2],p[d+2]);
    if((x1-x0)**2+(z1-z0)**2>limit || !raised(x0,-z1,x1,-z0))return false;
  }
  for(const run of part.runs){
    run.hillStart=run.start;run.hillEnd=run.end;run.start=run.end=0;
  }
  part.hill=I;
  part.idx=noIndices;
  return true;
}
// Keep subdivision in the same cooperative iterator as the coastline test.
// A single long triangle can cover most of a hill, so count the triangles
// produced by the cutter, including all descendants of one source face.
export function* splitPartSteps(part) {
  part.hill = null;
  const b = part.box;
  if (!raised(b.min.x, -b.max.z, b.max.x, -b.min.z)) return;
  if (yield* wholeGrade(part,b)) return;

  const w = part.ka ? part.ka.length / part.n : 0;
  const attrs = [{ array:yield* growing(part.pos), width:3 }];
  if (part.rid) attrs.push({ array:yield* growing(part.rid), width:1, flat:true });
  if (w) attrs.push({ array:yield* growing(part.ka), width:w });
  const {xy,mid} = cutter(attrs), stay = [], hill = [];
  let remaining = 128;
  for (const run of part.runs) {
    const start = stay.length;
    run.hillStart = hill.length;
    for (let i=run.start; i<run.end; i+=3) {
      // cut() also classifies flat faces. Its stack preserves the order
      // and endpoint ownership of every newly shared midpoint.
      const tri = [part.idx[i], part.idx[i+1], part.idx[i+2]];
      for (const q of cut(tri,xy,mid)) {
        (q[3] ? hill : stay).push(q[0],q[1],q[2]);
        if (--remaining === 0) {
          remaining = 128;
          yield;
        }
      }
    }
    run.start = start;
    run.end = stay.length;
    run.hillEnd = hill.length;
  }
  part.idx = new Uint32Array(stay);
  part.hill = new Uint32Array(hill);
  part.pos = new Float32Array(attrs[0].array);
  part.n = part.pos.length / 3;
  let k = 1;
  if (part.rid) part.rid = new Float32Array(attrs[k++].array);
  if (w) part.ka = new Float32Array(attrs[k].array);
}

function* growing(src) {
  const a = new Array(src.length);
  for (let i=0; i<src.length; i++) {
    a[i] = src[i];
    if ((i & 8191) === 8191) yield;
  }
  return a;
}

export function splitPart(part) {
  const job = splitPartSteps(part);
  while (!job.next().done) {}
}
const ORDER = 500; // after all that is flat, before all that stands
const own = new WeakMap(); // a ground material tests the depth only while it paints the hill
const before = function (r, s, c, g, m) { own.set(m, [m.depthTest, m.depthFunc, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits]); m.depthTest = true; m.depthFunc = THREE.LessEqualDepth; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -8; }, after = function (r, s, c, g, m) { const o = own.get(m); if (o) [m.depthTest, m.depthFunc, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits] = o; };
// Where the whole active set is raised, the root can draw and pick it.
// Restore the template before reuse, including when a layer is evicted.
const promoted=new WeakMap();
export function gradeRoot(m,enable){
  const saved=promoted.get(m);
  if(enable && !saved){
    promoted.set(m,[m.onBeforeRender,m.onAfterRender,m.renderOrder]);
    m.onBeforeRender=before;m.onAfterRender=after;m.renderOrder+=ORDER;
    m.receiveShadow=true;
  }else if(!enable && saved){
    [m.onBeforeRender,m.onAfterRender,m.renderOrder]=saved;
    promoted.delete(m);
  }
}
export function onHill(o, parent) { Object.defineProperty(o, 'renderOrder', { get: () => parent.renderOrder + ORDER, set() {} }); o.receiveShadow = true; o.onBeforeRender = before; o.onAfterRender = after; o.userData.kind = parent.userData.kind; o.userData.hill = true; return o; }
export function splitFlat(m) { // any other flat layer: called by flatLayer in app.js
  const g = m.geometry, p = g && g.attributes.position; if (!p || !p.count || m.isInstancedMesh || m.userData.low || m.userData.hill !== undefined || g.drawRange.count !== Infinity) return; m.updateMatrix(); const e = m.matrix, v = new THREE.Vector3(), pos = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(e); pos.push(v.x, v.y, v.z); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, -v.z); y1 = Math.max(y1, -v.z); } if (!raised(x0, y0, x1, y1)) return; m.userData.hill = false;
  const names = Object.keys(g.attributes).filter((k) => k !== 'position'), A = [{ array: pos, width: 3 }, ...names.map((k) => { const a = g.attributes[k], out = []; for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) out.push(a.getComponent(i, j)); return { array: out, width: a.itemSize }; })], { xy, mid } = cutter(A), I = g.index, n = I ? I.count : p.count, stay = [], hill = [];
  for (let i = 0; i + 2 < n; i += 3) for (const q of cut(I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2], xy, mid)) (q[3] ? hill : stay).push(q[0], q[1], q[2]); if (!hill.length) return;
  const inv = e.clone().invert(), P = new Float32Array(A[0].array.length); for (let i = 0; i < P.length; i += 3) { v.set(A[0].array[i], A[0].array[i + 1], A[0].array[i + 2]).applyMatrix4(inv); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z; } const at = { position: new THREE.BufferAttribute(P, 3) }; names.forEach((k, i) => (at[k] = new THREE.Float32BufferAttribute(A[i + 1].array, A[i + 1].width)));
  const make = (ix) => { const o = new THREE.BufferGeometry(); for (const k in at) o.setAttribute(k, at[k]); o.setIndex(ix); const b = new THREE.Box3(); for (const i of ix) b.expandByPoint(v.fromBufferAttribute(at.position, i)); o.boundingBox = b; o.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return o; };
  m.geometry = make(stay);
  const o = onHill(new THREE.Mesh(make(hill), m.material), m);
  if (m.raycast !== THREE.Mesh.prototype.raycast) o.raycast = m.raycast;
  m.add(o);
  return o.geometry.index;
}
export function buildHill(ground, world, lowq) { // the body of the hill: the plain ground, a little lower than what is painted on it; it hides what lies behind and throws shadows
  // The support plane is buried 30 cm below the simulation. Use the
  // precomputed triangulation and transform each retained vertex once,
  // including its slope normal. Visible paving still uses the full field.
  const {positions,indices,heights,normals,uv}=surfaceTriangles(patches,hillAt);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('aLift',new THREE.Float32BufferAttribute(heights,1));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const m = new THREE.Mesh(g, ground.material); m.position.y = -0.3; m.receiveShadow = true; m.castShadow = !lowq; m.raycast = () => {}; m.renderOrder = ground.renderOrder + ORDER - 1; m.userData.noPhoto = true; m.userData.kind = 'deco'; m.userData.hill = true;
  m.onBeforeRender = function (r, s2, c, g2, k) { this.f = k.depthFunc; k.depthFunc = THREE.LessEqualDepth; }; m.onAfterRender = function (r, s2, c, g2, k) { k.depthFunc = this.f; }; sectorise(m); world.add(m); return m;
}

// ---- houses: level floors at one height; the walls reach down to the ground on the low side
const cells = new Map(), HC = 24, all = [];
export function setHouses(list, nCells) { for (const b of list) { if (!b.pts || b.pts.length < 3 || b.hl !== undefined) continue; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of b.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (!raised(x0, y0, x1, y1)) continue; let a = 1e9, z = -1e9; for (const [x, y] of b.pts) { const h = hillAt(x, y); a = Math.min(a, h); z = Math.max(z, h); } let hl = a + (z - a) * 0.3; for (const d of b.doors || []) { const P = b.arc ? b.arc.ring : b.pts, s = P[d.e], t = s && P[(d.e + 1) % P.length]; if (!s) continue; const L = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1, m = nCells(b.style, L), u = (Math.min(m - 1, d.c) + 0.5) / m; hl = Math.max(hl, hillAt(s[0] + (t[0] - s[0]) * u + (t[1] - s[1]) / L * 0.8, s[1] + (t[1] - s[1]) * u - (t[0] - s[0]) / L * 0.8)); } b.hl = Math.max(1e-4, hl); all.push(b); // no door lies below the street
    for (let i = Math.floor((x0 - 4) / HC); i <= Math.floor((x1 + 4) / HC); i++) for (let j = Math.floor((y0 - 4) / HC); j <= Math.floor((y1 + 4) / HC); j++) { const k = i * 100003 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); } } }
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const away = (p, x, y) => { let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], ay = p[j][1], dx = p[i][0] - ax, dy = p[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return d; };
export function houseLift(x, y, r = 3) { // the lift of the house that stands here or hangs over: 0 where there is none (then the field counts)
  let best = r, h = 0; for (const b of cells.get(Math.floor(x / HC) * 100003 + Math.floor(y / HC)) || []) { if (inside(b.pts, x, y)) return b.hl; const d = away(b.pts, x, y); if (d < best) { best = d; h = b.hl; } } return h; }
export function seatWalls(g, list, starts, base = () => 0) { // the walls of a tile: one lift for each house, and feet on the ground
  let any = false; for (const b of list) if (b.hl !== undefined) any = true; if (!any) return g; const p = g.attributes.position, a = new Float32Array(p.count);
  list.forEach((b, i) => { if (b.hl === undefined) return; const y0 = base(b) + 0.06; for (let k = starts[i]; k < starts[i + 1]; k++) { a[k] = b.hl; if (p.getY(k) <= y0) p.setY(k, Math.min(p.getY(k), hillAt(p.getX(k), -p.getZ(k)) - b.hl - 0.35)); } }); g.setAttribute('aLift', new THREE.BufferAttribute(a, 1)); return g; }
export function seatCopies(m, n = m.count, r = 3) { // copies that hang on houses or stand on their roofs
  const e = m.instanceMatrix.array; for (let i = 0; i < n; i++) { const x = e[i * 16 + 12], y = -e[i * 16 + 14]; e[i * 16 + 3] = x > site.x0 && x < site.x1 && y > site.y0 && y < site.y1 ? houseLift(x, y, r) * 1e-6 : 0; } }
export function seatField(m, n = m.count) { const e = m.instanceMatrix.array; for (let i = 0; i < n * 16; i += 16) { const x = e[i + 12], y = -e[i + 14]; e[i + 3] = x > site.x0 && x < site.x1 && y > site.y0 && y < site.y1 ? hillAt(x, y) * 1e-6 : 0; } } // trees and lamp posts: worked out once for each, not for every leaf
// what is put into the city: pieces inside a house or hanging on one take its height, all else stands on the ground below it
const by = (x, y, r, top) => (cells.size ? houseLift(x, y, top > 2.2 ? r : 0.02) : 0);
let disc = null; // the light of a street lamp on the ground: rings close enough to follow a slope
const underLamps = (m) => { const e = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) { const x = e[i * 16 + 12], y = -e[i * 16 + 14]; if (raised(x - 12, y - 12, x + 12, y + 12)) { disc ||= new THREE.RingGeometry(0, 1, 24, 9).rotateX(-Math.PI / 2); m.geometry = disc; return; } } };
const identity=new THREE.Matrix4();
function localFrame(parent){
  // This hook runs while whole groups are being added. A child's own
  // matrix is relative to its parents. Testing against city plots with
  // those local coordinates seats it on an unrelated building downtown.
  // For moving frames the shader already looks up the field in map space.
  for(let o=parent;o;o=o.parent){
    if(o.matrixAutoUpdate===false){if(!o.matrix.equals(identity))return true;}
    else if(o.position.lengthSq()||o.quaternion.x||o.quaternion.y||o.quaternion.z||
            o.scale.x!==1||o.scale.y!==1||o.scale.z!==1)return true;
  }
  return false;
}
export function seat(m) {
  if(!m.isMesh || localFrame(m.parent))return;
  // These models already contain their own shell, floor levels and steps.
  // Let them follow the field. Pulling the bottom of each triangle down as
  // for a house wall would bury pools, garden beds and railway bridges.
  if(m.userData.habima || m.userData.bridge || m.parent?.userData.bridge ||
     m.userData.civic==='mesila') return;
  if (m.isInstancedMesh && m.userData.under && m.instanceMatrix.array) return underLamps(m); if (m.isInstancedMesh && m.userData.kind === 'tree' && m.instanceMatrix.array) return seatField(m); if (!m.isMesh || !m.geometry || m.userData.hill !== undefined || m.renderOrder < 0 || m.userData.ride || /^(building|tree|tree-near|planting|area|deco|road|sculpture|grounds|furniture|entrance|poi|signal|busstop|low)$/.test(m.userData.kind)) return; const p = m.geometry.attributes.position; if (!p || !p.array) return;
  if (m.isInstancedMesh) { const e = m.instanceMatrix.array; if (e) for (let i = 0; i < m.count; i++) if (!e[i * 16 + 3] && raised(e[i * 16 + 12], -e[i * 16 + 14], e[i * 16 + 12], -e[i * 16 + 14])) e[i * 16 + 3] = by(e[i * 16 + 12], -e[i * 16 + 14], 3, e[i * 16 + 13]) * 1e-6; return; }
  m.updateMatrix(); let g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = B1.copy(g.boundingBox).applyMatrix4(m.matrix); if (g.attributes.aLift || !raised(b.min.x, -b.max.z, b.max.x, -b.min.z)) return;
  const v = new THREE.Vector3(), I = g.index, n = I ? I.count : p.count, a = new Float32Array(p.count), q = [0, 1, 2].map(() => new THREE.Vector3()); let any = false;
  for (let i = 0; i + 2 < n; i += 3) { const t = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2]; t.forEach((k, j) => q[j].fromBufferAttribute(p, k).applyMatrix4(m.matrix)); const x = (q[0].x + q[1].x + q[2].x) / 3, y = -(q[0].z + q[1].z + q[2].z) / 3; if (!raised(x, y, x, y)) continue; const h = by(x, y, 3, Math.max(q[0].y, q[1].y, q[2].y)); if (h) { any = true; for (const k of t) a[k] = h; } }
  if (!any) return; const shell = new THREE.BufferGeometry(); for (const k in g.attributes) shell.setAttribute(k, g.attributes[k]); shell.setIndex(I); for (const s of g.groups) shell.addGroup(s.start, s.count, s.materialIndex); const P = p.clone(), inv = m.matrix.clone().invert(); // its own shell: a shape may serve in several places
  for (let k = 0; k < p.count; k++) if (a[k]) { v.fromBufferAttribute(p, k).applyMatrix4(m.matrix); if (v.y < 0.06) { v.y = Math.min(v.y, hillAt(v.x, -v.z) - a[k] - 0.35); v.applyMatrix4(inv); P.setXYZ(k, v.x, v.y, v.z); } } // feet on the ground
  shell.setAttribute('position', P); shell.setAttribute('aLift', new THREE.BufferAttribute(a, 1)); shell.userData = g.userData; if (!g.boundingSphere) g.computeBoundingSphere(); shell.boundingBox = g.boundingBox; shell.boundingSphere = g.boundingSphere; m.geometry = shell; }
export function seatOwned(g, L) { const p = g.attributes.position; if (!L.some(Boolean)) return g; for (let k = 0; k < p.count; k++) if (L[k] && p.getY(k) < 0.06) p.setY(k, Math.min(p.getY(k), hillAt(p.getX(k), -p.getZ(k)) - L[k] - 0.35)); g.setAttribute('aLift', new THREE.Float32BufferAttribute(L, 1)); return g; } // the maker knows which house each piece is of
export function watch(world) { const add = world.add; world.add = function (...l) { for (const o of l) if (o && o.traverse) o.traverse(seat); return add.apply(this, l); }; }
// Plot meshes are streamed on foot. Return two disjoint lists, just like
// splitFlat. Never keep the original broad triangle underneath its cut
// pieces. Interpolating the heights of three distant corners can put the
// original face several metres above a valley.
export function splitPlot(p) {
  const pos=p.slice(), plain=[], slope=[];
  const {xy,mid}=cutter([{array:pos,width:3}]);
  for(let j=0;j<p.length/3;j+=3){
    for(const [a,b,c,up] of cut([j,j+1,j+2],xy,mid)){
      const out=up?slope:plain;
      for(const i of [a*3,b*3,c*3])out.push(pos[i],pos[i+1],pos[i+2]);
    }
  }
  return {plain:Float32Array.from(plain),slope:Float32Array.from(slope)};
}
export const houses = all;
