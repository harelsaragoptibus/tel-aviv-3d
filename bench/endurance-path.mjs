// A 30 s loop in city metres. Cross tile and simulation residency boundaries,
// returning to the same position and zoom at the start of each lap.
export function sweepCamera(camera, controls, elapsed) {
  const angle = elapsed * Math.PI / 15000;
  const z = (1-Math.cos(angle))/2;
  controls.target.set(-1792 + 520*z, 0, 2496 - 260*z - 160*Math.sin(angle));
  camera.position.set(420 - 372*z, 460 - 411*z, 620 - 555*z).add(controls.target);
}
