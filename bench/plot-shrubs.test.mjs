import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, MeshStandardMaterial} from 'three';
import {createEntrances, gardenBed, plotRoots} from '../entrances.js';

test('only soft surfaces support a shrub without an existing bed', () => {
  for (const k of [1,2,3,4,5,6,7,8,9,10,11]) {
    const roots = plotRoots(() => k);
    assert.equal(roots.at([1,0,0],2,3), [6,7,11].includes(k) ? 'soil' : 'skip');
  }
  for (const bad of [1,10]) {
    const roots = plotRoots(x => x > 0 ? bad : 7);
    assert.equal(roots.at([1,0,0],0,0), 'skip');
  }
  const isolated = plotRoots((x,y) => x || y ? 3 : 6);
  assert.equal(isolated.at([1,0,0],0,0), 'skip');
});

test('the full existing garden bed must belong to the same yard', () => {
  const bed = gardenBed(2,-3,.6,.8);
  const len = (a,b) => Math.hypot(bed[a]-bed[b],bed[a+2]-bed[b+2]);
  assert.ok(Math.abs(len(0,3)-1.5) < 1e-7 && Math.abs(len(3,6)-1) < 1e-7);
  for (const [a,b] of [[0,3],[3,6],[6,15],[15,0]]) for (const f of [0,.5]) {
    const x = bed[a]*(1-f)+bed[b]*f, y = -bed[a+2]*(1-f)-bed[b+2]*f;
    const roots = plotRoots((u,v) => Math.hypot(x-u,y-v) < .01 ? 3 : 9);
    assert.equal(roots.at([1,0,0],2,-3,bed),'skip');
  }
  assert.equal(plotRoots(() => 9).at([1,0,0],2,-3,bed),'bed');
});

// Exercise a whole generated plot. The fixture has a large house with
// a paved yard, no gates and a four-plant strip in front of the house.
function fixture(options = {}) {
  const plot = {i:11538,p:[[0,0],[22,0],[22,16],[0,16]],t:[1,0,0,0]};
  const b = {i:1,h:10,pts:[[2,5],[20,5],[20,16],[2,16]],cx:11,cy:10.5,
    bb:[2,5,20,16],style:2,floors:3,flags:0};
  const canvas = new Proxy({createRadialGradient:() => ({addColorStop(){}})},
    {get:(o,k) => o[k] || (() => {})});
  const previous = globalThis.document;
  globalThis.document = {createElement:() => ({getContext:() => canvas})};
  try {
    const e = createEntrances({
      world:new Group(),Lit:MeshStandardMaterial,grain:x=>x,surface:x=>x,flat:()=>{},
      data:{plots:[plot],ramps:[],barriers:[]},list:[],cells:()=>[b],
      inside:(x,y)=>x>=2 && x<20 && y>=5 && y<16,wall:()=>[.5,.5,.5],
      pave:()=>true,gap:()=>15,tree:()=>99,rail:()=>99,wet:()=>false,
      green:()=>false,stop:()=>false,plotGround:()=>9,plotWalkFree:()=>true,
      ...options
    });
    e.plot(plot);
    return (show = true) => {
      e.tick(8,1,show);
      const a = e.counts();
      return [a.shrub + a.flower,a.ground.bed,a.hedge];
    };
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
}

test('a tile arriving under a stationary camera restores just the eligible beds', () => {
  let ground = 0, version = 0;
  const render = fixture({plotGround:()=>ground,loadedTiles:()=>version});
  const [plants,vertices,hedges] = render();
  assert.equal(plants+vertices,0);
  assert.ok(hedges > 0);
  ground = 9;
  version++;
  assert.deepEqual(render(),[4,24,hedges]);
  assert.deepEqual(render(false),[0,0,0]);
  assert.deepEqual(render(),[4,24,hedges]);
});

test('bed setback includes the outer corner and keeps entrances and paths free', () => {
  const nearKerb = fixture({pave:(x,y,r)=>r<=2.89});
  assert.deepEqual(nearKerb().slice(0,2),[0,0]);
  const clear = fixture({pave:(x,y,r)=>r<=2.91});
  assert.deepEqual(clear().slice(0,2),[4,24]);
  const path = fixture({plotWalkFree:()=>false,plotGround:()=>6});
  assert.deepEqual(path().slice(0,2),[0,0]);
  const soil = fixture({plotGround:()=>7});
  assert.deepEqual(soil().slice(0,2),[4,0]);
});

test('unrelated tiles and late paving do not refresh a stationary street', () => {
  let cell = 0, version = 0, samples = 0;
  const layer = plotRoots(() => { samples++; return cell; }, () => version);
  layer.begin();
  assert.equal(layer.at([1,0,0],5,5),'wait');
  assert.equal(layer.changed(),false);
  assert.equal(samples,1);
  version++;
  assert.equal(layer.changed(),false);
  assert.equal(samples,2);
  cell = 3;
  version++;
  assert.equal(layer.changed(),false);
  assert.equal(samples,3);
  version++;
  assert.equal(layer.changed(),false);
  assert.equal(samples,3);
});
