import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { diffPixels } from './stats.mjs';

const dirs = process.argv.slice(2);
if (dirs.length !== 2) throw Error('Usage: node bench/compare-memory.mjs BEFORE AFTER');
const [a, b] = await Promise.all(dirs.map(async dir =>
  JSON.parse(await readFile(join(dir, 'report.json'), 'utf8'))));
for (const key of ['browser', 'gpu', 'config', 'inventory', 'trees']) {
  if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) throw Error('Mismatched ' + key);
}
const left = a.memory, right = b.memory;
if (!left?.visits.length || left.visits.length !== right?.visits.length) throw Error('Missing or different memory routes');
const pair = (x, y) => x.toFixed(1) + ' → ' + y.toFixed(1);
const summary = ['loadingPeakMiB', 'peakMiB', 'retainedHeapMiB', 'retainedBackingMiB'];
console.table([Object.fromEntries(summary.map(k => [k, pair(left[k], right[k])]))]);
console.log('Initial geometry MiB', pair(left.initial.geometryMiB, right.initial.geometryMiB));
if (left.initial.surfaceMiB != null && right.initial.surfaceMiB != null) {
  console.log('Initial area, road and decoration geometry MiB', pair(left.initial.surfaceMiB, right.initial.surfaceMiB));
}
const rows = [];
for (const [i, x] of left.visits.entries()) {
  const y = right.visits[i], name = x.name;
  if (name !== y.name || !/^[a-z]+$/.test(name) || x.ratio !== y.ratio) throw Error('Incompatible visit');
  const images = await Promise.all(dirs.map(async dir => PNG.sync.read(await readFile(join(dir, name + '.png')))));
  const { changed, max } = diffPixels(...images);
  if (changed) process.exitCode = 1;
  rows.push({ name, changed, max, tiles: [x.walls.length, y.walls.length].join(' → '),
    wallMiB: pair(x.wallMiB, y.wallMiB), geometryMiB: pair(x.geometryMiB, y.geometryMiB), jumpMs: pair(x.jumpMs, y.jumpMs),
    ...(x.detailMs != null && y.detailMs != null ? {
      detailMs: pair(x.detailMs, y.detailMs), gapMs: pair(x.worstGapMs, y.worstGapMs),
      tileBytes: y.tileBytes, cached: y.cached,
    } : {}) });
}
console.table(rows);
