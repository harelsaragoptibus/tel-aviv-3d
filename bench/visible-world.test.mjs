import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Object3D } from 'three';
import { visibleWorld } from '../visible-world.mjs';

test('main view keeps draw order, object identity and parents while skipping hidden subtrees',()=>{
  const w=new Group(), a=new Object3D(), b=new Group(), c=new Object3D(), child=new Object3D();
  w.add(a,b,c); b.add(child);
  const all=w.children;
  let updates=0;
  const update=b.updateMatrixWorld;
  b.updateMatrixWorld=function(force){ updates++; update.call(this,force); };
  const render=visibleWorld(w,()=>{
    for(const m of w.children)assert.equal(m.parent,w);
    w.updateMatrixWorld();
    return w.children.map(o=>o.id);
  });
  for(let i=0;i<10;i++){
    b.position.x=i;
    b.visible=!!(i%2);
    assert.deepEqual(render(),b.visible?[a.id,b.id,c.id]:[a.id,c.id]);
    assert.equal(w.children,all);
    if(b.visible) assert.equal(child.matrixWorld.elements[12],i);
  }
  assert.equal(updates,5);
  assert.equal(w.getObjectById(child.id),child);
});

test('render failure and recursive draw cannot leave a filtered parent list',()=>{
  const world=new Group(), a=new Object3D(), b=new Object3D();
  world.add(a,b);
  b.visible=false;
  let fail=true,inside=false;
  const draw=visibleWorld(world,()=>{
    if(!inside){
      inside=true;
      try{return draw()}finally{inside=false}
    }
    if(fail)throw Error('driver failed');
    return world.children.length;
  });
  const all=world.children;
  assert.throws(draw,/driver failed/);
  assert.equal(all, world.children);
  world.remove(a);
  world.add(new Object3D());
  fail=false;
  assert.equal(draw(),1);
  assert.equal(world.children.length,2);
  b.visible=true;
  assert.equal(draw(),2);
});

test('an occluded building is restored in time for the shadow map',()=>{
  const world=new Group(), occluder=new Object3D(), hidden=new Object3D(), absent=new Object3D();
  world.add(occluder,hidden,absent);
  absent.visible=false;
  const all=world.children, ids=()=>world.children.filter(m=>m.visible).map(m=>m.id);
  const draw=visibleWorld(world,()=>{
    assert.deepEqual(ids(),[occluder.id]);
    hidden.visible=true;
    assert.deepEqual(ids(),[occluder.id,hidden.id]);
  });
  draw(()=>{
    assert.equal(world.children,all);
    hidden.visible=false;
  });
  assert.throws(()=>draw(()=>{throw Error('occlusion')}),/occlusion/);
  assert.equal(world.children,all);
});
