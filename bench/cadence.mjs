// Serialized into the local phone probe. Compare rAF timestamps with actual
// callback entry times. Neither measures when a frame reached the screen.
export function cadence() {
  const stats = {
    idleFrames:0, idleMs:0, idleFast:0, idle30:0, idleOther:0,
    rafFast:0, raf30:0, rafOther:0, entryFast:0, entry30:0,
    fastStreak:0, shortWork:0, shortThenLate:0,
  };
  // The simulation can finish loading at any animation-loop phase.
  // Preserve the actual offset instead of assuming a sweep starts on 0.
  const phaseKeys = Array.from({length:6}, (_,i) => 'prepUs'+i);
  for (const key of phaseKeys) stats[key] = 0;
  stats.firstPhase = 0;
  let previous, streak = 0;
  function prepare(phase, ms) {
    stats[phaseKeys[phase]] += Math.max(0,Math.round(ms*1000));
  }
  function frame(stamp, interval, work) {
    if (previous !== undefined) {
      const dt = stamp - previous;
      if (dt > 0 && dt <= 21) stats.rafFast++;
      else if (dt >= 29 && dt <= 37) stats.raf30++;
      else stats.rafOther++;
      if (interval > 0 && interval <= 21) {
        stats.entryFast++;
        stats.fastStreak = Math.max(stats.fastStreak, ++streak);
      } else {
        streak = 0;
        if (interval >= 29 && interval <= 37) stats.entry30++;
      }
      if (work != null && work <= 12) {
        stats.shortWork++;
        if (interval >= 29) stats.shortThenLate++;
      }
    }
    previous = stamp;
  }

  // Run before creating the renderer, only on explicit diagnostic links.
  // Restart on a visibility change so a background gap cannot lower the rate.
  function calibrate() {
    return new Promise(resolve => {
      let first, start, last;
      function reset() {
        first = start = last = undefined;
        stats.idleFrames = stats.idleMs = stats.idleFast = stats.idle30 = stats.idleOther = 0;
      }
      function tick(t) {
        if (!document.hidden) {
          first ??= t;
          if (t - first >= 250) {
            start ??= t;
            if (last !== undefined) {
              const dt = t-last;
              stats.idleFrames++;
              stats.idleMs = Math.round(t-start);
              if (dt > 0 && dt <= 21) stats.idleFast++;
              else if (dt >= 29 && dt <= 37) stats.idle30++;
              else stats.idleOther++;
              if (t-start >= 1500) {
                document.removeEventListener('visibilitychange', reset);
                resolve();
                return;
              }
            }
            last = t;
          }
        }
        requestAnimationFrame(tick);
      }
      document.addEventListener('visibilitychange', reset);
      requestAnimationFrame(tick);
    });
  }
  return { stats, frame, calibrate, prepare };
}
