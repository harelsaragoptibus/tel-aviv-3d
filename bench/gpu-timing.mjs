// Serialized by the diagnostic servers. One outstanding sample at a time,
// no flush/finish, no spin, no synchronous query result while unavailable.
export function gpuTiming(renderer, report) {
  const stats = {
    timerSupported:0, timerSamples:0, gpuTotalUs:0, gpuMaxUs:0, gpuDisjoint:0,
    fenceSupported:0, fenceSamples:0, fencePending:0, fenceErrors:0, fenceMaxFrames:0,
    pollMaxUs:0, timingFrames:0, drawTotalUs:0, shadowTotalUs:0, shadowMaxUs:0,
    shadowTriangles:0, colorTriangles:0, outsideTotalUs:0, outsideMaxUs:0,
    outDrawMaxUs:0, outOutsideMaxUs:0, outFenceSamples:0, outFencePending:0,
    outGpuSamples:0, outGpuTotalUs:0, outGpuMaxUs:0, outShadowMaxUs:0,
    outGapUs:0, drawAtOutUs:0, shadowAtOutUs:0, outsideAtOutUs:0, fenceAtOut:0,
  };
  const gl = renderer?.getContext();
  const ext = gl?.createQuery && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  stats.timerSupported = ext ? 1 : 0;
  stats.fenceSupported = gl?.fenceSync && gl.clientWaitSync ? 1 : 0;
  const now = () => performance.now();
  const us = ms => Math.max(0, Math.round(ms*1000));
  let sample, current, previous, frameStart, frame = 0;
  const shadow = renderer?.shadowMap;
  const original = shadow?.render;
  if (original) shadow.render = function() {
    if (!current) return original.apply(this, arguments);
    const t = now(), n = renderer.info.render.triangles;
    const result = original.apply(this, arguments);
    current.shadowUs += us(now()-t);
    current.shadow += renderer.info.render.triangles-n;
    return result;
  };
  function release() {
    if (sample?.sync) { gl.deleteSync(sample.sync); sample.sync = null; }
    if (sample?.query) { gl.deleteQuery(sample.query); sample.query = null; }
    sample = null;
  }
  function poll() {
    if (!sample) return;
    const t = now(), age = frame-sample.frame;
    if (sample.sync) {
      const state = gl.clientWaitSync(sample.sync, 0, 0);
      if (state === gl.WAIT_FAILED) stats.fenceErrors++;
      else {
        if (age === 1) {
          sample.fence = state === gl.TIMEOUT_EXPIRED ? 2 : 1;
          stats.fenceSamples++;
          if (sample.out) stats.outFenceSamples++;
          if (state === gl.TIMEOUT_EXPIRED) {
            stats.fencePending++;
            if (sample.out) stats.outFencePending++;
          }
        }
        stats.fenceMaxFrames = Math.max(stats.fenceMaxFrames, age);
      }
      if (state !== gl.TIMEOUT_EXPIRED) {
        gl.deleteSync(sample.sync);
        sample.sync = null;
      }
    }
    if (sample.query) {
      const ready = gl.getQueryParameter(sample.query, gl.QUERY_RESULT_AVAILABLE);
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) stats.gpuDisjoint++;
      else if (ready) {
        const value = Math.round(gl.getQueryParameter(sample.query, gl.QUERY_RESULT)/1000);
        stats.timerSamples++;
        stats.gpuTotalUs += value;
        stats.gpuMaxUs = Math.max(stats.gpuMaxUs, value);
        if (sample.out) {
          stats.outGpuSamples++;
          stats.outGpuTotalUs += value;
          stats.outGpuMaxUs = Math.max(stats.outGpuMaxUs, value);
        }
        sample.gpuUs = value;
      } else if (age < 12) {
        stats.pollMaxUs = Math.max(stats.pollMaxUs, us(now()-t));
        return;
      }
      gl.deleteQuery(sample.query);
      sample.query = null;
    }
    if (!sample.sync || age >= 12) release();
    stats.pollMaxUs = Math.max(stats.pollMaxUs, us(now()-t));
  }
  function next(t) {
    frame++;
    poll();
    if (previous) {
      const outside = us(t-previous.end);
      stats.outsideTotalUs += outside;
      stats.outsideMaxUs = Math.max(stats.outsideMaxUs, outside);
      if (previous.out) stats.outOutsideMaxUs = Math.max(stats.outOutsideMaxUs, outside);
      previous.outsideUs = outside;
      // Attribute the gap to the draw that preceded it. Fence 0 means
      // unsampled/unknown, 1 signalled and 2 still pending on first poll.
      if (previous.out && us(t-frameStart) > stats.outGapUs) {
        stats.outGapUs = us(t-frameStart);
        stats.drawAtOutUs = previous.drawUs;
        stats.shadowAtOutUs = previous.shadowUs;
        stats.outsideAtOutUs = outside;
        stats.fenceAtOut = previous.fence ?? 0;
      }
      previous = null;
    }
    frameStart = t;
  }
  function begin(elapsed) {
    current = { frame, elapsed, out:elapsed%30000>=15000, shadowUs:0, shadow:0, start:now() };
    if (!sample && frame%7 === 1 && (ext || stats.fenceSupported)) {
      sample = current;
      if (ext) {
        sample.query = gl.createQuery();
        if (sample.query) gl.beginQuery(ext.TIME_ELAPSED_EXT, sample.query);
      }
    }
  }
  function end() {
    if (!current) return;
    if (current === sample) {
      if (sample.query) gl.endQuery(ext.TIME_ELAPSED_EXT);
      if (stats.fenceSupported) {
        sample.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sample.sync) stats.fenceErrors++;
      }
    }
    current.end = now();
    current.drawUs = us(current.end-current.start);
    current.color = renderer.info.render.triangles;
    stats.timingFrames++;
    stats.drawTotalUs += current.drawUs;
    stats.shadowTotalUs += current.shadowUs;
    stats.shadowMaxUs = Math.max(stats.shadowMaxUs,current.shadowUs);
    stats.shadowTriangles += current.shadow;
    stats.colorTriangles += current.color;
    if (current.out) {
      stats.outDrawMaxUs = Math.max(stats.outDrawMaxUs,current.drawUs);
      stats.outShadowMaxUs = Math.max(stats.outShadowMaxUs,current.shadowUs);
    }
    report?.(current);
    previous = current;
    current = null;
  }
  function close() {
    if (original) shadow.render = original;
    release();
  }
  return { stats, next, begin, end, close };
}
