import * as THREE from 'three';

// Diffuse irradiance and specular mip levels for the outdoor materials. Keep
// both targets (and the dome) alive across cloud, shower and clock changes.
// The sky is opaque in every direction, so a clear-colour box is unnecessary.
export function skyProbe(renderer, material) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sky = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  dome.frustumCulled = false;
  sky.add(dome);
  const cube = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false,
  });
  const eye = new THREE.CubeCamera(.1, 50, cube);
  return function capture(previous) {
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const shadows = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping;
    const clear = renderer.autoClear;
    try {
      renderer.shadowMap.autoUpdate = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.autoClear = true;
      eye.update(renderer, sky);
      return pmrem.fromCubemap(cube.texture, previous);
    } finally {
      renderer.autoClear = clear;
      renderer.toneMapping = tone;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setRenderTarget(target, face, level);
    }
  };
}
