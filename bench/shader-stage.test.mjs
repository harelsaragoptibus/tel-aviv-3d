import test from 'node:test';
import assert from 'node:assert/strict';
import { vertexStage } from '../shader-stage.mjs';

test('terrain and road hooks share the shader stage without querying a live program', () => {
  let queries=0;
  const context=()=>({
    VERTEX_SHADER:1,FRAGMENT_SHADER:2,SHADER_TYPE:3,
    createShader(type) { return type && {type}; },
    getShaderParameter(shader,key){queries++; assert.equal(key,3); return shader.type;}
  });
  const gl=context(), previous=gl.createShader(2), a=vertexStage(gl), b=vertexStage(gl);
  assert.equal(a,b);
  const v=gl.createShader(1), f=gl.createShader(2);
  assert.equal(a(v),true);
  assert.equal(b(f),false);
  assert.equal(queries,0);
  assert.equal(a(previous),false);
  assert.equal(b(previous),false);
  assert.equal(queries,1);
  assert.notEqual(a,vertexStage(context()));
  assert.equal(gl.createShader(null),null);
});
