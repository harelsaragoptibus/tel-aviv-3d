import * as THREE from 'three';
import { loadPacked } from './packed-assets.mjs?v=1';

// The simulation owns the instances, transforms and animation clocks.
// Only the vertex buffers, animation frames and skins have a residency
// lifetime. Share them across parked/moving cars and walking/posed people.
export function simulationAssets(v, yieldBatch, low, renderer, camera, scene, post) {
  const groups = [];
  function group(load, sharedCarMaterials = false) {
    const meshes = [], textures = new Set();
    function bind(mesh, geometry, skin, animation) {
      mesh.geometry = geometry;
      for (const mat of [mesh.material, mesh.customDepthMaterial]) {
        if (mat) { mat.map = skin; mat.needsUpdate = true; }
      }
      if (animation) {
        mesh.userData.animation.value = animation;
        textures.add(animation);
      }
      textures.add(skin);
    }
    function release() {
      for (const m of meshes) {
        m.visible = false;
        m.geometry.dispose();
        m.geometry = new THREE.BufferGeometry();
        if (m.userData.animation) m.userData.animation.value = null;
        for (const mat of [m.material, m.customDepthMaterial]) {
          if (mat?.map) { mat.map = null; mat.dispose(); }
        }
      }
      for (const tex of textures) tex.dispose();
      textures.clear();
    }
    const page = residency(async () => {
      await load(bind);
      // Stage the real maps before the first draw. Compile with the same
      // light and output configuration as the main pass, while still hidden.
      for (const texture of textures) {
        renderer.initTexture(texture);
        await yieldBatch();
      }
      const group = new THREE.Group();
      const target = post ? new THREE.WebGLRenderTarget(1,1) : null;
      // Both car LODs and all paint variants have identical attributes
      // within each material. Compile one parked and one driving mesh.
      const samples = sharedCarMaterials
        ? [...new Map(meshes.filter(m => m.geometry.attributes.aKind).map(m => [m.material,m])).values()]
        : meshes;
      const pending = [];
      try {
        for (let i = 0; i < samples.length; i += 4) {
          group.children = samples.slice(i, i+4);
          const previous = renderer.getRenderTarget();
          try {
            if (target) renderer.setRenderTarget(target);
            pending.push(renderer.compileAsync(group, camera, scene));
          } finally {
            renderer.setRenderTarget(previous);
          }
          await yieldBatch();
        }
        await Promise.all(pending);
      } finally { target?.dispose(); }
    }, release);
    groups.push({ page, meshes });
    const register = (m) => { m.visible = false; meshes.push(m); };
    return Object.assign(register, { page });
  }
  async function binary(name) {
    const data = await loadPacked(name, v);
    if (data) return data;
    const r = await fetch('mdl/' + name + '.bin' + v);
    if (!r.ok) throw Error('Missing model ' + name);
    return r.arrayBuffer();
  }
  async function texture(name) {
    const t = await new THREE.TextureLoader().loadAsync('mdl/' + name + '.webp' + v);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  // A deep link or zoom during the preview can request model data before
  // traffic finishes initializing. Join those requests on the first draw.
  const vehicles = [], avatars = [];
  let cars, people;
  const vehicleData = () => Promise.all([
    low ? loadPacked('cars-parked', v).then(async bytes =>
      bytes ? { bytes, compact:true } : { bytes:await binary('cars') })
      : binary('cars').then(bytes => ({ bytes })),
    texture('cars')
  ]);
  async function peopleData(count) {
    const skins = [];
    let next = 0;
    async function worker() {
      while (next < count) {
        const i = next++;
        skins[i] = await texture('person' + i);
      }
    }
    const [bytes, poses] = await Promise.all([binary('people'), binary('poses'), worker(), worker()]);
    return { bytes, poses, skins };
  }
  function prime(count) {
    cars ??= vehicleData();
    people ??= peopleData(count);
    cars.catch(() => {});
    people.catch(() => {});
  }
  const car = group(async bind => {
    const data = cars ?? vehicleData();
    cars = null;
    const [{ bytes, compact }, atlas] = await data;
    let start = performance.now();
    for (const models of vehicles) {
      for (const model of models) model(bytes, atlas, bind, !!compact);
      if (performance.now()-start > 3) {
        await yieldBatch();
        start = performance.now();
      }
    }
  }, true);
  const person = group(async bind => {
    const data = people ?? peopleData(avatars.length);
    people = null;
    const { bytes, poses, skins } = await data;
    for (const [i, build] of avatars.entries()) {
      build(bytes, poses, skins[i], bind);
      await yieldBatch();
    }
  });
  function update(distance) {
    if (distance > 650) cars = people = null;
    for (const { page, meshes } of groups) {
      page.update(distance);
      for (const m of meshes) m.visible = page.loaded && m.count > 0;
    }
  }
  return { vehicles, avatars, car, person, prime, update,
    get carsLoaded() { return car.page.loaded; },
    get loaded() { return groups.every(g => g.page.loaded); },
    get ready() { return Promise.all(groups.map(g => g.page.ready)); } };
}

// Prefetch before the 420 m draw threshold. A transient zoom or change of
// direction must not continuously tear down a shared animation atlas.
export function residency(load, release, clock = () => performance.now()) {
  let farAt, pending, loaded = false, retryAt = 0, discard = false;
  function update(distance) {
    if (distance > 800) {
      farAt ??= clock();
      if (clock() - farAt >= 8000) {
        discard = true;
        if (loaded) { loaded = false; release(); }
      }
      return;
    }
    farAt = undefined;
    discard = false;
    if (distance > 650 || loaded || pending || clock() < retryAt) return;
    pending = load().then(() => {
      if (discard) release();
      else loaded = true;
    }).catch(error => {
      release();
      retryAt = clock() + 3000;
      throw error;
    }).finally(() => { pending = null; });
    pending.catch(e => console.warn('street life model download', e));
  }
  return { update, get ready() { return pending ?? Promise.resolve(); }, get loaded() { return loaded; } };
}
