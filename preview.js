import { beginPreview, previewGeometry } from './preview-work.mjs?v=142';
import { readPreview } from './preview-tile.mjs?v=142';
// Draw the survey around the camera while the detailed city loads.
// The two scenes share one canvas, projection and MapControls instance.
import { previewInput } from './preview-input.mjs?v=142';
import * as THREE from 'three';
import { previewSea } from './preview-sea.js?v=142';
import { placeOf, openAtView, placeDistance, englishStreet } from './find.js?v=142';
import { MapControls } from 'three/addons/controls/MapControls.js';

// Start the manifest before WebGL context creation and clock setup.
const stopDownloads = new AbortController(), { signal } = stopDownloads;
const indexRequest = fetch('preview/index.json?v=1', { signal, priority: 'high' }).then(r => r.json());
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
// A thin strip of sky follows the horizon as the camera tips. It costs
// 256 bytes and is released with the temporary scene.
const sky = night ? 0x26364a : 0xd4e5ef;
scene.fog = new THREE.FogExp2(sky, night ? .00034 : .000265);
const gradient = new Uint8Array(64 * 4);
const zenith = night ? 0x101928 : 0x89b6d9;
for (let i = 0; i < 64; ++i) {
  const u = i / 63, k = u*u*(3-2*u);
  for (let j = 0; j < 3; ++j) {
    const shift = 16 - 8*j;
    gradient[i*4+j] = ((sky >> shift) & 255) * (1-k) + ((zenith >> shift) & 255) * k;
  }
  gradient[i*4+3] = 255;
}
const skyStrip = new THREE.DataTexture(gradient, 1, 64);
skyStrip.colorSpace = THREE.SRGBColorSpace;
skyStrip.minFilter = skyStrip.magFilter = THREE.LinearFilter;
skyStrip.needsUpdate = true;
scene.background = skyStrip;
const tiles = new Map(), failed = new Set(), layout = [], labelNodes = [];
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

function locate(x, y, distance, azimuth, polar) { // as in a #c= link
  controls.target.set(x, 0, -y);
  camera.position.setFromSphericalCoords(distance, polar, azimuth).add(controls.target);
  controls.update();
}
locate(...openAtView(camera.aspect));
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
  side: THREE.DoubleSide, vertexColors: true, fog: true, toneMapped: false,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), night: { value: Number(night) } },
  vertexShader: `
    varying vec4 tint; varying vec2 bay; varying float height;
    #include <fog_pars_vertex>
    void main() {
      tint = color; bay = uv; height = position.y;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    varying vec4 tint; varying vec2 bay; varying float height; uniform float night;
    #include <fog_pars_fragment>
    void main() {
      vec3 c = tint.rgb * mix(vec3(1.), vec3(.11,.145,.23), night);
      if (bay.x >= 0.) {
        vec2 cell = floor(bay), edge = abs(fract(bay)-.5);
        vec2 aa = max(.54 * fwidth(bay), vec2(.001));
        vec2 opening = mix(vec2(.29,.28), vec2(.45,.34), tint.a);
        vec2 pane = 1. - smoothstep(opening-aa, opening+aa, edge);
        // Average very small windows into their wall. Otherwise rows of
        // bright aliasing bands travel along the coast when panning.
        float closeUp = 1. - smoothstep(.19,.48,max(aa.x,aa.y));
        float amount = mix(4. * opening.x * opening.y, pane.x * pane.y, closeUp);
        float variation = fract(dot(cell,vec2(.75488,.56984)) + tint.a * 17.);
        float high = smoothstep(4.,54.,height);
        vec3 glass = mix(vec3(.035,.062,.083), vec3(.105,.198,.294), high * tint.a);
        glass *= .78 + .48 * mix(.5,variation,closeUp);
        if (night > .5) {
          float lit = mix(.15, step(.75, variation), closeUp);
          glass = mix(vec3(.01,.025,.043),vec3(.99,.64,.28),lit);
        }
        c = mix(c, glass, amount * .96);
        c *= .58 + .42 * smoothstep(0., 14., height);
      }
      gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

function buildTile(data) {
  const q = index.q;
  const { pos, color, uv, ids, streets } = previewGeometry(data, q, new THREE.Color());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(ids, 1));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, material));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), treeMat, data.trees.length / 3);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < data.trees.length; i += 3) {
    const r = data.trees[i+2] / 10;
    trees.setMatrixAt(i / 3, matrix.makeScale(r * (.88 + (data.trees[i] & 7) * .032), r * (.94 + (data.trees[i+1] & 7) * .053), r).setPosition(data.trees[i] / q, r * 1.6, -data.trees[i+1] / q));
  }
  group.add(trees);
  for (const label of streets) label.name = [englishStreet(label.name[1], label.name[0]), label.name[1]];
  group.userData.streets = streets;
  return group;
}
const treeMat = new THREE.MeshLambertMaterial({ color: night ? 0x1b2e27 : 0x4f6f3c, toneMapped: false });
const sun = new THREE.DirectionalLight(0xfff4da, 2);
sun.position.set(-4, 7, 5);
scene.add(sun, new THREE.HemisphereLight(0xf0faff, 0xcbbaa5, 1.5));

function drawLabels() {
  const shown = new Set(), used = [], p = new THREE.Vector3();
  for (const label of labels) {
    const text = label.name[hebrew ? 1 : 0] || label.name[1];
    if (!text || shown.has(text)) continue;
    p.set(label.x, 1, -label.y).project(camera);
    const x = (1 + p.x) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
    if (Math.abs(p.z)>1 || x<75 || x>innerWidth-75 || y<85 || y>innerHeight-100) continue;
    if (used.some(([a,b]) => Math.abs(a-x)<190 && Math.abs(b-y)<85)) continue;
    let el = labelNodes[used.length];
    if (!el) {
      el = document.createElement('span');
      labelNodes.push(el);
      $('preview-labels').appendChild(el);
    }
    if (el.textContent !== text) el.textContent = text;
    el.hidden = false;
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
    shown.add(text); used.push([x,y]);
    if (used.length >= (LOWQ ? 4 : 12)) break;
  }
  for (let i = used.length; i < labelNodes.length; ++i) labelNodes[i].hidden = true;
}

// Start at most one adjacent download while the first is in flight.
// Keep parsing and building serial, and check the camera again after
// each frame: a jump from the place picker can change the priority.
const requests = new Map();
function requestTile(key, priority = 'auto') {
  if (requests.has(key)) return;
  requests.set(key, fetch('preview/' + key + '.bin?v=2', { signal, priority })
    .then(async r => {
      if (!r.ok) throw Error('Missing survey tile ' + key);
      const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return { bytes };
    }).catch(error => ({ error })));
}

async function loadTile(key) {
  requestTile(key);
  const { bytes, error } = await requests.get(key);
  requests.delete(key);
  if (!active) return;
  if (error) throw error;
  const group = buildTile(readPreview(new Uint8Array(bytes)));
  tiles.set(key, group);
  scene.add(group);
  if (tiles.size > 6) {
    const far = nearby().slice().reverse().find(t => tiles.has(t.key)).key;
    const old = tiles.get(far);
    old.traverse(dispose);
    scene.remove(old);
    tiles.delete(far);
  }
  labels = [...tiles.values()].flatMap(g => g.userData.streets).sort((a,b) => b.weight - a.weight);
}

const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
function nearby() {
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const t of layout) {
    const dx = (t.x - controls.target.x) / index.size, dy = (t.y + controls.target.z) / index.size;
    t.distance = dx*dx + dy*dy;
    t.visible = t.distance <= 1.7*1.7 && frustum.intersectsBox(t.box);
  }
  return layout.sort((a,b) => b.visible - a.visible || a.distance - b.distance);
}

function fillView() {
  if (fetching) return;
  const next = nearby().slice(0, 6).find(t => t.visible && !tiles.has(t.key) && !failed.has(t.key));
  if (!next) return;
  fetching = true;
  loadTile(next.key).catch(error => {
    failed.add(next.key);
    if (active) console.warn(error);
  }).finally(() => {
    fetching = false;
    requestDraw();
  });
}

let firstDraw = true;
function drawPreview() {
  if (queued) cancelAnimationFrame(queued);
  queued = 0;
  if (!active || !tiles.size) return;
  const angle = controls.getPolarAngle(), half = Math.tan(camera.fov * Math.PI / 360), radius = Math.sin(angle) * half;
  skyStrip.offset.y = (.015 - Math.cos(angle) - radius) / .18;
  skyStrip.repeat.y = 2 * radius / .18;
  renderer.render(scene, camera);
  drawLabels();
  // Let the first frame reach the compositor before decoding a
  // prefetched neighbour. Keep a later camera move responsive.
  if (firstDraw) {
    firstDraw = false;
    requestAnimationFrame(() => { if (active) fillView(); });
  } else fillView();
}

function requestDraw() {
  if (active && !queued) queued = requestAnimationFrame(drawPreview);
}

export const PLACE_HE = { Rothschild: 'שדרות רוטשילד', Azrieli: 'עזריאלי', 'Old Jaffa': 'יפו העתיקה', Florentin: 'פלורנטין', 'Dizengoff Sq.': 'כיכר דיזנגוף', 'Old Port': 'נמל תל אביב', 'Yarkon Park': 'פארק הירקון', 'Ramat Aviv': 'רמת אביב', 'Savidor station': 'תחנת סבידור' };
export const initialLanguage = (() => { if (params.get('l') === 'he' || params.get('l') === 'en') return params.get('l'); try { const v = localStorage.getItem('tlv3d-lang'); if (v === 'he' || v === 'en') return v; } catch {} return (navigator.language || '').toLowerCase().startsWith('he') ? 'he' : 'en'; })();
const hebrew = initialLanguage === 'he';
if (hebrew && loading) { loading.dir = 'rtl'; loading.querySelector('label').textContent = 'תל אביב בתלת־ממד'; $('load-msg').textContent = 'טוען את תל אביב…'; }
// The detailed materials sample this same aerial. Retain its GPU allocation
// across handoff, including when the image finishes after the preview.
export const groundU = { uGMap: { value: null }, uGOn: { value: 0 } };
// Avoid a black ground plane if a tile beats the shared aerial on a
// slow connection. Keep the material on the same textured shader.
const blank = new THREE.DataTexture(new Uint8Array([201,193,170,255]), 1, 1);
blank.colorSpace = THREE.SRGBColorSpace;
blank.needsUpdate = true;
const groundMaterial = new THREE.MeshBasicMaterial({ map: blank, color: night ? 0x566077 : 0xffffff, toneMapped: false });
const terrain = new THREE.TextureLoader().load(LOWQ ? 'ground_s.webp?v=2' : 'ground.webp?v=2', t => {
  groundU.uGMap.value = t;
  groundU.uGOn.value = 1;
  if (active) { groundMaterial.map = t; blank.dispose(); requestDraw(); }
});
terrain.colorSpace = THREE.SRGBColorSpace;
terrain.anisotropy = 4;
async function start(requested) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12288, 13824), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -768;
  scene.add(ground, previewSea(night));
  index = await indexRequest;
  if (!active) return;
  const [cx, cy] = index.places[0].p, half = index.size / 2;
  for (const key of index.keys) {
    const [i,j] = key.split('_').map(Number), x = cx + i * index.size, y = cy + j * index.size;
    const box = new THREE.Box3(new THREE.Vector3(x-half,0,-y-half), new THREE.Vector3(x+half,240,-y+half));
    layout.push({ key, x, y, box });
  }
  camera.updateMatrixWorld();
  const [first, second] = nearby();
  requestTile(first.key, 'high');
  const net = navigator.connection;
  if (!net?.saveData && !/[23]g$/.test(net?.effectiveType)) {
    if (second?.visible && second.distance < 1) requestTile(second.key);
  }
  requested();
  await loadTile(first.key);
  if (!active) return;
  const select = $('preview-place');
  select.add(new window.Option(hebrew ? 'מעבר אל…' : 'Go to…', ''));
  select.options[0].disabled = true;
  select.dir = hebrew ? 'rtl' : 'ltr';
  for (const [i, place] of index.places.entries()) select.add(new window.Option(hebrew ? PLACE_HE[place.n] || place.n : place.n, i));
  select.onchange = () => {
    const pl = placeOf(index.places[select.value].p);
    locate(...pl.p, placeDistance(pl, camera.aspect), pl.v[1], pl.v[2]);
    select.selectedIndex = 0;
  };
  controls.addEventListener('change', onInput);
  controls.addEventListener('start', onInput);
  drawPreview();
  loading.classList.add('navigable');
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

// Once the city runs, a background task waits for an idle moment that a
// full frame loop never leaves: cars and people came a minute late. Give
// each frame a small share of the loading instead, right after its picture.
let share = 0, began = 0; // cars and people follow the city at once: a larger share at first
async function afterFrame(elapsed) {
  share += Math.min(elapsed, 50);
  if (share >= (performance.now() - (began ||= performance.now()) < 12000 ? 10 : 5)) {
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 100);
      requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
    });
    share = 0;
  }
  if (globalThis.scheduler?.postTask) await scheduler.postTask(() => {}, { priority: 'user-visible' });
  else await new Promise(resolve => setTimeout(resolve));
  lastYield = performance.now();
}

export async function tick() {
  const elapsed = performance.now() - lastYield;
  if (!pendingPaint && elapsed < 2) return;
  if (!active && !document.hidden) return afterFrame(elapsed);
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
  if (!active) return;
  active = false;
  stopDownloads.abort();
  requests.clear();
  skyStrip.dispose();
  layout.length = labelNodes.length = 0;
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
export const { requested: previewRequested, ready: previewReady } = beginPreview(start, error => {
  if (active) console.warn('Survey preview unavailable', error);
});
