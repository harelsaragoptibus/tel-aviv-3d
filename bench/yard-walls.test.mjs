import test from 'node:test';
import assert from 'node:assert/strict';
import {crossings,gardenSpans,gateAprons,gateApron} from '../yard-walls.mjs';
import {wallBody,stained} from '../undercroft.js';
import {Group,MeshStandardMaterial} from 'three';
import {createEntrances} from '../entrances.js';
function yard({lowq=false, kind='white',trees=[], walk=[[10,8,10,-1,.85,true]], side=false, ...custom}={}) {
  const canvas=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k] || (()=>{})});
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  try {
    const world=new Group(), no=()=>false,far=()=>99;
    const b={i:25,cx:10,cy:12,h:6,style:1,pts:[[4,8],[16,8],[16,16],[4,16]],bb:[4,8,16,16],floors:2,qk:{fence:[[kind,1]]}};
    const p={i:16,p:[[0,0],[20,0],[20,21],[0,21]],t:[1,2,2,side?0:2]};
    const e=createEntrances({world,Lit:MeshStandardMaterial,grain:x=>x,surface:x=>x,lowq,
      data:{plots:[p],ramps:[],barriers:[]},list:[],cells:()=>[b],
      inside:(x,y)=>x>4&&x<16&&y>8&&y<16,wet:no,rail:far,
      gap:(x,y)=>y+3.8,stop:no,pave:()=>true,green:no,
      tree:(x,y)=>Math.min(99,...trees.map(([a,b])=>Math.hypot(x-a,y-b))),
      wall:()=>[.72,.71,.67],flat:()=>{},...custom});
    e.house(b).paths.push(...walk);
    return {e,b,p,world,items:e.plot(p).items};
  } finally {
    if (previous)globalThis.document=previous;else delete globalThis.document;
  }
}

const edge={l:20,a:[0,0],tx:1,ty:0,ix:0,iy:1};
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0002,`${a} vs ${b}`);
test('only an actual door path crossing the shifted front yields a gate',()=>{
  const found=crossings(edge,1,[
    [12,9,8,-1,.85,true], [5,4,5,2,.85,true], [7,8,7,-2,.85,false],
    [3,2,17,2,.85,true], [4,-1,4,4,.85,true], [19.8,9,19.8,-1,.85,true]
  ]);
  assert.equal(found.length,1);
  near(found[0].u,8.8);
  near(found[0].width,.85*Math.hypot(4,10)/10);
  near(found[0].dx/found[0].dy,.4);
  const spans=gardenSpans(12.3,u=>u<1.5||u>3&&u<7||u>9);
  assert.equal(spans.length,2);
  for(const s of spans)assert.ok(s.start>3 && (s.stop<7||s.start>9));
  assert.equal(gardenSpans(1.5,()=>true).length,0);
  assert.equal(gardenSpans(1.5,()=>true,[],false).length,1);
});

for(const lowq of [false,true]){
  const name=lowq?'phone':'desktop';
  test(name+' reserves only the pavers currently visible across an open gate',()=>{
    const {e}=yard({lowq,plotGround:()=>11});
    assert.ok(!e.gateFloor.has(10,3.7,.1));
    e.tick(10,-1,true);
    const rev=e.gateFloor.revision;
    assert.ok(rev>0 && e.gateFloor.has(10,3.7));
    assert.ok(e.gateFloor.has(10.98,3.7,.24));
    assert.ok(!e.gateFloor.has(10.98,3.7,.2));
    e.tick(10,0,true);
    assert.equal(e.gateFloor.revision,rev);
    e.tick(10,0,false);
    assert.ok(!e.gateFloor.has(10,3.7,.1));
    assert.equal(e.gateFloor.revision,rev+1);
  });

  test(name+' removes a short fragment beside a tree, fits a return and hinges to one capped post',()=>{
    const {items,e,world}=yard({lowq,trees:[[2,.12]]});
    const walls=items.filter(([k])=>k==='wall'), gates=items.filter(([k])=>k==='gate');
    const caps=items.filter(([k,,,,,,,required])=>k==='cube' && required);
    assert.equal(gates.length,1);
    assert.equal(caps.length,walls.length);
    assert.ok(walls.every(([,x])=>x>2.5));
    assert.ok(walls.some(([,x,y,m])=>x<3 && y>.5 && Math.abs(m[2])>.5));
    for(const [,,,m,,,,base] of caps) {
      assert.ok(walls.some(w=>w[3]===base));
      near(m[13],base[13]+base[5]);
      assert.ok(m[5]>.039 && m[5]<.07);
    }
    const [,x,y,m,,,,post]=gates[0];
    assert.ok(walls.some(w=>w[3]===post));
    near(Math.hypot(m[0],m[2]),.85);
    near(m[0],0);
    assert.ok(Math.abs(x-post[12])<.16 && Math.abs(y+.5*m[2]+post[14])<.16);
    for(const [k,x,,m] of items)if(k==='wall' || k==='gate')
      assert.ok(Math.abs(x-10)>.85+Math.abs(m[0])*.5);
    e.tick(10,-1,true);
    const counts=e.counts();
    assert.equal(counts.gate,1);
    assert.equal(counts.wall,walls.length);
    if(lowq){
      const wall=world.children.find(m=>m.userData.kind==='entrance' && m.count===walls.length && m.geometry.attributes.position.count===60);
      assert.ok(wall);
      const c=wall.geometry.attributes.color;
      assert.ok(Math.min(...c.array)<.65 && Math.max(...c.array)>.94);
    }
  });
}

test('gate orientation follows an oblique path, including a shifted frontage and distinct fence materials',()=>{
  for(const kind of ['white','block','stone','wallrail','school','wood','tin']){
    const {items}=yard({kind,walk:[[14,8,10,-1,.85,true]],gap:(x,y)=>y+2.55});
    const gates=items.filter(([k])=>k==='gate');
    assert.equal(gates.length,1,kind);
    const [,x,y,m,,,,post]=gates[0];
    near(post[14],-.97);
    near(-m[0]/m[2],4/9);
    assert.ok(Math.abs(9*(x-10)-4*(y+1))/Math.hypot(4,9)>.85);
  }
  for(const walk of [[[10,8,10,4,.85,true]],[[10,8,10,-1,.85,false]]]){
    assert.ok(!yard({walk}).items.some(([k])=>k==='gate'));
  }
});

test('paving exclusions and shallow setbacks cannot leave orphan caps or gate leaves',()=>{
  for(const cfg of [{gap:()=>.1},{pave:()=>false}]){
    assert.ok(!yard(cfg).items.some(([k,,,,,,,support])=>k==='wall' || k==='gate' || support));
  }
  const {items}=yard({pave:x=>x>2&&x<7});
  const walls=items.filter(([k])=>k==='wall');
  assert.ok(walls.length>=3);
  assert.ok(walls.every(([,x,,m])=>x-Math.abs(m[0])*.5>2&&x+Math.abs(m[0])*.5<7));
  assert.ok(!items.some(([k])=>k==='gate'));
});

test('the actual Afeka crossing tapers beside the off-centre trunk and keeps the sidewalk and door open',()=>{
  const p=[[1109.375,3760.1875,1102.54818,3762.13802,1.2,true]];
  const d=Math.hypot(4.1,15.95),tx=-4.1/d,ty=-15.95/d;
  const [g]=crossings({a:[1105.8,3771.25],l:d,tx,ty,ix:-ty,iy:tx},.12,p);
  const tree=(x,y)=>Math.min(Math.hypot(x-1104.5,y-3762.5),Math.hypot(x-1106,y-3759));
  const distance=(x,y)=>(g.x-x)*g.dx+(g.y-y)*g.dy;
  const ctx={plotGround:(x,y)=>distance(x,y)<.6?9:distance(x,y)>6.65?2:11,
    gap:()=>4,rail:()=>20,tree,wet:()=>false,inside:()=>false};
  const strip=gateApron(g,ctx);
  assert.ok(strip.length>200);
  // The two low plants seen through the pavers at gate 147.
  const {floor}=gateAprons(ctx);
  floor.begin();floor.show(strip);floor.end();
  assert.ok(floor.has(1106.658,3761.762,.376));
  assert.ok(floor.has(1108.249,3760.918,.614));
  assert.ok(!floor.has(1104.5,3762.5,.98));
  const previous=floor.revision;
  floor.begin();floor.show(strip);floor.end();
  assert.equal(floor.revision,previous);
  let prev;
  for(let i=0;i<strip.length;i+=18) {
    const x=strip[i],y=-strip[i+2],u=strip[i+3],v=-strip[i+5];
    const width=Math.hypot(x-u,y-v);
    assert.ok(width>=.8 && width<1.53);
    if(prev!=null)near(distance(x,y),prev);
    prev=distance(strip[i+6],-strip[i+8]);
    for(let k=0;k<=10;k++) {
      const px=x+(u-x)*k/10,py=y+(v-y)*k/10;
      assert.ok(tree(px,py)>.978);
      const at=distance(px,py);
      assert.ok(at>=.6-.36 && at<=6.65+.36);
    }
  }
  assert.ok(prev>=6.65 && prev<7.02);
  for(const bad of [{plotGround:()=>1},{plotGround:()=>6},{plotGround:()=>7},
    {plotGround:()=>10},{pave:()=>false},{plotWalkFree:()=>false},{gap:()=>.3},{wet:()=>true}]){
    assert.equal(gateApron(g,{...ctx,...bad}),null);
  }
});

test('a diagonal earth edge reaches its sidewalk on both sides and stops at the first hard row',()=>{
  const [g]=crossings(edge,.12,[[10,5,10,-1,.9,true]]);
  const ctx={plotGround:(x,y)=>y>4?9:y<.5+(x-10)*.4?2:11,
    tree:()=>4,gap:()=>2,rail:()=>10,inside:()=>false,wet:()=>false};
  const strip=gateApron(g,ctx);
  const at=i=>ctx.plotGround(strip.at(i),-strip.at(i+2));
  assert.equal(at(0),9);
  assert.equal(at(3),9);
  assert.equal(at(-3),2);
  assert.equal(at(-6),2);
  assert.ok(-strip.at(-1)>-.27);
  for(const k of [1,2,3,4,5,6,7,8,9,10])
    assert.equal(gateApron(g,{...ctx,plotGround:()=>k}),null);
});

test('Afeka 364 joins the surveyed back of the kerb without paving any part of the road',()=>{
  const g={x:1165.2916666667,y:3704.9166666667,length:9.9,r:.85,
    dx:.3538920974159008,dy:.9352862574562797};
  const d=(x,y)=>(g.x-x)*g.dx+(g.y-y)*g.dy;
  const t=(x,y)=>(x-g.x)*g.dy-(y-g.y)*g.dx;
  // The measured kerb here lies 4.70 m beyond the road ribbon. The
  // centre of its final earth cell was classified as asphalt.
  const margin=(x,y)=>8.062-d(x,y)-.006*t(x,y);
  const ctx={plotGround:(x,y)=>y<3698?1:y>3703?9:11,
    gap:(x,y)=>4.7+margin(x,y),tree:()=>3,rail:()=>20,
    pave:(x,y,r)=>margin(x,y)>=r,inside:()=>false,wet:()=>false};
  const strip=gateApron(g,ctx);
  for(let i=0;i<strip.length;i+=3)assert.ok(margin(strip[i],-strip[i+2])>=.27);
  for(const i of [-6,-3])assert.ok(margin(strip.at(i),-strip.at(i+2))<.30);
  // Without a nearby measured kerb the asphalt remains excluded.
  for(const pave of [undefined,()=>true]){
    const short=gateApron(g,{...ctx,pave});
    for(let i=0;i<short.length;i+=3)assert.ok(-short[i+2]>=3698);
  }
});

test('dirt beyond an obstruction cannot authorize paving the lawn in front of it',()=>{
  const g={x:0,y:5,dx:0,dy:1,length:6,r:.85};
  const ctx={plotGround:(x,y)=>y<.5?11:7,tree:()=>4,rail:()=>10,inside:()=>false,
    gap:()=>2,wet:()=>false,pave:(x,y)=>y>.8};
  assert.equal(gateApron(g,ctx),null);
});

test('a late street tile resolves the same open gate once and new camera views cancel the wait',()=>{
  let tile=0;
  const ctx={plotGround:()=>tile?11:0,loadedTiles:()=>tile,tree:()=>3,
    rail:()=>50,gap:()=>5,wet:()=>false,inside:()=>false};
  const [g]=crossings(edge,.12,[[10,5,10,-1,.9,true]]);
  const a=gateAprons(ctx);
  a.begin();assert.equal(a.apron(g),undefined);assert.equal(a.changed(),false);
  tile++;assert.equal(a.changed(),true);
  a.begin();
  const p=a.apron(g);assert.ok(p.length);assert.equal(a.apron(g),p);
  tile++;assert.equal(a.changed(),false);
  a.begin();assert.equal(a.changed(),false);
});

test('the non-gate wall keeps its top, a wider toe and a fine plaster crack in direct sunlight',()=>{
  for(const lowq of [false,true]){
    const {items}=yard({lowq,kind:'side',walk:[]});
    assert.ok(!items.some(([k])=>k==='gate'));
    const walls=items.filter(([k])=>k==='wall');
    assert.ok(walls.length);
    for(const [,,,m]of walls)near(m[13],-.02);
    const p=wallBody(lowq).attributes.position;
    const foot=[],mid=[];
    for(let i=0;i<p.count;i++)(p.getY(i)===0?foot:mid).push(Math.abs(p.getZ(i)));
    assert.ok(Math.max(...foot)>Math.max(...mid)+.10);
  }
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  stained(new MeshStandardMaterial()).onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/crackNoise/);
  assert.match(shader.fragmentShader,/0\.15 \* crack/);
});
