// Request the next display callback before doing any simulation or WebGL
// work. Keep only one outstanding request, including across tab switches.
export function followDisplay(draw, host = window) {
  const page = host.document;
  let pending = null;
  function cancel() {
    if (pending !== null) host.cancelAnimationFrame(pending);
    pending = null;
  }
  function schedule() {
    if (page.hidden) cancel();
    else if (pending === null) pending = host.requestAnimationFrame(run);
  }
  function run(stamp) {
    pending = null;
    if (page.hidden) return;
    schedule();
    try {
      draw(stamp);
    } catch (error) {
      stop();
      throw error;
    }
  }
  function stop() {
    page.removeEventListener('visibilitychange', schedule);
    cancel();
  }
  page.addEventListener('visibilitychange', schedule);
  schedule();
  return stop;
}
