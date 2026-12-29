import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {edgeSearch} from '../edge-search.mjs';
import {betweenLanes,isRefuge} from '../traffic-refuge.mjs';

function survey(){
  const buf=Buffer.from(readFileSync('graph.b64.txt','utf8'),'base64');
  const n=buf.readUInt32LE(0),m=buf.readUInt32LE(4);
  const {roadClasses:classes,q}=JSON.parse(readFileSync('meta.json','utf8'));
  const gx=new Float32Array(n),gy=new Float32Array(n);
  for(let j=0;j<n;j++){
    gx[j]=buf.readInt16LE(8+4*j)/q;gy[j]=buf.readInt16LE(10+4*j)/q;
  }
  const ea=new Uint32Array(m),eb=new Uint32Array(m),ed=new Uint8Array(m);
  const ec=new Uint8Array(m),ew=new Float32Array(m);
  const cell=40,egrid=new Map();
  for(let e=0;e<m;e++){
    const offset=8+n*4+e*12;
    const a=ea[e]=buf.readUInt32LE(offset),b=eb[e]=buf.readUInt32LE(offset+4);
    ed[e]=buf[offset+8];ec[e]=buf[offset+9];ew[e]=buf[offset+11]/4;
    const j0=Math.floor(Math.min(gx[a],gx[b])/cell),j1=Math.floor(Math.max(gx[a],gx[b])/cell);
    const k0=Math.floor(Math.min(gy[a],gy[b])/cell),k1=Math.floor(Math.max(gy[a],gy[b])/cell);
    for(let j=j0;j<=j1;j++)for(let k=k0;k<=k1;k++){
      const pos=j*100003+k;
      if(!egrid.has(pos))egrid.set(pos,[]);
      egrid.get(pos).push(e);
    }
  }
  return isRefuge(edgeSearch({gx,gy,ea,eb,egrid,cell}),ed,ew,classes,ec);
}
test('a verge between parallel traffic streams is distinct from a pair of street fronts',()=>{
  const p={px:2,py:-9,dx:1,dy:0,e:0},q={px:2,py:11,dx:-1,dy:0,e:1};
  const w=[10,13.25];
  assert.ok(betweenLanes(2,0,p,q,w));
  assert.ok(betweenLanes(2,0,q,p,w));
  assert.equal(betweenLanes(2,12,p,q,w),false);
  assert.equal(betweenLanes(2,-11,p,q,w),false);
  assert.equal(betweenLanes(2,0,p,{...q,py:19},w),false);
  assert.equal(betweenLanes(2,0,{...p,dx:-1},{...q,dx:1},w),false);
  assert.equal(betweenLanes(2,0,p,{...q,dx:0,dy:1},w),false);
  assert.equal(betweenLanes(2,0,p,{...q,px:-5},w),false);
});
test('both sides of the Rokach island exclude curbside clusters and both outer walks remain clear',()=>{
  const central=survey();
  for(let x=1029;x<=1071;x+=1.25){
    const a=1621+18/65.25*(x-1010.25);
    const b=1643.25+13.75/53.5*(x-1023.75);
    for(const y of [a+6.25,b-6.25,(a+b)/2]){
      assert.ok(central(x,y),[x,y].join(','));
    }
    for(const y of [a-7.1,b+7.1])assert.equal(central(x,y),false,[x,y].join(','));
  }
});
