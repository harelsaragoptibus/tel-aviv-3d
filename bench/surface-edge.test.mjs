import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceCode,fillSurface} from '../surface-edge.mjs';

test('offsets in a signed surface map cannot change a street class',()=>{
  for(let k=0;k<=11;k++){
    assert.equal(surfaceCode[k*20],k);
    if(!k)continue;
    for(let q=1;q<16;q++){
      const sample=surfaceCode[k*20+q-8];
      assert.equal(sample&15,k);
      assert.equal((sample>>4)^8,q);
    }
  }
});

test('desktop and mobile preserve class centres and leave the canopy and bearing area alone',()=>{
  const n=4,w=8,d=new Uint8ClampedArray(w*w*4);
  for(let i=0;i<w*w;i++)d[i*4]=20*(i%11+1)+(i%15)-7;
  for(const size of [n,w]){
    const c=new Uint8Array(n*n),f=new Uint8Array(size*size+64).fill(234);
    fillSurface(d,c,f,n,w,size);
    for(let i=0;i<c.length;i++)assert.equal(c[i],Math.round(d[4*(Math.floor(i/n)*2*w+2*(i%n))]/20));
    if(size===n)assert.deepEqual(f.slice(0,n*n),c);
    else for(let i=0;i<w*w;i++)assert.equal(f[i],surfaceCode[d[i*4]]);
    assert.ok(f.subarray(size*size).every(v=>v===234));
  }
});
