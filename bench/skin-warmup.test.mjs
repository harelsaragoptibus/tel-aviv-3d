import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { WebGLUniforms } from 'three/src/renderers/webgl/WebGLUniforms.js';
import { warmModels, warmRest } from '../gpu-warmup.mjs';
import { createStreetLife } from '../streetlife.js';
import { createLife } from '../life.js';
import { finishU } from '../car-finish.js?v=141';

// Stop at the normal yield immediately after the pose models have been
// installed. No street, traffic graph, network or DOM is needed here.
async function people() {
  const world = new T.Group(), persons = [], done = new Error('poses installed');
  const models = { vehicles:[], avatars:[], person(m) { persons.push(m); } };
  const ctx = { world, Lit:T.MeshStandardMaterial, models, roads:[], areas:[],
    assets:{ ch:[], ph:Array.from({length:8}, () => ({dur:1,h:1.8})) },
    yieldBatch() { if (models.avatars.length === 8) throw done; } };
  const ink = finishU.uCarInk.value;
  finishU.uCarInk.value = new T.Texture();
  try {
    const { kit } = await createStreetLife(ctx);
    await assert.rejects(createLife({ ...ctx, kit, city:{},
      assets:[Array.from({length:8}, () => ({})), {}] }), e => e === done);
  } finally { finishU.uCarInk.value = ink; }
  assert.equal(persons.length, 16);
  return persons;
}

const cloth = [
  [.441,.028,.030,.27,.50], [.081,.008,.008,.27,.50],
  [.202,.045,.022,.27,.50], [.256,.180,.300,.27,.50],
  [.378,.250,.028,.43,.60], [.019,.140,.010,.43,.60],
  [.087,.110,.300,.43,.60], [.130,.170,.040,.43,.86],
];

test('desktop prelinks dormant skins once, restoring all materials before binding and eviction', async () => {
  const scene = new T.Scene(), eye = new T.PerspectiveCamera(), sun = new T.DirectionalLight();
  const fog = scene.fog = new T.Fog(0xcccccc,1,500);
  scene.add(sun);
  const models = await people();
  for (const key of ['paint','paint','moving','glass','binding','evicted','gone','resident']) {
    const mat = new T.MeshStandardMaterial({side:T.DoubleSide,transparent:key === 'glass'});
    mat.customProgramCacheKey = () => key;
    if (key === 'resident') mat.map = new T.Texture();
    models.push(new T.InstancedMesh(undefined,mat,2));
  }
  for (const m of models) {
    m.visible = false;
    m.userData.deferredSkin = true;
    scene.add(m);
  }
  const active = new T.Texture(), original = {}, target = {}, programs = new WeakMap();
  const calls = [], reflected = [], restored = [];
  let live = original;
  const renderer = {
    shadowMap:{enabled:true,type:T.PCFShadowMap}, properties:programs,
    getRenderTarget:() => live, setRenderTarget:t => {live=t;},
    compile(batch,camera,dest) {
      const [m] = batch.children, mat = m.material, key = mat.customProgramCacheKey();
      calls.push(key);
      assert.equal(camera,eye); assert.equal(live,target);
      assert.ok(m.instanceMatrix && !m.geometry.attributes.position);
      assert.equal(mat.map.colorSpace,T.SRGBColorSpace);
      assert.equal(mat.map.image,null);
      if (mat.isMeshDepthMaterial) {
        assert.equal(dest.fog,null);
        assert.deepEqual(dest.children,[sun]);
        assert.equal(mat.side,T.DoubleSide); assert.equal(mat.alphaTest,.45);
      } else assert.equal(dest.fog,fog);
      const links = new Map();
      for (const face of (mat.transparent ? [T.BackSide,T.FrontSide] : [mat.side])) {
        links.set(face,{ program:{}, usedTimes:1,
          getUniforms() { assert.equal(live,original); assert.equal(mat.map,null); },
          getAttributes() { reflected.push(key); },
        });
      }
      programs.set(mat,{programs:links});
      queueMicrotask(() => {
        assert.equal(live,original);
        assert.equal(mat.map,null);
        assert.equal(mat.side,mat.isMeshDepthMaterial ? T.FrontSide : T.DoubleSide);
        assert.equal(batch.children.length,0);
        if (key === 'binding') mat.map = active;
        if (key === 'evicted') programs.delete(mat);
        if (key === 'gone') for (const p of links.values()) p.usedTimes = 0;
        restored.push(key);
      });
    }
  };
  const before = globalThis.document;
  globalThis.document = {hidden:false};
  try {
    const count = await warmRest(renderer,scene,eye,() => target,0);
    assert.equal(count,10);
    assert.deepEqual(calls,['walk','walkd','pose','posed','paint','moving','glass','binding','evicted','gone']);
    assert.deepEqual(restored,calls);
    // A late link never synchronises the active renderer for a lookup.
    // The preview batch or resident warming handles that separately.
    assert.deepEqual(reflected,[]);
    assert.equal(await warmRest(renderer,scene,eye,() => target,0),0);
    assert.equal(calls.length,count);
    for (const m of models) {
      assert.equal(m.parent,scene);
      assert.equal(m.visible,false);
      const key = m.material.customProgramCacheKey();
      if (key === 'binding') assert.equal(m.material.map,active);
      else if (key !== 'resident') assert.equal(m.material.map,null);
    }
  } finally {
    if (before) globalThis.document = before;
    else delete globalThis.document;
  }
});

// Exercise Three's actual uniform cache, including the case where changing a
// material uploads a different sampler while the GL program stays bound.
function link(sh, walk, depth) {
  const attrs = [['uVat',0x8b5e], ...walk ? [['uF0',0x1406],['uPiv[0]',0x8b51,4]] : [],
    ...depth ? [] : [['uClothRef',0x8b52], ['uSleeve',0x8b50]]];
  const state = {};
  const gl = {
    getProgramParameter:() => attrs.length,
    getActiveUniform(_,i) { const [name,type,size=1]=attrs[i]; return {name,type,size}; },
    getUniformLocation:(_,name) => name,
    uniform1i:(key,v) => state[key] = v, uniform1f:(key,v) => state[key] = v,
    uniform3fv:(key,v) => state[key] = [...v],
    uniform2f:(key,...v) => state[key] = v, uniform4f:(key,...v) => state[key] = v,
  };
  const uniforms = new WebGLUniforms(gl, {}), textures = {
    allocateTextureUnit:() => 0, setTexture2D:t => state.vat = t,
  };
  return { vertex:sh.vertexShader, fragment:sh.fragmentShader, upload(values) {
    WebGLUniforms.upload(gl,uniforms.seq,values,textures);
    return state;
  } };
}

test('all eight walkers and poses keep their uniforms in color, shadow and reflected views', async () => {
  const bodies = await people(), programs = new Map();
  const draws = bodies.map((m,k) => {
    m.userData.animation.value = new T.Texture();
    const walk = k < 8;
    if (walk) {
      m.userData.arm.uF0.value = k;
      m.userData.arm.uPiv.value[0].set(k,2,3);
    }
    return [m.material, m.customDepthMaterial].map((mat,d) => {
      const source = d ? T.ShaderLib.depth : T.ShaderLib.standard;
      const sh = { uniforms:{}, vertexShader:source.vertexShader, fragmentShader:source.fragmentShader };
      mat.onBeforeCompile(sh);
      const key = mat.customProgramCacheKey();
      assert.equal(key, (walk ? 'walk' : 'pose') + (d ? 'd' : ''));
      if (!programs.has(key)) programs.set(key,link(sh,walk,d));
      const p = programs.get(key);
      assert.equal(p.vertex,sh.vertexShader);
      assert.equal(p.fragment,sh.fragmentShader);
      assert.equal(sh.uniforms.uVat,m.userData.animation);
      assert.equal(!!sh.uniforms.uClothRef,!d);
      assert.equal(!!sh.uniforms.uSleeve,!d);
      if (!d) assert.ok(sh.vertexShader.includes(walk ? 'vWear = aCyc.z' : 'vWear = aRow.w'));
      return () => {
        const state = p.upload(sh.uniforms);
        assert.equal(state.vat,m.userData.animation.value);
        if (walk) {
          assert.equal(state.uF0,k);
          assert.deepEqual(state['uPiv[0]'].slice(0,3),[k,2,3]);
        }
        if (!d) {
          const i = k % 8, [shirt,trousers,hair,lo,hi] = cloth[i];
          assert.deepEqual(state.uClothRef,[shirt,trousers,hair,i]);
          assert.deepEqual(state.uSleeve,[lo,hi]);
        }
      };
    });
  });
  assert.equal(programs.size,4);
  for (const order of [draws, draws.slice().reverse(), draws.slice(5).concat(draws.slice(0,5))]) {
    for (const [,shadow] of order) shadow();
    for (const [color] of order) color();
    for (const [reflect] of order.slice().reverse()) reflect();
    for (const m of bodies) m.userData.animation.value = new T.Texture();
  }
});

for (const post of [false,true]) test('resident programs include shadows and both glass faces, post='+post, async () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), sun = new T.DirectionalLight();
  scene.fog = new T.Fog(0x222222,1,1000);
  scene.environment = new T.Texture();
  const mesh = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    side:T.DoubleSide, map:new T.Texture(), alphaTest:.45 }),2);
  const glass = new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({transparent:true,side:T.DoubleSide}));
  mesh.setColorAt(0,new T.Color());
  mesh.customDepthMaterial = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  mesh.castShadow = sun.castShadow = true;
  scene.add(sun,mesh,glass);
  const original = {}, material = mesh.material, properties = new WeakMap(), seen = [];
  const program = name => ({ program:{}, usedTimes:1, getUniforms(){seen.push(name);}, getAttributes(){} });
  const body = program('body'), front = program('front'), back = program('back'), depth = program('depth');
  const old = program('evicted');
  let target=original, yields=0;
  const renderer = {
    shadowMap:{enabled:true,type:T.PCFSoftShadowMap},
    getRenderTarget:() => target, setRenderTarget:t => {target=t;}, properties,
    async compileAsync(group,eye,dest) {
      assert.equal(eye,camera);
      if (dest === scene) {
        assert.equal(post ? target.width : target,post ? 1 : null);
        assert.deepEqual(group.children,[mesh,glass]);
        properties.set(material,{currentProgram:body,programs:new Map([[0,body],[1,old]])});
        properties.set(glass.material,{currentProgram:front,programs:new Map([[0,back],[1,front],[2,body]])});
      } else {
        assert.equal(target.width,1);
        assert.equal(dest.fog,null);
        assert.equal(dest.environment,null);
        assert.deepEqual(dest.children,[sun]);
        const [m]=group.children;
        assert.equal(m.material,mesh.customDepthMaterial);
        assert.equal(m.material.map,material.map);
        assert.equal(m.material.side,T.DoubleSide);
        assert.equal(m.material.alphaTest,.45);
        assert.equal(m.instanceColor,mesh.instanceColor);
        assert.equal(m.geometry,mesh.geometry);
        properties.set(m.material,{currentProgram:depth});
      }
    }
  };
  const tick = () => {
    assert.equal(target,original);
    assert.equal(mesh.material,material);
    assert.equal(mesh.parent,scene);
    assert.equal(sun.parent,scene);
    old.usedTimes = 0;
    yields++;
  };
  await warmModels(renderer,scene,camera,post,[mesh,glass],tick);
  assert.equal(yields,6);
  assert.deepEqual(seen,['body','back','front','depth']);
  renderer.compileAsync = () => { throw new Error('compile failed'); };
  await assert.rejects(warmModels(renderer,scene,camera,post,[mesh],tick),/compile failed/);
  assert.equal(target,original);
});
