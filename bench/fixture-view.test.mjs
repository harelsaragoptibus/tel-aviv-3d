import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureView, fixtureCells, stageFixtures } from '../fixture-view.mjs';

test('near cells get priority, including negative map coordinates',()=>{
  const cells=fixtureCells(-19,-54,300,48);
  assert.deepEqual(cells[0].slice(1),[-1,-2]);
  const seen=new Set(cells.map(([,i,j])=>i+'/'+j));
  assert.equal(seen.size,cells.length);
  for(let x=-310;x<290;x+=13)for(let y=-354;y<253;y+=7)if(Math.hypot(x+19,y+54)<300)
    assert.ok(seen.has(Math.floor(x/48)+'/'+Math.floor(y/48)));
});
test('optical reach includes terrain, zoom, and the phone radius',()=>{
  const camera={position:{y:28},fov:56};
  assert.equal(fixtureView(camera,26,false).radius,300);
  assert.equal(fixtureView(camera,26,true).radius,150);
  camera.position.y=361;
  assert.equal(fixtureView(camera,26,false).radius,0);
  camera.zoom=2;
  assert.ok(fixtureView(camera,26,false).radius>150);
});
test('a late pass makes progress without publishing a half-finished cell',()=>{
  const cells=fixtureCells(0,0,300,48);
  let count=0,time=0;
  const published=[];
  const advance=stageFixtures(cells,(i,j)=>[i,j],
    near=>{published.push(near.length);assert.equal(count,near.length);},
    ()=>{count++;time+=.6;});
  assert.equal(advance(1,()=>time),false);
  assert.equal(count,2);
  assert.equal(published.length,0);
  while(!advance(1,()=>time)) assert.ok(count<cells.length);
  assert.equal(count,cells.length);
  assert.equal(published[0],6);
  assert.equal(published.at(-1),cells.length);
  assert.equal(new Set(published).size,published.length);
});
