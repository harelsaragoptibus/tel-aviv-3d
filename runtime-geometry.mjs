import { buildTile } from './geometry.mjs?v=142';
import { bridgeArrays, landmarkArrays, streetArrays } from './mesh-arrays.mjs?v=142';
import { landArrays } from './land-arrays.mjs?v=142';

// Input is a private structured clone. Return only flat transferable arrays
// and draw ranges, never the survey, scene, or simulation objects.
export function runtimeGeometry(task, input, THREE) {
  if (task === 'walls') {
    const { pos, wall, info, nrm, door, tint, year, idx, starts } = buildTile(input, THREE);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    const { center, radius } = g.boundingSphere;
    return { pos, wall, info, nrm, door, tint, year, idx, starts, sphere:[...center, radius] };
  }
  const kernel = { landmark:landmarkArrays, bridge:bridgeArrays, street:streetArrays, land:landArrays }[task];
  const job = kernel(input, THREE);
  let step;
  do { step = job.next(); } while (!step.done);
  return step.value;
}
