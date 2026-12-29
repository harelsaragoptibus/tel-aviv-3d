// Store the static results of the four-wheel, body clearance, level and
// crossing tests. Never store occupancy, signals, car choices or dead ends.
// Bump FORMAT if the sampling, connector or clearance rules change.
const FORMAT = 0x544c4101, HEADER = 5;
const masks = n => (n + 31) >>> 5;
function layout(links) {
  const first = new Uint32Array(links.length + 1);
  let stamp = 2166136261;
  const add = v => { stamp = Math.imul(stamp ^ v, 16777619); };
  for (const L of links) {
    first[L.id + 1] = first[L.id] + L.n;
    add(L.id); add(L.from); add(L.to); add(L.n);
    for (const offset of L.off) add(Math.round(offset * 1000));
    for (const p of L.pts) {
      add(Math.round(p[0] * 1000));
      add(Math.round(p[1] * 1000));
    }
  }
  return { first, count: first[links.length], stamp: stamp >>> 0 };
}

// Each lane record has a sample count, fault count, 1 bit per metre for
// stopping, and one packed link/lane address per allowed turn (in order).
export function encodeLanes(net) {
  const { links, lane, moves, laneSource } = net;
  const { count, stamp } = layout(links);
  const data = [FORMAT, laneSource, stamp, links.length, count];
  data.length = HEADER + count + 1;
  let index = HEADER;
  for (const L of links) for (let j = 0; j < L.n; j++) {
    data[index++] = data.length;
    const { P, n, bad } = lane(L, j);
    data.push(n, bad);
    for (let s = 0; s < n; s += 32) {
      let bits = 0;
      for (let k = s; k < Math.min(n, s + 32); k++)
        if (P[k * 4 + 3] & 1) bits |= 1 << (k - s);
      data.push(bits >>> 0);
    }
    for (const { B, k } of moves(L, j)) {
      if (B.id >= 0x1000000 || k >= 256) throw Error('Cannot pack turn address');
      data.push(B.id * 256 + k);
    }
  }
  data[index] = data.length;
  return Uint32Array.from(data);
}

export function readLanes(words, links, source) {
  if (!(words instanceof Uint32Array) || words[0] !== FORMAT || words[1] !== source ||
      words[3] !== links.length) return null;
  const { first, count, stamp } = layout(links);
  if (words[2] !== stamp || words[4] !== count || words[HEADER] !== HEADER + count + 1 ||
      words[HEADER + count] !== words.length) return null;
  const start = (L, j) => HEADER + first[L.id] + j;
  const turns = i => words[i] + 2 + masks(words[words[i]]);
  for (const L of links) for (let j = 0; j < L.n; j++) {
    const i = start(L, j), a = words[i], end = words[i + 1], n = words[a];
    if (!(n >= 2 && n <= Math.ceil(L.len) + 1) || words[a + 1] > n * 2 ||
        end > words.length || turns(i) > end) return null;
    for (let v = turns(i); v < end; v++) {
      const address = words[v], B = links[address >>> 8];
      if (!B || B === L.back || B.from !== L.to || (address & 255) >= B.n) return null;
    }
  }
  return {
    apply(L, j, P) {
      const a = words[start(L, j)], n = words[a];
      if (n * 4 !== P.length) return null;
      for (let k = 0; k < n; k++)
        P[k * 4 + 3] = words[a + 2 + (k >>> 5)] >>> (k & 31) & 1;
      return words[a + 1];
    },
    hasExit(L, j) {
      const i = start(L, j);
      for (let v = turns(i); v < words[i + 1]; v++)
        if (!links[words[v] >>> 8].dead) return true;
      return false;
    },
    visit(L, j, accept) {
      const i = start(L, j);
      for (let v = turns(i); v < words[i + 1]; v++)
        if (!accept(links[words[v] >>> 8], words[v] & 255)) return false;
      return true;
    },
  };
}

export async function loadLanes(release) {
  try {
    const r = await fetch('lane-plan.bin?d=' + release, { signal: AbortSignal.timeout(6000) });
    if (!r.ok || !r.body) return null;
    const data = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return new Uint32Array(data);
  } catch {
    return null;
  }
}
