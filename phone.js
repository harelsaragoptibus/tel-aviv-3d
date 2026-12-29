// The phone edition of the map: its own small program, never loading app.js. index.html starts it on phones (or with ?phone=1).
// The whole city is drawn from the tiles in preview/ (phone-city.js); optional parts add detail and may be missing or fail without harm:
//   phone-near.js  createNear(ctx)          houses, trees and streets within about 180 m
//   phone-mid.js   createMid(ctx)           the town from there to about 1.3 km
//   phone-bus.js   createBuses(ctx)         live buses and light rail
//   phone-find.js  createFind(ctx, buses)   search and the info sheet
//   phone-signs.js createSigns(ctx, ...)    lettering, flag and paving of a few known places
// phone-trim.js takes the triangles under a closer view out of the lists of the farther ones.
//
// ctx = { THREE, scene, camera, controls, renderer, canvas, level, lang(), night(), sunDir, sunColor, skyColor, U, on(event, fn) -> off, emit, invalidate(), toScreen(x, y, h), groundAt(sx, sy), flyTo(x, y, dist, az, pol), say(text, ms), layer(name), busy() }
//   events: 'tick'(dtMs, now) every frame, also when nothing is drawn; 'moved'({ x, y, dist }); 'light'; 'lang'; 'drop'(level); 'tap'({ x, y, sx, sy, bus });
//   ctx.height(x, y) is the ground above the town's level; positions of the camera, toScreen and all meshes count from that level too.
//   Whatever is added to the scene after the first picture waits unseen until its shader is ready (gate), so nothing has to warm up by itself.
//           'layers'({ name, on }) for buses, labels, trees, names; 'close' when the info sheet is closed; 'restored' after the graphics card was lost and came back
//   map metres: x east, y north; three.js: (x, height, -y). Materials of the parts may use the scene's lights, fog and shadow map (castShadow, receiveShadow).
// The near view tells what it replaces: near.tileSize (metres), near.x0, near.y0 and near.hides('i_j') for square i = floor((x - x0) / tileSize), j likewise with y.
// A house belongs to the square that holds the middle of its bounding box. hides() is read again a few times a second; call ctx.invalidate() when it changes.
import { openAtView } from './find.js?v=143';
import { unpack, readHill } from './phone-hill.js?v=143';
import { firstLanguage, panels, trouble, calm } from './phone-panel.js?v=143';

const params = new URLSearchParams(location.hash.slice(1)), $ = (id) => document.getElementById(id), clamp = (a, b, v) => Math.max(a, Math.min(b, v)), started = performance.now();
let lang = firstLanguage(params); document.documentElement.lang = lang; document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'; if (lang === 'he' && $('load-msg')) $('load-msg').textContent = 'טוען את תל אביב…';

// ---- how much this phone can take: 0 all, 1 no shadows and fewer tiles, 2 only the far city. A page that was killed while open starts one step lower.
const MEMO = 'tlv3d-phone'; const memo = (() => { try { return JSON.parse(sessionStorage.getItem(MEMO)) || {}; } catch { return {}; } })(), save = (o) => { Object.assign(memo, o); try { sessionStorage.setItem(MEMO, JSON.stringify(memo)); } catch {} };
// The full quality is for everyone. A phone starts lower only after it really failed: the page died twice in a row within seconds of being used, or the graphics card or the memory gave out today. A reload is no failure, and a good minute clears the record.
const died = memo.beat && Date.now() - memo.beat < 15000 ? (memo.died || 0) + 1 : 0, hurt = memo.hurt && Date.now() - memo.hurt < 864e5 ? memo.rung || 0 : 0;
let level = clamp(0, 2, Math.max(hurt, died >= 4 ? 2 : died >= 2 ? 1 : 0)); save({ level, died, beat: Date.now(), alive: 0 }); setTimeout(() => save({ died: 0 }), 60000); setInterval(() => { if (!document.hidden) save({ beat: Date.now() }); }, 5000);
addEventListener('pagehide', () => save({ beat: 0, died: 0 })); addEventListener('visibilitychange', () => save({ beat: document.hidden ? 0 : Date.now() }));

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), get = async (url, tries = 4) => { for (let i = 0; ; i++) { try { const c = new AbortController(), stop = setTimeout(() => c.abort(), 25000); const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw Error(url + ' ' + r.status); return { r, stop }; } catch (e) { if (i >= tries) throw e; await wait(500 * 2 ** i); } } };
const json = async (url) => { const { r, stop } = await get(url); try { return await r.json(); } finally { clearTimeout(stop); } };
const again = async (load) => { for (let i = 0; ; i++) { try { return await load(i); } catch (e) { if (i >= 3) throw e; await wait(700 * 2 ** i); } } };
const hillSoon = (async () => { const { r, stop } = await get('phone/hill.bin?v=1', 2), b = await unpack(r); clearTimeout(stop); return b; })().catch((e) => { console.warn('phone: hills', e); return null; });
const indexSoon = json('preview/index.json?v=1'); indexSoon.catch(() => {});

async function main() {
  let THREE, MapControls;
  try { [THREE, { MapControls }] = await Promise.all([import('three'), import('three/addons/controls/MapControls.js')]); } catch (e) { console.warn(e); return trouble(lang, 'errNet', () => location.reload()); }
  const [{ createLight }, { createCity }, { touch }] = await Promise.all([import('./phone-light.js?v=143'), import('./phone-city.js?v=143'), import('./phone-touch.js?v=143')]);
  let renderer; try { renderer = new THREE.WebGLRenderer({ antialias: level < 2, powerPreference: 'high-performance', stencil: false }); } catch (e) { console.warn(e); return trouble(lang, 'errGl', () => location.reload()); }
  const canvas = renderer.domElement, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 2, 30000), controls = new MapControls(camera, canvas); $('scene').append(canvas); renderer.info.autoReset = false;
  Object.assign(controls, { maxPolarAngle: 1.42, minDistance: 22, maxDistance: 11000, zoomToCursor: true, screenSpacePanning: false, enableDamping: true, dampingFactor: .16 });

  // ---- size and sharpness. The picture is redrawn in the same turn as a change, so a change never shows as a flash.
  const DPR = window.devicePixelRatio || 1, TOP = Math.min(DPR, level ? 1.5 : 2), LOW = Math.min(DPR, 1); let W = 0, H = 0, pr = Math.min(DPR, level ? 1.25 : 1.5), sharp = false;
  const size = () => { const w = innerWidth, h = innerHeight; if (w === W && h === H || !w || !h) return; W = w; H = h; camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.setPixelRatio(sharp ? TOP : pr); renderer.setSize(W, H, false); dirty = true; };
  const ratio = (v) => { if (Math.abs(renderer.getPixelRatio() - v) > .01) { renderer.setPixelRatio(v); dirty = true; } };
  let dirty = true; size(); addEventListener('resize', size); addEventListener('orientationchange', () => { size(); setTimeout(size, 250); });

  // ---- first view, from the link or the same opening as the full map
  const hill = readHill(await hillSoon), height = hill.at; const look = (x, y, d, az, pol) => { controls.target.set(x, height(x, y), -y); camera.position.setFromSphericalCoords(d, pol, az).add(controls.target); camera.lookAt(controls.target); }; const linked = params.get('c')?.split(',').map(Number), start = linked?.length === 5 && linked.every(Number.isFinite) ? linked : openAtView(camera.aspect); look(start[0], start[1], clamp(4, 11000, start[2]), start[3], clamp(.03, 1.42, start[4]));
  const limit = () => { const t = controls.target, x = clamp(-9000, 9200, t.x), z = clamp(-8600, 9000, t.z); if (x !== t.x || z !== t.z) { camera.position.x += x - t.x; camera.position.z += z - t.z; t.x = x; t.z = z; } };

  // ---- the shared context
  const events = new Map(), on = (n, f) => { let s = events.get(n); if (!s) events.set(n, s = new Set()); s.add(f); return () => s.delete(f); }, emit = (n, ...a) => { for (const f of events.get(n) || []) try { f(...a); } catch (e) { if (!f.warned) { f.warned = 1; console.warn('phone: ' + n, e); } } };
  const invalidate = () => { dirty = true; }, light = createLight(THREE, { scene, camera, renderer, level, hill }), v3 = new THREE.Vector3(), layers = { buses: true, labels: false, trees: true, names: true, weather: true };
  const project = (x, y, h) => { v3.set(x, h || 0, -y).applyMatrix4(camera.matrixWorldInverse); const w = -v3.z; if (w < 1) return null; v3.applyMatrix4(camera.projectionMatrix); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, z: v3.z, w }; };
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ground3 = (sx, sy, out, at0) => { nd.set(sx / W * 2 - 1, 1 - sy / H * 2); camera.updateMatrixWorld(); ray.setFromCamera(nd, camera); flat.constant = -(at0 ?? controls.target.y); const p = ray.ray.intersectPlane(flat, out); return p && p.distanceTo(camera.position) < 25000 ? p : null; };
  const spot = (sx, sy) => { let h = controls.target.y, p = null; for (let i = 0; i < 5; i++) { p = ground3(sx, sy, new THREE.Vector3(), h); if (!p) return null; const g = height(p.x, -p.z); if (Math.abs(g - h) < .1) break; h = g; } return p; }; // where a finger meets the ground, hills included
  const dist = () => camera.position.distanceTo(controls.target); let fly = null, toasts = 0;
  const flyTo = (x, y, d = 650, az = null, pol = null) => { const to = new THREE.Vector3(x, height(x, y), -y), off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off), T1 = az ?? s.theta, turn = Math.atan2(Math.sin(T1 - s.theta), Math.cos(T1 - s.theta)), far = controls.target.distanceTo(to); fly = { t0: performance.now(), a: controls.target.clone(), b: to, r0: s.radius, r1: clamp(8, 11000, d), th0: s.theta, dth: turn, p0: s.phi, p1: pol ?? s.phi, ms: clamp(700, 2600, 700 + far * .5), arc: Math.min(1800, far * .32) }; };
  const say = (text, ms = 2400) => { let el = $('notice'); if (!el) { el = document.createElement('div'); el.id = 'notice'; el.className = 'card'; el.setAttribute('role', 'status'); document.body.append(el); } el.textContent = text; el.hidden = !text; clearTimeout(toasts); toasts = setTimeout(() => { el.hidden = true; }, ms); };
  const ctx = { THREE, scene, camera, controls, renderer, canvas, get level() { return level; }, lang: () => lang, night: () => light.U.uNight.value, sunDir: light.U.uSun.value, sunColor: light.U.uSunC.value, skyColor: light.U.uHor.value, U: light.U, light, on, emit, invalidate, height, toScreen: project, groundAt: (sx, sy) => { const p = spot(sx, sy); return p && { x: p.x, y: -p.z }; }, flyTo, say, layer: (n) => !!layers[n], thrift: () => thrift, busy: () => moving, settled: () => settled, /* the opening view is complete: small extras may be fetched */ parts: { get near() { return near; }, get mid() { return mid; }, get buses() { return buses; } } };

  light.set(params.get('t') || 'now'); let index; try { index = await again(async (i) => (i ? json('preview/index.json?v=1') : indexSoon)); } catch (e) { console.warn(e); return trouble(lang, 'errNet', () => location.reload()); }
  let first = true, ui = null, near = null, mid = null, signs = null, settled = false, buses, find = null, streetsNew = false;
  const city = createCity(THREE, { scene, camera, light, index, onTile: () => { calm(); dirty = true; if (!groundAsked) { groundAsked = true; loadGround(); } }, onLand: (d, e) => land(d, e), onStreets: () => { streetsNew = true; }, onError: (key, tries, text) => { console.warn('phone: tile', key, text); if (first && tries >= 3) trouble(lang, 'errNet', () => { calm(); $('loading')?.classList.remove('navigable'); const s = $('preview-status'); if (s) s.hidden = false; city.retry(); }); else if (!first && tries === 2) say(ui?.t('wait') || '', 4000); } });
  city.cap = level ? 30e6 : 52e6; addEventListener('online', () => { city.retry(); if (!near && !level) loadNear(); });

  // ---- the ground: exact outlines, the small aerial picture and the depth of the sea near the beach. Pictures are decoded away from the main thread and handed over once.
  const picture = async (url, use, raw) => { const { r, stop } = await get(url); const blob = await r.blob(); clearTimeout(stop); let img; try { img = await createImageBitmap(blob, raw ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : undefined); } catch { img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(blob); }); } const t = use(img); if (t && img.close) t.onUpdate = () => { t.onUpdate = null; img.close(); }; dirty = true; };
  let landTries = 0; const land = (d, error) => { if (error) { console.warn('phone:', error); if (landTries++ < 6) setTimeout(() => city.ground(), 1000 * 2 ** landTries); return; } landTries = 0; light.land(d, city.landTrim); light.yield(city.taken, city.takenNear); shadowsOld = dirty = true; };
  function loadGround() {
    again(() => picture('ground_s.webp?v=2', (img) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = level ? 1 : 4; t.needsUpdate = true; light.picture(t); return t; })).catch((e) => console.warn(e));
    city.ground(); again(() => picture('coast_shore.webp?v=1', (img) => light.depths(img), true)).catch((e) => console.warn(e));
  }
  let groundAsked = false;

  // ---- moves of the camera
  const zoomAbout = (pivot, k, ms) => { const d = dist() / k; if (d < controls.minDistance * .8 || d > controls.maxDistance) return; const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); fly = { t0: performance.now(), a: controls.target.clone(), b: pivot.clone().add(controls.target.clone().sub(pivot) .divideScalar(k)), r0: s.radius, r1: d, th0: s.theta, dth: 0, p0: s.phi, p1: s.phi, ms, arc: 0 }; };
  const hand = touch(THREE, { camera, controls, el: canvas, groundAt: ground3, zoomAbout, limit, stopFly: () => { fly = null; ui?.stop(); $('help').hidden = true; }, onTap: (sx, sy) => { let bus = null; try { bus = layers.buses && buses?.pick?.(sx, sy); } catch (e) { console.warn(e); } const p = spot(sx, sy); if (bus != null && bus !== false) { try { buses.follow(bus); } catch (e) { console.warn(e); } } if (p || bus) emit('tap', { x: p?.x, y: p ? -p.z : undefined, sx, sy, bus: bus || null }); } });
  canvas.addEventListener('wheel', () => { fly = null; ui?.stop(); }, { passive: true });

  // ---- one ring for "my location"
  let ring = null; const here = (x, y) => { if (!ring) { ring = new THREE.Mesh(new THREE.RingGeometry(5, 8, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f7fd0, depthTest: false, transparent: true, fog: false })); ring.renderOrder = 950; scene.add(ring); } ring.position.set(x, height(x, y) + .5, -y); flyTo(x, y, 380, null, .95); emit('here', { x, y }); };
  const hash = () => { const t = controls.target, o = camera.position.clone().sub(t), d = o.length(), p = [`c=${Math.round(t.x)},${Math.round(-t.z)},${Math.round(d)},${Math.atan2(o.x, o.z).toFixed(2)},${Math.acos(clamp(-1, 1, o.y / d)).toFixed(2)}`]; if (light.mode !== 'now') p.push('t=' + light.mode); p.push('l=' + lang); const h = '#' + p.join('&'); if (h !== location.hash) try { history.replaceState(history.state, '', h); } catch {} };
  const relight = () => { light.apply(); light.shadows(controls.target.x, -controls.target.z, dist(), true); document.documentElement.classList.toggle('dark-map', light.U.uNight.value > .4); emit('light'); dirty = true; };

  // ---- drawing: only when something changed. Sharpness and rhythm follow what the phone manages.
  let moving = false, still = 0, last = 0, drew = 0, slow = 0, fast = 0, every = 1, raised = 0, ceiling = TOP, lookAt = 0, n = 0, moved_ = false, beats = new Float32Array(24), count = 0; const prev = new THREE.Matrix4(), told = { x: 1e9, y: 0, d: 0 };
  // One picture stays under a million triangles: where a place holds more, far and small things thin out first (thrift 0: all, 1: the least).
  let thrift = 0, weighed = 0; function weigh(now) { if (now - weighed < 350) return; weighed = now; const n = renderer.info.render.triangles, was = thrift; if (n > 2.6e6) thrift = Math.min(1, thrift + (n > 3.2e6 ? .3 : .12)); else if (n < 2.2e6) thrift = Math.max(0, thrift - .06); if (thrift !== was) dirty = true; }
  function render(now) {
    try { if (mirror && near && shown_ && !fly && mirror.step(moving)) dirty = true; else if (mirror && near && shown_ && now - still < 1500) dirty = true; } catch (e) { console.warn('phone: mirror', e); mirror?.dispose(); mirror = null; }
    const px = H / (2 * Math.tan(camera.fov * Math.PI / 360)), y = Math.min(camera.position.y - height(camera.position.x, -camera.position.z), camera.position.y - controls.target.y + 4), near_ = clamp(.5, 60, y * .09); if (Math.abs(near_ - camera.near) > camera.near * .15) { camera.near = near_; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(); light.frame(now, dist(), controls.target.y); city.leaf.uniforms.uScale.value = px * renderer.getPixelRatio(); city.lod(px, thrift); if (shown_) light.shadows(controls.target.x, -controls.target.z, dist()); renderer.info.reset(); const shade = renderer.shadowMap.needsUpdate; renderer.render(scene, camera); count++; if (!shade) weigh(now); ui?.place(project, height); if (ring) ring.scale.setScalar(clamp(.5, 12, dist() / 380));
  }
  let shown_ = false, mirror = null; import('./phone-mirror.js?v=143').then((m) => { if (!level) mirror = m.createMirror(ctx); }).catch((e) => console.warn(e)); on('drop', () => { mirror?.dispose(); mirror = null; });
  function pace(ms) { // called for two pictures drawn one right after the other
    if (ms > 200) return; beats[n] = ms; if (++n < 24) return; n = 0; const mean = beats.sort((a, b) => a - b)[14]; const goal = every * 16.7;
    if (mean > goal * 1.32) { fast = 0; if (++slow >= 2) { slow = 0; if (pr > LOW + .01) { ceiling = pr - .01; pr = Math.max(LOW, pr - .25); } else if (every === 1) every = 2; else if (mean > 48) lower('slow'); } }
    else { slow = 0; if (++fast >= 3 && pr + .25 < ceiling && every === 1 && raised < 3) { fast = 0; raised++; pr = Math.min(TOP, pr + .25); } }
  }
  // What is looked at lies on the ground: over a hill the whole camera rises with it, and the eye never goes into a slope. A followed bus leads by itself.
  let led = false; on('follow', (id) => { led = id != null; });
  function settle() { const t = controls.target, p = camera.position; let d = height(t.x, -t.z) - t.y; if (Math.abs(d) > 3 && !hand.down) d *= .25; if (Math.abs(d) > .004) { t.y += d; p.y += d; } const low = height(p.x, -p.z) + 1.6 - p.y; if (low > 0) { p.y += low; camera.lookAt(t); } }
  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden || lost) return; const dt = Math.min(100, now - last); if (dt < 1000 / 64 * every - 5) return; last = now; size();
    if (fly) { const k = Math.min(1, (now - fly.t0) / fly.ms), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; controls.target.lerpVectors(fly.a, fly.b, e); camera.position.setFromSphericalCoords(Math.exp(Math.log(fly.r0) * (1 - e) + Math.log(fly.r1) * e) + fly.arc * Math.sin(Math.PI * e), fly.p0 + (fly.p1 - fly.p0) * e, fly.th0 + fly.dth * e).add(controls.target); camera.lookAt(controls.target); if (k >= 1) fly = null; }
    else if (turning && !hand.down) { const o = v3.copy(camera.position).sub(controls.target), a = dt * .00005, c = Math.cos(a), s = Math.sin(a); camera.position.x = controls.target.x + o.x * c + o.z * s; camera.position.z = controls.target.z - o.x * s + o.z * c; }
    emit('tick', dt, now); if (!fly) { limit(); controls.update(); if (!led) settle(); } camera.updateMatrix();
    const changed = !prev.equals(camera.matrix); if (changed) { prev.copy(camera.matrix); still = now; dirty = true; } moving = now - still < 160;
    const x = controls.target.x, y = -controls.target.z, d = dist();
    if (changed && Math.hypot(x - told.x, y - told.y) + Math.abs(d - told.d) > d * .01) { told.x = x; told.y = y; told.d = d; emit('moved', { x, y, dist: d }); $('b-north').firstElementChild.style.transform = `rotate(${Math.atan2(camera.position.x - x, camera.position.z + y)}rad)`; }
    if (now - lookAt > (moving ? 130 : 300)) { lookAt = now; camera.updateMatrixWorld(); city.want(x, y, d); if (near) { try { near.update(x, y, d); } catch (e) { broken('near', e); } } if (mid) { try { mid.update(x, y, d); } catch (e) { broken('mid', e); } } const hid = city.mask(near, 0, x, y), hid2 = city.mask(mid, 1, x, y); if (hid || hid2) { light.yield(city.taken, city.takenNear); shadowsOld = true; dirty = true; } if (ui && (changed || streetsNew || labelsOld)) { if (streetsNew) { streetsNew = false; ui.streets(city.streets()); } labelsOld = moving; ui.choose(project, height, d, layers.names, W, H); dirty = true; } keep(now); }
    // the sea and the rain move while someone is looking; a phone left alone for a minute rests
    if (now - alive > 500) { alive = now; living = !level && (light.rain > .04 && camera.position.y < 460 || d < 1500 && [[.5, .5], [.12, .35], [.12, .8], [.88, .4], [.88, .8], [.5, .85]].some(([a, b]) => { const p = ground3(a * W, b * H, v3); return p && p.distanceTo(camera.position) < 1500 && light.wet(p.x, -p.z); })); } if (living && !moving && now - still < 60000 && now - drew >= 64) dirty = true;
    if (city.trim.step()) dirty = true; if (city.feed(moving ? 160e3 : 420e3)) dirty = true; else if (fed !== city.bytes) { fed = city.bytes; shadowsOld = dirty = true; } if (shadowsOld && shown_ && !moving) { shadowsOld = false; light.shadows(x, y, d, true); }
    if (moving) { if (sharp) { sharp = false; ratio(pr); } } else if (now - still > 260) { const calmNow = now - drew > 200; if (!sharp && calmNow && TOP > pr + .1) { sharp = true; ratio(TOP); } else if (!sharp) ratio(pr); }
    if (sharp && dirty && now - drew < 60) { sharp = false; ratio(pr); } // something else moves on the map: keep the rhythm, not the last bit of sharpness
    if (!dirty || !city.tiles.size) return; dirty = false; if (moving && moved_) pace(now - drew); moved_ = moving; drew = now; render(now);
    if (first && city.tiles.size) opened();
  }
  let alive = 0, living = false, shadowsOld = false, labelsOld = true, fed = 0, turning = false, lost = false, kept = 0;

  // ---- budget: count what is kept, give up detail before the browser gives up the page
  const bytesOf = (o) => { try { const s = o?.stats?.() || {}; return s.bytes || s.gpuBytes || 0; } catch { return 0; } };
  let held = 0; function keep(now) { if (now - kept < 3000) return; kept = now; const g = city.bytes + bytesOf(near) + bytesOf(mid) + bytesOf(buses) + bytesOf(signs); held = g; const most = level ? 260e6 : 460e6; if (g > most) { city.cap = Math.max(16e6, city.bytes - (g - most * .92)); if (city.bytes <= 17e6 && g > most * 1.15) lower('memory'); } else if (g < most * .85) city.cap = Math.min(level ? 30e6 : 52e6, city.bytes + Math.max(0, most * .9 - g)); hash(); }
  function lower(why) { if (level >= 2) return; level++; save(why === 'slow' ? { level } : { level, rung: level, hurt: Date.now() }); console.warn('phone: level', level, why); if (level === 1) { light.noShadows(); city.cap = 30e6; pr = Math.min(pr, 1.25); } if (level === 2) { try { near?.dispose(); } catch {} near = null; city.cap = 24e6; } emit('drop', level); dirty = true; }
  function broken(name, e) { console.warn('phone: ' + name + ' stopped', e); if (name === 'near') { try { near?.dispose(); } catch {} near = null; } if (name === 'mid') { try { mid?.dispose(); } catch {} mid = null; } }

  // ---- the graphics card can be taken away at any time; everything on it is then made again from the small files
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; level = Math.min(2, level + 1); save({ level, rung: level, hurt: Date.now(), lost: (memo.lost || 0) + 1, lostAt: Date.now() }); try { near?.dispose(); } catch {} try { mid?.dispose(); } catch {} try { signs?.dispose(); } catch {} near = mid = signs = null; city.clear(); light.clearLand(city.trim.remove); setTimeout(() => { if (lost) trouble(lang, 'errGpu', () => location.reload()); }, 5000); });
  canvas.addEventListener('webglcontextrestored', () => { calm(); lost = false; for (const w of warm.values()) if (w !== true) for (const q of w) q.layers.mask = 1; /* the card went while their programs were being made */ warm.clear(); city.cap = level > 1 ? 24e6 : 30e6; if (level) light.noShadows(); loadGround(); pr = Math.min(pr, 1.25); sharp = false; ratio(pr); loadMid().then(loadNear).then(loadSigns); emit('drop', level); emit('restored'); dirty = true; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); relight(); city.retry(); } else hash(); });

  // Shaders are made beside the picture, not inside it: after the first picture, whatever a part adds to the scene waits unseen until its program is ready.
  const warm = new Map(), idOf = (o, m) => [m.type, m.fragmentShader || m.customProgramCacheKey(), o.isInstancedMesh, !!o.instanceColor, o.receiveShadow, !!m.map, m.transparent, m.side, JSON.stringify(m.defines || 0)].join('|');
  function watch(o) { if (o.isGroup) return gate(o); const m = o.material; if (!m || Array.isArray(m) || !(o.isMesh || o.isPoints || o.isLine)) return; const id = idOf(o, m), w = warm.get(id); if (w === true) return; o.layers.mask = 0; if (w) return void w.push(o); const list = [o]; warm.set(id, list); const done = () => { warm.set(id, true); for (const q of list) q.layers.mask = 1; shadowsOld = dirty = true; };
    const probe = new THREE.Group(), d = o.customDepthMaterial; const twin = (material) => { const t = Object.create(o, { material: { value: material }, children: { value: [] }, visible: { value: true } }); probe.children.push(t); }; twin(m); if (d && !warm.has(d)) { warm.set(d, true); twin(d); } renderer.compileAsync(probe, camera, scene).then(done, done); }
  function gate(g) { if (g.userData.gated) return; g.userData.gated = true; const add = g.add; g.add = (...all) => { for (const o of all) { add.call(g, o); o.traverse(watch); } return g; }; for (const o of g.children) o.traverse(watch); }

  // ---- first picture shown: open the page, then add the parts one by one
  function opened() {
    first = false; shown_ = true; scene.traverse((o) => { if (o.material) warm.set(idOf(o, o.material), true); }); gate(scene);  document.documentElement.classList.toggle('dark-map', light.U.uNight.value > .4); shadowsOld = true; $('loading')?.remove(); calm(); performance.mark('phone-picture');
    ui = panels({ lang, camera, places: index.places, flyTo, say, emit, here, share: () => { hash(); (navigator.share ? navigator.share({ url: location.href, title: document.title }) : navigator.clipboard ? navigator.clipboard.writeText(location.href).then(() => say(ui.t('copied'))) : Promise.reject()).catch((e) => { if (e?.name !== 'AbortError') say(location.href, 6000); }); },
      shot: () => { render(performance.now()); canvas.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'tel-aviv-3d.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); },
      setLang: (l) => { lang = l; emit('lang', l); labelsOld = true; hash(); dirty = true; }, setTod: (k) => { light.set(k); relight(); hash(); }, tod: () => light.mode, north: () => flyTo(controls.target.x, -controls.target.z, dist(), 0), touring: (v) => { turning = v; }, buses: () => buses,
      layers: (name, v) => { layers[name] = v; if (name === 'trees') city.trees(v); if (name === 'weather') light.setWeather(wx, v); emit('layers', { name, on: v }); labelsOld = true; relight(); }, weather: (w) => { wx = w; light.setWeather(w, layers.weather); relight(); } });
    setInterval(() => { if (!document.hidden && light.mode === 'now') relight(); }, 60000); parts();
  }
  let wx = null; const soon = () => new Promise((r) => { const go = () => r(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 400 }); else setTimeout(go, 60); });
  async function loadNear() { if (near || level > 1) return; try { const m = await again((i) => import('./phone-near.js?v=143' + (i ? '&r=' + i : ''))); near = await m.createNear(ctx); near.update(controls.target.x, -controls.target.z, dist()); dirty = true; } catch (e) { near = null; console.warn('phone: near view', e?.message || e); } }
  async function loadMid() { if (mid) return; try { const m = await again((i) => import('./phone-mid.js?v=143' + (i ? '&r=' + i : ''))); mid = await m.createMid(ctx); mid.update(controls.target.x, -controls.target.z, dist()); dirty = true; } catch (e) { mid = null; console.warn('phone: middle view', e?.message || e); } }
  async function loadSigns() { if (signs) return; try { const m = await again((i) => import('./phone-signs.js?v=143' + (i ? '&r=' + i : ''))); signs = await m.createSigns(ctx, { fetchBytes: async (f) => { const { r, stop } = await get(f), b = await unpack(r); clearTimeout(stop); return new Uint8Array(b.buffer || b); }, picture: async (f) => { const { r, stop } = await get(f), b = await r.blob(); clearTimeout(stop); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } }); } catch (e) { signs = null; console.warn('phone: signs', e?.message || e); } }
  async function parts() {
    await soon(); const nearSoon = loadMid().then(loadNear); await Promise.race([nearSoon, wait(4000)]); await soon();
    (async () => { try { const m = await again((i) => import('./phone-bus.js?v=143' + (i ? '&r=' + i : ''))); buses = await m.createBuses(ctx) || null; } catch (e) { buses = null; console.warn('phone: buses', e?.message || e); $('t-buses').closest('label').hidden = $('t-labels').closest('label').hidden = true; } ui.status(); dirty = true; await soon();
      try { const m = await again((i) => import('./phone-find.js?v=143' + (i ? '&r=' + i : ''))); find = await m.createFind(ctx, buses); } catch (e) { console.warn('phone: search', e?.message || e); $('search').hidden = true; } })();
    // complete: everything the view needs is on the graphics card
    const t0 = performance.now(), nearBusy = () => { try { return [near, mid].some((o) => { const s = o?.stats?.() || {}; return s.ready === false || s.loading || s.pending || s.busy; }); } catch { return false; } };
    while (performance.now() - t0 < 60000 && (city.busy || nearBusy())) await wait(60); performance.mark('phone-complete'); settled = true; loadSigns();
    window.__city = { phone: true, controls, camera, renderer, scene, life: true, street: true, get near() { return near; }, get mid() { return mid; }, get buses() { return buses; }, get find() { return find; }, city, light, ctx, setTod: (k) => { light.set(k); relight(); }, stats: () => ({ level, thrift, pr: renderer.getPixelRatio(), every, frames: count, ...city.stats(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, near: near?.stats?.(), mid: mid?.stats?.(), buses: buses?.stats?.() }), times: () => ({ start: started, picture: performance.getEntriesByName('phone-picture')[0]?.startTime, complete: performance.getEntriesByName('phone-complete')[0]?.startTime }) };
  }
  requestAnimationFrame(frame);
}
main().catch((e) => { console.error(e); trouble(lang, 'errNet', () => location.reload()); });
