import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const inputs = process.argv.slice(2);
assert.equal(inputs.length, 2, 'Usage: node bench/compare-scene.mjs before.json after.json');
const [before, after] = await Promise.all(inputs.map(async f => JSON.parse(await readFile(f,'utf8'))));
assert.equal(before.version, after.version);
assert.deepEqual(before.network, after.network);
assert.equal(before.summary.engine, after.summary.engine);
assert.equal(before.summary.cpuRate ?? 1, after.summary.cpuRate ?? 1);
assert.ok(Math.abs(before.summary.seconds-after.summary.seconds) < 1);

function summarize({ errors, samples, frames, streamTimes }) {
  assert.deepEqual(errors, []);
  assert.equal(streamTimes.length, frames.length);
  const first = samples[0], last = samples.at(-1);
  const delta = k => last[k]-first[k];
  assert.ok(first.liveBufferBytes > 0 && last.peakBufferBytes >= last.liveBufferBytes);
  for (const row of samples) {
    for (const type of ['Buffer','Texture','Program','VertexArray','Framebuffer','Renderbuffer']) {
      assert.equal(row['live'+type], row['made'+type]-row['deleted'+type]);
    }
    const releases = (row.freedBufferBytes-first.freedBufferBytes)+(row.resizedBufferBytes-first.resizedBufferBytes);
    assert.equal(row.liveBufferBytes, first.liveBufferBytes+row.created-releases);
  }
  if (last.runtimeJobs !== undefined) {
    assert.ok(last.runtimeJobs > 0 && last.runtimeHits > 0, 'No worker result used during the sweep');
    assert.equal(last.runtimeFailed, 0, 'Geometry worker failure during the sweep');
    assert.ok(last.runtimeHits + last.runtimeDropped <= last.runtimeJobs);
    assert.ok(samples.every(row => (row.readyBytes ?? 0) >= 0), 'Invalid staging accounting');
  }
  const mib = n => +(n / 1048576).toFixed(2);
  const peak = key => Math.max(...samples.map(s=>s[key]).filter(Number.isFinite));
  return {
    ratioMin:Math.min(...samples.map(s=>s.ratio)), ratioMax:peak('ratio'),
    peakBufferMiB:mib(last.peakBufferBytes), finalBufferMiB:mib(last.liveBufferBytes),
    releasedMiB:mib(delta('freedBufferBytes')), newBuffers:delta('madeBuffer'), deletedBuffers:delta('deletedBuffer'),
    peakHandles:peak('liveBuffer'), finalHandles:last.liveBuffer, finalVAOs:last.liveVertexArray,
    finalTextures:last.liveTexture, finalPrograms:last.liveProgram,
    maxStreamRoadMs:Math.max(...streamTimes), syncStreamRoadMs:streamTimes.reduce((a,b)=>a+b,0),
    prefetchMs:last.prefetchMs, hits:last.hits, misses:last.misses, evicted:last.evicted,
    early:last.early, predicted:last.predicted, uploads:last.uploads, worstPrep:last.worstPrefetchMs,
    runtimeJobs:last.runtimeJobs, runtimeHits:last.runtimeHits, runtimeLate:last.runtimeLate,
    runtimeDropped:last.runtimeDropped, runtimeFailed:last.runtimeFailed,
    peakSampledReadyMiB:last.readyBytes === undefined ? undefined : mib(peak('readyBytes')),
  };
}
console.table({ before:summarize(before), after:summarize(after) });
for (const [name, run] of Object.entries({before,after})) {
  console.log(name, 'first sample at or after lap boundary');
  const rows = [];
  for (let i=1; i*30000 <= run.samples.at(-1).elapsed; i++) {
    const s = run.samples.find(r=>r.elapsed>=i*30000);
    rows.push({lap:i, elapsed:s.elapsed, liveMiB:+(s.liveBufferBytes/1048576).toFixed(2),
      buffers:s.liveBuffer, VAOs:s.liveVertexArray, textures:s.liveTexture, programs:s.liveProgram,
      framebuffers:s.liveFramebuffer, renderbuffers:s.liveRenderbuffer });
  }
  console.table(rows);
}
