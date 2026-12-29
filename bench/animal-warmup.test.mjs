import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { WebGLUniforms } from 'three/src/renderers/webgl/WebGLUniforms.js';
import { createFauna } from '../fauna.js';
import { createMirror } from '../mirror.js';
import { warmGPU } from '../gpu-warmup.mjs';

// Use the game's real local meshes in the same sequence as its loader.
async function animals(world) {
  const saved = globalThis.fetch;
  globalThis.fetch = async path => {
    assert.ok(['mdl/fauna.json','mdl/fauna.bin'].includes(path));
    const bytes = readFileSync(new URL('../'+path,import.meta.url));
    return {json:()=>JSON.parse(bytes),arrayBuffer:()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)};
  };
  try { return await createFauna({world,Lit:T.MeshStandardMaterial,v:''}); }
  finally { globalThis.fetch = saved; }
}

const names = ['faLeg','faBend','faHead'];
function linker(shader) {
  const state = {};
  const gl = {
    getProgramParameter:()=>names.length,
    getActiveUniform:(_,i)=>({name:names[i],type:0x8b52,size:1}),
    getUniformLocation:(_,name)=>name,
    uniform4f:(name,...values)=>state[name]=values,
  };
  const uniforms = new WebGLUniforms(gl,{});
  return { vertex:shader.vertexShader, fragment:shader.fragmentShader, upload(values) {
    WebGLUniforms.upload(gl,uniforms.seq,values,{});
    return state;
  }};
}

test('animal rigs retain every pivot, gait and coat in body, depth and reflected draws', async () => {
  const fauna = await animals(new T.Scene()), programs = new Map(), owned = new Set();
  const draws = Object.entries(fauna.M).map(([key,mesh],index) => {
    const {legs:L,neck,tail} = fauna.meta[key], rounded = a => a.map(x => Number(x.toFixed(4)));
    const expected = {
      faLeg:rounded([L.zh,L.zf,L.knee,L.top]),
      faBend:rounded([L.knee*1.15,L.knee*.8,L.top*1.12,L.top*.72]),
      faHead:rounded([neck[0],neck[1],tail[1],L.top<5 ? .012 : 0]),
    };
    const size = key.startsWith('dog') ? 1 : key.startsWith('cat') ? 2 : 4;
    assert.ok(fauna.add(key,4,5,6,.1,1,[0x012345,0xabcdef,index%4],index/8,.5,.25,-.25));
    assert.deepEqual(Array.from(mesh.userData.gait.array.slice(0,4)),[index/8,.5,.25,-.25]);
    assert.equal(mesh.userData.coat.getW(0),index%4);
    return [mesh.material,mesh.customDepthMaterial].map((mat,depth) => {
      const lib = depth ? T.ShaderLib.depth : T.ShaderLib.standard;
      const shader = {uniforms:{},vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader};
      mat.onBeforeCompile(shader);
      const id = mat.customProgramCacheKey();
      assert.equal(id,depth?'faunad':'fauna'+size);
      if (!programs.has(id)) programs.set(id,linker(shader));
      const p = programs.get(id);
      assert.equal(p.vertex,shader.vertexShader);
      assert.equal(p.fragment,shader.fragmentShader);
      for (const name of names) {
        const vector = shader.uniforms[name].value;
        assert.ok(!owned.has(vector)); owned.add(vector);
        for (const field of 'xyzw') assert.ok(shader.vertexShader.includes(name+'.'+field));
      }
      if (!depth) {
        assert.ok(shader.fragmentShader.includes('vObj * '+size.toFixed(1)));
        assert.ok(shader.fragmentShader.includes('&& '+(size<4)+') c *= 0.8'));
      }
      return () => assert.deepEqual(p.upload(shader.uniforms),expected);
    });
  });
  assert.equal(draws.length,8);
  assert.equal(programs.size,4);
  for (const order of [draws,draws.slice().reverse(),draws.slice(3).concat(draws.slice(0,3))]) {
    for (const [,shadow] of order) shadow();
    for (const [body] of order) body();
    for (const [mirror] of order.slice().reverse()) mirror();
    for (const [body,shadow] of order) { body(); shadow(); body(); }
  }
});

test('preview compiles one animal shadow and one unlit reflected copy without making a probe', async () => {
  const camera = new T.PerspectiveCamera(), scene = new T.Scene(), sun = new T.DirectionalLight();
  scene.fog = new T.Fog(0,1,500); scene.environment = new T.Texture(); scene.add(sun);
  const fauna = await animals(scene), original = {}, keys = new Set(), passes = [];
  let target = original;
  const renderer = {
    shadowMap:{enabled:true,type:T.PCFSoftShadowMap}, info:{programs:[]},
    getRenderTarget:()=>target, setRenderTarget:t=>{target=t;},
    async compileAsync(group,eye,dest=group) {
      assert.equal(eye,camera);
      assert.equal(target.width,1);
      if (group === dest) {
        assert.deepEqual(group.children.map(m=>m.material),mirror.prewarm);
        assert.deepEqual(Object.keys(mirror.prewarm[0].uniforms),['tC','tD']);
        assert.equal(dest.fog,null); assert.equal(dest.environment,null);
        passes.push('reflection');
      } else if (dest !== scene) {
        assert.equal(group.children.length,1);
        assert.deepEqual(dest.children,[sun]);
        assert.equal(dest.fog,null); assert.equal(dest.environment,null);
        const [m]=group.children;
        assert.equal(m.material.customProgramCacheKey(),'faunad');
        assert.equal(m.material.side,T.BackSide);
        assert.ok(m.isInstancedMesh && m.instanceColor);
        passes.push('depth');
      } else {
        for (const m of group.children) keys.add(m.material.customProgramCacheKey());
      }
    },
  };
  const mirror = createMirror(renderer,scene,{camera,sun});
  const tick = () => {
    assert.equal(target,original);
    for (const m of Object.values(fauna.M)) {
      assert.equal(m.parent,scene); assert.equal(m.visible,false);
      assert.equal(m.customDepthMaterial.side,T.FrontSide);
    }
  };
  for(const enabled of [false,true]){
    renderer.shadowMap.enabled=enabled;
    await warmGPU(renderer,scene,camera,sun,{SW:{glass:enabled}},tick,[],[],mirror.prewarm);
    tick();
    assert.deepEqual(passes,enabled?['reflection','depth']:[]);
  }
  assert.deepEqual([...keys].sort(),['fauna1','fauna2','fauna4']);
  assert.equal(mirror.faces,0);
  assert.equal(mirror.fields,0);
});
