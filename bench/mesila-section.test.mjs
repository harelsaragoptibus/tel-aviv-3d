import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sinkMesila,cutting as C} from '../showplaces.js';
import {parkMast,vergePoint} from '../mesila-section.mjs';

function loadPaths(){
  const data=Buffer.from(readFileSync(new URL('../roads.b64.txt',import.meta.url),'utf8'),'base64');
  const n=data.readUInt32LE(),paths={};
  let offset=8+n*12;
  for(let i=0;i<n;i++) {
    const count=data.readUInt16LE(8+i*12+8);
    if(i===19060||i===19026) {
      const pts=[];
      for(let j=0;j<count;j++)pts.push([data.readInt16LE(offset+4*j)/4,data.readInt16LE(offset+4*j+2)/4]);
      paths[i]={pts};
    }
    offset+=4*count;
  }
  return paths;
}
const J={step:2,strips:[],ways:[]};
sinkMesila(J,loadPaths());
test('HaMesila paths and central verge fit between both banks at every station',()=>{
  assert.equal(C.x.length,78);
  for(const [i,pf] of C.pf.entries()) {
    assert.ok(C.pfLeft[i]<C.l[i]);
    assert.ok(C.pfLeft[i]-pf>1.3);
    assert.ok(C.verge[i]+.30<pf-2.2);
    assert.ok(C.verge[i]-.30>C.cy[i]+1.75);
    assert.ok(C.cy[i]-1.75>-C.r[i]);
    assert.ok(C.r[i]<=C.wr[i]-.49);
    if(i) assert.ok(Math.abs(pf-C.pf[i-1])<1.35);
  }
  assert.ok(C.pf[67]>6,'the mapped footway passes north of the cycling strip');
});
test('park lights use the verge with no double row on the paths',()=>{
  const q={...C,f:C.z,name:'mesila'};
  for(let i=1;i<q.x.length-1;i+=4){
    const point=parkMast(q,i);
    if(!point)continue;
    const [x,y]=point;
    assert.ok(Math.abs((x-q.x[i])*q.nx[i]+(y-q.y[i])*q.ny[i]-q.verge[i])<1e-6);
    const [a,b]=vergePoint(q,x,y);
    assert.ok(Math.hypot(x-a,y-b)<1e-6);
  }
  const a=vergePoint(q,-2619.417,-3081.142);
  assert.ok(a&&Math.hypot(a[0]+2619.417,a[1]+3081.142)<.85);
});
