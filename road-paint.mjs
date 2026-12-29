import { focalLength } from './projected-detail.mjs?v=142';

// Screen reach of purely decorative strips. Keep the asphalt extensions,
// pickable kerb faces, junctions and pavement at the full road horizon.
// Narrow gutter shadow is 9 cm, paint is 12–14 cm, kerb caps 27–30 cm.
const reach = { kerbD:.09/.18, mark:.14/.105, kerbK:.27/.205, kerb:.30/.205 };
const kinds = Object.keys(reach);

export function paintVisibility(camera, active, dirty, height) {
  if (!camera?.isPerspectiveCamera) return;
  const focal = focalLength(camera,height);
  const { x, z } = camera.position;
  for (const layers of active.values()) {
    for (const k of kinds) {
      const p=layers[k];
      if (!p) continue;
      const { min,max }=p.box;
      const dx=Math.max(0,x-max.x,min.x-x), dz=Math.max(0,z-max.z,min.z-z);
      // Keep already visible paint for an extra 100 metres. Even a zoom
      // jump rechecks the box, not the centre of a long street.
      const cutoff = Math.max(360,reach[k]*focal)+(p.ink === true ? 100 : 0);
      const ink=dx*dx+dz*dz <= cutoff*cutoff;
      if (p.ink === ink) continue;
      p.ink=ink;
      // Its previous slot can be occupied by another street on re-entry.
      p.offset=null;
      dirty.add(k);
    }
  }
}
