import {BufferGeometry} from 'three';

// A WebGL vertex array includes the matrix and tint of the instance batch.
// Three r160 caches it by geometry and program. Reusing a shape for many
// blocks otherwise rebinds every vertex attribute on every draw. Give each
// batch its own binding while keeping the actual buffers shared.
// Only for immutable source shapes that outlive all their instances.
export function bindShape(mesh) {
  mesh.geometry=geometryBinding(mesh,mesh.geometry);
  return mesh;
}
export function geometryBinding(mesh,source) {
  const g=new BufferGeometry();
  g.index=source.index;
  g.attributes=source.attributes;
  g.groups=source.groups;
  g.drawRange={...source.drawRange};
  g.boundingBox=source.boundingBox;
  g.boundingSphere=source.boundingSphere;
  g.userData=source.userData;
  function release(){
    // Disposing the wrapper must not release another mesh's buffers.
    // WebGLGeometries still removes the VAO and its geometry bookkeeping.
    g.attributes={};g.index=null;
    g.dispose();
    mesh.removeEventListener('dispose',release);
  }
  mesh.addEventListener('dispose',release);
  return g;
}
