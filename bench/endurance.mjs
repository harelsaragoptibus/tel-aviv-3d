import { gpuTiming } from './gpu-timing.mjs';
import { trackGPU } from './gpu-lifetime.mjs';
// Real-time camera sweep. Run the two revisions sequentially on an idle Mac.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { webkit, chromium } from 'playwright';
import { mobileServer } from './mobile-server.mjs';
import { sweepCamera } from './endurance-path.mjs';

const args = process.argv.slice(2);
const timed = args.at(-1) === '--gpu';
if (timed) args.pop();
const [engine, output, root = '.', duration = '300', slowdown = '1'] = args;
const seconds = Number(duration);
const cpuRate = Number(slowdown);
if (!(cpuRate >= 1 && cpuRate <= 20) || (engine !== 'chrome' && cpuRate !== 1)) {
  throw Error('CPU throttling requires Chrome and a rate between 1 and 20');
}
if (!['webkit','chrome'].includes(engine) || !output || !(seconds >= 5 && seconds <= 3600)) {
  throw Error('Usage: node bench/endurance.mjs webkit|chrome output.json [app-root] [seconds] [chrome-cpu-rate] [--gpu]');
}
if (engine === 'webkit' && process.platform !== 'darwin') throw Error('WebKit RSS sampling requires macOS');
await mkdir(dirname(output), { recursive:true });
const ps = promisify(execFile);
const prefix = dirname(webkit.executablePath()) + '/com.apple.WebKit.WebContent';
async function processes() {
  const { stdout } = await ps('ps', ['-axo','pid=,rss=,comm='], { maxBuffer:8*1024*1024 });
  const found = new Map();
  for (const line of stdout.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    if (m?.[3].startsWith(prefix)) found.set(+m[1], +m[2]/1024);
  }
  return found;
}

// Uses the application's own animation loop. No forced GC, LOD overrides or pauses.
function probe(seconds, timed) {
  let timer, elapsedMs, stamp, entry, phase;
  const draws = [];
  window.beginGPU = () => { if (timer && !window.finished) timer.begin(elapsedMs); };
  window.endGPU = () => timer?.end();
  let seed = 91, traffic = 42;
  Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  window.trafficRandom = () => (traffic = (Math.imul(traffic,1664525)+1013904223)>>>0) / 4294967296;
  const frames = [], samples = [], sizes = {};
  const streamTimes = [], roadTimes = [];
  const roads = new WeakSet();
  let roadCreated = 0, roadUpdated = 0, prefetchMs = 0, worstPrefetchMs = 0;
  window.trackRoad = mesh => mesh.traverse(m => {
    const g = m.geometry;
    if (g.index) roads.add(g.index.array);
    for (const a of Object.values(g.attributes)) roads.add(a.array);
  });
  window.recordPrefetch = ms => {
    if (!start || window.finished) return;
    prefetchMs += ms;
    worstPrefetchMs = Math.max(worstPrefetchMs, ms);
  };
  window.recordStream = (begin, road) => {
    if (!start || window.finished) return;
    const now = performance.now();
    streamTimes.push(now - begin);
    roadTimes.push(now - road);
  };
  let start, previous, last = -Infinity, writes = 0, bytes = 0, created = 0, closeFrames = 0;
  let distance;
  window.sweep = (camera, controls, renderer, rafTime, frameNumber) => {
    if (window.finished || !window.__city?.life) return;
    const now = performance.now();
    if (timed) {
      stamp = rafTime;
      entry = now;
      phase = frameNumber;
    }
    if (!start) {
      start = previous = now;
      if (timed) timer = gpuTiming(renderer, row => {
        row.rafMs = stamp;
        row.entryMs = entry;
        row.appFrame = phase;
        draws.push(row);
      });
      const gl = renderer.getContext();
      const data = gl.bufferData, sub = gl.bufferSubData;
      gl.bufferData = function(target, source, usage) {
        created += source.byteLength ?? source;
        if (roads.has(source)) roadCreated += source.byteLength;
        return data.apply(this, arguments);
      };
      gl.bufferSubData = function(target, offset, source, first = 0, count = 0) {
        const unit = source.BYTES_PER_ELEMENT || 1;
        const n = count ? count * unit : source.byteLength - first * unit;
        bytes += n;
        if (roads.has(source)) roadUpdated += n;
        writes++;
        sizes[source.byteLength] = (sizes[source.byteLength] || 0) + n;
        return sub.apply(this, arguments);
      };
    } else {
      frames.push(now-previous);
      if (distance < 150) closeFrames++;
      previous = now;
    }
    timer?.next(now);
    const elapsed = elapsedMs = now-start;
    if (elapsed-last >= 1000 || elapsed >= 1000*seconds) {
      const { geometries, textures } = renderer.info.memory;
      samples.push({ ...window.gpuStats, ...window.sceneStats, elapsed, frames:frames.length, writes, bytes, created, roadCreated, roadUpdated,
        prefetchMs, worstPrefetchMs, geometries, textures,
        ratio:renderer.getPixelRatio(), models:window.__city.models.loaded,
        heap:performance.memory?.usedJSHeapSize });
      last = elapsed;
    }
    if (elapsed >= 1000*seconds) {
      timer?.close();
      window.finished = { gpuTiming:timer?.stats, draws:timed ? draws : undefined, start, frames, samples, sizes, closeFrames, streamTimes, roadTimes };
      return;
    }
    sweepCamera(camera, controls, elapsed);
    distance = camera.position.distanceTo(controls.target);
  };
  addEventListener('webglcontextlost', () => { window.contextLost = true; }, true);
}

const existing = engine === 'webkit' ? await processes() : null;
const errors = [], memory = [], transfers = [];
const fail = e => errors.push(String(e));
const network = { mbps:10, latencyMs:50 };
function instrument(file, data) {
  if (file === 'preview.js') {
    return data.toString().replace('export const camera =', 'window.gpuStats = trackGPU(renderer.getContext()); export const camera =');
  }
  if (file === 'road-surfaces.mjs') {
    const source = data.toString();
    const match = /root\.add\((m|mesh)\);/g;
    if (source.match(match)?.length !== 1) throw Error('Missing road mesh hook');
    return source.replace(match, 'window.trackRoad($1); root.add($1);');
  }
  if (!['app.js','life.js'].includes(file)) return;
  let source = data.toString();
  if (file === 'app.js') {
    source = source.replace('spatialStream(camera, sun, scene)', 'spatialStream(camera, sun, scene, { diagnostics: true })');
    if (timed) source = source.replace('  skyU.uCT.value =', '  window.beginGPU(); skyU.uCT.value =')
      .replace('    stream.endFrame();', '    window.endGPU(); stream.endFrame();');
    const call = 'roadPages?.flush(); surfaces.flush();';
    if (source.split(call).length !== 2 || source.split('stream.update();').length !== 2) throw Error('Missing stream hooks');
    const prepCall = source.includes('stream.prepareNearby();') ? 'stream.prepareNearby();' : 'roadPages?.prepareNearby();';
    source = source.replace('stream.update();', 'const streamBegin = performance.now(); stream.update();')
      .replace(prepCall, 'const prep = performance.now(); '+prepCall+' window.recordPrefetch(performance.now()-prep); window.sceneStats = stream.stats;')
      .replace(call, 'const roadBegin = performance.now(); roadPages?.flush(); window.recordStream(streamBegin, roadBegin); surfaces.flush();');
  }
  const anchor = file === 'app.js' ? 'const frameLoop = (now) => {' : 'createTraffic({ ...X,';
  if (source.split(anchor).length !== 2) throw Error('Missing hook in ' + file);
  return source.replace(anchor, anchor + (file === 'app.js'
    ? ' window.sweep(camera,controls,renderer,now,frame+1);' : ' rnd: window.trafficRandom,'));
}
const server = await mobileServer({ root: resolve(root), instrument, network, transfers, fail });
let running = true, sampler, browser;
try {
  browser = engine === 'webkit' ? await webkit.launch() :
    await chromium.launch({ channel:'chrome', args:['--enable-gpu','--enable-precise-memory-info'] });
  const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3,
    isMobile:true, hasTouch:true, timezoneId:'Asia/Jerusalem', serviceWorkers:'block' });
  if (cpuRate > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate:cpuRate });
  }
  await page.route('https://**/*',r=>r.abort());
  page.on('pageerror',fail);
  page.on('crash',()=>fail('Page crash'));
  page.on('console',m=>{ if (/^(Using original|street life|Graphics warm-up skipped|Geometry worker unavailable)/.test(m.text())) fail(m.text()); });
  page.on('response',r=>{ if (r.url().startsWith(server.origin) && !r.ok()) fail(r.url()); });
  // Serialize the probes together, so the physical phone and automated
  // browser use the same route without a network request during measurement.
  await page.addInitScript({ content: `(() => {
    ${gpuTiming.toString()}
    window.trackGPU = ${trackGPU.toString()};
    ${sweepCamera.toString()}
    (${probe.toString()})(${seconds}, ${timed});
  })();` });
  const start = Date.now();
  if (existing) sampler = (async()=>{
    while (running) {
      const list = [...await processes()].filter(([pid])=>!existing.has(pid)).sort((a,b)=>b[1]-a[1]);
      if (list.length) memory.push({ time:Date.now(), pid:list[0][0], rss:list[0][1] });
      await new Promise(r=>setTimeout(r,400));
    }
  })().catch(fail);
  await page.goto(server.origin+'/#t=day&l=en',{waitUntil:'commit'});
  await page.waitForFunction(()=>window.__city?.life,null,{timeout:150000}).catch(e=>{
    if (errors.length) throw Error(errors.join('\n'));
    throw e;
  });
  console.log('Simulation ready', Date.now()-start);
  await page.waitForFunction(()=>window.finished || window.contextLost,null,{timeout:seconds*1000+45000,polling:500}).catch(e=>{
    if (errors.length) throw Error(errors.join('\n'));
    throw e;
  });
  const result = await page.evaluate(()=>{
    if (window.contextLost || window.__city.renderer.getContext().isContextLost()) throw Error('Context lost');
    return { ...window.finished, epoch:performance.timeOrigin, triangles:window.__city.renderer.info.render.triangles };
  });
  running = false;
  await sampler;
  const { frames, samples, epoch, start:begin } = result;
  const last = samples.at(-1);
  for (const row of memory) row.elapsed = row.time - epoch - begin;
  const rss = memory.filter(r=>r.elapsed>=0 && r.elapsed<=last.elapsed).map(r=>r.rss);
  if (existing && rss.length < seconds) fail('Missing WebContent RSS samples');
  if (timed && result.draws.length !== frames.length) fail('Missing draw timings');
  if (!last.peakBufferBytes) fail("Missing GPU metrics");
  if (!result.triangles || !result.closeFrames || (seconds>=30 && !samples.some(s=>s.models))) fail('Incomplete rendering or missing close models');
  const sorted = [...frames].sort((a,b)=>a-b);
  const summary = { engine, cpuRate, seconds:last.elapsed/1000, fps:frames.length*1000/last.elapsed,
    p95:sorted[Math.ceil(.95*frames.length)-1], worst:sorted.at(-1), over100:frames.filter(v=>v>100).length,
    updateMiB:last.bytes/1048576, updateKiBPerFrame:last.bytes/1024/frames.length,
    allocationMiB:last.created/1048576, writes:last.writes,
    peakInteractionRSS:existing ? Math.max(...rss) : null,
    peakOverallRSS:existing ? Math.max(...memory.map(r=>r.rss)) : null,
    peakInteractionHeap:existing ? null : Math.max(...samples.map(s=>s.heap))/1048576 };
  console.log(summary, errors);
  await writeFile(output, JSON.stringify({summary,version:browser.version(),network,errors,memory,...result}));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  running = false;
  server.close();
  await browser?.close();
}
