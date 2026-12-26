import test from 'node:test';
import assert from 'node:assert/strict';
import { trackGPU } from './gpu-lifetime.mjs';

test('GL lifetime handles resizing, VAO-specific indices and repeated deletes', () => {
  const gl = { ELEMENT_ARRAY_BUFFER:2, bindBuffer(){}, bindVertexArray(){}, bufferData(){}, bufferSubData(){} };
  for (const type of ['Buffer','Texture','Program','VertexArray','Framebuffer','Renderbuffer']) {
    gl['create'+type] = () => ({});
    gl['delete'+type] = () => {};
  }
  const stats = trackGPU(gl);
  const va = gl.createVertexArray(), a = gl.createBuffer(), b = gl.createBuffer();
  gl.bindBuffer(2, a);
  gl.bufferData(2, 512);
  gl.bindVertexArray(va);
  gl.bindBuffer(2, b);
  gl.bufferData(2, new Float32Array(12), 0, 3, 4);
  gl.bufferSubData(2, 0, new Float32Array(3));
  gl.bindVertexArray(null);
  gl.bufferData(2, new Uint16Array(10), 0, 2);
  assert.equal(stats.peakBufferBytes,528);
  assert.equal(stats.liveBufferBytes,32);
  assert.equal(stats.resizedBufferBytes,512);
  gl.deleteBuffer(a);
  gl.deleteBuffer(a);
  assert.equal(stats.liveBuffer,1);
  assert.equal(stats.liveBufferBytes,16);
  gl.deleteBuffer(b);
  gl.deleteVertexArray(va);
  assert.equal(stats.liveBufferBytes,0);
  assert.equal(stats.liveVertexArray,0);
  assert.equal(stats.freedBufferBytes,32);
  for (const type of ['Texture','Program','Framebuffer','Renderbuffer']) {
    const obj = gl['create'+type]();
    assert.equal(stats['live'+type],1);
    gl['delete'+type](obj);
    gl['delete'+type](null);
    assert.equal(stats['live'+type],0);
    assert.equal(stats['deleted'+type],1);
  }
});
