import * as THREE from 'three';

// Borrow leaf references without changing parents or the live draw order.
// A zero-length draw still binds index, vertex and instance buffers in r160.
function upload(renderer, stage, camera, target, meshes, depth = false) {
  const previous = renderer.getRenderTarget(), ranges = new Map(), culled = [];
  const lights = stage.children.length;
  const shadows = renderer.shadowMap.autoUpdate;
  try {
    renderer.shadowMap.autoUpdate = depth;
    renderer.setRenderTarget(target);
    for (const m of meshes) {
      if (m.frustumCulled) culled.push(m);
      m.frustumCulled = false;
      const g = m.geometry;
      if (!ranges.has(g)) ranges.set(g, g.drawRange.count);
      g.drawRange.count = 0;
      stage.children.push(m);
    }
    renderer.render(stage, camera);
  } finally {
    stage.children.length = lights;
    for (const [g, count] of ranges) g.drawRange.count = count;
    for (const m of culled) m.frustumCulled = true;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setRenderTarget(previous);
  }
}

// One program per material, kind of batch and state of the material.
const variantOf = (m, mat) => [mat.id, mat.version, m.isInstancedMesh, !!m.instanceColor, !!m.geometry?.attributes.color].join('/');
const warmed = new Set();

// Three changes the material version while submitting the two faces of
// transparent sheets. Remember the final version as well as the input.
function rememberFaces(m) {
  for (const mat of [].concat(m.material)) {
    if (mat?.transparent && mat.side === THREE.DoubleSide && !mat.forceSinglePass)
      warmed.add(variantOf(m,mat));
  }
}

// Hold the town and coastal programs just until a real tile takes each
// reference. The placeholder's class sampler stays null and is never drawn.
export function tilePrograms(make, levels) {
  const held = new Map();
  const town = make();
  held.set(town.customProgramCacheKey(),town);
  if (levels) {
    const shore = make();
    levels.cut(shore);
    held.set(shore.customProgramCacheKey(),shore);
  }
  function dispose() {
    clearTimeout(timer);
    for (const mat of held.values()) mat.dispose();
    held.clear();
  }
  // A camera that never reaches the coast must not pin its program.
  const timer = setTimeout(dispose,30000);
  function linked(mat) {
    if (!held.size) return;
    const key = mat.customProgramCacheKey(), seed = held.get(key);
    if (!seed || seed === mat) return;
    held.delete(key);
    if (!held.size) clearTimeout(timer);
    // onBeforeCompile runs immediately before Three acquires the program.
    // Defer dropping the temporary owner until that synchronous call ends.
    queueMicrotask(() => seed.dispose());
  }
  return { materials:() => held.values(), linked, dispose };
}

// A material may already have been linked and still block the next frame
// while Three discovers its uniforms and vertex inputs. Resolve every
// active variant, including both faces of transparent glass. Compilation can
// race streamed page disposal, so never query an obsolete WebGL program.
export function reflectPrograms(programs) {
  let ready=0;
  for(const p of programs||[]) {
    if(!p?.program || !(p.usedTimes>0))continue;
    p.getUniforms();
    p.getAttributes();
    ready++;
  }
  return ready;
}

// Match WebGLShadowMap.getDepthMaterial for animated sun casters.
function depthInputs(renderer, body) {
  return {
    side: body.shadowSide ?? (renderer.shadowMap.type === THREE.VSMShadowMap
      ? body.side : [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][body.side]),
    alphaMap:body.alphaMap, alphaTest:body.alphaTest, map:body.map,
  };
}

// Model pages remain hidden and own their materials until this finishes.
// r160 compiles both faces of transparent glass, but compileAsync waits
// only on currentProgram. Reflect every linked face before a car turns.
export async function warmModels(renderer, scene, camera, post, samples, tick, sent) {
  const depth = [], lights = new THREE.Scene();
  if (renderer.shadowMap.enabled) {
    for (const m of samples) {
      if (!m.castShadow || !m.customDepthMaterial) continue;
      const material = m.customDepthMaterial, body = m.material;
      Object.assign(material,depthInputs(renderer,body));
      // Borrow instancing flags, geometry and colors without replacing
      // the visible material, reparenting or allocating instance buffers.
      depth.push(Object.assign(Object.create(m), { material, children:[] }));
    }
    // Three keeps the lights of the main scene during the depth pass,
    // but renders with an empty scene (no fog and no environment map).
    if (depth.length) scene.traverseVisible(m => { if (m.isLight) lights.children.push(m); });
  }
  const target = post || depth.length ? new THREE.WebGLRenderTarget(1, 1) : null;
  const batch = new THREE.Group(), modelLinks = [], links = new Set();
  try {
    for (const list of [samples, depth]) {
      for (let i = 0; i < list.length; i += 4) {
        batch.children = list.slice(i, i + 4);
        const previous = renderer.getRenderTarget();
        try {
          renderer.setRenderTarget(post || list === depth ? target : null);
          modelLinks.push(renderer.compileAsync(batch, camera, list === depth ? lights : scene));
        } finally {
          renderer.setRenderTarget(previous);
        }
        for (const mesh of batch.children) {
          const props = renderer.properties?.get(mesh.material);
          if (props?.programs) for (const p of props.programs.values()) links.add(p);
          else if (props?.currentProgram) links.add(props.currentProgram);
        }
        await tick();
      }
    }
    sent?.();
    await Promise.all(modelLinks);
    for (const p of links) {
      if (!p?.program || !(p.usedTimes > 0)) continue;
      p.getUniforms();
      p.getAttributes();
      await tick();
    }
  } finally {
    lights.children.length = 0;
    target?.dispose();
  }
}

export function lookAhead(scene,variants,programs) {
  // Streamed surfaces sometimes have only a placeholder BufferGeometry
  // here. Material preparation does not need their vertex or index buffers.
  scene.traverse(m=>{
    if(!m.isMesh||!m.geometry||!m.material||m.userData.deferredSkin)return;
    if(!m.geometry.attributes.position&&m.userData.kind!=='grounds')return;
    let fresh=false;
    for(const mat of [].concat(m.material)){
      const key=variantOf(m,mat);
      if(variants.has(key))continue;
      fresh=true;variants.add(key);warmed.add(key);
    }
    if(fresh)programs.push(m);
  });
}

// First-use terrain and kerb bindings query the driver. Resolve them
// alongside the other program interfaces, before a busy city frame.
// Only visit reflected links. A yield can retire the previous program
// or make unrelated new links available, so snapshot the batch first.
function bindPrograms(renderer, programs, start) {
  const gl = renderer.getContext(), previous = gl.getParameter(gl.CURRENT_PROGRAM);
  const until = performance.now()+4;
  try {
    while (start < programs.length) {
      const p = programs[start++];
      if (p?.program && p.usedTimes > 0) renderer.state.useProgram(p.program);
      if (performance.now() >= until) break;
    }
    return start;
  } finally {
    // Switching away can complete deletion of the previously bound link.
    renderer.state.useProgram(previous && gl.isProgram(previous) ? previous : null);
  }
}

async function primePrograms(renderer, tick) {
  if (!renderer.state?.useProgram || !renderer.info?.programs?.length) return;
  const programs = renderer.info.programs.slice();
  let start = 0;
  while ((start = bindPrograms(renderer, programs, start)) < programs.length) await tick();
}

export async function warmGPU(renderer, scene, camera, sun, post, tick, uniforms, surfaces=[], reflection=[]) {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  const shadow = sun.shadow.getFrustum();
  const view = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const meshes = [], variants = new Set(), programs = [], textures = new Set();
  const stage = new THREE.Scene();
  stage.matrixWorldAutoUpdate = false;
  stage.environment = scene.environment;
  stage.fog = scene.fog;
  const collect = value => {
    if (value?.isTexture && value.image && !value.isRenderTargetTexture) textures.add(value);
  };
  for (const u of uniforms) for (const v of Object.values(u)) collect(v.value);
  scene.traverseVisible(m => {
    if (m.isLight) stage.children.push(m);
    if (!m.geometry || !m.material || (m.count === 0 && m.frustumCulled)) return;
    if (m.frustumCulled && !view.intersectsObject(m) && !(m.castShadow && shadow.intersectsObject(m))) return;
    // Roads can own a lower beach mesh. Stage that child separately so
    // neither its geometry nor its draw range escapes the batch budget.
    if (m.children.length) {
      if (!m.isMesh || m.isInstancedMesh) return;
      const leaf = new THREE.Mesh(m.geometry, m.material);
      leaf.matrixWorld.copy(m.matrixWorld);
      leaf.castShadow = m.castShadow;
      leaf.receiveShadow = m.receiveShadow;
      leaf.customDepthMaterial = m.customDepthMaterial;
      m = leaf;
    }
    meshes.push(m);
    let compile = false;
    for (const mat of [].concat(m.material)) {
      const key = variantOf(m, mat);
      if (variants.has(key)) continue;
      variants.add(key);
      warmed.add(key);
      compile = true;
      for (const v of Object.values(mat)) collect(v);
      for (const v of Object.values(mat.uniforms || {})) collect(v.value);
    }
    if (compile) programs.push(m);
  });

  await tick();
  if(post?.SW){
    lookAhead(scene,variants,programs);
    // These materials are owned by road and land pages. A page can have
    // zero residents at startup and hence no mesh to discover by traversal.
    const empty=new THREE.BufferGeometry();
    for(const mat of surfaces){
      if(!mat)continue;
      const mesh=new THREE.Mesh(empty,mat),key=variantOf(mesh,mat);
      if(variants.has(key))continue;
      variants.add(key);warmed.add(key);programs.push(mesh);
    }
  }
  const target = new THREE.WebGLRenderTarget(1, 1);
  // The phone path shades directly to the canvas. Compile its real sRGB
  // programs there, then bind buffers offscreen with one cheap material.
  if (!post) stage.overrideMaterial = new THREE.MeshBasicMaterial();
  const pending = [], group = new THREE.Group();
  try {
    // Keep the unlit mirror copy and the light volume apart from city
    // lights, fog and sky. Compile on the same tiny linear target.
    const passes = [];
    if (post?.SW?.place) passes.push(...(post.place?.prewarm ?? []));
    if (post?.SW?.glass) passes.push(...reflection);
    if (passes.length) {
      const pass = new THREE.Scene(), previous = renderer.getRenderTarget();
      for (const mat of passes) pass.add(new THREE.Mesh(undefined,mat));
      try {
        renderer.setRenderTarget(target);
        pending.push(renderer.compileAsync(pass,camera));
      } finally {
        renderer.setRenderTarget(previous);
      }
    }
    // Near-only animated shadows are absent from the preview's visible
    // casters. One hidden representative covers every rig in its family.
    if (post?.SW && renderer.shadowMap.enabled) {
      const depth = new Set();
      for (const caster of programs) {
        const material = caster.customDepthMaterial, key = material?.userData?.previewDepth;
        if (!caster.castShadow || !key || depth.has(key)) continue;
        const lights = new THREE.Scene(), sample = new THREE.Group();
        lights.children.push(...stage.children);
        sample.children.push(Object.assign(Object.create(caster),{material,children:[]}));
        const previous = renderer.getRenderTarget(), {map,side,alphaMap,alphaTest} = material;
        try {
          Object.assign(material,depthInputs(renderer,caster.material));
          renderer.setRenderTarget(target);
          pending.push(renderer.compileAsync(sample,camera,lights));
          depth.add(key);
        } finally {
          Object.assign(material,{map,side,alphaMap,alphaTest});
          renderer.setRenderTarget(previous);
        }
      }
    }
    for (let i = 0; i < programs.length; i += 8) {
      group.children = programs.slice(i, i + 8);
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(post ? target : null);
        pending.push(renderer.compileAsync(group, camera, scene));
        for (const m of group.children) rememberFaces(m);
      } finally {
        renderer.setRenderTarget(previous);
      }
      await tick();
    }
    await Promise.all(pending);
    if (post?.SW) {
      // More streamed shells and agents can arrive while the first
      // programs link. Include them before the first real city render.
      // Once GPU work is queued, querying even one ready program can
      // synchronise the whole frame. Collect uniforms only in this batch.
      await warmRest(renderer,scene,camera,() => target,0,[],tick);
      reflectPrograms(renderer.info?.programs);
      await primePrograms(renderer,tick);
    }
    let start = performance.now();
    // r160 installs uniforms injected by onBeforeCompile on the material
    // properties. The basic mobile upload pass never visits those textures.
    for (const m of programs) {
      for (const mat of [].concat(m.material)) {
        const props = renderer.properties?.get(mat);
        // compileAsync only waits for linking. Reflection of uniforms is
        // deferred by three until the first draw, which can stall a turn.
        const program = props?.currentProgram;
        if (program?.usedTimes && program.program) program.getUniforms();
        for (const u of Object.values(props?.uniforms || {})) collect(u.value);
      }
      if (performance.now() - start > 4) {
        await tick();
        start = performance.now();
      }
    }
    for (const t of textures) {
      renderer.initTexture(t);
      if (performance.now() - start > 4) {
        await tick();
        start = performance.now();
      }
    }
    const seen = new Set();
    let batch = [], bytes = 0;
    for (const m of meshes) {
      let size = 0;
      const g = m.geometry;
      if (!seen.has(g)) {
        seen.add(g);
        size += g.index?.array.byteLength || 0;
        for (const a of Object.values(g.attributes)) size += a.array.byteLength;
      }
      if (m.isInstancedMesh) size += m.instanceMatrix.array.byteLength + (m.instanceColor?.array.byteLength || 0);
      if (batch.length && (bytes + size > 8 * 1024 * 1024 || batch.length >= 48)) {
        upload(renderer, stage, camera, target, batch);
        await tick();
        batch = [];
        bytes = 0;
      }
      batch.push(m);
      bytes += size;
    }
    if (batch.length) upload(renderer, stage, camera, target, batch);

    // Compile the depth variants and allocate the real light target while
    // the preview still owns the canvas. The first city draw refreshes it.
    const casters = new Map();
    for (const m of meshes) {
      if (!m.castShadow) continue;
      const key = [m.customDepthMaterial?.id, m.isInstancedMesh, m.material.side].join('/');
      if (!casters.has(key)) casters.set(key, m);
    }
    if (casters.size) {
      await tick();
      // Deferred vehicles have a map, instance colours and a two-sided
      // material. Three owns the corresponding default depth program.
      // Submit one empty caster before the ordinary ones so the shared
      // depth material is rebound to a live surface afterwards.
      let body;
      if (post?.SW && renderer.shadowMap.enabled) scene.traverse(m=>{
        if (!body && m.userData.deferredSkin && m.castShadow && m.instanceColor &&
            !m.customDepthMaterial && m.material?.side===THREE.DoubleSide &&
            !m.material.alphaTest && dormant(m)) body=m.material;
      });
      const draws=[...casters.values()];
      if (!body) upload(renderer, stage, camera, target, draws, true);
      else {
        const sample = new THREE.InstancedMesh(undefined, body, 1);
        sample.setColorAt(0,new THREE.Color(0xffffff));
        sample.castShadow = true;
        sample.count = 0;
        const map = body.map, skin = new THREE.Texture();
        skin.colorSpace = THREE.SRGBColorSpace;
        try {
          body.map = skin;
          upload(renderer,stage,camera,target,[sample,...draws],true);
        } finally {
          body.map = map;
          sample.dispose();
          sample.geometry.dispose();
          skin.dispose();
        }
      }
    }
  } finally {
    stage.children.length = 0;
    stage.overrideMaterial?.dispose();
    target.dispose();
  }
}

// Desktop skin pages use an sRGB map. Its presence selects Three's
// program. No model request, image upload or buffer allocation.
const skinLinks = new WeakSet();
const dormant = m => m.parent && !m.visible && m.isInstancedMesh && !m.material?.map
  && m.geometry && !m.geometry.attributes.position;
async function warmSkins(renderer, scene, camera, target, next, samples) {
  if (!samples.size) return 0;
  const skin = new THREE.Texture(), group = new THREE.Group(), lights = new THREE.Scene();
  skin.colorSpace = THREE.SRGBColorSpace;
  let made = 0;
  for (const m of samples.values()) {
    const body = m.material;
    for (const depth of [false,true]) {
      if (depth && !(m.castShadow && m.customDepthMaterial && renderer.shadowMap?.enabled)) continue;
      const material = depth ? m.customDepthMaterial : body;
      const current = () => !skinLinks.has(material) && dormant(m) && m.material === body && !material.map
        && (!depth || m.customDepthMaterial === material);
      if (!current()) continue;
      await next(true);
      if (!current()) continue;
      // Borrow the real material (including its compile hook and cache).
      // Restore it synchronously, before model binding or eviction can run.
      const previous = renderer.getRenderTarget();
      const { map, side, alphaMap, alphaTest } = material;
      try {
        if (depth) {
          scene.traverseVisible(o => { if (o.isLight) lights.children.push(o); });
          Object.assign(material,depthInputs(renderer,body));
        }
        material.map = skin;
        group.children.push(Object.assign(Object.create(m), { material, children:[] }));
        renderer.setRenderTarget(target());
        renderer.compile(group,camera,depth ? lights : scene);
        skinLinks.add(material);
        made++;
      } catch (e) {
        console.warn('shader ahead of time', e);
      } finally {
        Object.assign(material,{ map, side, alphaMap, alphaTest });
        group.children.length = lights.children.length = 0;
        renderer.setRenderTarget(previous);
      }
    }
  }
  return made;
}

// Submit new materials in the preview's normal work budget. Later
// arrivals only link, one at a time, without forcing GL readback.
export async function warmRest(renderer, scene, camera, target, pause = 32, surfaces = [], tick) {
  const rest = [], spare = new THREE.Group(), skins = new Map();
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const next = tick ? () => tick() : (async (idle = false) => {
    await wait(idle ? pause * 3 : pause);
    if (idle && pause && globalThis.requestIdleCallback)
      await new Promise(resolve => globalThis.requestIdleCallback(resolve, {timeout:180}));
    while (document.hidden) await wait(1000);
  });
  // Some materials exist well before their first piece of geometry. Keep
  // the pad's own instancing and instanceColor flags even while it is empty.
  for (const mat of surfaces) if (mat) spare.add(new THREE.Mesh(undefined, mat));
  const bridge = m => m.parent?.userData.bridge && !m.material.vertexColors;
  const pad = m => m.isInstancedMesh && m.userData.kind === 'furniture'
    && m.material.customProgramCacheKey?.() === 'rubber';
  const lenses = m => m.isInstancedMesh && m.instanceColor && m.geometry?.isBufferGeometry
    && m.geometry.type === 'CircleGeometry' && m.material.isMeshBasicMaterial && !m.material.toneMapped;
  function collect(m) {
    if (!m.isMesh || !m.material) return;
    if (m.userData.deferredSkin) {
      if (dormant(m)) {
        const mat = m.material;
        // Repeated car LODs and the eight bodies share their programs.
        const key = [mat.type, mat.customProgramCacheKey(), !!m.instanceColor, mat.side,
          mat.transparent, mat.alphaTest, m.customDepthMaterial?.customProgramCacheKey()].join('/');
        if (!skins.has(key)) skins.set(key,m);
      }
      return;
    }
    const ahead = m.parent === spare || bridge(m) || pad(m) || lenses(m);
    if (!m.geometry?.attributes.position && !ahead) return;
    let submit = false;
    for (const mat of [].concat(m.material)) {
      const key = variantOf(m, mat);
      if (warmed.has(key)) continue;
      warmed.add(key);
      submit = true;
    }
    if (submit) rest.push({m, ahead});
  }
  spare.traverse(collect);
  scene.traverse(collect);
  const group = new THREE.Group();
  let made = 0;
  for (const {m, ahead} of rest) {
    await next();
    // Streaming can recycle the object or release its geometry during the wait.
    if (!m.parent || !m.material) continue;
    if (m.geometry && (m.geometry.attributes.position || ahead)) group.children = [m];
    else if (bridge(m)) group.children = [new THREE.Mesh(undefined, m.material)];
    else continue;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target());
      renderer.compile(group, camera, scene);
      rememberFaces(m);
      made++;
    } catch (e) {
      console.warn('shader ahead of time', e);
    } finally {
      renderer.setRenderTarget(previous);
      group.children = [];
    }
  }
  return made + await warmSkins(renderer,scene,camera,target,next,skins);
}
