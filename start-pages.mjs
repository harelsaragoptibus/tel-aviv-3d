// Building pages are the only startup builders that submit wall jobs.
// Keep the lane pool fed while ordinary pages run their cooperative
// iterators. Do not touch the runtime prefetch queue or change which
// pages were selected for the camera and shadow map.
export function startPages(todo, workers) {
  const jobs = [];
  function assign(pages, lanes) {
    const queue = { pages, next: 0 };
    for (const worker of lanes) jobs.push({ worker, queue });
  }
  const active = workers.filter(w => w?.available);
  if (active.length) {
    const local = [], buildings = [];
    for (const page of todo) {
      if (page.mesh?.userData?.kind === 'building') buildings.push(page);
      else local.push(page);
    }
    if (buildings.length && local.length) {
      assign(buildings, active);
      // Keep the original number of cooperatively scheduled JS loops.
      // No worker is handed a second invocation while its job is live.
      assign(local, workers.map(() => null));
      return jobs;
    }
  }
  assign(todo, workers);
  return jobs;
}
