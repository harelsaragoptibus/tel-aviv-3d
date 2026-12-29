import {startPages} from './start-pages.mjs?v=141';
import {distanceQueue} from './distance-queue.mjs?v=141';
import {chooseDetail,focalLength} from './projected-detail.mjs?v=141';
import {includesBox} from './elevation-range.mjs?v=141';
import * as THREE from 'three';
import { hillBox, seat } from './hill.js?v=141';

// Distance outside the most restrictive plane. Zero means possible overlap.
function gap(frustum, { min, max }) {
  let d = 0;
  for (const plane of frustum.planes) {
    const { x, y, z } = plane.normal;
    d = Math.max(d, -plane.constant - x*(x > 0 ? max.x : min.x)
      - y*(y > 0 ? max.y : min.y) - z*(z > 0 ? max.z : min.z));
  }
  return d;
}

// Only count newly expanded arrays. Avoid walking references from runs
// back to their cells, world objects, materials or shared source data.
function size(data) {
  if (!data) return 0;
  if (data.isBufferGeometry) return size(data.index?.array) + size(data.attributes);
  if (data.isBufferAttribute) return size(data.array);
  if (ArrayBuffer.isView(data)) return data.byteLength;
  if (typeof data !== 'object') return 0;
  if (data.pos) return size(data.pos)+size(data.idx)+size(data.rid)+size(data.ka)+size(data.low)+size(data.hill);
  let n = 0;
  for (const k in data) n += size(data[k]);
  return n;
}

// At eye height the final kilometre of level asphalt is a single row of
// pixels. At altitude its visible reach increases sharply. Retain district
// polygons, structures, casters and transit independently of road detail.
export function roadHorizon(camera, low = false) {
  const zoom = Math.max(1,Math.min(2.2,55/(camera.fov || 55)));
  return (low ? .75 : 1)*zoom*Math.min(3210,1050 + Math.max(0,camera.position.y)*14);
}

export function spatialStream(camera, sun, scene, { diagnostics = false, low = false, progressive = false } = {}) {
  const queue = progressive ? distanceQueue(low,camera.position) : null;
  const pages = [], resident = new Set(), staged = new Map();
  const blocks=new Map();
  // Index in the existing survey coordinate system. A block can only
  // reject pages if the union of every expanded box misses both views.
  function indexPage(page){
    const {min,max}=page.bounds;
    const x=Math.floor((min.x+max.x)/1024),z=Math.floor((min.z+max.z)/1024);
    const large=Math.max(max.x-min.x,max.z-min.z)>670;
    const key=large?'p'+pages.length:[x,z,page.roadScale,page.mesh?1:0].join(',');
    let block=blocks.get(key);
    if(!block){
      block={bounds:new THREE.Box3(),roadScale:page.roadScale,pages:[],
        mesh:page.mesh?{castShadow:true}:null};
      blocks.set(key,block);
    }
    block.bounds.union(page.bounds);
    page.order=pages.length;
    page.live=false;
    block.pages.push(page);
    pages.push(page);
  }
  function incoming(){
    const out=[];
    for(const block of blocks.values()){
      if(!needed(block,block.bounds))continue;
      for(const p of block.pages)
        if(!p.live && (!p.enabled||p.enabled()) && needed(p,p.bounds))out.push(p);
    }
    if(out.length>1)out.sort((a,b)=>a.order-b.order);
    return out;
  }
  const view = new THREE.Frustum(), projection = new THREE.Matrix4();
  let readyBytes = 0, version = 0; // version: how often something was added to the town
  const stats = diagnostics ? {
    get readyBytes() { return readyBytes; },
    get resident() { return resident.size; },
    hits:0, misses:0, evicted:0, cancelled:0, early:0, uploads:0, predicted:0,
    runtimeJobs:0, runtimeHits:0, runtimeLate:0, runtimeDropped:0, runtimeFailed:0
  } : null;
  let lanes = [];
  const busy = new Set();
  function useWorkers(workers) {
    lanes = workers;
    refresh = 0;
  }
  let shadow, wanted = [], refresh = 0;
  let previousRange, previousTime, zoomOut = false;
  // Three r160 updates vertex attributes during projection, before checking
  // material.visible. This temporary leaf cannot draw, cast shadows or be
  // picked. It shares the actual geometry so cancellation still disposes it.
  const upload = scene && new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ visible:false }));
  if (upload) {
    upload.frustumCulled = false;
    upload.raycast = () => {};
  }
  function endFrame() {
    if (!upload?.parent) return;
    scene.remove(upload);
    upload.geometry = null;
  }
  let groundReach=Infinity,focal=Infinity;
  function sync() {
    groundReach=roadHorizon(camera,low);
    focal=focalLength(camera,globalThis.innerHeight);
    camera.updateMatrixWorld();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    shadow = sun.shadow.getFrustum();
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
  function groundGap(page,box){
    if(!page.roadScale) return -Infinity;
    const p=camera.position;
    const dx=Math.max(0,box.min.x-p.x,p.x-box.max.x);
    const dz=Math.max(0,box.min.z-p.z,p.z-box.max.z);
    return Math.sqrt(dx*dx+dz*dz)-groundReach*page.roadScale;
  }
  function needed(page, box) {
    // Thin features disappear at grazing incidence. Still keep a
    // caster whenever it can put a shadow inside the detailed cascade.
    return (groundGap(page,box)<=0 && includesBox(view,box)) ||
      (page.mesh?.castShadow && includesBox(shadow,box));
  }
  // Builders must leave the visible scene and picking lists untouched.
  // A builder may return a generator for incremental CPU work, or a
  // promise during worker warm-up. Only activation publishes the result.
  function add(mesh, box, build, release, enabled, activate, remote, roadScale=0, fallback=null) {
    const bounds = hillBox(box.clone().expandByScalar(.1), true);
    indexPage({ mesh, bounds, roadScale, fallback, hold:bounds.clone().expandByScalar(160), build, release, enabled, activate, remote });
    if (mesh) mesh.visible = false;
  }
  function watch(box, build, activate, release, remote, roadScale) {
    add(null, box, build, release, null, activate, remote, roadScale);
  }
  function install(page, value) {
    if (page.mesh) {
      page.mesh.geometry = value;
      chooseDetail(value,page.bounds,camera.position,focal);
      seat(page.mesh);
      page.mesh.visible = true;
      if(page.fallback)page.fallback.visible=false;
    }
    page.activate?.(value);
    page.live=true;
    resident.add(page);
    version++;
  }
  // A jump can expose many new buildings in the same draw that drops
  // hundreds of old road cells. Compacting a shared index list then sends
  // several megabytes alongside the new walls. Let the current draw and
  // the following update pass first. A second jump cancels the delay.
  const lastEye = new THREE.Vector3();
  let hasView = false, grace = 0, cooldown = 0;
  function delayCompaction() {
    if (!queue) return false;
    if (hasView && lastEye.distanceToSquared(camera.position) > 180*180) {
      grace = cooldown ? 0 : 2;
      cooldown = 12;
    }
    lastEye.copy(camera.position);
    hasView = true;
    if (cooldown) cooldown--;
    if (!grace) return false;
    grace--;
    return true;
  }
  function evict(page) {
    page.live=false;
    resident.delete(page);
    if (stats) stats.evicted++;
    if (page.mesh) {
      if(page.fallback)page.fallback.visible=true;
      page.mesh.geometry.dispose();
      page.mesh.geometry = null;
    }
    page.release?.();
  }
  function pending(runtime=false) {
    sync();
    const retiring = runtime && delayCompaction() ? [] : null;
    for (const page of resident) {
      const enabled = !page.enabled || page.enabled();
      if (page.mesh) {
        page.mesh.visible=enabled&&needed(page,page.bounds);
        if(page.fallback)page.fallback.visible=!page.mesh.visible;
        if(page.mesh.visible)chooseDetail(page.mesh.geometry,page.bounds,camera.position,focal);
      }
      if (needed(page, page.hold)) continue;
      if (retiring && !page.mesh) retiring.push(page);
      else evict(page);
    }
    const entering=incoming();
    // Only watch() pages share index lists. Keep a whole batch or none:
    // a new cell or a visible horizon change would force two uploads.
    // The expanded frustum and the 300 m band also protect nearby mirrors.
    if (retiring?.length && (entering.some(p => !p.mesh) ||
        retiring.some(p => includesBox(view,p.hold) || p.bounds.distanceToPoint(camera.position) <= 300))) {
      grace = 0;
      for (const page of retiring) evict(page);
    }
    return entering;
  }
  function take(page, cancel = false) {
    const work = staged.get(page);
    if (work) {
      staged.delete(page);
      readyBytes -= work.bytes;
    }
    // Removing this exact record invalidates the asynchronous callback,
    // even when the same page is requested again before it completes.
    if (cancel) return work;
    if (work?.pending) {
      if (stats) stats.runtimeLate++;
      return;
    }
    if (stats && work?.remote) stats.runtimeHits++;
    return work;
  }
  async function warm(workers, tick) {
    const todo = pending();
    const jobs = startPages(todo, workers);
    await Promise.all(jobs.map(async ({ worker, queue }) => {
      while (queue.next < queue.pages.length) {
        const page = queue.pages[queue.next++];
        const work = take(page);
        let result = work ? work.result : await page.build(worker);
        if (result?.next) {
          let step;
          while (!(step = result.next()).done) await tick();
          result = step.value;
        }
        install(page, result);
        await tick();
      }
    }));
  }
  function delegate(page) {
    const lane=lanes.find(l=>l.available&&!busy.has(l));
    if (lane) dispatch(lane,page);
    // Let a busy worker finish its batch before sending another one.
    return !!lane || lanes.some(l=>busy.has(l));
  }
  function publish(page,result) {
    const work=take(page);
    if (stats) stats[work?.ready?'hits':'misses']++;
    install(page,result);
    return work?.bytes || size(result);
  }
  function update() {
    // After a sudden change, finish the street around the viewer first.
    // Distant roads and walls have continuous coverage while the detailed
    // pages replace the terrain mask and compressed district shells.
    const pages = pending(true);
    const todo = queue ? queue.order(pages) : pages;
    for (const page of todo) {
      const work = take(page);
      let result = work ? work.result : page.build();
      if (stats) stats[work?.ready ? "hits" : "misses"]++;
      if (result?.next) {
        let step;
        do { step = result.next(); } while (!step.done);
        result = step.value;
      }
      install(page, result);
    }
    if (queue && pages.length>todo.length) queue.fill(staged,delegate,publish);
    if (todo.length) refresh = 0;
    // Merge one approaching road or terrain cell per frame ahead of
    // visibility. Keep the normal survey order and the existing flush.
    // Never pre-activate across a reversal or beyond the retention band.
    if (!zoomOut || pages.length || range() <= previousRange) return;
    for (const page of wanted) {
      if (page.mesh || !page.approaching || !staged.get(page)?.ready) continue;
      const d = Math.max(gap(view,page.bounds),groundGap(page,page.bounds));
      if (d > 12 || d >= page.distance || d > 180*page.speed) continue;
      install(page, take(page).result);
      if (stats) stats.early++;
      break;
    }
  }
  // The sun target tracks the orbit focus even for a tilted camera. Track
  // motion of each page relative to both frusta, so sideways motion during
  // a pinch does not send work to the receding side of the view.
  function range() { return camera.position.distanceTo(sun.target.position); }
  function prioritize(now) {
    const candidates = [];
    const current = range(), dt = now - previousTime;
    zoomOut = dt > 0 && dt < 400 && current > previousRange + .25;
    const workerPages = [];
    const parallel = lanes.some(lane => lane.available);
    for (const p of pages) {
      if (resident.has(p) || queue?.queued.has(p) || (p.enabled && !p.enabled())) continue;
      let d = Math.max(gap(view,p.bounds),groundGap(p,p.bounds));
      if (p.mesh?.castShadow) d = Math.min(d, gap(shadow, p.bounds));
      const speed = (zoomOut || parallel) && dt > 0 && dt < 400 && p.measured === previousTime ? (p.distance-d)/dt : 0;
      p.distance = d;
      p.measured = now;
      p.speed = speed;
      p.approaching = speed > .005;
      if (d > 480 || (d > 160 && !p.approaching)) continue;
      const work = staged.get(p);
      // Reserve a queue for expensive jobs. Nearest-first alone can fill
      // every slot with cheap cells while a large tile is approaching fast.
      const remote = parallel && p.remote;
      const lead = remote ? (p.latency ?? (remote.task === 'walls' ? 180 : 70)) : 0;
      const horizon = 1800 + Math.min(600, 2*lead);
      const eta = p.approaching ? d/speed : Infinity;
      if (d > 160 && eta > horizon) continue;
      // Avoid rebuilding the receding side of a pan. Leave a small
      // cushion for direction changes and retain already prepared pages.
      if (remote && !work && d > 32 && (speed < -.005 || (zoomOut && eta > horizon))) continue;
      p.priority = (remote && p.approaching ? eta : Math.min(d/.08, eta)) - lead;
      if (work && !work.ready) p.priority = -1e4;
      else if (work && remote) p.priority -= 120;
      if (remote) workerPages.push(p);
      else candidates.push(p);
    }
    previousTime = now;
    previousRange = current;
    const rank = (a,b) => a.priority-b.priority;
    wanted = candidates.sort(rank).slice(0,zoomOut ? 24 : 12);
    if (workerPages.length) {
      wanted.push(...workerPages.sort(rank).slice(0, zoomOut ? 12 : 5));
      wanted.sort(rank);
    }
    for (const page of staged.keys()) if (!wanted.includes(page) && !queue?.queued.has(page)) {
      const work = take(page, true);
      if (work.ready && page.mesh) work.result.dispose();
      if (stats) stats.cancelled++;
    }
  }
  async function dispatch(lane, page) {
    const work = { remote:true, pending:true, bytes:0 };
    staged.set(page, work);
    busy.add(lane);
    if (stats) stats.runtimeJobs++;
    if (stats && page.distance > 160) stats.predicted++;
    const start = performance.now();
    const { task, input, finish } = page.remote;
    // Never enqueue behind another request. Re-evaluate the camera on
    // the next draw before assigning a free lane its next job.
    try {
      const data = await lane.run(task, input(), true);
      const ms = Math.min(600, performance.now()-start);
      page.latency = page.latency === undefined ? ms : .7*page.latency + .3*ms;
      if (staged.get(page) !== work) {
        if (stats) stats.runtimeDropped++;
        return;
      }
      work.result = finish(data);
      work.pending = false;
      work.ready = !work.result?.next;
      // Coast/track corrections still need live scene state. Account
      // for their arrays even while that generator is paused.
      work.bytes = work.ready ? size(work.result) : size(Object.values(data ?? {}).filter(ArrayBuffer.isView));
      readyBytes += work.bytes;
    } catch {
      if (stats) stats.runtimeFailed++;
      if (staged.get(page) === work) staged.delete(page);
      page.remote = null;
      refresh = 0;
    } finally {
      busy.delete(lane);
    }
  }
  function prepareNearby() {
    const start = performance.now();
    if (--refresh <= 0) {
      prioritize(start);
      refresh = zoomOut ? 3 : 6;
    }
    if (queue?.queued.size) return;
    const parallel = lanes.some(lane => lane.available);
    const limit = (parallel ? (zoomOut ? 16 : 8) : (zoomOut ? 8 : 6))*1048576;
    if (parallel && readyBytes < limit) {
      for (const lane of lanes) {
        if (!lane.available || busy.has(lane)) continue;
        const next = wanted.find(p => p.remote && !staged.has(p) && !resident.has(p)
          && (!p.enabled || p.enabled()));
        if (!next) break;
        dispatch(lane, next);
      }
    }
    // Allow a larger slice only while the view expands. Timers can be
    // coarse on mobile, so also bound work by the number of batches.
    const deadline = start + (zoomOut ? 2.5 : 1);
    // Make progress even if the frustum scan consumed this frame's budget.
    let progressed = !parallel;
    let remaining = zoomOut ? 96 : 48;
    for (const page of wanted) {
      if (resident.has(page) || (page.enabled && !page.enabled())) continue;
      let work = staged.get(page);
      if (work?.pending || (!work && parallel && page.remote)) continue;
      if (!work?.ready) {
        if (remaining <= 0 || (progressed && performance.now() >= deadline)) return;
        if (!work) {
          if (readyBytes >= limit) continue;
          staged.set(page, work = { result:page.build(), bytes:0 });
          if (stats && page.distance > 160) stats.predicted++;
        }
        progressed = true;
        if (work.result?.next) {
          let step;
          while (!(step = work.result.next()).done) {
            if (--remaining <= 0 || performance.now() >= deadline) return;
          }
          work.result = step.value;
        }
        work.ready = true;
        readyBytes -= work.bytes;
        work.bytes = size(work.result);
        readyBytes += work.bytes;
        remaining--;
      }
      // Let the CPU look further ahead than the GPU. Commit at most
      // one large vertex upload per draw, only near the leading edge.
      if (upload && zoomOut && page.approaching && page.mesh && !work.uploaded &&
          page.distance <= Math.min(60, 500*page.speed) && range() >= previousRange && work.bytes >= 65536) {
        upload.geometry = work.result;
        scene.add(upload);
        work.uploaded = true;
        if (stats) stats.uploads++;
        return;
      }
    }
  }
  // For one picture whose maps look beyond the view. The next update() hides the rest again.
  function showAll() {
    for (const page of resident) if (page.mesh && (!page.enabled || page.enabled())) {
      page.mesh.visible = true;
      if(page.fallback)page.fallback.visible=false;
    }
  }
  return { get version() { return version; }, showAll, add, useWorkers, warm, update, watch, prepareNearby, endFrame, stats, get backlog(){return queue?.queued.size||0;} };
}
