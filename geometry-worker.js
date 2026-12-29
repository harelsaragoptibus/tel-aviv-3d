import { runtimeGeometry } from './runtime-geometry.mjs?v=142';
import { planTile } from './tile-plan.mjs?v=142';
import { evenLamps } from './night.js?v=142';
import { buildTile, fitCrowns } from './geometry.mjs?v=142';

// Workers have no document import map. Use the exact URL resolved by the page.
let three;
self.onmessage = async ({ data: { task, input, threeURL, runtime } }) => {
  try {
    if (task === 'warm') {
      three = await import(threeURL);
      self.postMessage({ result: null });
      return;
    }
    const result = runtime ? runtimeGeometry(task, input, three ??= await import(threeURL))
      : task === 'plan' ? planTile(input,three ??= await import(threeURL)) : task === 'lamps' ? { gain: evenLamps(input) } : task === 'buildings'
      ? buildTile(input, three ??= await import(threeURL))
      : await fitCrowns(input);
    const buffers = Object.values(result ?? {}).filter(ArrayBuffer.isView).map(a => a.buffer);
    self.postMessage({ result }, buffers);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
