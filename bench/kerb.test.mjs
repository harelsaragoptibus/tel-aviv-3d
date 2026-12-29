import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEPTH, WIDE, RAMP, SECTION, kerbHeight, topAt, paveHeight} from '../kerb-profile.mjs';
test('citywide kerb sections meet adjoining paving without a lip',t=>{
 const b=readFileSync(new URL('../kerbs.bin',import.meta.url)), n=b.readUInt32LE(0);
 let cursor=4,count=0,worst=0,groups=new Set();
 for(let i=0;i<n;i++){
   const id=b.readUInt16LE(cursor), m=b[cursor+2];cursor+=3;
   for(let side=0;side<2;side++) for(let j=0;j<m;j++){
     const offset=b[cursor+side*m+j];
     if(offset===255)continue;
     const paint=(b[cursor+2*m+j]>>(4*side))&15;
     groups.add(paint);count++;
     // At either end of a meshed interval the stone can be full or lowered.
     // Test both and the intermediate sections created by clipping.
     for(let step=0;step<=8;step++){
       const up=step/8, paving=paveHeight(WIDE,up);
       for(const [d] of SECTION){
         const delta=kerbHeight(d,up)-paving;
         if(!(delta<=1e-8))assert.fail('street '+id+' side '+side+' at '+(j*8)+' m, lip '+delta);
         worst=Math.max(worst,delta);
       }
     }
   }
   cursor+=3*m;
 }
 assert.equal(cursor,b.length);assert.ok(count>50000);assert.ok(groups.size>=3);
 t.diagnostic(JSON.stringify({streets:n,knownSides:count,worstMM:Math.round(worst*1000)}));
});
test('road, dropped crossing, ramp and level pavement heights are continuous',()=>{
 for(let i=0;i<=100;i++){
   const up=i/100;
   assert.equal(kerbHeight(0,up),-DEPTH);
   assert.ok(Math.abs(kerbHeight(WIDE,up)-topAt(up))<1e-9);
   assert.equal(paveHeight(WIDE+RAMP,up),0);
   assert.ok(Math.abs(topAt(up)-paveHeight(WIDE,up))<1e-8);
 }
 assert.equal(DEPTH,.12);assert.ok(topAt(0)+DEPTH<=.02);
});
