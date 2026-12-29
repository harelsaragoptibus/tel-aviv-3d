import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Color,Group,MeshBasicMaterial} from 'three';
import {StreetSolids} from '../street-solids.mjs';
import {createAllenby} from '../allenby.js';
import {allenbySite,walkPanels,rootBreaks} from '../allenby-site.mjs';

function site(extra={},roads=[]) {
  const line={name:1,cls:'pedestrian',pts:[[-40,0],[0,0],[40,0]]};
  return allenbySite({R:{list:[line,...roads]},names:['אלנבי','side'],
    rcls:r=>r.cls,gap:()=>30,inside:()=>false,...extra});
}

test('panels keep their station at a bend and across duplicate nodes',()=>{
  const panels=[];
  walkPanels([[0,0],[2,0],[2,0],[2,6]],3,(x,y,a,s)=>panels.push([x,y,s]));
  assert.deepEqual(panels,[[1.5,0,1.5],[2,2.5,4.5],[2,5.5,7.5]]);
});

test('both tiers reserve the real fence width and leave the outer pavements usable',()=>{
  for(const lowq of [false,true]){
    const s=site({lowq,inside:(x,y)=>y>6.9});
    assert.ok(s.sections[0].left<4.9);
    assert.equal(s.sections[0].right,4.9);
    for(const p of s.sections)for(const f of [s.fixed,s.walking]){
      assert.ok(f(p.x,0));
      assert.ok(f(p.x,-4.9,.1));
      assert.ok(f(p.x,p.left+.55,.91));
      assert.ok(!f(p.x,p.left+.51,.39));
      assert.ok(!f(p.x,-6,.92));
    }
    assert.ok(!s.fixed(-99,0,12));
    assert.ok(s.fixed(0,10,6));
  }
});

test('crossings admit people, keep benches off rails and reserve the portable barriers',()=>{
  const s=site({},[{name:2,pts:[[0,0],[0,32]]}]);
  assert.ok(s.fixed(0,0,.3));
  for(let y=-6;y<=6;y+=.25)assert.ok(!s.walking(0,y,.3));
  assert.ok(s.walking(16,0,.25));
  const bars=s.sections.filter(p=>p.leftBar||p.rightBar);
  assert.ok(bars.length>0);
  for(const p of bars)assert.ok(s.walking(p.x,p.leftBar?2.95:-2.95,.25));
});

test('only ground sections actually built by the rail crew reserve space',()=>{
  const s=site({gap:(x,y)=>x<0?1:30,inside:(x,y)=>x>30||y<-3},
    [{name:1,cls:'pedestrian',flags:4,pts:[[0,20],[30,20]]},
     {name:1,cls:'primary',pts:[[0,40],[30,40]]}]);
  assert.ok(s.sections.every(p=>p.x>=0&&p.x<=30&&p.right===0));
  assert.ok(!s.fixed(-9,0)&&!s.walking(36,0)&&!s.fixed(10,20)&&!s.fixed(10,40));
  assert.ok(!s.fixed(16,-4,.35)&&s.fixed(16,-2.75,.1));
});

function survey() {
  const {streets:names,roadClasses}=JSON.parse(readFileSync(new URL('../meta.json',import.meta.url)));
  const b=Buffer.from(readFileSync(new URL('../roads.b64.txt',import.meta.url),'utf8'),'base64');
  const n=b.readUInt32LE(),list=[];
  let off=8+12*n;
  for(let i=0;i<n;i++){
    const h=8+12*i,k=b.readUInt16LE(h+8),name=b.readUInt16LE(h+6);
    if(name&&k){
      const at=j=>[b.readInt16LE(off+4*j)/4,b.readInt16LE(off+4*j+2)/4];
      const pts=names[name-1]==='אלנבי'?Array.from({length:k},(_,j)=>at(j)):[at(0),at(k-1)];
      list.push({name,pts,cls:b[h],flags:b.readUInt16LE(h+4)});
    }
    off+=4*k;
  }
  return allenbySite({R:{list},names,rcls:r=>roadClasses[r.cls],gap:()=>30,inside:()=>false});
}

test('Allenby defers the three occupied seat rows photographed inside the hoarding',()=>{
  const s=survey();
  assert.ok(s.sections.length>100);
  for(const [x,y] of [[-2162.79,-1996.19],[-2166.09,-1985.69],[-2169.70,-1973.89]]){
    assert.ok(s.fixed(x,y,.92),'fixed '+x);
    assert.ok(s.walking(x,y,.25),'inside '+x);
  }
  assert.ok(!s.fixed(-2185.68,-1987.52,.92));
});

test('only final visible trunks interrupt the affected direction of rail',()=>{
  const p={x:12,y:-4,c:Math.cos(1.83),t:Math.sin(1.83)};
  function trunk(u,v,scale=1) {
    const tr=[p.x+p.c*u-p.t*v,p.y+p.t*u+p.c*v];
    tr[7]=tr[8]=scale;tr[11]=3;
    return tr;
  }
  const mask=(...trees)=>rootBreaks(p,trees);
  assert.equal(mask(trunk(0,.72,0)),0);
  assert.equal(mask(trunk(0,.72)),1);
  assert.equal(mask(trunk(0,-2.12)),2);
  assert.equal(mask(trunk(.85,.30)),3);
  assert.equal(mask(trunk(1.6,-1.4)),2);
  assert.equal(mask(trunk(2.4,-1.4),trunk(.6,-3.86)),0);
  const street=survey();
  const tree=[-2166.5,-1969];tree[7]=tree[8]=1;tree[11]=3;
  const fields=street.sections.map(section=>rootBreaks(section,[tree])).filter(Boolean);
  assert.ok(fields.length>=1&&fields.every(i=>i===2));
});

test('the mapped public crossing stays below a 1 cm lip and ramps meet the adjacent rail heads',()=>{
  const s=survey(),x=-2172.81,y=-1958.76;
  const p=s.sections.find(q=>Math.abs((x-q.x)*q.c+(y-q.y)*q.t)<1.5&&Math.abs((y-q.y)*q.c-(x-q.x)*q.t)<2.8);
  assert.ok(p?.crossing && !s.walking(x,y,.22));
  let ramps=0;
  for(const p of s.sections) {
    if(p.start!==p.stop){ramps++;assert.ok(!p.crossing);}
    for(const k of ['head','groove','slab','joint']){
      if(p.crossing)assert.ok(Math.max(p.start[k],p.stop[k])<=.01);
      for(const v of [-2.8,-2.12,-.72,.72,2.12,2.8]){
        const a=p.from,b=p.to;
        const d=Math.hypot(a.x-b.x+v*(a.nx-b.nx),a.y-b.y+v*(a.ny-b.ny));
        assert.ok(Math.abs(p.start[k]-p.stop[k])/d<=.04);
      }
    }
    for(const side of [-1,1]){
      const u=p.x+p.c*side*1.5,v=p.y+p.t*side*1.5;
      for(const q of s.sections)for(const sign of [-1,1]){
        if(q===p || Math.abs(p.c*q.c+p.t*q.t)<.94 ||
           Math.hypot(q.x+q.c*sign*1.5-u,q.y+q.t*sign*1.5-v)>.23)continue;
        assert.equal(side<0?p.start:p.stop,sign<0?q.start:q.stop);
      }
    }
  }
  assert.ok(ramps>2);
});

test('mesh rail ends meet the groove at each grade and stop at the retained trunk',async()=>{
  const s=site({},[{name:2,pts:[[0,0],[0,8]]}]);
  const open=s.sections.find(p=>p.crossing),ramp=s.sections.find(p=>p.start!==p.stop);
  async function render(p,trees=[]){
    const groups=[],boxes=[];
    class Bin extends StreetSolids{
      done(){this.seal();for(let i=0;i<this.points.length;i+=24)boxes.push(this.points.slice(i,i+24));}
    }
    const ctx={Lit:MeshBasicMaterial,lowq:true,world:new Group(),trees:()=>trees};
    await createAllenby({Bin,C:v=>new Color(v),ctx,groups,log:{},sections:[{...p,left:0,right:0}]});
    const tracks=boxes.filter(a=>{
      const width=Math.hypot(a[3]-a[0],a[5]-a[2]);
      return width>.06&&width<.068;
    });
    return {tracks,concrete:groups[0][0].geometry.attributes.position};
  }
  const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001);
  for(const q of [open,ramp]){
    const {tracks,concrete}=await render(q);
    assert.equal(tracks.length,4);
    for(const b of tracks){
      near(b[13],q.start.head);near(b[19],q.stop.head);
      near(b[1],q.start.groove-.001);near(b[7],q.stop.groove-.001);
    }
    if(q===open)for(let i=0;i<concrete.count;i++)assert.ok(concrete.getY(i)<=.01);
  }
  // The far rail of the public crossing crossed a triangular
  // asphalt gap at a 5.91° turn. Consecutive corners must now coincide.
  const {sections}=survey();
  const p=sections.find(s=>Math.abs(s.x+2170.55)<.01);
  const q=sections.find(s=>Math.abs(s.x+2171.585)<.01);
  const A=await render(p),B=await render(q);
  assert.equal(A.tracks.length,4);assert.equal(B.tracks.length,4);
  for(let i=0;i<4;i++)for(const [a,b] of [[6,3],[9,0],[18,15],[21,12]]){
    for(let j=0;j<3;j++)near(A.tracks[i][a+j],B.tracks[i][b+j]);
  }
  for(const v of [-2.8,-2.2,-2.04,-.8,-.64,0,.64,.8,2.04,2.2,2.8]){
    near(p.to.x+v*p.to.nx,q.from.x+v*q.from.nx);
    near(p.to.y+v*p.to.ny,q.from.y+v*q.from.ny);
  }
  const tr=[open.x,open.y+.72];tr[7]=tr[8]=1;
  const {tracks,concrete}=await render(open,[tr]);
  assert.equal(tracks.length,2);
  assert.ok(tracks.every(t=>-t[2]<open.y));
  for(let i=0;i<concrete.count;i++){
    assert.ok(concrete.getY(i)<=.01);
    if(Math.hypot(concrete.getX(i)-tr[0],concrete.getZ(i)+tr[1])<.68)
      assert.ok(concrete.getY(i)<.002);
  }
});
