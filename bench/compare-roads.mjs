// Compare completed laps, including a shorter control run when one is supplied.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = process.argv.slice(2);
assert.equal(files.length, 2, 'Usage: node bench/compare-roads.mjs before.json after.json');
const runs = await Promise.all(files.map(async f => JSON.parse(await readFile(f, 'utf8'))));
const [before, after] = runs;
assert.equal(before.version, after.version);
assert.deepEqual(before.network, after.network);
assert.equal(before.summary.engine, after.summary.engine);
const laps = Math.floor(Math.min(...runs.map(r => r.samples.at(-1).elapsed))/30000);
assert.ok(laps > 0, 'No complete laps');

const mib = bytes => bytes / 1048576;
function measure(run) {
  const { samples, frames, roadTimes, streamTimes, errors } = run;
  assert.deepEqual(errors, []);
  assert.equal(roadTimes?.length, frames.length, 'Missing road timings');
  assert.equal(streamTimes?.length, frames.length, 'Missing streaming timings');
  const last = samples.find(s => s.elapsed >= laps * 30000);
  assert.ok(Number.isFinite(last.roadUpdated) && last.roadCreated > 0, 'Missing road upload data');
  assert.ok(samples.some(s=>s.elapsed<=last.elapsed && s.models), 'Missing simulation');
  const road = roadTimes.slice(0,last.frames), stream = streamTimes.slice(0,last.frames);
  const sum = list => list.reduce((a,b) => a+b, 0);
  const uploaded = last.roadCreated + last.roadUpdated;
  return {
    laps, seconds:last.elapsed/1000,
    roadNewMiB:mib(last.roadCreated), roadUpdateMiB:mib(last.roadUpdated),
    roadTotalMiB:mib(uploaded), allBufferMiB:mib(last.created + last.bytes),
    flushMs:sum(road), worstFlushMs:Math.max(...road),
    streamIncludingFlushMs:sum(stream), worstStreamMs:Math.max(...stream),
    prepareAheadMs:last.prefetchMs, worstPrepareAheadMs:last.worstPrefetchMs,
    streamAndPrepareMs:sum(stream)+last.prefetchMs,
    over100:frames.slice(0,last.frames).filter(dt=>dt>100).length,
    worstFrameMs:Math.max(...frames.slice(0,last.frames)),
    fps:last.frames*1000/last.elapsed,
  };
}
const [base, next] = runs.map(measure);
console.table(Object.keys(base).map(metric => ({
  metric, before:+base[metric].toFixed(2), after:+next[metric].toFixed(2),
})));
