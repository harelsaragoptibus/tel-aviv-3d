// Injected by diagnostic servers only. Track API lifetime without retaining
// handles or waiting on the GL driver. A delete needn't free memory immediately.
export function trackGPU(gl) {
  const stats = { liveBufferBytes:0, peakBufferBytes:0, freedBufferBytes:0, resizedBufferBytes:0 };
  const bindings = new Map(), elements = new WeakMap();
  let vao = null;
  function wrap(name, observe) {
    const fn = gl[name];
    if (!fn) return;
    gl[name] = function() {
      const result = fn.apply(this, arguments);
      observe(result, arguments);
      return result;
    };
  }
  const buffers = new WeakMap();
  for (const type of ['Buffer','Texture','VertexArray','Program','Framebuffer','Renderbuffer']) {
    const live = 'live'+type, made = 'made'+type, deleted = 'deleted'+type;
    stats[live] = stats[made] = stats[deleted] = 0;
    const tracked = type === 'Buffer' ? buffers : new WeakMap();
    wrap('create'+type, obj => {
      if (!obj) return;
      tracked.set(obj, { bytes:0 });
      stats[live]++;
      stats[made]++;
    });
    wrap('delete'+type, (_, [obj]) => {
      const rec = tracked.get(obj);
      if (!rec) return;
      tracked.delete(obj);
      stats[live]--;
      stats[deleted]++;
      if (type === 'Buffer') {
        stats.liveBufferBytes -= rec.bytes;
        stats.freedBufferBytes += rec.bytes;
        rec.bytes = 0;
      }
      if (type === 'VertexArray' && obj === vao) vao = null;
    });
  }
  wrap('bindVertexArray', (_, args) => { vao = args[0]; });
  wrap('bindBuffer', (_, args) => {
    const rec = buffers.get(args[1]);
    if (args[0] === gl.ELEMENT_ARRAY_BUFFER && vao) elements.set(vao, rec);
    else bindings.set(args[0], rec);
  });
  wrap('bufferData', (_, [target, data, , start = 0, length = 0]) => {
    const rec = target === gl.ELEMENT_ARRAY_BUFFER && vao ? elements.get(vao) : bindings.get(target);
    if (!rec || data == null) return;
    const unit = data.BYTES_PER_ELEMENT || 1;
    const n = typeof data === 'number' ? data : length ? length*unit : data.byteLength-start*unit;
    stats.resizedBufferBytes += rec.bytes;
    stats.liveBufferBytes += n-rec.bytes;
    stats.peakBufferBytes = Math.max(stats.peakBufferBytes, stats.liveBufferBytes);
    rec.bytes = n;
  });
  return stats;
}
