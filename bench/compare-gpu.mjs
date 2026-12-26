// Use the same browser, camera path, duration and CPU rate for both runs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const runs = process.argv.slice(2).map(file => JSON.parse(readFileSync(file)));
assert.equal(runs.length, 2, 'Supply two endurance files recorded with --gpu');
const [before, after] = runs;
assert.equal(before.version, after.version);
assert.equal(before.summary.engine, after.summary.engine);
assert.equal(before.summary.cpuRate, after.summary.cpuRate);
assert.deepEqual(before.network, after.network);
assert.ok(Math.abs(before.summary.seconds-after.summary.seconds)<1);

const mean = xs => xs.length ? +(xs.reduce((a,b)=>a+b,0)/xs.length).toFixed(2) : null;
const p95 = xs => xs.sort((a,b)=>a-b)[Math.ceil(.95*xs.length)-1] ?? null;
function summary({ draws, frames, errors, gpuTiming }, filter, label) {
  assert.deepEqual(errors, []);
  assert.equal(draws?.length, frames.length, 'Missing --gpu samples');
  const rows = draws.filter(filter);
  const gpu = rows.filter(r => r.gpuUs != null).map(r => r.gpuUs/1000);
  const fences = rows.filter(r => r.fence);
  const [pending,total] = label==='all' ? [gpuTiming.fencePending,gpuTiming.fenceSamples]
    : label==='outward' ? [gpuTiming.outFencePending,gpuTiming.outFenceSamples]
    : [fences.filter(r=>r.fence===2).length,fences.length];
  const gaps = frames.filter((_,i) => filter(draws[i]));
  // The sample starts with the draw whose interval ends at the next callback.
  // Time outside submission includes presentation and browser scheduling.
  const worstMs = Math.max(...gaps);
  const worst = rows[gaps.indexOf(worstMs)];
  return {
    frames:rows.length, fps:+(1000*rows.length/gaps.reduce((a,b)=>a+b,0)).toFixed(2),
    worstMs:+worstMs.toFixed(2), over100:gaps.filter(v => v>100).length,
    worstAtSec:worst ? +(worst.elapsed/1000).toFixed(3) : null,
    worstDrawMs:worst ? worst.drawUs/1000 : null,
    worstOutsideMs:worst?.outsideUs != null ? worst.outsideUs/1000 : null,
    colorK:mean(rows.map(r=>r.color/1000)), shadowK:mean(rows.map(r=>r.shadow/1000)),
    drawMs:mean(rows.map(r=>r.drawUs/1000)), drawP95Ms:p95(rows.map(r=>r.drawUs/1000)),
    shadowMs:mean(rows.map(r=>r.shadowUs/1000)),
    gpuSamples:gpu.length, gpuMs:mean(gpu), gpuP95Ms:p95(gpu),
    pending:total ? pending+'/'+total : null,
    pollMaxMs:gpuTiming.pollMaxUs/1000
  };
}
for (const [label, filter] of Object.entries({
  all:()=>true, outward:r=>r.out, transition:r=>r.elapsed%30000>=19000 && r.elapsed%30000<21000
})) {
  console.log(label);
  console.table({before:summary(before,filter,label), after:summary(after,filter,label)});
}
