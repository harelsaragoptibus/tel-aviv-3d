import * as THREE from 'three';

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
  if (data.pos) return size(data.pos)+size(data.idx)+size(data.rid)+size(data.ka)+size(data.low);
  let n = 0;
  for (const k in data) n += size(data[k]);
  return n;
}

export function spatialStream(camera, sun, scene, { diagnostics = false } = {}) {
  const pages = [], resident = new Set(), staged = new Map();
  const view = new THREE.Frustum(), projection = new THREE.Matrix4();
  let readyBytes = 0;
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
  function sync() {
    camera.updateMatrixWorld();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    shadow = sun.shadow.getFrustum();
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
  function needed(page, box) {
    return view.intersectsBox(box) || (page.mesh?.castShadow && shadow.intersectsBox(box));
  }
  // Builders must leave the visible scene and picking lists untouched.
  // A builder may return a generator for incremental CPU work, or a
  // promise during worker warm-up. Only activation publishes the result.
  function add(mesh, box, build, release, enabled, activate, remote) {
    const bounds = box.clone().expandByScalar(.1);
    pages.push({ mesh, bounds, hold:bounds.clone().expandByScalar(160), build, release, enabled, activate, remote });
    if (mesh) mesh.visible = false;
  }
  function watch(box, build, activate, release, remote) {
    add(null, box, build, release, null, activate, remote);
  }
  function install(page, value) {
    if (page.mesh) {
      page.mesh.geometry = value;
      page.mesh.visible = true;
    }
    page.activate?.(value);
    resident.add(page);
  }
  function pending() {
    sync();
    for (const page of resident) {
      const enabled = !page.enabled || page.enabled();
      if (page.mesh) page.mesh.visible = enabled && needed(page, page.bounds);
      if (needed(page, page.hold)) continue;
      resident.delete(page);
      if (stats) stats.evicted++;
      if (page.mesh) {
        page.mesh.geometry.dispose();
        page.mesh.geometry = null;
      }
      page.release?.();
    }
    return pages.filter(p => !resident.has(p) && (!p.enabled || p.enabled()) && needed(p, p.bounds));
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
    let cursor = 0;
    await Promise.all(workers.map(async worker => {
      while (cursor < todo.length) {
        const page = todo[cursor++];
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
  function update() {
    // A sudden camera or light jump may cross the entire staging band.
    // Finish those pages before drawing, including all shadow casters.
    const todo = pending();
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
    if (todo.length) refresh = 0;
    // Merge one approaching road or terrain cell per frame ahead of
    // visibility. Keep the normal survey order and the existing flush.
    // Never pre-activate across a reversal or beyond the retention band.
    if (!zoomOut || todo.length || range() <= previousRange) return;
    for (const page of wanted) {
      if (page.mesh || !page.approaching || !staged.get(page)?.ready) continue;
      const d = gap(view, page.bounds);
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
      if (resident.has(p) || (p.enabled && !p.enabled())) continue;
      let d = gap(view, p.bounds);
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
    for (const page of staged.keys()) if (!wanted.includes(page)) {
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
  return { add, useWorkers, warm, update, watch, prepareNearby, endFrame, stats };
}
