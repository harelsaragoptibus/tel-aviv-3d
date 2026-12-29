import test from 'node:test';
import assert from 'node:assert/strict';
import {readingFences} from '../coastal-bridges.mjs';
import {Group,MeshStandardMaterial} from 'three';
import {createGrounds} from '../grounds.js';
import {createEntrances} from '../entrances.js';
import {barrierLayers,barrierGrade,uncovered,mappedGroundRows} from '../mapped-barriers.mjs?v=143';
import {level,setLevel} from '../level.js?v=143';
import {readFileSync} from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL('../'+name+'.json',import.meta.url)));
const G = read('grounds').wall, E = read('entrances').barriers;

async function fixture(wall,barriers,options={}) {
  const canvas = new Proxy({createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>o[k] || (()=>{})});
  const previous = globalThis.document;
  globalThis.document = {createElement:()=>({getContext:()=>canvas})};
  try {
    const world = new Group(), free = ()=>false, far = ()=>99;
    const common = {world,Lit:MeshStandardMaterial,grain:x=>x,surface:x=>x};
    const J = new Proxy({wall,flat:options.flatRows || []},{get:(o,k)=>o[k] || []});
    const broad = await createGrounds({...common,J,areas:[],paths:[],rails:[],yieldBatch:()=>{},
      roadGap:far,railGap:far,inFootprint:free,water:free,treeNear:free,deck:free,
      planting:{hedges:[]},flatLayer:()=>{},standing:()=>()=>{},tiles:new Map(),...options});
    const near = createEntrances({...common,data:{plots:[],ramps:[],barriers},
      list:[],cells:()=>[],inside:free,wet:free,rail:far,gap:far,stop:free,
      pave:()=>true,green:free,tree:far,flat:()=>{},...options});
    const refresh = (x,y,show=true) => {
      near.tick(x,y,show);
      broad.tick(x,y,5,true);
      return [broad.count(),near.counts()];
    };
    return {world,broad,near,refresh};
  } finally {
    if (previous) globalThis.document=previous;
    else delete globalThis.document;
  }
}

function* panels(world) {
  for (const mesh of world.children) {
    if (!mesh.isInstancedMesh || !mesh.count || mesh.instanceMatrix.count===1) continue;
    const unit = mesh.geometry.parameters?.width===3 ? 3 : 1;
    for (let i=0; i<mesh.count; i++) {
      const m = mesh.instanceMatrix.array.subarray(i*16,i*16+16);
      if (m[5]<.1) continue; // cap
      yield {m,unit,width:unit*Math.hypot(m[0],m[2])};
    }
  }
}
const coverage = world => [...panels(world)].reduce((sum,p)=>sum+p.width,0);
const close = (x,y,e=.001) => assert.ok(Math.abs(x-y)<e, x+' vs '+y);
const length = row => {
  let len = 0;
  for (let i=2; i+3<row.length; i+=2) len+=Math.hypot(row[i+2]-row[i],row[i+3]-row[i+1]);
  return len;
};

test('only entire matching paths share a layer and surveyed school boundaries win',()=>{
  const world=new Group(), layer=barrierLayers(world), rows=[...mappedGroundRows(G)];
  assert.equal(layer,barrierLayers(world));
  assert.notEqual(layer,barrierLayers(new Group()));
  assert.equal(G.length-rows.length,6);
  for (const row of rows) layer.ground(row);
  const matches=E.map(r=>layer.detail(r)).filter(Boolean);
  assert.equal(matches.length,784);
  assert.equal(matches.filter(m=>m.kind===3 && m.height===4.5).length,6);
  assert.equal(layer.detail(E[314]).height,3);
  assert.equal(layer.detail(E[107]).height,2);
  assert.equal(layer.detail([0,...E[107].slice(1)]),undefined);
  assert.equal(layer.detail(E[107].slice(0,-2)),undefined);
  assert.equal(layer.detail([1,0,...E[107].slice(2),0,0]),undefined);
  assert.deepEqual([...mappedGroundRows([G[843],G[527]])],[G[527]]);
});

test('an oblique corner keeps its return and clipping preserves the foot slope and hill tag',()=>{
  const layer=barrierLayers({}), b=layer.ground([0,2,0,0,5,0,5,1]);
  const panel=[5,1,0,1e-6, 0,2,0,0, 0,0,1,0, 0,-1,0,1];
  const end=[0,0,-1,0, 0,2,0,0, 0,0,1,0, 0,-1,0,1];
  const centre=[2,.4,0,0, 0,2,0,0, 0,0,1,0, 0,-1,0,1];
  layer.begin();
  layer.show(b,end);
  layer.end();
  assert.equal(uncovered(b,panel,1),null);
  layer.begin();
  layer.show(b,centre);
  layer.end();
  const parts=uncovered(b,panel,1);
  assert.equal(parts.length,2);
  for (const [i,m] of parts.entries()) {
    close(m[0],1.5);
    close(m[12],i ? 1.75 : -1.75);
    close(m[13],-1+m[12]/5);
    close(m[1],.3);
    assert.equal(m[3],1e-6);
  }
  const rev=layer.revision;
  layer.begin(); layer.show(b,centre); layer.end();
  assert.equal(layer.revision,rev);
  layer.begin(); layer.end();
  assert.equal(uncovered(b,panel,1),null);
  assert.equal(layer.revision,rev+1);
});

test('high bridge decks and underground levels do not translate a surface barrier',()=>{
  for (const h of [7,0,-3,-7]) {
    const out=[];
    barrierGrade(0,0,0,5,()=>h,(...q)=>out.push(q));
    assert.deepEqual(out,[[0,0,5,0,0]]);
  }
});

test('a late detail tile and a departing one leave a surveyed gate open',async()=>{
  const ends=[[0,0,10,0],[12,0,22,0]], f=await fixture(ends.map(p=>[0,2,...p]),[]);
  assert.equal(f.refresh(10,0)[0].wall,4);
  const load = rows=>f.near.replaceDetails({plots:[],barriers:rows.entries()});
  for (const show of [true,false,true]) {
    load(show ? ends.map(p=>[1,0,...p]) : []);
    const [b,n] = f.refresh(10,0);
    assert.equal(n.wall,show ? 8 : 0);
    assert.equal(b.wall || 0,show ? 0 : 4);
    close(coverage(f.world),20);
    for (const {m,width} of panels(f.world)) assert.ok(m[12]+width/2<=10 || m[12]-width/2>=12);
  }
});

test('street, rail, water, building and path exclusions survive both passes',async()=>{
  const rows=[0,1,2,3,4,5].map(y=>[-1,y,1,y]);
  const gap=(x,y)=>y===0 ? 0 : 4, rail=(x,y)=>y===1 ? 1 : 5;
  const wet=(x,y)=>y===2, inside=(x,y)=>y===3;
  const f=await fixture(rows.map(q=>[0,2,...q]),rows.map(q=>[1,0,...q]),{
    roadGap:gap,gap,railGap:rail,rail,water:wet,wet,inFootprint:inside,inside,
    paths:[{w:.2,pts:[[-2,3.1],[2,3.1]]}],pave:(x,y)=>y!==4
  });
  for (const show of [false,true]) {
    f.refresh(0,0,show);
    const [p]=panels(f.world);
    close(-p.m[14],5);
    close(coverage(f.world),2);
  }
});

test('sports cages keep their gate as the school wall, high fence and noise wall switch detail',async()=>{
  const court=[2,0,0,0,14,7,0x6d9361,0x58758f];
  const rows=[[1,3,-15,12,15,12],[0,2,-15,-15,15,-15],
    [4,2.4,-15,-15,15,-15],[3,4.5,19,-15,19,15]];
  const near=[[0,3,-15,12,15,12],[1,0,-15,-15,15,-15],[1,0,19,-15,19,15]];
  for(const lowq of [true,false]){
    const f=await fixture(rows,near,{lowq,flatRows:[court]});
    for(const show of [false,true,false]){
      f.refresh(0,0,show);
      const lengths=new Map();
      for(const {m,unit,width} of panels(f.world)){
        const h=+(m[5]*(unit===3 ? 3.6 : 1)).toFixed(3);
        lengths.set(h,(lengths.get(h)||0)+width);
      }
      for (const h of [2,3,4.5]) close(lengths.get(h),30);
      assert.equal(lengths.has(2.4),false);
      // One 3 m gate along the 84 m perimeter.
      assert.ok(lengths.get(3.6)>80 && lengths.get(3.6)<82);
    }
  }
});

test('a full phone rail batch preserves every metre of fallback coverage',async()=>{
  const rows=[-4,-2,0,2,4].map(y=>[-50,y,50,y]);
  const f=await fixture(rows.map(q=>[1,1.8,...q]),rows.map(q=>[0,0,...q]),{lowq:true});
  for (const show of [false,true,false]) {
    const [b,n]=f.refresh(0,0,show);
    assert.equal(n.rail,show ? 300 : 0);
    assert.ok(b.cage>0);
    close(coverage(f.world),500);
  }
});

test('the beach wall follows both sides of the 2.4 m step without duplicate panels',async()=>{
  setLevel(read('coast').low);
  for (const lowq of [false,true]) {
    const f=await fixture([G[76]],[E[107]],{lowq});
    for (const show of [false,true,false]) {
      const [b,n]=f.refresh(-2129,508,show);
      if (show && !lowq) assert.equal(b.wall,undefined);
      if (show && lowq) assert.ok(b.wall && n.cube);
      close(coverage(f.world),length(G[76]));
      const feet=[];
      for (const {m} of panels(f.world)) {
        close(m[5],2);
        for (const t of [-.49,-.25,0,.25,.49]) {
          const x=m[12]+t*m[0], y=-m[14]-t*m[2], z=m[13]+t*m[1];
          // At x=-2109 a Float32 translation rounds by 72 microns.
          // A nearly parallel vertical quay can lie inside that half-ulp.
          const eps=Math.max(Math.abs(x),Math.abs(y))*2**-24;
          const error=Math.min(...[level(x,y),level(x+eps,y),level(x-eps,y),
            level(x,y+eps),level(x,y-eps)].map(v=>Math.abs(z-v)));
          assert.ok(error<.045);
        }
        feet.push(m[13]);
      }
      close(Math.min(...feet),-2.4);
      close(Math.max(...feet),0);
    }
  }
});

test('neither layer closes the two Reading landing gaps',async()=>{
  const f=await fixture([G[65],G[464]],[]);
  const rows=[87,509].map(i=>[i,E[i]]);
  f.near.replaceDetails({plots:[],barriers:rows});
  for (const [id,row] of rows) {
    const [a,b]=readingFences(id,row);
    const x=(a.at(-2)+b[2])/2, y=(a.at(-1)+b[3])/2;
    for (const show of [false,true]) {
      f.refresh(x,y,show);
      let nearest=Infinity;
      for (const {m,unit} of panels(f.world)) {
        const dx=m[12]-x, dz=m[14]+y;
        const t=Math.max(-unit/2,Math.min(unit/2,-(dx*m[0]+dz*m[2])/(m[0]**2+m[2]**2)));
        nearest=Math.min(nearest,Math.hypot(dx+t*m[0],dz+t*m[2]));
      }
      const half=id===87 ? 1 : 2.2;
      assert.ok(nearest>=half && nearest<half+.55,id+' gap radius '+nearest);
    }
  }
});
