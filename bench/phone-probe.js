// Loaded only by the LAN diagnostic server. Never send page content or error strings.
(() => {
  const run = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, '0')).join('');
  const url = new URL('./checkpoint', location.href);
  const sweep = new URL(location.href).searchParams.get('sweep') === '1';
  let started, lastFrame, done = false, previousTiming, close = false, closeTime = 0;
  const pacing = cadence();
  let previousWork, phaseIndex;
  const intervals = new Uint32Array(1002);
  const outward = new Uint32Array(1002);
  let outTime = 0, lapWorst = 0, lapStream = 0, lapSlow = 0, lapAt = 0;
  function p95(bins, frames) {
    let n = Math.ceil(frames*.95);
    for (let i=0;i<bins.length;i++) if ((n -= bins[i]) <= 0) return i;
    return 0;
  }
  const phases = ['simulation','stream','roads','surfaces','prefetch','render'];
  const stats = {
    outFrames:0, outMs:0, outSlow:0, outWorstMs:0,
    lap:0, lapWorstMs:0, lapStreamMs:0, lapSlow:0, lapAtMs:0,
    closeFrames:0, closeMs:0, sweepMs:0, sweepFrames:0, sweepSlow:0, sweepWorstMs:0, workers: 0, busy: 0, jobs: 0, fallback: 0, bufferCalls: 0,
    uploadBytes: 0, textureCalls: 0, geometryBytes: 0, buffers: 0, sampledMs: 0 };
  let timerGPU = gpuTiming();
  let gpu = trackGPU({}), scene = { hits:0, misses:0, early:0, uploads:0, predicted:0, runtimeJobs:0, runtimeHits:0, runtimeLate:0, runtimeDropped:0, runtimeFailed:0, evicted:0, cancelled:0, readyBytes:0, resident:0 };
  let progress = -1, seq = 0, stage = 'startup', world, renderer, stopped = false;
  for (const name of phases) {
    stats[name+'AtOutMs'] = 0;
    stats[name+'MaxMs'] = 0;
    stats[name+'WindowMs'] = 0;
    stats[name+'AtWorstMs'] = 0;
  }
  const now = () => Math.round(performance.now());

  // Sample only attached city buffers, once per backing store even when instanced.
  function sample() {
    if (!world) return;
    const seen = new WeakSet();
    let bytes = 0, count = 0;
    function add(a) {
      const b = a?.array?.buffer;
      if (!b || seen.has(b)) return;
      seen.add(b);
      bytes += b.byteLength;
      count++;
    }
    world.traverse(m => {
      const g = m.geometry;
      if (!g) return;
      add(g.index);
      for (const k in g.attributes) add(g.attributes[k]);
      add(m.instanceMatrix);
      add(m.instanceColor);
    });
    stats.geometryBytes = bytes;
    stats.buffers = count;
    stats.sampledMs = now();
  }

  function emit(event) {
    if (stopped) return;
    const body = JSON.stringify({ run, seq: ++seq, ms: now(), stage, event, ...stats, ...gpu, ...scene, ...timerGPU.stats, ...pacing.stats,
      sweepP95Ms:p95(intervals, stats.sweepFrames), outP95Ms:p95(outward, stats.outFrames), ratio100:Math.round((renderer?.getPixelRatio?.() || 0)*100),
      geometries: renderer?.info.memory.geometries ?? 0, textures: renderer?.info.memory.textures ?? 0 });
    for (const phase of phases) stats[phase+'WindowMs'] = 0;
    // Don't wait for a response in the render loop. A killed tab cannot flush a final log.
    fetch(url, { method: 'POST', keepalive: true, mode: 'same-origin', credentials: 'omit',
      headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
  }

  function attach(r) {
    renderer = r;
    r.domElement.addEventListener('webglcontextlost', () => emit('context-lost'));
    const gl = r.getContext();
    gpu = trackGPU(gl);
    for (const name of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'compressedTexImage2D',
      'compressedTexSubImage2D', 'texImage3D', 'texSubImage3D']) {
      const original = gl[name];
      if (!original) continue;
      gl[name] = function (...args) {
        const result = original.apply(this, args);
        if (name.startsWith('buffer')) {
          const source = args[name === 'bufferData' ? 1 : 2];
          stats.bufferCalls++;
          // A numeric bufferData size allocates space without uploading source bytes.
          if (source?.byteLength) {
            const unit = source.BYTES_PER_ELEMENT || 1;
            stats.uploadBytes += args[4] ? args[4] * unit : source.byteLength - (args[3] || 0) * unit;
          }
        } else stats.textureCalls++;
        return result;
      };
    }
    emit('renderer');
  }

  window.phoneProbe = {
    async calibrate() {
      await pacing.calibrate();
      emit('cadence');
    },
    beginGPU() {
      if (lastFrame !== undefined && !done && !stopped) timerGPU.begin(lastFrame-started);
    },
    endGPU() { timerGPU.end(); },
    stats, attach, scene(s) { scene = s; }, track(group) { world = group; },
    start(name) { stage = name; emit('start'); }, emit,
    timing(start, streamEnd, roadsEnd, surfacesEnd, prefetchEnd, renderEnd) {
      if (lastFrame === undefined || done || stopped) return;
      pacing.prepare(phaseIndex, prefetchEnd-lastFrame);
      previousWork = renderEnd - lastFrame;
      previousTiming ??= new Uint32Array(phases.length);
      previousTiming[0] = Math.round(start-lastFrame);
      previousTiming[1] = Math.round(streamEnd-start);
      previousTiming[2] = Math.round(roadsEnd-streamEnd);
      previousTiming[3] = Math.round(surfacesEnd-roadsEnd);
      previousTiming[4] = Math.round(prefetchEnd-surfacesEnd);
      previousTiming[5] = Math.round(renderEnd-prefetchEnd);
      for (let i=0; i<phases.length; i++) {
        const key = phases[i]+'MaxMs';
        stats[key] = Math.max(stats[key], previousTiming[i]);
        const windowKey = phases[i]+'WindowMs';
        stats[windowKey] = Math.max(stats[windowKey], previousTiming[i]);
      }
    },
    frame(camera, controls, stamp, phase = 0) {
      if (!sweep || done || stopped || !window.__city?.life || stage !== 'detailed') return;
      const t = performance.now();
      phaseIndex = phase;
      pacing.frame(stamp ?? t, t - lastFrame, previousWork);
      if (started === undefined) {
        if (renderer) timerGPU = gpuTiming(renderer);
        pacing.stats.firstPhase = phase;
        started = lastFrame = t;
        emit('sweep-start');
      } else {
        const dt = t-lastFrame;
        // Match compare-endurance: the previous camera pose generated
        // this interval. Retain the last complete lap through the next lap.
        const from = lastFrame-started;
        if (from%30000 >= 15000) {
          outTime += dt;
          stats.outMs = Math.round(outTime);
          stats.outFrames++;
          outward[Math.min(outward.length-1, Math.round(dt))]++;
          if (Math.round(dt) > stats.outWorstMs) {
            stats.outWorstMs = Math.round(dt);
            for (let i=0; i<phases.length; i++) stats[phases[i]+'AtOutMs'] = previousTiming?.[i] ?? 0;
          }
          if (dt > 100) { stats.outSlow++; lapSlow++; }
          lapStream = Math.max(lapStream, previousTiming?.[1] ?? 0);
          if (dt > lapWorst) { lapWorst = dt; lapAt = Math.round(from%30000); }
        }
        const lap = Math.floor((t-started)/30000);
        if (lap > stats.lap) {
          Object.assign(stats, { lap, lapWorstMs:Math.round(lapWorst), lapAtMs:lapAt, lapStreamMs:lapStream, lapSlow });
          lapWorst = lapAt = lapStream = lapSlow = 0;
        }
        stats.sweepFrames++;
        intervals[Math.min(intervals.length-1, Math.round(dt))]++;
        if (close) {
          stats.closeFrames++;
          closeTime += dt;
          stats.closeMs = Math.round(closeTime);
        }
        stats.sweepMs = Math.round(t-started);
        if (Math.round(dt) > stats.sweepWorstMs) {
          stats.sweepWorstMs = Math.round(dt);
          for (let i=0; i<phases.length; i++) stats[phases[i]+'AtWorstMs'] = previousTiming?.[i] ?? 0;
        }
        if (dt > 100) stats.sweepSlow++;
        lastFrame = t;
      }
      timerGPU.next(t);
      if (t-started >= 300000) {
        timerGPU.close();
        done = true;
        emit('sweep-end');
        const note = document.createElement('div');
        note.style.cssText = 'position:fixed;top:12%;left:10%;padding:12px;color:white;background:#14212f;z-index:99999;pointer-events:none';
        note.textContent = '5 minutes complete · ' + (1000*stats.sweepFrames/stats.sweepMs).toFixed(1) +
          ' FPS · Worst ' + stats.sweepWorstMs + ' ms · ' + stats.sweepSlow + ' over 100 ms';
        document.body.append(note);
        return;
      }
      sweepCamera(camera, controls, t-started);
      close = camera.position.distanceTo(controls.target) < 150;
    },
    progress(percent) {
      if (percent !== progress) emit('buildings-' + percent);
      progress = percent;
    },
  };
  addEventListener('error', () => emit('error'));
  addEventListener('unhandledrejection', () => emit('rejection'));
  addEventListener('pagehide', () => emit('pagehide'));
  document.addEventListener('visibilitychange', () => emit(document.hidden ? 'hidden' : 'visible'));
  emit('boot');
  const timer = setInterval(() => {
    if (now() >= (sweep ? 600000 : 300000) || done) {
      if (!done) { timerGPU.close(); emit('timeout'); }
      clearInterval(timer);
      stopped = true;
      world = renderer = null;
    } else if (!document.hidden) {
      if (now() - stats.sampledMs >= 1500) sample();
      emit('heartbeat');
    }
  }, 500);
})();
