import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {walkwayClearance} from '../walkway-clearance.mjs';
import {observePalms} from '../avenue-palms.mjs';
import {sightings} from '../palm-sightings.mjs';
import {KIND,oldModel} from '../trees.js';
import {growTree,grows,FORMS} from '../grow.js';
import {prepareGrounds} from '../grounds.js';

test('the median path follows the taper, joins, end caps and fixture radius',()=>{
  const c=walkwayClearance();
  assert.equal(c.has(0,0),false);
  c.add({x:-51,y:0},{x:-11,y:0},2.3,1.5);
  c.add({x:-11,y:0},{x:-11,y:81},1.5);
  assert.equal(c.has(-48,2.23,0),true);
  assert.equal(c.has(-31,1.89,0),true);
  assert.equal(c.has(-31,1.91,0),false);
  assert.equal(c.has(-31,2.22,.4),true);
  assert.equal(c.has(-31,2.32,.4),false);
  assert.equal(c.has(-51.5,2.8,.6),false);
  assert.equal(c.has(-51.5,2.8,.8),true);
  assert.equal(c.has(-10,81.5,.51),true);
  assert.equal(c.has(-11,84.01,3),false);
  assert.equal(c.has(-9.55,44,0),true);
  assert.equal(c.has(-11,107,28),true);
});

test('the palm interpretation is keyed to unclassified crowns and preserves surveyed trees and ordering',async()=>{
  const read=s=>readFileSync(new URL('../'+s,import.meta.url));
  const binary=s=>Uint8Array.from(read(s+'.bin')).buffer;
  const D={pools:{},treeFix:binary('treefix'),groundTrees:binary('groundtrees'),
    trees:Uint8Array.from(Buffer.from(read('trees.b64.txt').toString(),'base64')).buffer};
  for(const k of ['meta','areas','grounds','fixes'])D[k]=JSON.parse(read(k+'.json'));
  const apply=prepareGrounds(D);
  await apply(()=>{});
  const a=new DataView(D.trees),n=a.getUint32(0,true);
  assert.equal(new Set(sightings.map(([x,y])=>x*65536+y)).size,408);
  assert.deepEqual(observePalms(D),{aerial:407,streets:56,added:25,unmatched:0});
  const b=new DataView(D.trees);
  assert.equal(b.getUint32(0,true),n+25);
  let different=0;
  for(let i=0;i<n;i++){
    const p=4+i*8;
    if(a.getUint32(p)===b.getUint32(p)&&a.getUint32(p+4)===b.getUint32(p+4))continue;
    different++;
    assert.ok([4,6].includes(a.getUint8(p+5)));
    assert.equal(b.getUint8(p+5),7);
    assert.ok(b.getUint8(p+4)<KIND.length);
  }
  assert.equal(different,463);
});

test('all weights of the short fan have leaves, a grounded trunk and finite normals',()=>{
  assert.ok(grows(28));
  const geometry=[oldModel(28,0),oldModel(28,1)];
  for(let f=0;f<FORMS;f++){
    const tree=growTree(28,f);
    let g;
    do {g=tree.next();}while(!g.done);
    assert.equal(g.value.length,3);
    geometry.push(...g.value);
  }
  for(const g of geometry){
    for(const k of ['position','normal','uv'])assert.ok(g.attributes[k].array.every(Number.isFinite));
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y<=.02 && g.boundingBox.min.y>=-.08);
    assert.ok(g.boundingBox.max.y>4 && g.boundingBox.max.y<7);
    g.dispose();
  }
});
