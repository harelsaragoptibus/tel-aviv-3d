import { planTile } from './tile-plan.mjs?v=141';
import { evenLamps } from './night.js?v=141';
import { buildTile, fitCrowns } from './geometry.mjs?v=141';

// Each lane has at most one outstanding tile. Keep the small input available
// for recovery if a worker fails to start, stalls or cannot clone a record.
export function geometryPool(three, mobile, yieldBatch) {
  const cores = navigator.hardwareConcurrency || 2;
  const count = cores >= 8 ? (mobile ? 2 : 3) : mobile || cores < 4 ? 1 : 2;
  return Array.from({ length: count }, () => {
    let worker, abort;
    function close() {
      abort?.(Error('Geometry worker closed'));
      worker?.terminate();
      worker = null;
    }
    try {
      worker = new Worker(new URL('./geometry-worker.js?v=141', import.meta.url), { type: 'module' });
    } catch (error) {
      console.warn('Geometry worker unavailable', error);
    }
    async function run(task, input, runtime = false) {
      if (abort) throw Error('Geometry worker is busy');
      if (worker) {
        let timer;
        try {
          return await new Promise((resolve, reject) => {
            abort = reject;
            timer = setTimeout(() => reject(Error('Geometry worker timed out')), 15000);
            worker.onerror = event => {
              event.preventDefault();
              reject(Error(event.message || 'Worker failed to load'));
            };
            worker.onmessageerror = () => reject(Error('Invalid geometry response'));
            worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data.result);
            worker.postMessage({ runtime, task, input, threeURL: import.meta.resolve('three') });
          });
        } catch (error) {
          if (runtime && error.name === 'DataCloneError') throw error;
          close();
          console.warn('Geometry worker unavailable', error);
        } finally {
          clearTimeout(timer);
          abort = null;
          if (worker) worker.onerror = worker.onmessageerror = worker.onmessage = null;
        }
      }
      // The stream owns recovery for speculative work. A late response
      // must never force synchronous geometry into an arbitrary frame.
      if (runtime) throw Error('Runtime geometry unavailable');
      if (task === 'warm') return;
      if (task === 'plan') return planTile(input,three);
      if (task === 'lamps') return { gain: evenLamps(input) };
      return task === 'buildings' ? buildTile(input, three) : fitCrowns(input, yieldBatch);
    }
    return { run, close, get available() { return !!worker; } };
  });
}
