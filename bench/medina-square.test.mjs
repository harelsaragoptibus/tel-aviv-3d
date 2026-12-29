import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Kit,ringOf} from '../towers.js';
import {applyPlaces,places,plazaVisits,medinaGround} from '../showplaces.js';
import {prepareGrounds} from '../grounds.js';
import {observePalms} from '../avenue-palms.mjs';
import {addKindTrees} from '../kinds.js';
import {hoarding,walks,decks} from '../medina-square.mjs';
import {offsetTree} from '../tree-plan.mjs';

const read=name=>readFileSync(new URL('../'+name,import.meta.url));
const areas=JSON.parse(read('areas.json'));
const pairs=r=>r.flatMap((x,i)=>i%2?[[r[i-1],x]]:[]);
const close=r=>[...r,r[0]];
function inside([x,y],ring){
  let hit=false;
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function gap([x,y],p){
  let best=Infinity;
  for(let i=1;i<p.length;i++){
    const [a,b]=p[i-1],u=p[i][0]-a,v=p[i][1]-b;
    const t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)));
    best=Math.min(best,Math.hypot(x-a-t*u,y-b-t*v));
  }
  return best;
}

test('the worksite stays within 2952, with gathering confined to park 5239',()=>{
  const plaza=areas[4],original=JSON.stringify(plaza),list=plazaVisits(areas);
  const visits=list.find(a=>a.n===plaza.n),park=pairs(areas[5239].r[0]);
  assert.equal(list.length,areas.filter(a=>a.k==='plaza').length);
  assert.notEqual(visits,plaza);
  assert.equal(JSON.stringify(plaza),original);
  for(const p of pairs(visits.r[0]))assert.ok(inside(p,park)&&!inside(p,hoarding));
  for(const p of hoarding)assert.ok(inside(p,pairs(areas[2952].r[0])));
  for(const [width,path] of walks)for(const q of path){
    assert.ok(!inside(q,hoarding)&&gap(q,close(hoarding))>width*.5);
  }
});

test('retain the surveyed olives, palms and perimeter row off all paths and outside the fence',async()=>{
  // The placement cache indexes the corrected and augmented topography.
  const binary=s=>Uint8Array.from(read(s+'.bin')).buffer;
  const D={pools:{},treeFix:binary('treefix'),groundTrees:binary('groundtrees'),
    trees:Uint8Array.from(Buffer.from(read('trees.b64.txt').toString(),'base64')).buffer};
  for(const name of ['meta','areas','grounds','fixes','kinds'])D[name]=JSON.parse(read(name+'.json'));
  await prepareGrounds(D)(()=>{});
  observePalms(D);
  addKindTrees(D);
  const trees=Buffer.from(D.trees);
  const plan=gunzipSync(read('tree-plan.bin')),n=trees.readUInt32LE(0);
  assert.equal(plan.readUInt32LE(8),n);
  let count=0;
  for(let i=0;i<n;i++){
    const x=trees.readInt16LE(4+8*i)/4,y=trees.readInt16LE(6+8*i)/4;
    if(Math.abs(x+344)>145||Math.abs(y+75)>145)continue;
    const step=plan[52+i];
    if(!step)continue;
    const p=offsetTree(x,y,step);
    count++;
    assert.ok(!inside(p,hoarding)&&gap(p,close(hoarding))>.85,'fence near '+p);
    for(const [w,path] of walks)assert.ok(gap(p,path)>w*.5+.85,'path near '+p);
  }
  assert.ok(count>=110);
});

test('all three existing tower bases fit the exposed decks',()=>{
  const tw=JSON.parse(read('tw.json'));
  applyPlaces(tw);
  for(const [i,x,y,j] of [[39594,-288.25,-127.875,2],[39595,-392.625,-148.6875,1],[45232,-310.875,-18.9375,0]]){
    const base=tw.towers.find(a=>a.i===i).v[0];
    for(const p of ringOf(base,[],[x,y]))assert.ok(inside(p,decks[j]),i+' base at '+p);
    for(const p of decks[j])assert.ok(inside(p,hoarding));
  }
});

test('civic geometry is finite in one bounded mesh on phone and desktop',()=>{
  const {medina}=places({});
  const costs=[];
  for(const low of [true,false]){
    const k=new Kit(),plants=[];
    if(!low)k.plant=(...p)=>plants.push(p);
    medina(k);
    assert.equal(k.P.length,k.C.length);
    assert.ok(k.P.every(Number.isFinite)&&k.C.every(Number.isFinite));
    assert.equal(plants.length,low?0:18);
    costs.push(k.P.length/9);
  }
  assert.ok(costs[0]>500&&costs[0]<5500&&costs[1]>costs[0]&&costs[1]<8000,costs.join('/'));
});

test('the square affects only its own polygon, on both sides of the tile seam and both scales',()=>{
  const apply=medinaGround(areas),rim=pairs(areas[4].r[0]);
  for(const scale of [1,2]){
    const n=320*scale,left=-506,top=70;
    const pixels=new Uint8Array(n*(n+16)).fill(8);
    const at=(x,y)=>Math.floor((top-y)*scale)*n+Math.floor((x-left)*scale);
    const asphalt=at(-440,-63),cycle=at(-441,-63);
    const roadCode=scale===1?1:0xe1,rideCode=scale===1?10:0x7a;
    pixels[asphalt]=roadCode;pixels[cycle]=rideCode;
    apply(pixels,left,top,n,320);
    assert.equal(pixels[asphalt],roadCode);
    assert.equal(pixels[cycle],rideCode);
    assert.equal(pixels[at(-451,-60)],6);
    assert.equal(pixels[at(-440,-72)],11);
    assert.equal(pixels[at(-370,-75)],9);
    for(const [,path] of walks)for(let i=1;i<path.length;i++){
      const [x,y]=path[i].map((v,j)=>(v+path[i-1][j])/2);
      if(inside([x,y],rim))assert.equal(pixels[at(x,y)],3,'walk at '+[x,y]);
    }
    for(let i=0;i<n*n;i+=13){
      const point=[left+(i%n+.5)/scale,top-(Math.floor(i/n)+.5)/scale];
      if(!inside(point,rim))assert.equal(pixels[i],8);
    }
    assert.ok(pixels.subarray(n*n).every(x=>x===8));
    const tile=new Uint8Array(n*n).fill(8);
    apply(tile,left,0,n,320);
    assert.deepEqual(tile.subarray(0,n*16),pixels.subarray(n*70*scale,n*(70*scale+16)));
    tile.fill(8);apply(tile,-1100,2300,n,320);
    assert.ok(tile.every(x=>x===8));
  }
});
