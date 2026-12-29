import test from 'node:test';
import assert from 'node:assert/strict';
import { unpackSurface, surfaceLoader, decodeSurface } from '../surface-loader.mjs';

test('desktop and phone retain street directions, coarse classes exclude distance bits', () => {
  const n=16, stride=n*2;
  const data=new Uint8Array(stride*(stride+n/8)*4);
  for (let i=0; i<stride*stride; i++) data[4*i]=(i%9+1)*20-3;
  for (let i=0; i<4; i++) data[4*(stride*(stride+(i>>1))+i%2)]=4*(7+i);
  const desktop=unpackSurface(data,n,stride,false);
  const phone=unpackSurface(data,n,stride,true);
  assert.equal(desktop.px,2);
  assert.equal(phone.px,1);
  assert.deepEqual(phone.c,desktop.c);
  for (const {fine,c,px} of [desktop,phone]) {
    const w=px*n;
    assert.equal(fine.length,w*(w+2));
    for (let i=0; i<n*n; i++) {
      const q=(i%n + Math.floor(i/n)*stride)*2;
      assert.equal(c[i],q%9+1);
      assert.equal(fine[px>1?q:i],c[i]+(px>1?(5^8)*16:0));
    }
    for (let i=0;i<4;i++) assert.equal(fine[w*(w+(i>>1))+i%2],7+i);
  }
});

test('decodes individually and falls back only once after a worker error', async () => {
  let worker, sends=0, closes=0, spawned=0;
  const decode=surfaceLoader(16,false,()=>{
    spawned++;
    return worker={
      postMessage({blob}) {
        sends++;
        if(blob===1) return;
        this.onmessage({data:{error:'unavailable'}});
      },
      terminate(){closes++;}
    };
  },async ({blob})=>'local '+blob);
  const result=Promise.all([decode(1),decode(2),decode(3)]);
  await Promise.resolve();
  assert.equal(sends,1);
  worker.onmessage({data:'worker 1'});
  assert.deepEqual(await result,['worker 1','local 2','local 3']);
  assert.deepEqual([spawned,sends,closes],[1,2,1]);
});

test('a failed tile cannot poison the queue on a browser without workers', async () => {
  const run=surfaceLoader(4,true,()=>null,async ({blob})=>{
    if(!blob) throw Error('bad tile');
    return blob;
  });
  const a=run(0),b=run(1);
  await assert.rejects(a,/bad tile/);
  assert.equal(await b,1);
});

test('a canvas failure releases both scratch allocations',async t => {
  let closed=0;
  const im={width:16,height:17,close:()=>closed++};
  t.after(()=>delete globalThis.createImageBitmap);
  globalThis.createImageBitmap=async ()=>im;
  const cv={width:16,height:17,getContext(){throw Error('cannot draw')}};
  await assert.rejects(decodeSurface({n:8},()=>cv),/cannot draw/);
  assert.deepEqual([closed,cv.width,cv.height],[1,0,0]);
});
