// Run independently of the frame-time benchmark. Chrome's main-isolate
// counter includes external allocations and is neither GPU nor process RSS.
export function sampleMemory() {
  if (!performance.memory) throw Error('This benchmark requires Chrome with precise memory information');
  let last = -Infinity;
  window.memoryPeaks = {};
  window.sampleMemory = (force = false) => {
    const now = performance.now();
    if (!force && now - last < 2) return;
    last = now;
    const phase = window.memoryPhase || document.getElementById('load-msg')?.textContent.replace(/ [0-9].*/, '') || 'Startup';
    const bytes = performance.memory.usedJSHeapSize;
    const entry = window.memoryPeaks[phase] ??= { peakMiB: 0, samples: 0 };
    entry.peakMiB = Math.max(entry.peakMiB, bytes / 1048576);
    entry.samples++;
  };
  function frame() {
    window.sampleMemory();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function residency() {
  const { world, renderer } = window.__city;
  const buffers = new Set(), walls = [];
  let bytes = 0, wallBytes = 0, surfaceBytes = 0;
  world.traverse(m => {
    const g = m.geometry;
    if (!g?.attributes.position) return;
    const wall = m.userData.kind === 'building';
    const kind = m.userData.kind === 'low' ? m.parent.userData.kind : m.userData.kind;
    const surface = kind === 'road' || kind === 'deco' || kind === 'area';
    if (wall) {
      if (!m.userData.starts || !m.userData.tile.meshes.includes(m)) throw Error('Missing wall picking data');
      walls.push(m.userData.tile.k);
    }
    for (const a of [g.index, ...Object.values(g.attributes), m.instanceMatrix, m.instanceColor]) {
      const buffer = a?.array?.buffer;
      if (!buffer || buffers.has(buffer)) continue;
      buffers.add(buffer);
      bytes += buffer.byteLength;
      if (wall) wallBytes += buffer.byteLength;
      if (surface) surfaceBytes += buffer.byteLength;
    }
  });
  if (!walls.length || renderer.getContext().isContextLost()) throw Error('Missing detailed geometry');
  return { geometryMiB: bytes / 1048576, surfaceMiB: surfaceBytes / 1048576, wallMiB: wallBytes / 1048576, walls, ratio: renderer.getPixelRatio() };
}

export async function memoryRoute(page, save, transfers) {
  const visits = [];
  const route = [
    ['rothschild', -1792, -2496], ['azrieli', -189, -1442], ['jaffa', -3867, -3717],
    ['park', 1085, 1220], ['savidor', 424, -411], ['return', -1792, -2496],
  ];
  await page.evaluate(() => window.sampleMemory(true));
  const loading = await page.evaluate(() => structuredClone(window.memoryPeaks));
  const initial = await page.evaluate(residency);
  for (const [name, x, y] of route) {
    const startIndex = transfers.length;
    const { png, ...metrics } = await page.evaluate(async ({ name, x, y }) => {
      const { controls, camera, renderer, frameLoop } = window.__city;
      window.memoryPhase = name;
      // Both versions refresh near details every sixth frame. Time the
      // first visible entrance pass and the following presentation opportunity.
      const { entrances, localDetail, models } = window.__city;
      const original = entrances.tick;
      // Hold the deterministic clock during cold model streaming so the
      // 24 simulated frames and traffic positions match in both builds.
      const loadStart = performance.now();
      if (models && !models.loaded) {
        models.update(100);
        await models.ready;
        if (!models.loaded) throw Error('Missing model data');
      }
      const modelWaitMs = performance.now() - loadStart;
      let start, previous, jumpMs, detailMs, drew = false, worstGapMs = 0;
      entrances.tick = function(...args) {
        const result = original.apply(this, args);
        if (args[2] && (!localDetail || localDetail.loaded)) drew = true;
        return result;
      };
      for (let i = 0; i < 24; i++) {
        await new Promise(requestAnimationFrame);
        controls.target.set(x, 0, -y);
        camera.position.set(48, 49, 65).add(controls.target);
        const t = performance.now();
        if (!i) start = t;
        else worstGapMs = Math.max(worstGapMs, t - previous);
        previous = t;
        if (drew) detailMs ??= t - start;
        window.benchDraw(frameLoop, renderer);
        if (!i) jumpMs = performance.now() - t;
        window.sampleMemory(true);
      }
      entrances.tick = original;
      if (detailMs == null || (localDetail && !localDetail.loaded)) throw Error('Unsettled detail at ' + name);
      return { modelWaitMs, cellBytes:window.__city.life.traffic.cellBytes, jumpMs, detailMs, worstGapMs, cached:localDetail?.cached, region:localDetail?.region, png: renderer.domElement.toDataURL().split(',')[1] };
    }, { name, x, y });
    await save(name, Buffer.from(png, 'base64'));
    const tiles = transfers.slice(startIndex).filter(r => r.path.startsWith('districts/near-'));
    visits.push({ name, ...metrics, tileBytes: tiles.reduce((v,r) => v+r.bytes,0), ...await page.evaluate(residency) });
  }
  const phases = await page.evaluate(() => window.memoryPeaks);
  const session = await page.context().newCDPSession(page);
  // Only force collection after the complete route, never during measurement.
  await session.send('HeapProfiler.collectGarbage');
  const { usedSize, backingStorageSize } = await session.send('Runtime.getHeapUsage');
  const peak = rows => Math.max(...Object.values(rows).map(p => p.peakMiB));
  return { loadingPeakMiB: peak(loading), peakMiB: peak(phases), phases, initial, visits,
    retainedHeapMiB: usedSize / 1048576, retainedBackingMiB: backingStorageSize / 1048576 };
}
