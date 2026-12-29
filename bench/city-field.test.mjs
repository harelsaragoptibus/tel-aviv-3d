import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {broadAt, broadBlock, maxHeight, aboveDatum, site} from '../city-field.mjs';
import {C,X,Y,W,H,STEP} from '../city-heights.mjs';
import {rise} from '../spiegel-profile.mjs';
import {values} from '../spiegel-grid.mjs';
const plateau=Uint8Array.from(atob(values),c=>c.charCodeAt(0));
import {hillAt,eyeLift} from '../hill.js';

test('all district spline samples agree with the packed shader and camera',()=>{
  assert.ok(broadBlock.byteLength<=16384 && broadBlock.byteLength===W*H);
  assert.ok(maxHeight>40 && maxHeight<55);
  const out=[];
  let n=0, peak=0;
  for(let j=0;j<H-2;j++) for(let i=0;i<W-2;i++){
    const x=X+(i+.5)*C,y=Y+(j+.5)*C;
    const h=broadAt(x,y,out);
    const at=k=>((broadBlock[k>>2]>>>((k&3)*8))&255)*STEP;
    const k=j*W+i, z=(at(k)+at(k+1)+at(k+W)+at(k+W+1))*.25;
    assert.ok(Math.abs(z-h)<1e-8);
    if(h>0){
      n++;assert.ok(aboveDatum(x,y,x+.1,y+.1));
      const relief=h+rise(plateau,x,y);
      assert.ok(Math.abs(relief-hillAt(x,y))<1e-7);
      const lift=eyeLift({x,y:1.65,z:-y},{x:x+12,y:1.65,z:-y});
      assert.ok(Math.abs(lift-relief)<1e-7);
      const d=.01,dx=(broadAt(x+d,y)-broadAt(x-d,y))/(2*d);
      const dy=(broadAt(x,y+d)-broadAt(x,y-d))/(2*d);
      assert.ok(Math.abs(out[1]-dx)<.00002 && Math.abs(out[2]-dy)<.00002);
      peak=Math.max(peak,Math.hypot(out[1],out[2]));
    }
  }
  assert.ok(n>3300 && peak<.08);
  assert.equal(aboveDatum(site.x0-100,site.y0-100,site.x0,site.y0),false);
});

test('the city model keeps the sea and long waterways level',()=>{
  let count=0;
  const areas=JSON.parse(readFileSync(new URL('../areas.json',import.meta.url)));
  for(const {k,r:[ring]} of areas){
    if(k!=='sea'&&k!=='water')continue;
    let l=Infinity,b=Infinity,t=-Infinity,r=-Infinity;
    for(let i=0;i<ring.length;i+=2){
      l=Math.min(l,ring[i]);r=Math.max(r,ring[i]);b=Math.min(b,ring[i+1]);t=Math.max(t,ring[i+1]);
    }
    if(Math.hypot(r-l,t-b)<340)continue;
    for(let i=0;i<ring.length;i+=2){
      const j=(i+2)%ring.length,x=ring[i],y=ring[i+1];
      const dx=ring[j]-x,dy=ring[j+1]-y;
      const m=Math.ceil(Math.hypot(dx,dy)/6);
      for(let a=0;a<m;a++){
        assert.equal(broadAt(x+dx*a/m,y+dy*a/m),0);
        count++;
      }
    }
  }
  assert.ok(count>8000);
});
