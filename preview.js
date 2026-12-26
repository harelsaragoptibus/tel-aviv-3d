import { readPreview } from './preview-tile.mjs?v=1';
// Draw the survey around the camera while the detailed city loads.
// The two scenes share one canvas, projection and MapControls instance.
import { previewInput } from './preview-input.mjs?v=1';
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
export const camera = new THREE.PerspectiveCamera(38, 1, 1.5, 30000);
export const controls = new MapControls(camera, previewInput(renderer.domElement, () => active));
export const LOWQ = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
export const PR_MAX = Math.min(devicePixelRatio, LOWQ ? 1.5 : 1.75);
const $ = id => document.getElementById(id);
let loading = $('loading');
const params = new URLSearchParams(location.hash.slice(1));
const scene = new THREE.Scene();
const light = params.get('t');
const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit' }));
const night = light === 'night' || ((!light || light === 'now') && (hour < 6 || hour >= 18));
const sky = night ? 0x233044 : 0xcadfe8;
scene.background = new THREE.Color(sky);
scene.fog = new THREE.FogExp2(sky, 0.00038);
const tiles = new Map(), failed = new Set();
let labels = [], fetching = false;
let active = true, queued = false, index;
renderer.setPixelRatio(PR_MAX);
$('scene').appendChild(renderer.domElement);
controls.maxPolarAngle = 1.38;
controls.minDistance = 3;
controls.maxDistance = 9000;
controls.zoomToCursor = true;
controls.screenSpacePanning = false;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  requestDraw();
}
addEventListener('resize', resize);
resize();

function locate(x, y) {
  controls.target.set(x, 0, -y);
  camera.position.set(x + 420, 460, -y + 620);
  controls.update();
}
locate(-1792, -2496);
const saved = params.get('c')?.split(',').map(Number);
if (saved?.length === 5 && saved.every(Number.isFinite)) {
  const [x, y, distance, azimuth, polar] = saved;
  controls.target.set(x, 0, -y);
  camera.position.setFromSphericalCoords(distance, polar, azimuth).add(controls.target);
  controls.update();
}

// One indexed mesh per tile. Roof colours and wall lengths come from the
// survey. Wall UVs count approximate window bays and storeys.
const material = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, vertexColors: true, fog: true,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), night: { value: Number(night) } },
  vertexShader: `
    varying vec3 tint; varying vec2 bay; varying float height;
    #include <fog_pars_vertex>
    void main() {
      tint = color; bay = uv; height = position.y;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    varying vec3 tint; varying vec2 bay; varying float height; uniform float night;
    #include <fog_pars_fragment>
    void main() {
      vec3 c = tint * mix(vec3(1.), vec3(.11,.145,.23), night);
      if (bay.x >= 0.) {
        vec2 edge = abs(fract(bay)-.5);
        vec2 aa = max(fwidth(bay), vec2(.001));
        vec2 mask = 1. - smoothstep(vec2(.29,.27)-aa, vec2(.29,.27)+aa, edge);
        float lit = step(.72, fract(sin(dot(floor(bay), vec2(7.2,13.6))) * 921.3));
        vec3 pane = mix(vec3(.052,.106,.15), mix(vec3(.017,.033,.055), vec3(.98,.6,.24), lit), night);
        c = mix(c, pane, mask.x * mask.y * .88);
        c *= .68 + .32 * smoothstep(0., 17., height);
      }
      gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

function buildTile(data) {
  const pos = [], color = [], uv = [], ids = [], c = new THREE.Color();
  const q = index.q, streets = [];
  function point(x, y, z, u = -1, v = -1) {
    pos.push(x, z, -y); color.push(c.r, c.g, c.b); uv.push(u, v);
  }
  for (const [height, roof, ring, faces] of data.buildings) {
    const h = height / 10, start = pos.length / 3;
    c.setHex(roof);
    for (let i = 0; i < ring.length; i += 2) point(ring[i] / q, ring[i + 1] / q, h);
    for (const j of faces) ids.push(start + j);
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, x = ring[i] / q, y = ring[i + 1] / q;
      const X = ring[j] / q, Y = ring[j + 1] / q, len = Math.hypot(X - x, Y - y);
      if (!len) continue;
      const shade = .52 + .47 * Math.max(0, ((x - X) * .75 + (y - Y) * .66) / len);
      c.setHex(h > 45 ? 0xb7d2dc : 0xf0e6d8).multiplyScalar(shade);
      const n = pos.length / 3, bays = Math.max(1, Math.round(len / 3)), floors = Math.max(1, Math.round(h / 3.2));
      point(x, y, 0, 0, 0); point(X, Y, 0, bays, 0);
      point(X, Y, h, bays, floors); point(x, y, h, 0, floors);
      ids.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  for (const [width, path, name] of data.roads) {
    let longest = 0, label;
    for (let i = 2; i < path.length; i += 2) {
      const x = path[i-2] / q, y = path[i-1] / q, X = path[i] / q, Y = path[i+1] / q;
      const len = Math.hypot(X - x, Y - y);
      if (!len) continue;
      const dx = (y - Y) / len, dy = (X - x) / len;
      for (const edge of [2, 0]) {
        const w = width / 8 + edge, z = edge ? .05 : .1, n = pos.length / 3;
        c.setHex(edge ? 0xd5ccbb : 0x717577);
        point(x + w*dx, y + w*dy, z); point(X + w*dx, Y + w*dy, z);
        point(X - w*dx, Y - w*dy, z); point(x - w*dx, y - w*dy, z);
        ids.push(n, n+1, n+2, n, n+2, n+3);
      }
      if (name && len > longest) {
        longest = len;
        label = { point: new THREE.Vector3((x+X)/2, 1, -(y+Y)/2), name, weight: width * len };
      }
    }
    if (label) streets.push(label);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ids);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, material));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), treeMat, data.trees.length / 3);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < data.trees.length; i += 3) {
    const r = data.trees[i+2] / 10;
    trees.setMatrixAt(i / 3, matrix.makeScale(r, r, r).setPosition(data.trees[i] / q, r * 1.6, -data.trees[i+1] / q));
  }
  group.add(trees);
  group.userData.streets = streets;
  return group;
}
const treeMat = new THREE.MeshLambertMaterial({ color: night ? 0x233b31 : 0x719451, flatShading: true, toneMapped: false });
const sun = new THREE.DirectionalLight(0xfff4da, 2);
sun.position.set(-4, 7, 5);
scene.add(sun, new THREE.HemisphereLight(0xf0faff, 0xcbbaa5, 1.5));

function drawLabels() {
  const shown = new Set(), used = [], p = new THREE.Vector3(), items = [];
  for (const label of labels) {
    const text = label.name[hebrew ? 1 : 0] || label.name[1];
    if (!text || shown.has(text)) continue;
    p.copy(label.point).project(camera);
    const x = (1 + p.x) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
    if (Math.abs(p.z)>1 || x<75 || x>innerWidth-75 || y<85 || y>innerHeight-100) continue;
    if (used.some(([a,b]) => Math.abs(a-x)<190 && Math.abs(b-y)<85)) continue;
    const el = document.createElement('span');
    el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px';
    items.push(el); shown.add(text); used.push([x,y]);
    if (items.length >= (LOWQ ? 4 : 12)) break;
  }
  $('preview-labels').replaceChildren(...items);
}

async function loadTile(key) {
  const r = await fetch('preview/' + key + '.bin?v=2');
  if (!r.ok) throw Error('Missing survey tile ' + key);
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const data = readPreview(new Uint8Array(bytes));
  if (!active) return;
  const group = buildTile(data);
  tiles.set(key, group);
  scene.add(group);
  if (tiles.size > 6) {
    const far = nearby().reverse().find(t => tiles.has(t.key)).key;
    const old = tiles.get(far);
    old.traverse(dispose);
    scene.remove(old);
    tiles.delete(far);
  }
  labels = [...tiles.values()].flatMap(g => g.userData.streets).sort((a,b) => b.weight - a.weight);
}

function nearby() {
  const [x, y] = index.places[0].p, size = index.size;
  const cx = (controls.target.x - x) / size, cy = (-controls.target.z - y) / size;
  return index.keys.map(key => {
    const [i,j] = key.split('_').map(Number);
    return { key, x: x + i*size, y: y + j*size, distance: Math.hypot(i-cx, j-cy) };
  }).sort((a,b) => a.distance - b.distance);
}
// Fetch one visible neighbour at a time, rechecking the camera after each load.
function fillView() {
  if (fetching) return;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const half = index.size / 2;
  const next = nearby().slice(0, 6).find(t => t.distance < 1.45 && !tiles.has(t.key) && !failed.has(t.key) &&
    frustum.intersectsBox(new THREE.Box3(
      new THREE.Vector3(t.x - half, 0, -t.y - half), new THREE.Vector3(t.x + half, 200, -t.y + half))));
  if (!next) return;
  fetching = true;
  loadTile(next.key).catch(error => {
    failed.add(next.key);
    console.warn(error);
  }).finally(() => {
    fetching = false;
    requestDraw();
  });
}

function drawPreview() {
  if (queued) cancelAnimationFrame(queued);
  queued = 0;
  if (!active || !tiles.size) return;
  renderer.render(scene, camera);
  drawLabels();
  fillView();
}

function requestDraw() {
  if (active && !queued) queued = requestAnimationFrame(drawPreview);
}

export const PLACE_HE = { Rothschild: 'שדרות רוטשילד', Azrieli: 'עזריאלי', 'Old Jaffa': 'יפו העתיקה', Florentin: 'פלורנטין', 'Dizengoff Sq.': 'כיכר דיזנגוף', 'Old Port': 'נמל תל אביב', 'Yarkon Park': 'פארק הירקון', 'Ramat Aviv': 'רמת אביב', 'Savidor station': 'תחנת סבידור' };
export const initialLanguage = (() => { if (params.get('l') === 'he' || params.get('l') === 'en') return params.get('l'); try { const v = localStorage.getItem('tlv3d-lang'); if (v === 'he' || v === 'en') return v; } catch {} return (navigator.language || '').toLowerCase().startsWith('he') ? 'he' : 'en'; })();
const hebrew = initialLanguage === 'he';
// The detailed materials sample this same aerial. Retain its GPU allocation
// across handoff, including when the image finishes after the preview.
export const groundU = { uGMap: { value: null }, uGOn: { value: 0 } };
const terrain = new THREE.TextureLoader().load(LOWQ ? 'ground_s.webp?v=2' : 'ground.webp?v=2', t => {
  groundU.uGMap.value = t;
  groundU.uGOn.value = 1;
  requestDraw();
});
terrain.colorSpace = THREE.SRGBColorSpace;
terrain.anisotropy = 4;
async function start() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12288, 13824),
    new THREE.MeshBasicMaterial({ map: terrain, color: night ? 0x566077 : 0xffffff, toneMapped: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -768;
  scene.add(ground);
  index = await fetch('preview/index.json?v=1').then(r => r.json());
  const first = nearby()[0].key;
  await loadTile(first);
  if (!active) return;
  const select = $('preview-place');
  select.add(new Option(hebrew ? 'מעבר אל…' : 'Go to…', ''));
  select.options[0].disabled = true;
  select.dir = hebrew ? 'rtl' : 'ltr';
  for (const [i, place] of index.places.entries()) select.add(new Option(hebrew ? PLACE_HE[place.n] || place.n : place.n, i));
  select.onchange = () => {
    locate(...index.places[select.value].p);
    select.selectedIndex = 0;
  };
  controls.addEventListener('change', onInput);
  controls.addEventListener('start', onInput);
  loading.classList.add('navigable');
  requestDraw();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

let pendingPaint = null, lastYield = 0;
function onInput() {
  if (!active || document.hidden) {
    requestDraw();
    return;
  }
  // Coalesce the two fingers into one high priority draw. Submitting
  // before the next animation callback avoids waiting an extra frame.
  if (pendingPaint) {
    requestDraw();
    return;
  }
  const submit = () => {
    if (!active) return;
    drawPreview();
    return new Promise(resolve => {
      const timer = setTimeout(resolve, 40);
      requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
    });
  };
  pendingPaint = (globalThis.scheduler?.postTask
    ? scheduler.postTask(submit, { priority: 'user-blocking' })
    : Promise.resolve().then(submit)).finally(() => { pendingPaint = null; });
}

export async function tick() {
  const elapsed = performance.now() - lastYield;
  if (!pendingPaint && elapsed < 2) return;
  // A ready background task can run again while touch input is still
  // coming from the compositor. After overrunning a frame, leave a short
  // gap before the next batch, especially between large texture uploads.
  const delay = LOWQ && active && !document.hidden && lastYield && elapsed > 22
    ? Math.min(12, elapsed / 4) : 0;
  if (globalThis.scheduler?.postTask) await scheduler.postTask(() => {}, { priority: 'background', delay });
  else await new Promise(resolve => setTimeout(resolve, delay));
  if (pendingPaint) await pendingPaint;
  lastYield = performance.now();
}

function dispose(obj) {
  obj.geometry?.dispose();
  if (obj.material?.map !== terrain) obj.material?.map?.dispose();
  if (obj.isInstancedMesh) obj.dispose();
  if (obj.material && obj.material !== material && obj.material !== treeMat) obj.material.dispose();
}

export function finishPreview() {
  active = false;
  controls.removeEventListener('change', onInput);
  controls.removeEventListener('start', onInput);
  scene.traverse(dispose);
  tiles.clear();
  scene.clear();
  labels.length = 0;
  material.dispose();
  treeMat.dispose();
  loading.remove();
  loading = null;
}

// A missing tile, unsupported decoder or stalled fetch must not block the main map.
export const previewReady = Promise.race([
  start().catch(error => console.warn('Survey preview unavailable', error)),
  new Promise(resolve => setTimeout(resolve, 1500)),
]);
