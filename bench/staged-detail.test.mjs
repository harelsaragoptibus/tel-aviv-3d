import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createTowers } from '../towers.js';
import { createHuts } from '../huts.js';
import { tilePrograms, warmGPU, warmRest } from '../gpu-warmup.mjs';

const pts = [[30,20],[34,20],[34,23],[30,23]];
const hut = { i:43, cx:32, cy:21.5, h:3.1, kit:'kiosk', pts, hl:3.25 };
const context = () => {
  let clock = 0;
  return { world:new T.Group(), Lit:T.MeshStandardMaterial, lowq:false, grain:mat => mat,
    inFootprint:() => false, gap:() => 2, level:() => 0, roadAt:() => null,
    // Each checkpoint consumes one complete tick.
    now:() => clock += 3 };
};
function verifyBounds(g) {
  const original = g.boundingSphere.clone(), box = g.boundingBox.clone();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  assert.ok(g.boundingSphere.equals(original));
  assert.ok(g.boundingBox.equals(box));
  assert.equal(g.attributes.position.count,g.attributes.aLift.count);
  for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
}
function complete(item, world) {
  for (let i = 0; i < 300; i++) {
    item.tick(32,22,true);
    if (world.children.length) return;
  }
  assert.fail('missing detail');
}

test('tower detail can cancel, resumes while stationary and publishes glass and solids together', () => {
  const ctx = context(), {world} = ctx;
  const skin = {f:3, l:3, c:3, p:.12, k:1, n:.15, r:0, o:1.25, w:'#eeeeee', a:'#848288'};
  const list = [{cx:32,cy:22,h:36,hl:1.5,vols:[{pts,y0:0,y1:36,sk:0,skE:[0,1,0,1]}]}];
  const towers = createTowers({...ctx, list, tab:{real:i => i ? {...skin, r:2} : skin}});
  towers.tick(32,22,true);
  assert.equal(towers.count(),0);
  towers.tick(2000,22,true);
  assert.equal(world.children.length,0);
  complete(towers,world);
  assert.equal(towers.count(),1);
  assert.equal(world.children.length,2);
  assert.equal(world.children[0].castShadow,true);
  assert.equal(world.children[1].material.transparent,true);
  for (const m of world.children) {
    const g = m.geometry;
    verifyBounds(g);
    assert.ok(g.attributes.aLift.array.every(y => y === 1.5));
    const normals = g.attributes.normal.array.slice();
    g.computeVertexNormals();
    assert.deepEqual(g.attributes.normal.array,normals);
  }
  towers.tick(32,22,false);
  assert.ok(world.children.every(m => !m.visible));
  towers.tick(32,22,true);
  assert.equal(world.children.length,2);
  assert.ok(world.children.every(m => m.visible));
});

test('a kiosk never appears half-built, keeps its terrain and glows at night', () => {
  const ctx = context(), huts = createHuts(ctx,[hut]), {world} = ctx;
  huts.tick(32,22,true);
  assert.equal(huts.stats().built,0);
  huts.tick(2000,22,false);
  assert.equal(world.children.length,0);
  complete(huts,world);
  assert.equal(huts.stats().bad,0);
  assert.equal(huts.stats().built,1);
  const [walls,lights] = world.children[0].children;
  assert.ok(walls.castShadow && !lights.castShadow);
  verifyBounds(walls.geometry); verifyBounds(lights.geometry);
  const lift = walls.geometry.attributes.aLift.array;
  assert.ok(lift.some(h => h === 0)); // pavement stools
  assert.ok(lift.some(h => h === hut.hl));
  assert.ok(lights.geometry.attributes.aLift.array.every(h => h === hut.hl));
  huts.night(.5);
  assert.equal(lights.material.emissiveIntensity,.8);
  huts.tick(2000,22,false);
  assert.equal(world.children[0].visible,false);
  huts.tick(32,22,false);
  assert.equal(world.children[0].visible,true);
  assert.equal(huts.buildAll().built,1);
});

test('hut survey levels stay separate within a cell, including disposal and a partial buildAll', () => {
  const ctx = context(), {world} = ctx;
  const list = ['hut','sub','guard','lean','toilet'].map((kit,i) => ({...hut, kit, hl:i, cx:32+i*8,
    pts:pts.map(([x,y]) => [x+i*8,y])}));
  const huts = createHuts(ctx,list);
  huts.tick(32,22,true);
  assert.equal(huts.stats().built,0);
  assert.deepEqual(huts.buildAll(),{kinds:{hut:1,sub:1,guard:1,lean:1,toilet:1},bad:0,built:1,cells:1});
  const [walls] = world.children[0].children;
  verifyBounds(walls.geometry);
  const {position,aLift} = walls.geometry.attributes;
  for (let i=0; i<position.count; i++) assert.equal(aLift.getX(i),Math.round((position.getX(i)-32)/8) || 0);
  let disposed = 0;
  walls.geometry.addEventListener('dispose', () => disposed++);
  huts.tick(1250,22,false);
  assert.equal(disposed,1);
  assert.equal(world.children.length,0);
});

test('an unloaded bridge surface can link without retaining or changing a stream page', async () => {
  const scene = new T.Scene(), group = new T.Group(), page = new T.Mesh(), eye = new T.Camera();
  group.userData.bridge = 'soil';
  page.geometry = null;
  scene.add(group); group.add(page);
  const head = { hidden:false }, original = {}, stage = {};
  let active = original, calls = 0;
  const renderer = {
    getRenderTarget:() => active, setRenderTarget:t => {active=t;},
    compile(batch,camera,destination) {
      assert.equal(camera,eye);
      assert.equal(active,stage);
      assert.equal(destination,scene);
      const [leaf] = batch.children;
      assert.equal(leaf.material,page.material);
      assert.ok(leaf.geometry.isBufferGeometry);
      calls++;
    }
  };
  const before = globalThis.document;
  globalThis.document = head;
  try {
    await warmRest(renderer,scene,eye,() => stage,0);
    assert.equal(calls,1);
    assert.equal(active,original);
    assert.equal(page.geometry,null);
    assert.equal(page.parent,group);
  } finally {
    if (before) globalThis.document = before;
    else delete globalThis.document;
  }
});

test('late kerbs, dormant pads and signal lenses link without synchronous readback', async () => {
  const scene = new T.Scene(), camera = new T.Camera();
  const rubber = new T.MeshStandardMaterial({vertexColors:true});
  rubber.customProgramCacheKey = () => 'rubber';
  const pad = new T.InstancedMesh(undefined, rubber, 1);
  pad.setColorAt(0, new T.Color(0xffffff));
  pad.userData.kind = 'furniture';
  pad.count = 0;
  pad.visible = false;
  scene.add(pad);
  const backing = new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
  const glass = new T.MeshBasicMaterial({toneMapped:false});
  const lens = new T.InstancedMesh(new T.CircleGeometry(.093,12),glass,640);
  lens.count = 0;
  lens.setColorAt(0,new T.Color());
  scene.add(lens);
  const kerb = new T.MeshStandardMaterial(), dropped = new T.MeshStandardMaterial();
  const target = {}, original = {}, properties = new Map(), order = [];
  let live = original;
  const renderer = {
    properties, getRenderTarget:() => live, setRenderTarget:t => {live=t;},
    compile(batch) {
      const [mesh] = batch.children, mat = mesh.material;
      assert.equal(live,target);
      if (mat === rubber) {
        assert.equal(mesh,pad);
        assert.ok(mesh.instanceColor);
      }
      const p = {
        program:{}, usedTimes:1,
        getUniforms() { assert.equal(live,original); order.push(mat); },
        getAttributes() { assert.equal(live,original); order.push(mat); },
      };
      properties.set(mat,{currentProgram:p});
      if (mat === dropped) queueMicrotask(() => { p.program = undefined; });
    }
  };
  const before = globalThis.document;
  globalThis.document = {hidden:false};
  try {
    assert.equal(await warmRest(renderer,scene,camera,() => target,0,[kerb,backing,dropped]),5);
    assert.deepEqual([...properties.keys()],[kerb,backing,dropped,rubber,glass]);
    assert.deepEqual(order,[]);
    assert.equal(pad.parent,scene);
    assert.equal(pad.visible,false);
    assert.equal(await warmRest(renderer,scene,camera,() => target,0,[kerb]),0);
  } finally {
    if (before) globalThis.document = before;
    else delete globalThis.document;
  }
});

test('local light accumulation and finish use the preview target with an independent unlit scene', async t => {
  const oldLocation = globalThis.location;
  globalThis.location = {search:''};
  t.after(() => {
    if (oldLocation === undefined) delete globalThis.location;
    else globalThis.location = oldLocation;
  });
  const {createPlace} = await import('../place.js?v=141');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), sun = new T.DirectionalLight();
  scene.add(sun);
  scene.environment = new T.Texture();
  scene.fog = new T.Fog(0,0,500);
  const original = {}, links = [];
  const glass = new T.MeshStandardMaterial({transparent:true,side:T.DoubleSide});
  const page = new T.InstancedMesh(undefined,glass,8);
  page.userData.deferredSkin = true;
  page.visible = false;
  let active = original, submissions = 0;
  const renderer = {shadowMap:{render(){}}, info:{programs:[]},
    getRenderTarget:() => active, setRenderTarget:value => {active=value;},
    compile(batch,eye,dest) {
      assert.equal(dest,scene);
      assert.equal(eye,camera);
      assert.equal(active.width,1);
      assert.equal(batch.children[0].material,glass);
      assert.equal(glass.map.colorSpace,T.SRGBColorSpace);
      for (const face of ['back','front']) renderer.info.programs.push({
        program:{}, usedTimes:1,
        getUniforms(){ assert.equal(active,original);assert.equal(glass.map,null);links.push(face); },
        getAttributes(){},
      });
    },
    async compileAsync(batch,eye,dest=batch) {
      submissions++;
      assert.equal(eye,camera);
      assert.equal(active.width,1);
      assert.equal(active.height,1);
      assert.equal(dest.environment,null);
      assert.equal(dest.fog,null);
      assert.deepEqual(batch.children.map(m=>m.material),place.prewarm);
      assert.deepEqual(place.prewarm.map(mat=>mat.transparent),[true,false]);
      for (const mat of place.prewarm) renderer.info.programs.push({
        program:{}, usedTimes:1,
        getUniforms(){assert.equal(active,original);links.push(mat);}, getAttributes(){},
      });
    },
  };
  const place = createPlace(renderer,{sun}), tick = () => assert.equal(active,original);
  for (const post of [null,{SW:{place:0},place},{SW:{place:1},place}]) {
    if (post?.SW?.place) scene.add(page);
    await warmGPU(renderer,scene,camera,sun,post,tick,[]);
    assert.equal(active,original);
  }
  assert.equal(submissions,1);
  assert.deepEqual(links,[...place.prewarm,'back','front']);
  assert.equal(await warmRest(renderer,scene,camera,() => original,0,[],tick),0);
  assert.equal(place.k(),-1);
});

test('the two local light programs bind during preview, restore state and skip retired links', async () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), sun = new T.DirectionalLight();
  scene.add(sun);
  const mats=[new T.ShaderMaterial(),new T.ShaderMaterial()];
  const post={SW:{place:1},place:{prewarm:mats}};
  for(const mode of ['ok','failed','retired','deleted','empty']){
    const active=mode==='empty'?null:{}, original={}, programs=[], order=[];
    let target=original, current=active;
    const gl = {CURRENT_PROGRAM:42,
      getParameter(key){assert.equal(key,42);return current;},
      isProgram(p){assert.equal(p,active);return mode!=='deleted';}};
    const renderer = {
      getContext:()=>gl, getRenderTarget:()=>target, setRenderTarget:t=>{target=t;},
      shadowMap:{render(){}}, info:{programs},
      async compileAsync(batch) {
        for(const [i,mesh] of batch.children.entries()){
          assert.equal(mesh.material,mats[i]);
          programs.push({program:{id:i},usedTimes:mode==='retired'&&i===0?0:1,
            getUniforms(){order.push('uniform'+i);}, getAttributes(){order.push('attrs'+i);}});
        }
      },
      properties:{get:mat=>({currentProgram:programs[mats.indexOf(mat)]})},
      state:{useProgram(p){
        assert.equal(target,original);
        order.push('use'+(p?.id??'restore'));
        current=p;
        if(p?.id===1&&mode==='failed')throw Error('binding failed');
      }},
    };
    const warm=warmGPU(renderer,scene,camera,sun,post,()=>{},[]);
    if(mode==='failed')await assert.rejects(warm,/binding failed/);
    else await warm;
    assert.equal(current,mode==='deleted'?null:active);
    assert.equal(target,original);
    assert.deepEqual(order,mode==='retired'?
      ['uniform1','attrs1','use1','userestore']:
      ['uniform0','attrs0','uniform1','attrs1','use0','use1','userestore']);
  }
});

test('temporary ground programs retire only after each live terrain shader acquires its variant', async () => {
  const make = (key='gndtile22') => {
    const mat = new T.MeshStandardMaterial();
    mat.customProgramCacheKey = () => key;
    return mat;
  };
  const levels = {cut(mat){
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '|two levels';
  }};
  for(const first of [0,1]){
    const held = tilePrograms(make,levels), seeds = Array.from(held.materials());
    assert.equal(seeds.length,2);
    const disposed = [];
    seeds.forEach((m,i)=>{
      assert.equal(m.map,null);
      m.addEventListener('dispose',()=>disposed.push(i));
      held.linked(m); // Submitting a placeholder is not a real handoff.
    });
    const live = [make(),make()];
    levels.cut(live[1]);
    held.linked(make('gndtile21'));
    assert.deepEqual(Array.from(held.materials()),seeds);
    held.linked(live[first]);
    held.linked(live[first]);
    assert.deepEqual(disposed,[]);
    await Promise.resolve();
    assert.deepEqual(disposed,[first]);
    assert.deepEqual(Array.from(held.materials()),[seeds[1-first]]);
    held.linked(live[1-first]);
    await Promise.resolve();
    assert.deepEqual(disposed,[first,1-first]);
    assert.deepEqual(Array.from(held.materials()),[]);
    held.dispose();
    assert.deepEqual(disposed,[first,1-first]);
  }
  const unused = tilePrograms(make,null);
  const [town] = unused.materials();
  let calls = 0;
  town.addEventListener('dispose',()=>calls++);
  unused.dispose();
  unused.dispose();
  assert.equal(calls,1);
});

test('double sided version updates do not repeat the late program submission', async () => {
  const scene = new T.Scene(), camera = new T.Camera(), original = {};
  const mat = new T.MeshStandardMaterial({transparent:true,side:T.DoubleSide});
  scene.add(new T.Mesh(new T.PlaneGeometry(),mat));
  let calls = 0;
  const renderer = {
    getRenderTarget:()=>original, setRenderTarget(){},
    compile(batch) {
      assert.equal(batch.children[0].material,mat);
      mat.needsUpdate = true;
      mat.needsUpdate = true;
      calls++;
    },
  };
  const link = () => warmRest(renderer,scene,camera,()=>original,0,[],async()=>{});
  assert.equal(await link(),1);
  assert.equal(await link(),0);
  mat.needsUpdate = true;
  assert.equal(await link(),1);
  assert.equal(await link(),0);
  assert.equal(calls,2);
});
