// Preserve the existing wrapped cell numbers on each storey. A 16 by 16
// page covers eight metres of road. Reads of empty streets allocate nothing.
export function trafficCells(width, levels) {
  if (width % 16) throw Error('Cell width must be divisible by 16');
  const size = width * width * levels;
  const pages = new Array(size / 256);
  const live = new Set();
  const pageOf = k => ((k / (width * 16)) | 0) * (width / 16) + ((k % width) >> 4);
  const offset = k => (((k / width) & 15) << 4) + (k & 15);
  function write(k) {
    const i = pageOf(k);
    if (!pages[i]) {
      const memory = new ArrayBuffer(256 * 12);
      pages[i] = { owner: new Int32Array(memory, 0, 256), last: new Int32Array(memory, 1024, 256),
        want: new Float32Array(memory, 2048, 256), count: 0, until: 0 };
      live.add(i);
    }
    return pages[i];
  }
  function owner(k) {
    const page = pages[pageOf(k)];
    return page ? page.owner[offset(k)] : 0;
  }
  function waiting(k, now) {
    const page = pages[pageOf(k)];
    return !!page && page.want[offset(k)] > now;
  }
  function reserve(k, time) {
    const page = write(k);
    page.want[offset(k)] = time;
    page.until = Math.max(page.until, Math.fround(time));
  }
  function take(k, id, last, crossing = false) {
    const page = write(k), i = offset(k);
    if (!page.owner[i]) page.count++;
    page.owner[i] = id;
    page.last[i] = last;
    if (crossing) page.want[i] = 0;
  }
  function drop(k, id, last = Infinity) {
    const page = pages[pageOf(k)], i = offset(k);
    if (page && page.owner[i] === id && page.last[i] <= last) {
      page.owner[i] = 0;
      page.count--;
    }
  }
  function sweep(now) {
    for (const i of live) {
      const page = pages[i];
      if (!page.count && page.until <= now) {
        pages[i] = undefined;
        live.delete(i);
      }
    }
  }
  function clear() {
    for (const i of live) pages[i] = undefined;
    live.clear();
  }
  // Only the external city audit needs a dense view.
  function snapshot() {
    const out = new Int32Array(size);
    for (const i of live) {
      const start = (i % (width / 16)) * 16 + Math.floor(i / (width / 16)) * width * 16;
      const a = pages[i].owner;
      for (let row = 0; row < 16; row++) out.set(a.subarray(row*16,row*16+16), start + row*width);
    }
    return out;
  }
  return { owner, waiting, reserve, take, drop, sweep, clear, snapshot, get bytes() { return live.size * 3072; } };
}
