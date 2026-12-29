import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSurvey, wallPaint } from '../survey-fields.mjs';
import { observations } from '../osm-buildings.mjs';
import { roofPlanes, edgeKnots } from '../roof-planes.mjs';
import { tileRoof } from '../quarters.js';

test('observations are unique existing footprint IDs with an overlap record', () => {
  const data=Buffer.from(readFileSync(new URL('../buildings.b64.txt',import.meta.url),'utf8'),'base64');
  const n=data.readUInt32LE();
  const seen=new Set(), ways=new Set();
  for(const [i,w,overlap,colour,,,mat] of observations){
    assert.ok(i>=0 && i<n && !seen.has(i));
    assert.ok(w>0 && !ways.has(w) && overlap>=76 && overlap<=100);
    if(colour)assert.ok(wallPaint(colour,mat==='glass').every(c=>c>0 && c<255),colour);
    seen.add(i);
    ways.add(w);
  }
  assert.ok(seen.size>3000);
});

test('a conflicting tower tag alone cannot overwrite a survey or a corrected outline', () => {
  const list=[{h:19,floors:5,n:4},{h:12,floors:4,n:4,fixed:true},{n:8}];
  const roof=new Uint8Array([124,125,126,0,120,120,120,0,200,200,200,1]);
  readSurvey(list,roof,[
    [0,10,82,'snow','gabled','red',null,10,40],
    [1,11,100,'white','skillion'],
    [2,12,65,'plum','flat']
  ]);
  assert.equal(list[0].h,19);
  assert.equal(list[0].floors,5);
  assert.deepEqual([...roof],[124,125,126,1,120,120,120,0,200,200,200,1]);
  assert.equal(list[1].osm,undefined);
  assert.equal(list[2].osm,undefined);
});

const axis={x:0,y:0,ux:1,uy:0,hu:8,hv:4};
test('mapped profiles have distinct ridges, eaves and continuous rake heights', () => {
  for(const [form,heights] of Object.entries({
    hipped:[3,0,0,0],pyramidal:[3,0,0,0],gabled:[3,3,0,0],skillion:[1.5,1.5,0,3]
  })){
    const f=roofPlanes({...axis,form},0,3);
    const z=p=>Math.min(...f.map(s=>s(p)));
    assert.deepEqual([[0,0],[8,0],[0,-4],[0,4]].map(z),heights);
    const cuts=edgeKnots(f,[8,-4],[8,4]);
    if(form==='gabled')assert.deepEqual(cuts,[0,.5,1]);
    if(form==='hipped')assert.equal(z([4,0]),3);
    if(form==='pyramidal')assert.equal(z([4,0]),1.5);
  }
});

test('a U-shaped roof has no triangles crossing the yard and no missing projected surface', () => {
  const ring=[[-8,-4],[8,-4],[8,4],[4,4],[4,-1],[-4,-1],[-4,4],[-8,4]];
  const tile=[.8,.5,.2], wall=[.9,.9,.9];
  for (const form of ['hipped','pyramidal','gabled','skillion']) {
    const p=[];
    tileRoof(ring,{...axis,form},6,2,tile,wall,(v,c)=>{if(c===tile)p.push(v)});
    let area=0;
    for(let i=0;i<p.length;i+=3){
      const [a,b,c]=p.slice(i,i+3);
      const x=(a[0]+b[0]+c[0])/3, y=(a[1]+b[1]+c[1])/3;
      assert.ok(!(Math.abs(x)<3.5 && y>-.55),form);
      area+=((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
    }
    assert.ok(Math.abs(area-(16.8*8.8-7.2*5))<.01,form+' '+area);
    assert.ok(p.every(t=>t[2]>=6 && t[2]<8.001 && t.every(Number.isFinite)));
  }
});


import { boxOf } from '../roof-layout.mjs';
import { exteriorEdge } from '../exterior-edge.mjs';
test('a small offset corner does not turn the pitched roof at 17 Amzaleg across the walls', () => {
  const pts=[[-2659.25,-3051],[-2648.25,-3046.5],[-2652.5,-3036],[-2660.5,-3039],[-2660.25,-3040.25],[-2663.25,-3041.75]];
  const axis=boxOf(pts);
  assert.ok(axis.fill>.94);
  assert.ok(Math.abs(axis.uy*11-axis.ux*4.5)<.06);
});
test('enclosed balconies stay on the exterior of Ruhama 11 after insertion of its yard', () => {
  const b={shift:[[13,6]]};
  assert.equal(exteriorEdge(b,14),20);
  assert.equal(exteriorEdge(b,13),19);
  assert.equal(exteriorEdge(b,10),10);
  assert.equal(exteriorEdge({shift:[[1,4],[9,5]]},6),15);
});
