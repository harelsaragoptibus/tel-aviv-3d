import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { sweepCamera } from './endurance-path.mjs';

const runs = await Promise.all(process.argv.slice(2).map(async path => JSON.parse(await readFile(path, 'utf8'))));
assert.equal(runs.length, 2, 'Supply before and after endurance results');
const [base, next] = runs;
assert.equal(base.version, next.version);
assert.deepEqual(base.network, next.network);
assert.equal(base.summary.engine, next.summary.engine);
assert.equal(base.summary.cpuRate ?? 1, next.summary.cpuRate ?? 1);
assert.ok(Math.abs(base.summary.seconds-next.summary.seconds) < 1, 'Different test durations');

// Attribute each interval to the camera position that was rendered at
// its start. Check the replay against the independent in-browser counter.
function cameraStats({ frames, closeFrames, streamTimes }) {
  const camera = { position:new Vector3() }, controls = { target:new Vector3() };
  const close = [], outward = [];
  let zoomDuration = 0, maxZoomStream = 0;
  let time = 0, duration = 0;
  for (const [i,dt] of frames.entries()) {
    // The second half of each 30-second loop is the zoom-out.
    if (time % 30000 >= 15000) {
      outward.push(dt);
      zoomDuration += dt;
      maxZoomStream = Math.max(maxZoomStream, streamTimes?.[i] ?? 0);
    }
    sweepCamera(camera, controls, time);
    if (camera.position.distanceTo(controls.target) < 150) {
      close.push(dt);
      duration += dt;
    }
    time += dt;
  }
  assert.equal(close.length, closeFrames, 'Close-up path differs from the recorded sweep');
  close.sort((a,b)=>a-b);
  outward.sort((a,b) => a-b);
  return { zoomOutFPS:1000*outward.length/zoomDuration,
    zoomOutP95:outward[Math.ceil(.95*outward.length)-1],
    zoomOutWorst:outward.at(-1), zoomOutOver100:outward.filter(dt => dt>100).length,
    maxZoomStreamRoadMs:streamTimes ? maxZoomStream : undefined,
    closeSeconds:duration/1000, closeFPS:1000*close.length/duration,
    closeP95:close[Math.ceil(.95*close.length)-1] };
}

function breakdown({ samples, memory, summary, frames, errors }) {
  assert.deepEqual(errors, []);
  const laps = [];
  let prior = samples[0], cursor = 0;
  const target = samples.at(-1).elapsed;
  for (let start = 0; start + 30000 <= target; start += 30000) {
    const end = start+30000;
    const row = samples.find(s=>s.elapsed>=end);
    const elapsed = row.elapsed-prior.elapsed;
    const count = row.frames-prior.frames;
    const rss = memory.filter(r=>r.elapsed>=start && r.elapsed<end).map(r=>r.rss);
    const active = samples.filter(r=>r.elapsed>=start && r.elapsed<end);
    const sorted = frames.slice(cursor,row.frames).sort((a,b)=>a-b);
    assert.ok(active.some(s=>s.models), 'Simulation models missing during lap ' + (laps.length+1));
    if (summary.engine === 'webkit') assert.ok(rss.length>0, 'Missing WebContent samples');
    laps.push({
      lap:laps.length+1, fps:1000*count/elapsed, p95:sorted[Math.ceil(.95*count)-1],
      updateMiB:(row.bytes-prior.bytes)/1048576, newMiB:(row.created-prior.created)/1048576,
      writesPerFrame:(row.writes-prior.writes)/count, peakMiB:rss.length ? Math.max(...rss) : Math.max(...active.map(s=>s.heap))/1048576,
      minRatio:Math.min(...active.map(s=>s.ratio)), maxTextures:Math.max(...active.map(s=>s.textures)),
    });
    prior = row;
    cursor = row.frames;
  }
  return laps;
}
const round = row => Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v === 'number' ? +v.toFixed(2) : v]));
for (const [i,run] of runs.entries()) {
  console.log(i ? 'After' : 'Before', run.summary.engine === 'webkit' ? '(WebContent RSS)' : '(JS heap)');
  console.log(round({ ...run.summary, ...cameraStats(run),
    writesPerFrame:run.summary.writes/run.frames.length,
    newKiBPerFrame:run.summary.allocationMiB*1024/run.frames.length }));
  console.table(breakdown(run).map(round));
}
