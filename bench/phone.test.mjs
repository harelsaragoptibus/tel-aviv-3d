import { cadence } from './cadence.mjs';
import { gpuTiming } from './gpu-timing.mjs';
import { trackGPU } from './gpu-lifetime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { instrument } from './phone-hooks.mjs';

const source = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('phone hooks match the current map and stay out of the normal build', () => {
  for (const name of ['index.html','preview.js','app.js','gpu-warmup.mjs','geometry-pool.js']) {
    const original = source(name);
    assert.doesNotMatch(original, /phoneProbe|phone-probe|performance\.(mark|measure)\(|sendBeacon|diagnostics:\s*true|visitUnloadedRoads/);
    assert.match(instrument(name, original), /phoneProbe|phone-probe/);
  }
  assert.match(instrument('app.js', source('app.js')), /diagnostics: true/);
  assert.throws(() => instrument('app.js', ''), /Check phone hook/);
});

test('probe counts shared backing stores once and distinguishes allocation from transfer', () => {
  let beat;
  const records = [];
  const noop = () => {};
  const window = {};
  runInNewContext(source('bench/phone-probe.js'), {
    cadence,
    window, URL, crypto, trackGPU, gpuTiming, location: { href: 'http://localhost/test/#t=day' },
    document: { addEventListener: noop }, addEventListener: noop,
    setInterval(fn) { beat = fn; }, performance: { now: () => 2000 },
    async fetch(url, options) {
      records.push({ url: url.href, ...JSON.parse(options.body) });
    },
  });
  const a = new Float32Array(24);
  const mesh = { geometry: { attributes: { position: { array: a }, normal: { array: a.subarray(4) } } },
    instanceMatrix: { array: new Float32Array(16) } };
  window.phoneProbe.track({ traverse(fn) { fn(mesh); fn(mesh); } });
  const gl = { bufferData: noop, bufferSubData: noop, texImage2D: noop };
  window.phoneProbe.attach({ getContext: () => gl, info: { memory: {} }, domElement: { addEventListener: noop } });
  gl.bufferData(1, 512, 2);
  gl.bufferData(1, a, 2);
  gl.bufferSubData(1, 0, a, 2, 3);
  gl.texImage2D();
  window.phoneProbe.start('gpu-buffers');
  beat();
  const last = records.at(-1);
  assert.equal(last.url, 'http://localhost/test/checkpoint');
  assert.equal(last.geometryBytes, 160);
  assert.equal(last.buffers, 2);
  assert.equal(last.bufferCalls, 3);
  assert.equal(last.uploadBytes, 108);
  assert.equal(last.textureCalls, 1);
  assert.equal(last.stage, 'gpu-buffers');
  assert.equal(last.seq, records.length);
  assert.equal(last.run, records[0].run);
});

test('automatic phone test waits for detail and records one five-minute route', async () => {
  const { sweepCamera } = await import('./endurance-path.mjs');
  let time = 15000;
  const records = [], noop = () => {}, window = {}, note = { style:{} };
  const document = { addEventListener:noop, createElement:()=>note, body:{append:noop} };
  runInNewContext(source('bench/phone-probe.js'), {
    cadence,
    window, URL, crypto, trackGPU, gpuTiming, location:{ href:'http://localhost/test/?sweep=1#t=day' },
    document, addEventListener:noop, sweepCamera, setInterval:noop, performance:{ now:()=>time },
    async fetch(url, options) { records.push(JSON.parse(options.body)); },
  });
  const xyz = { set(...values) { this.v = values; return this; }, add() {}, distanceTo() { return Math.hypot(...this.v); } };
  let phase = 4;
  const frame = () => window.phoneProbe.frame({ position:xyz },{ target:xyz },time,phase++ % 6);
  frame();
  assert.equal(xyz.v,undefined);
  window.__city = { life:{} };
  window.phoneProbe.start('detailed');
  frame();
  assert.deepEqual(xyz.v,[420,460,620]);
  window.phoneProbe.scene({ early:12, predicted:7, uploads:4 });
  window.phoneProbe.timing(time+2,time+5,time+20,time+22,time+23,time+45);
  time += 15000;
  frame();
  assert.deepEqual(xyz.v,[48,49,65]);
  window.phoneProbe.timing(time+3,time+4,time+8,time+11,time+12,time+34);
  time += 285000;
  frame();
  frame();
  assert.deepEqual(records.slice(-2).map(r=>r.event),['sweep-start','sweep-end']);
  assert.equal(records.at(-1).sweepMs,300000);
  assert.equal(records.at(-1).sweepFrames,2);
  assert.equal(records.at(-1).firstPhase,5);
  assert.equal(records.at(-1).prepUs5,23000);
  assert.equal(records.at(-1).prepUs0,12000);
  assert.equal(records.at(-1).rafOther,2);
  assert.equal(records.at(-1).outFrames,1);
  assert.equal(records.at(-1).outSlow,1);
  assert.equal(records.at(-1).outMs,285000);
  assert.equal(records.at(-1).streamAtOutMs,1);
  assert.equal(records.at(-1).roadsAtOutMs,4);
  assert.equal(records.at(-1).lapStreamMs,1);
  assert.equal(records.at(-1).lapAtMs,15000);
  assert.equal(records.at(-1).lapWorstMs,285000);
  assert.equal(records.at(-1).closeFrames,1);
  assert.equal(records.at(-1).closeMs,285000);
  assert.equal(records.at(-1).sweepP95Ms,1001);
  assert.equal(records.at(-1).predicted,7);
  assert.equal(records.at(-1).uploads,4);
  assert.equal(records.at(-1).early,12);
  assert.equal(records.at(-1).roadsWindowMs,15);
  assert.equal(records.at(-1).roadsMaxMs,15);
  assert.equal(records.at(-1).roadsAtWorstMs,4);
  assert.equal(records.at(-1).renderAtWorstMs,22);
  assert.ok(JSON.stringify(records.at(-1)).length < 3072);
  assert.match(note.textContent,/complete/);
});
