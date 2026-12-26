// Keep reloads separate. Desktop smoke tests and partial laps should not
// silently become part of a physical device's five-minute comparison.
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const files = args.filter(s => s !== '--desktop');
if (!files.length) throw Error('Supply one or more phone JSONL files');
const rate = (n,d) => d ? +(n/d).toFixed(2) : null;
for (const file of files) {
  const runs = new Map();
  for (const line of readFileSync(file,'utf8').trim().split('\n')) {
    if (!line) continue;
    const row = JSON.parse(line);
    if (row.phone === args.includes('--desktop')) continue;
    if (!runs.has(row.run)) runs.set(row.run,[]);
    runs.get(row.run).push(row);
  }
  for (const [run, rows] of runs) {
    rows.sort((a,b)=>a.seq-b.seq);
    const start = rows.findIndex(r=>r.event==='sweep-start');
    if (start<0) {
      console.log(file, run, 'no sweep recorded', rows.at(-1).stage);
      continue;
    }
    const end = rows.findIndex(r=>r.event==='sweep-end');
    const span = rows.slice(start,end<0 ? undefined : end+1);
    const last = span.at(-1);
    const laps = new Map(span.filter(r=>r.lap).map(r=>[r.lap,r]));
    const peak = key => Math.max(...span.map(r=>r[key])) / 1048576;
    console.log(file, run, {
      complete:end>=0, seconds:last.sweepMs/1000, checkpoints:span.length,
      missing:last.seq-span[0].seq+1-span.length,
      events:span.filter(r=>!['heartbeat','sweep-start','sweep-end'].includes(r.event)).map(r=>r.event),
      fps:rate(1000*last.sweepFrames,last.sweepMs), closeFPS:rate(1000*last.closeFrames,last.closeMs),
      p95:last.sweepP95Ms, over100:last.sweepSlow, worst:last.sweepWorstMs,
      outFPS:rate(1000*last.outFrames,last.outMs), outP95:last.outP95Ms,
      outOver100:last.outSlow, outWorst:last.outWorstMs, laps:laps.size,
      outPeakNear20s:[...laps.values()].filter(r=>r.lapWorstMs>100 && r.lapAtMs>=19000 && r.lapAtMs<21000).length,
      peakGLMiB:peak('peakBufferBytes'), sampledGeometryMiB:peak('geometryBytes'),
      minRatio:Math.min(...span.map(r=>r.ratio100))/100,
      maxRatio:Math.max(...span.map(r=>r.ratio100))/100
    });
    if (last.rafFast != null) console.log({
      idleFPS:rate(1000*last.idleFrames,last.idleMs), idleFast:last.idleFast, idle30:last.idle30,
      rafFast:last.rafFast, raf30:last.raf30, rafOther:last.rafOther,
      entryFast:last.entryFast, entry30:last.entry30, longestFastRun:last.fastStreak,
      shortWork:last.shortWork, shortThenLate:last.shortThenLate,
      meanPrepMsByPhase:Array.from({length:6}, (_,i) => {
        const first = (6+i-last.firstPhase)%6;
        const n = Math.ceil((last.sweepFrames-first)/6);
        return rate(last['prepUs'+i],1000*n);
      }),
    });
    if (last.timingFrames) console.log({
      frames:last.timingFrames, drawMs:rate(last.drawTotalUs,1000*last.timingFrames),
      shadowMs:rate(last.shadowTotalUs,1000*last.timingFrames),
      triangles:rate(last.shadowTriangles+last.colorTriangles,last.timingFrames),
      gpuSamples:last.timerSamples, gpuMs:rate(last.gpuTotalUs,1000*last.timerSamples),
      outGpuMs:rate(last.outGpuTotalUs,1000*last.outGpuSamples),
      outFences:last.outFenceSamples, outPending:last.outFencePending,
      fenceErrors:last.fenceErrors, pollMaxMs:last.pollMaxUs/1000,
      outGapMs:last.outGapUs/1000, drawAtOutMs:last.drawAtOutUs/1000,
      shadowAtOutMs:last.shadowAtOutUs/1000, outsideAtOutMs:last.outsideAtOutUs/1000,
      fenceAtOut:['unknown','signalled','pending'][last.fenceAtOut]
    });
  }
}
