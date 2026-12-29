// What glass, lacquer and still water mirror on a phone: the real street. Six small pictures of the city taken from the viewer's place, one
// at a time while the view rests, and taken anew only when the viewer has walked on or the light has changed. One cube is shown, the other
// is being taken; they change places when all six sides are ready.
const SIZE = 256, SIDES = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, -1], [0, -1, 0, 0, 0, 1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]];
export function createMirror(ctx) {
  const { THREE, scene, renderer, camera, light, height } = ctx, U = light.U, make = () => { const t = new THREE.WebGLCubeRenderTarget(SIZE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace }); t.isXRRenderTarget = true; /* drawn with the same tone curve as the picture, so no shader is made twice */ return t; };
  let show = make(), take = make(), side = -1, at = new THREE.Vector3(), done = new THREE.Vector3(1e9, 0, 0), stale = true, beat = 0; const eyes = SIDES.map(([x, y, z, a, b, c]) => { const e = new THREE.PerspectiveCamera(-90, 1, .4, 1400); e.up.set(a, b, c); e.lookAt(x, y, z); return e; }), sky = light.sky.material.uniforms.uInv, off = [];
  off.push(ctx.on('light', () => { stale = true; }));
  function step(moving) { // true when a side was drawn
    const e = camera.position, up = e.y - height(e.x, -e.z); if (up > 90) { if (U.uEnvOn.value && up > 160) U.uEnvOn.value = 0; return false; } if (side < 0) { if (!stale && done.distanceTo(e) < 9 + up * .25) return false; if (moving && !stale && done.distanceTo(e) < 40) return false; stale = false; side = 0; at.set(e.x, Math.max(e.y - up + 1.7, e.y - up * .5), e.z); }
    if (++beat % (moving ? 5 : 2)) return false; const c = eyes[side]; c.position.copy(at); c.updateMatrixWorld(); const inv = sky.value.clone(), on = U.uEnvOn.value, cube = U.uEnv.value, shade = renderer.shadowMap.needsUpdate; sky.value.copy(c.matrixWorld).setPosition(0, 0, 0).multiply(c.projectionMatrixInverse); U.uEnv.value = null; U.uEnvOn.value = 0; renderer.shadowMap.needsUpdate = false;
    const hid = []; scene.traverse((o) => { if (o.visible && (o.isSprite || o.userData.noMirror)) { o.visible = false; hid.push(o); } }); const mips = take.texture.generateMipmaps; take.texture.generateMipmaps = side === 5; renderer.setRenderTarget(take, side); renderer.render(scene, c); renderer.setRenderTarget(null); take.texture.generateMipmaps = mips; for (const o of hid) o.visible = true;
    sky.value.copy(inv); U.uEnv.value = cube; U.uEnvOn.value = on; renderer.shadowMap.needsUpdate = shade; if (++side > 5) { side = -1; [show, take] = [take, show]; done.copy(e); U.uEnv.value = show.texture; U.uEnvOn.value = 1; return true; } return false; }
  return { step, stale() { stale = true; }, bytes: SIZE * SIZE * 6 * 5.33 * 2, dispose() { for (const f of off) f?.(); U.uEnvOn.value = 0; U.uEnv.value = null; show.dispose(); take.dispose(); } };
}
