import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gpuTiming } from './gpu-timing.mjs';

function fixture(gl) {
  const info = { render:{ triangles:0 } };
  const original = () => { info.render.triangles += 42; };
  const renderer = { getContext:() => gl, shadowMap:{ render:original }, info };
  const rows = [];
  const timer = gpuTiming(renderer, r => rows.push(r));
  function draw() {
    timer.next(0);
    timer.begin(19000);
    renderer.shadowMap.render();
    info.render.triangles = 90;
    timer.end();
  }
  return { timer, draw, rows, renderer, original };
}

test('missing extensions still report draw counts and the outward gap', () => {
  const { timer, draw, renderer, original } = fixture({});
  draw();
  timer.next(150);
  assert.equal(timer.stats.shadowTriangles,42);
  assert.equal(timer.stats.colorTriangles,90);
  assert.equal(timer.stats.outGapUs,150000);
  assert.equal(timer.stats.timerSupported,0);
  assert.equal(timer.stats.fenceSupported,0);
  assert.equal(timer.stats.fenceAtOut,0);
  timer.close();
  assert.equal(renderer.shadowMap.render,original);
});

for (const mode of ['delayed','disjoint','close','timeout']) {
  test('nonblocking GPU sampling with '+mode+' results', () => {
    let ready = false, reads = 0, queries = 0, syncs = 0;
    const { timer, draw, rows } = fixture({
      getExtension:() => ({ TIME_ELAPSED_EXT:1, GPU_DISJOINT_EXT:2 }),
      createQuery:() => ({}), beginQuery(){}, endQuery(){},
      QUERY_RESULT_AVAILABLE:3, QUERY_RESULT:4, TIMEOUT_EXPIRED:5, WAIT_FAILED:6,
      getParameter:() => mode === 'disjoint',
      getQueryParameter(q, name) {
        if (name === 3) return ready;
        assert.ok(ready);
        reads++;
        return 7890000;
      },
      fenceSync:() => ({}),
      clientWaitSync(s,flags,timeout) {
        assert.equal(flags,0);
        assert.equal(timeout,0);
        return ready ? 7 : 5;
      },
      deleteQuery(){ queries++; }, deleteSync(){ syncs++; },
    });
    draw();
    timer.next(101);
    assert.equal(timer.stats.fenceAtOut,2);
    assert.equal(timer.stats.outFencePending,1);
    assert.equal(timer.stats.outFenceSamples,1);
    if (mode === 'timeout') {
      for (let i=2; i<=12; i++) timer.next(i*101);
      assert.equal(queries,1);
      assert.equal(syncs,1);
    } else if (mode !== 'close') {
      ready = true;
      timer.next(120);
    }
    timer.close();
    assert.equal(queries,1);
    assert.equal(syncs,1);
    assert.equal(reads,mode === 'delayed' ? 1 : 0);
    assert.equal(timer.stats.gpuDisjoint,mode === 'disjoint' ? 1 : 0);
    assert.equal(timer.stats.outGpuTotalUs,reads*7890);
    assert.equal(rows[0].gpuUs,reads ? 7890 : undefined);
  });
}
