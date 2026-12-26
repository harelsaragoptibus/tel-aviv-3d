// Pair with compare-endurance and compare-gpu on the same --gpu traces.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cadence } from './cadence.mjs';

const runs = process.argv.slice(2).map(f => JSON.parse(readFileSync(f)));
assert.equal(runs.length,2,'Pass two --gpu endurance JSON files');
const [a,b] = runs;
assert.equal(a.version,b.version);
assert.equal(a.summary.engine,b.summary.engine);
assert.equal(a.summary.cpuRate,b.summary.cpuRate);
assert.deepEqual(a.network,b.network);
assert.ok(Math.abs(a.summary.seconds-b.summary.seconds)<1);
const p95 = xs => +xs.sort((a,b) => a-b)[Math.ceil(xs.length*.95)-1].toFixed(2);
const pct = (v,n) => n ? +(100*v/n).toFixed(2) : null;

function measure({draws,frames,errors}) {
  assert.deepEqual(errors,[]);
  assert.equal(draws?.length,frames.length);
  const slots = Array.from({length:6},()=>[]);
  const prep = [], work = [], after = [];
  const tracker = cadence();
  for (let i=0;i<draws.length;i++) {
    const d = draws[i];
    assert.ok(Number.isFinite(d.rafMs) && Number.isFinite(d.entryMs) && Number.isInteger(d.appFrame),
      'Record both builds with the current --gpu harness');
    // The final callback has no corresponding draw timestamp. Compare
    // only intervals bounded by two known browser callbacks.
    tracker.frame(d.rafMs,frames[i-1],work[i-1]);
    const prepMs = d.start-d.entryMs;
    slots[d.appFrame%6].push(prepMs);
    prep.push(prepMs);
    work.push(d.end-d.entryMs);
    after.push(d.outsideUs/1000);
  }
  const s = tracker.stats, n = draws.length-1;
  return {
    intervals:n, rafFastPct:pct(s.rafFast,n), raf30Pct:pct(s.raf30,n),
    entryFastPct:pct(s.entryFast,n), lateAfterShortPct:pct(s.shortThenLate,s.shortWork),
    prepP95:p95(prep), workP95:p95(work), afterP95:p95(after),
    ...Object.fromEntries(slots.map((v,i)=>['phase'+i,v.length?p95(v):null])),
  };
}
console.table({before:measure(a), after:measure(b)});
