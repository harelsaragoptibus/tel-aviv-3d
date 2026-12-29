import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeLanes, readLanes } from '../lane-plan.mjs';

function crossing() {
  const links = [2, 1, 2].map((n, id) => ({
    id, n, from: id ? 1 : 0, to: id ? 1 + id : 1, pts: [[0, 1], [120, id]],
    off: Array.from({ length: n }, (_, i) => 3.2 * i), len: 120,
  }));
  const lane = (L, j) => {
    const n = 65 + j + L.id * 3;
    const P = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) P[i * 4 + 3] = (i % 5 + j) & 1;
    return { n, P, bad: j + 3 * L.id };
  };
  const moves = (L, j) => L.id ? [] :
    j ? [{ B: links[2], k: 1 }] : [{ B: links[2], k: 0 }, { B: links[1], k: 0 }];
  const net = { links, lane, moves, laneSource: 119 };
  const words = encodeLanes(net);
  return { net, words, read: readLanes(words, links, 119) };
}
test('all samples round trip, including bit 31 and the last partial word', () => {
  const { net, read } = crossing();
  for (const L of net.links) for (let j = 0; j < L.n; j++) {
    const { P, bad } = net.lane(L, j), Q = new Float32Array(P.length);
    assert.equal(read.apply(L, j, Q), bad);
    assert.deepEqual(Q, P);
    assert.equal(read.apply(L, j, Q.subarray(4)), null);
  }
});
test('route selection order is retained and closure decisions are always live', () => {
  const { net, read } = crossing(), [A, B, C] = net.links, actual = [];
  assert.ok(read.visit(A, 0, (b, k) => actual.push([b.id, k])));
  assert.deepEqual(actual, [[2, 0], [1, 0]]);
  assert.equal(read.visit(A, 0, () => false), false);
  assert.ok(read.hasExit(A, 1));
  C.dead = true;
  assert.ok(!read.hasExit(A, 1));
  assert.ok(read.hasExit(A, 0));
  B.dead = true;
  assert.ok(!read.hasExit(A, 0));
  assert.ok(!read.hasExit(B, 0));
});
test('changed layout, stale release, truncated or malformed records fall back to the live survey', () => {
  const { net, words } = crossing(), read = data => readLanes(data, net.links, 119);
  assert.equal(read(null), null);
  assert.equal(readLanes(words, net.links, 118), null);
  assert.equal(read(words.subarray(0, words.length - 1)), null);
  for (const [offset, value] of [[0, 0], [5, 0], [6, 0xffffffff], [words[5], 123],
    [words[5] + 1, 400], [words[6] - 1, 259], [words[6] - 1, 0]]) {
    const bad = words.slice(); bad[offset] = value;
    assert.equal(read(bad), null);
  }
  net.links[1].off[0] += .03;
  assert.equal(read(words), null);
});
