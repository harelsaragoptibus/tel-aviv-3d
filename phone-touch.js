// Touch on the phone edition, with the same gestures as the full map (app.js): one finger pans (MapControls), two fingers pinch about the
// point between them, twist, pan together, or tilt by sliding both up or down. Double tap zooms in, a two-finger tap zooms out, a tap selects.
export function touch(THREE, { camera, controls, el, groundAt, zoomAbout, stopFly, onTap, limit }) {
  const pts = new Map(), P = new THREE.Vector3(), G = new THREE.Vector3(), off = new THREE.Vector3(), sph = new THREE.Spherical(), UP = new THREE.Vector3(0, 1, 0);
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ay: a.y, by: b.y }; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let g = null, last = null, timer = 0, many = false;
  controls.touches.TWO = null;
  el.addEventListener('pointerdown', (e) => {
    stopFly(); if (e.button > 0) return; if (!pts.size) many = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
    if (pts.size === 2) { many = true; const t = two(); g = { ...t, mode: null, ay0: t.ay, by0: t.by, d0: t.d, ang0: t.ang, mx0: t.mx, my0: t.my, rot: false, t0: performance.now() }; }
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (!g || pts.size !== 2) return; const t = two();
    if (!g.mode) {
      const da = t.ay - g.ay0, db = t.by - g.by0, dd = Math.abs(t.d - g.d0), dang = Math.abs(wrap(t.ang - g.ang0));
      if (Math.abs(da) > 12 && Math.abs(db) > 12 && da * db > 0 && dd < 16 && dang < .12 && Math.abs(t.mx - g.mx0) < 18) g.mode = 'tilt';
      else if (dd > 10 || dang > .13 || Math.hypot(t.mx - g.mx0, t.my - g.my0) > 16) g.mode = 'pinch';
      if (g.mode) Object.assign(g, { d: t.d, ang: t.ang, mx: t.mx, my: t.my }); return;
    }
    if (g.mode === 'tilt') { off.copy(camera.position).sub(controls.target); sph.setFromVector3(off); sph.phi = Math.max(.03, Math.min(controls.maxPolarAngle, sph.phi - (t.my - g.my) * .006)); camera.position.copy(controls.target).add(off.setFromSpherical(sph)); }
    else {
      const far = camera.position.distanceTo(controls.target), hit = groundAt(g.mx, g.my, P), pivot = hit && hit.distanceTo(camera.position) < far * 4 ? hit : P.copy(controls.target);
      const k = t.d / g.d, dist = far / k;
      if (dist >= controls.minDistance && dist <= controls.maxDistance) { camera.position.sub(pivot).divideScalar(k).add(pivot); controls.target.sub(pivot).divideScalar(k).add(pivot); }
      if (!g.rot && Math.abs(wrap(t.ang - g.ang0)) > .17) { g.rot = true; g.ang = t.ang; }
      if (g.rot) { const a = wrap(t.ang - g.ang); camera.position.sub(pivot).applyAxisAngle(UP, a).add(pivot); controls.target.sub(pivot).applyAxisAngle(UP, a).add(pivot); }
      camera.lookAt(controls.target); if (groundAt(t.mx, t.my, G) && G.distanceTo(camera.position) < far * 4) { G.sub(pivot).negate(); G.y = 0; G.clampLength(0, far * .5); camera.position.add(G); controls.target.add(G); }
    }
    limit(); camera.lookAt(controls.target); Object.assign(g, { d: t.d, ang: t.ang, mx: t.mx, my: t.my });
  });
  const lift = (e) => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); const now = performance.now();
    if (g) { if (!g.mode && now - g.t0 < 280 && e.type === 'pointerup') zoomAbout(groundAt(g.mx0, g.my0, P) || controls.target, .5, 260); if (pts.size < 2) g = null; last = null; return; }
    if (e.type !== 'pointerup' || many || pts.size || now - p.t > 350 || Math.hypot(p.x - p.x0, p.y - p.y0) > 9) return;
    if (last && now - last.t < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 34) { clearTimeout(timer); last = null; const hit = groundAt(p.x, p.y, P); if (hit) zoomAbout(hit, 2, 260); return; }
    last = { x: p.x, y: p.y, t: now }; clearTimeout(timer); timer = setTimeout(() => onTap(p.x, p.y), 230); // a second tap would make it a zoom
  };
  el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift); for (const n of ['gesturestart', 'gesturechange', 'contextmenu']) el.addEventListener(n, (e) => e.preventDefault());
  return { get down() { return pts.size > 0; } };
}
