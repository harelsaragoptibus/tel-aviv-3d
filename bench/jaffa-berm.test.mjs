import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color, Group, MeshStandardMaterial } from 'three';
import { closeJaffaCells, jaffaBerm } from '../jaffa-berm.mjs';
import { layStones } from '../rocks.js';
import { coastalPages } from '../coastal-pages.mjs';

const ring = JSON.parse(readFileSync(new URL('../areas.json',import.meta.url)))[2455].r[0];
const at = (x,y,h) => [x,y,h,0,[1,.6,1]];
function patch() {
  const position = [], colour = [], indices = [], cells = new Map();
  for (let j=0;j<4;j++) for (let i=0;i<6;i++) {
    const x = -4186+i*2, y = -3726+j*2, h = Math.min(2.3,i*2.3/3);
    position.push(x,h,-y);
    colour.push(.4,.37,.31);
    if (i<5 && j<3) {
      const a = i+j*6;
      indices.push(a,a+1,a+7,a,a+7,a+6);
      cells.set(a,[h,i>=3,(x+5800)/2,(y+7700)/2]);
    }
  }
  const stones = [at(-4185.7,-3724.4,1.90),at(-4182,-3723,1.1),at(-4179,-3725,2.2),at(-4250,-3724,.9)];
  return {ring,cells,position,colour,indices,stones,random:()=>.47};
}

test('Jaffa armour sits on the actual slope and preserves the surveyed crest and plan positions', () => {
  const a = patch(), original = structuredClone(a.stones);
  const fill = jaffaBerm(a);
  assert.ok(fill.length>2 && fill.every(([x,y,h,r]) => x+r<=-4180 && h>0 && h<=2.3 && r<1.5));
  assert.ok(fill.some(([x,y,h,r]) => h<r*.3));
  for (let i=0;i<a.stones.length;i++) assert.deepEqual(a.stones[i].slice(0,2),original[i].slice(0,2));
  assert.ok(a.stones[0][2]<.70);
  assert.deepEqual(a.stones.slice(1),original.slice(1));
  for (let i=0;i<a.position.length;i+=3) if (a.position[i]>=-4180) assert.equal(a.position[i+1],2.3);
  assert.deepEqual(jaffaBerm(patch()),fill);
});

test('interpolation respects the two pier polygons and keeps all recorded cells', () => {
  const spur = JSON.parse(readFileSync(new URL('../areas.json',import.meta.url)))[1021].r[0];
  const cells = new Map(), key = (i,j) => i*10007+j;
  const put = (x,y,z) => {
    const i=(x+5800)/2, j=(y+7700)/2;
    cells.set(key(i,j),[z,0,i,j]);
  };
  for (const [x,y] of [[-4184,-3726],[-4084,-3692],[-4210,-3726]]) {
    put(x-2,y,1.2); put(x+2,y,1.6); put(x,y-2,2);
  }
  const saved = structuredClone(cells);
  closeJaffaCells(cells,key,ring,spur);
  for (const [k,cell] of saved) assert.deepEqual(cells.get(k),cell);
  for (const [x,y] of [[-4184,-3726],[-4084,-3692]]) {
    const q = cells.get(key((x+5800)/2,(y+7700)/2));
    assert.ok(q && Math.abs(q[0]-1.6)<1e-7 && !q[1]);
  }
  assert.ok(!cells.has(key((-4210+5800)/2,(-3726+7700)/2)));
});

test('the isolated underwater square near the Jaffa surf has no backing above or below the waves', () => {
  const a = patch(), start = a.position.length/3;
  a.position.push(-4192,-.24,3726,-4190,-.24,3726,-4190,-.24,3724,-4192,-.24,3724);
  a.colour.push(...Array(12).fill(.15));
  a.indices.push(start,start+1,start+2,start,start+2,start+3);
  jaffaBerm(a);
  assert.ok(a.indices.every(i=>i<start));
  assert.equal(a.indices.length,3*5*6);
});

test('a missing or changed pier outline leaves the rest of the coast alone', () => {
  const a = patch(), b = patch();
  assert.deepEqual(jaffaBerm({...a,ring:[0,0,10,0,10,10]}),[]);
  assert.deepEqual(a.stones,b.stones);
  assert.deepEqual(a.position,b.position);
  assert.deepEqual(a.colour,b.colour);
});

test('the supplementary stones stay local and never instantiate the expensive close rock meshes', () => {
  const list = jaffaBerm(patch()).map(([x,y,h,r])=>[x,y,h,.3,[r,.6*r,r]]);
  for (const lowq of [false,true]) {
    const world = new Group(), chunks = coastalPages(world);
    layStones({list,colours:list.map(()=>new Color()),chunks,mat:new MeshStandardMaterial(),
      lowq,reach:120,cell:105,coarseOnly:true,seed:23});
    chunks.publish();
    let total=0;
    world.traverse(m=>{
      if (!m.geometry) return;
      total+=m.count;
      assert.equal(m.geometry.index.count/3,lowq ? 20 : 80);
    });
    assert.equal(total,list.length);
    chunks.tick(-4180,-3725,4,true);
    assert.ok(world.children.some(c=>c.visible));
    chunks.tick(-2448,-137,4,true);
    assert.ok(world.children.every(c=>!c.visible));
  }
});
