import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,BoxGeometry,Float32BufferAttribute,Ray,Vector3} from 'three';
import {Bag} from '../kirya_kit.js';
import {SARONA} from '../kirya_data.js';
import {beachPlay,saronaPlay,saronaTies,timberZones} from '../timber-play.mjs';
import {PLAY,KITS} from '../furniture-kits.js';
import {PLAYKITS} from '../playkit.js';
import {seatFixture} from '../parked-cycles.mjs';
import {fixtureFinish} from '../fixture-finish.mjs';
import {parkWalks,seatPadScale,playFootprint,cloreOutline} from '../park-seating.mjs';
import {corners,fitShade,shadeSheet,shadeHeight,shoreCloth} from '../park-sails.mjs';

// Merge triangles sharing a vertex, then bridge intersecting solids.
// This catches both an entire floating kit and a single loose tread,
// cable, steering wheel or panel in an otherwise grounded assembly.
function components(position) {
  const refs=new Map(),parent=[],triangles=[];
  const root=i=>{
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  };
  const connect=(i,j)=>{parent[root(i)]=root(j);};
  for(let k=0;k<position.count;k+=3) {
    const pts=[0,1,2].map(i=>new Vector3().fromBufferAttribute(position,k+i));
    const i=parent.length;
    parent.push(i);
    triangles.push({i,pts,box:new Box3().setFromPoints(pts).expandByScalar(.0001)});
    for(const point of pts) {
      const key=point.toArray().map(n=>Math.round(n*10000)).join(',');
      if(refs.has(key))connect(i,refs.get(key));
      else refs.set(key,i);
    }
  }
  const group=()=>{
    const map=new Map();
    for(const tri of triangles){
      const i=root(tri.i);
      if(!map.has(i))map.set(i,{i,box:new Box3(),faces:[]});
      const g=map.get(i);
      g.box.union(tri.box);
      g.faces.push(tri);
    }
    return [...map.values()];
  };
  const ray=new Ray(),temp=new Vector3(),hit=new Vector3();
  function crosses(a,b,face) {
    const d=temp.subVectors(b,a),l=d.lengthSq();
    if(!l)return false;
    ray.set(a,d.normalize());
    return ray.intersectTriangle(...face,false,hit) && hit.distanceToSquared(a)<=l+1e-7;
  }
  const parts=group();
  for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++){
    const a=parts[i],b=parts[j];
    if(root(a.i)===root(b.i)||!a.box.intersectsBox(b.box))continue;
    next: for(const s of a.faces)for(const t of b.faces){
      if(!s.box.intersectsBox(t.box))continue;
      for(let k=0;k<3;k++){
        if(crosses(s.pts[k],s.pts[(k+1)%3],t.pts)||crosses(t.pts[k],t.pts[(k+1)%3],s.pts)){
          connect(a.i,b.i);
          break next;
        }
      }
    }
  }
  return group();
}

test('each separate playground assembly touches grade inside its own fall zone',()=>{
  let triangles=0;
  for(const [name,r] of PLAY) {
    const geo=seatFixture(PLAYKITS[name][0](),name),pos=geo.attributes.position;
    triangles+=pos.count/3;
    const fp=playFootprint(name,0,r);
    for(let i=0;i<pos.count;i++)
      assert.ok(Math.hypot(pos.getX(i)-fp.x,pos.getZ(i))<=fp.pad,name);
    const groups=components(pos);
    for(const {box} of groups)assert.ok(box.min.y<=.001,name+' loose at '+box.min.toArray());
    if(fp.tower){
      assert.equal(groups.length,1,name);
      assert.ok(groups[0].box.max.y>3.5 && groups[0].box.max.y<3.61);
    }
    geo.dispose();
  }
  assert.ok(triangles<19800);
});

test('different materials can share the tower draw without recolouring street fixtures',()=>{
  const steel=fixtureFinish('pMetal',0x9aa0a3),rope=fixtureFinish('pMetal',0x2b3646);
  const roof=fixtureFinish('pMetal',0x9c4034),log=fixtureFinish('pBeam',0x9b7b56);
  assert.ok(steel[1]>170 && roof[1]===0 && rope[1]===0);
  assert.ok(roof[0]<rope[0] && roof[0]<log[0]);
  assert.equal(fixtureFinish('lampShade',0x9aa0a3)[1],0);
});

test('a 2 m walk at Jaffa Slope has a clear margin even between samples',()=>{
  const near=parkWalks([
    {pts:[[-4416,-4575],[-4425.25,-4557.75],[-4427.75,-4551.25]],w:2},
    {pts:[[-4425.6,-4600],[-4425.6,-4500]],w:2,flags:2}
  ],()=>true);
  const edge=near(-4425.6,-4560.5),yaw=118*Math.PI/180;
  assert.ok(Math.abs(edge.gap-.608035)<.00001);
  const scale=seatPadScale(yaw,edge);
  assert.ok(scale>.65 && .85*scale<edge.gap);
  assert.equal(seatPadScale(yaw+Math.PI/2,edge),0);
  assert.equal(seatPadScale(yaw,near(-4416,-4575)),0);
  assert.equal(seatPadScale(yaw,null),1);
  assert.equal(near(-4300,-4600),null);
});

test('shifted masts and the four saddle corners match after rotation',()=>{
  const a=.61,c=Math.cos(a),s=Math.sin(a);
  const blocked=[-c*5+s*3,-s*5-c*3];
  const clear=(x,y)=>Math.hypot(x-blocked[0],y-blocked[1])>1.05;
  const fit=fitShade(0,0,10,6,a,clear);
  const point=(u,v,h)=>[fit.x+c*u*fit.l/2-s*v*fit.w/2,h,-fit.y-s*u*fit.l/2-c*v*fit.w/2];
  const faces=[];
  shadeSheet((a,b,c,d,tag)=>faces.push({pts:[a,b,c,d],tag}),point,3.65,.95,4,'cloth','hem');
  assert.equal(faces.length*2,64);
  for(const [i,[u,v]] of corners.entries()){
    const [x,y]=fit.poles[i],z=shadeHeight(u,v,3.65,.95);
    assert.ok(clear(x,y));
    assert.ok(faces.some(f=>f.tag==='cloth'&&f.pts.some(([a,h,b])=>Math.hypot(x-a,y+b,z-h)<1e-7)));
  }
  assert.equal(fitShade(1,2,8,9,0,()=>false),null);
});

test('adjoining shore panels tie to real shared heads outside a path',()=>{
  const poles=[],ties=[],seen=new Map(),clear=(x,y)=>Math.hypot(x-6,y)>1;
  const K={
    cyl(x,y,_,z){poles.push([x,y,z]);},
    quad(a,b,c,d,color){if(color==='#858d92')ties.push(a.map((x,i)=>(x+b[i])/2));},
    tri(){},rgb(){return [1,1,1];}
  };
  for(const p of [[[0,0],[6,0],[6,6],[0,6]],[[6.65,0],[12,0],[12,6],[6.2,6]]])
    assert.ok(shoreCloth(K,p,'#ffffff',3.8,5.6,seen,clear,()=>.5));
  assert.equal(poles.length,6);
  assert.equal(ties.length,8);
  for(const [x,y,z] of ties){
    assert.ok(clear(x,y));
    assert.ok(poles.some(([u,v,h])=>Math.hypot(x-u,y-v,z+.095-h)<1e-8));
  }
});

test('slats, liners, spouts and sports fixtures are mechanically attached',()=>{
  for(const name of ['bench','benchFlat','benchYellow','binWood','fountain','hoop','gBike','flag']){
    const g=KITS[name][0](), groups=components(g.attributes.position);
    assert.equal(groups.length,1,name);
    assert.ok(groups[0].box.min.y<=.001,name);
    g.dispose();
  }
});

test('both Charles Clore outlines have their own equipment, other parks retain defaults',()=>{
  assert.ok(cloreOutline({cx:-3125.5,cy:-2636.7,L:36.8,W:36.6}));
  assert.ok(cloreOutline({cx:-3103.3,cy:-2654.8,L:13,W:13}));
  assert.ok(!cloreOutline({cx:-4394,cy:-4555,L:87.6,W:49.9}));
  assert.ok(!cloreOutline({cx:-3125.5,cy:-2636.7,L:57,W:41}));
});

test('two timber playground assemblies stand independently on each site',()=>{
  const box=(w,h,d,x,y,z,c,ry=0,rz=0)=>new BoxGeometry(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z).toNonIndexed().attributes.position.array;
  const hip=(w,d,h,rise)=>[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([a,b])=>
    [a*w/2,h,b*d/2,-b*w/2,h,a*d/2,0,h+rise,0]);
  const beach=beachPlay(box,hip).flatMap(a=>Array.from(a));
  const check=(array,name)=>{
    const pos=new Float32BufferAttribute(array,3);
    assert.ok(pos.count/3<=400,name+' triangles '+pos.count/3);
    const parts=components(pos);
    assert.equal(parts.length,2,name+' '+JSON.stringify(parts.map(g=>g.box.min.toArray())));
    for(const {box} of parts)assert.ok(box.min.y<=.001 && box.min.y>-.03,name);
    return pos;
  };
  check(beach,'coast');
  for(const [x,y,a] of SARONA.play){
    const timber=new Bag();
    saronaPlay(timber,timber,x,y,a);
    const pos=check(timber.p,'Sarona '+x);
    const zones=timberZones(x,y,a);
    for(let i=0;i<pos.count;i++)if(pos.getY(i)<.3){
      assert.ok(zones.some(([u,v,r])=>Math.hypot(pos.getX(i)-u,-pos.getZ(i)-v)<=r));
    }
  }
});

test('playground shade corners are tied to the steelwork',()=>{
  const playgrounds=SARONA.sails.filter(s=>s.masts.some(([x,y])=>SARONA.play.some(
    ([u,v])=>Math.hypot(u-x,v-y)<12)));
  assert.equal(playgrounds.length,4);
  for(const s of playgrounds){
    const ends=[];
    saronaTies({bar(a,b){ends.push(a,b);}},s.cloth,s.masts);
    for(const q of s.cloth)for(const [i,[x,y]] of q.p.entries()){
      assert.ok(ends.some(([u,v,h])=>u===x && y===v && h===q.z[i%q.z.length]));
    }
    assert.ok(ends.some(([u,v])=>s.masts.some(([x,y])=>u===x && v===y)));
  }
});
