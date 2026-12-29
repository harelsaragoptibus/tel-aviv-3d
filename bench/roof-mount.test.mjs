import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRooftops} from '../rooftops.js';
import {roofSeat} from '../roof-mount.mjs';

async function field(lowq) {
  const world=new THREE.Group(),chunks=[];
  const b={i:0,pts:[[-9,-8],[9,-8],[9,8],[-9,8]],cx:0,cy:0,hl:29.375,h:18,
    roofY:17.2,floors:5,style:3,hot:[[-4,2,0,203]],year:1962};
  const setup=await createRooftops({list:[b],world,lowq,grain:m=>m,Lit:THREE.MeshStandardMaterial,
    pitched:new Set(),tiled:()=>false,rooms:[[2,17.2,0,3,0,2.5,0]],
    heaters:[[-4,17.2,2,0,203,0]],plant:[],wall:()=>[.58,.58,.57],
    tick:()=>{},chunked:m=>{chunks.push(m);return [m];}});
  return {setup,b,chunks,world};
}

test('every roof item uses the level of the same hilltop building through detail changes',async()=>{
  const {setup,b,chunks,world}=await field(false);
  const check=m=>{
    const buf=m.instanceMatrix.array;
    for(let i=0;i<m.count;i++)assert.ok(Math.abs(buf[i*16+3]*1e6-b.hl)<.00001);
  };
  assert.equal(chunks.length,2);
  for(const q of chunks)check(q);
  const eye=new THREE.Vector3(1,22,-7);
  for(let i=0;i<4;i++)setup.tick(eye,true);
  for(const k of ['heat','room','para','pipe'])assert.ok(setup.meshes[k].count>0,k);
  for(const q of world.children)check(q);
  const contacts=world.children.filter(m=>m.material.transparent);
  assert.equal(contacts.length,2);
  assert.ok(contacts.every(m=>m.visible&&m.count===1));
  setup.tick(eye,false);
  assert.ok(contacts.every(m=>!m.visible));
  setup.tick(new THREE.Vector3(1,165,-7),true);
  assert.equal(setup.meshes.heat.count,0);
  assert.equal(setup.meshes.room.count,0);
  assert.ok(roofSeat({})>0&&roofSeat({})<1e-10);
});

test('phone shares the roof plans and has compact far shapes without another detail pass',async()=>{
  const {chunks,setup,world}=await field(true);
  assert.equal(world.children.length,0);
  assert.equal(setup.stat.imageUnits,1);
  assert.equal(setup.stat.rooms,1);
  const H=chunks[0].userData.collectors,S=chunks[1].userData.stairRooms;
  for(const [lod,n] of [[H,8],[S,10]]){
    assert.equal(lod.distant.index.count,n*3);
    assert.ok(lod.distant.index.count<lod.far.index.count*.5);
  }
  assert.equal(S.distant.attributes.aOff.count,S.distant.attributes.position.count);
});
