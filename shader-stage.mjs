// Both terrain and kerbs patch shader source. A remote graphics process
// can stall the whole render loop on getShaderParameter even before link.
// The stage is already known at creation. Cache only on this GL context.
const contexts = new WeakMap();
export function vertexStage(gl) {
  if (contexts.has(gl)) return contexts.get(gl);
  const types = new WeakMap();
  const create = gl.createShader?.bind(gl);
  if (create) gl.createShader = type => {
    const shader = create(type);
    if (shader) types.set(shader,type);
    return shader;
  };
  const isVertex = shader => {
    if (!types.has(shader)) types.set(shader,gl.getShaderParameter(shader,gl.SHADER_TYPE));
    return types.get(shader) === gl.VERTEX_SHADER;
  };
  contexts.set(gl,isVertex);
  return isVertex;
}
