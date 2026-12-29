import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {warmGPU} from '../gpu-warmup.mjs';

test('preview binds a snapshot of reflected links, restoring the previous program across yields', async t => {
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(), sun=new T.DirectionalLight();
  const log=[], original={}, other={};
  function link(id) {
    return {usedTimes:1,program:{id},
      getUniforms(){log.push('uniform'+id);},getAttributes(){log.push('attribute'+id);}};
  }
  const programs=[link(1),link(2),link(3)];
  let retired=false, current=original, target=null;
  const gl={CURRENT_PROGRAM:42,getParameter(key){assert.equal(key,42);return current;},
    isProgram:p=>p===original || p===other};
  const renderer={shadowMap:{},info:{programs},getContext:()=>gl,
    getRenderTarget(){return target;},setRenderTarget(v){target=v;},
    state:{useProgram(p){
      assert.equal(target,null);
      current=p;
      if (!p?.id) return;
      log.push('use'+p.id);
      clock+=5;
    }}};
  function tick() {
    assert.equal(current,retired?other:original);
    if (retired || !log.includes('use1')) return;
    retired=true;
    current=other;
    programs[1].usedTimes=0;
    programs[1].program=null;
    programs.splice(1,1,link(4));
  }
  await warmGPU(renderer,scene,camera,sun,{SW:{}},tick,[]);
  assert.equal(current,other);
  assert.deepEqual(log,['uniform1','attribute1','uniform2','attribute2','uniform3','attribute3','use1','use3']);
  log.length=0;
  await warmGPU(renderer,scene,camera,sun,null,tick,[]);
  assert.deepEqual(log,[]);
});

test('a temporary vehicle caster cannot publish map, colour, parent or draw state even on render failure',async()=>{
  for (const fail of [false,true]) {
    const scene=new T.Scene(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
    const body=new T.MeshStandardMaterial({side:T.DoubleSide});
    const m=new T.InstancedMesh(undefined,body,2);
    m.userData.deferredSkin=true;
    m.visible=false;
    m.setColorAt(0,new T.Color(0xffffff));
    m.castShadow=true;
    const wall=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    wall.frustumCulled=false;
    wall.castShadow=true;
    scene.add(m,sun,wall);
    const initial=[...scene.children], original=new T.WebGLRenderTarget(4,4);
    let target=original, visits=0, disposals=0;
    const renderer={
      getRenderTarget:()=>target,setRenderTarget:v=>{target=v;},
      shadowMap:{enabled:true,autoUpdate:false},info:{programs:[]},
      compile(){},async compileAsync(){},render(stage){
        if (!renderer.shadowMap.autoUpdate) return;
        const proxy=stage.children.find(o=>o.isInstancedMesh);
        assert.ok(proxy && proxy!==m && proxy.material===body);
        assert.ok(proxy.castShadow && proxy.visible && proxy.instanceColor);
        assert.equal(proxy.count,0);
        assert.equal(proxy.geometry.drawRange.count,0);
        assert.equal(proxy.material.map.colorSpace,T.SRGBColorSpace);
        for (const o of [proxy,proxy.geometry,body.map]) o.addEventListener('dispose',()=>disposals++);
        visits++;
        if (fail) throw Error('mock shadow failure');
      }
    };
    const run=warmGPU(renderer,scene,camera,sun,{SW:{}},()=>{},[]);
    if(fail) await assert.rejects(run,/mock shadow failure/);
    else await run;
    assert.equal(visits,1);
    assert.equal(disposals,3);
    assert.equal(body.map,null);
    assert.equal(m.visible,false);
    assert.equal(m.count,2);
    assert.equal(wall.geometry.drawRange.count,Infinity);
    assert.ok(scene.children.every((q,i)=>q===initial[i]) && initial.length===scene.children.length);
    assert.ok(target===original && !renderer.shadowMap.autoUpdate);
  }
});
