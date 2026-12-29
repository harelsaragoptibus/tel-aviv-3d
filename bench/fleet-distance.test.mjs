import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {distantChassis} from '../fleet-distance.mjs';
import {trailerGeometry} from '../bus-models.js';

function colored(g) {
  const p=g.toNonIndexed();
  p.deleteAttribute('uv');
  p.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(p.attributes.position.count*3),3));
  return p;
}
test('distant running gear keeps both wheel contact planes and uses fewer triangles',()=>{
  for(const [mesh,limit] of [[distantChassis(colored),160],[trailerGeometry(colored,true),96]]){
    mesh.computeBoundingBox();
    assert.ok(mesh.attributes.position.count/3<=limit);
    assert.ok(Math.abs(mesh.boundingBox.min.y+.12)<1e-5);
    assert.ok(mesh.boundingBox.max.z>=1.27);
  }
  const trailer=trailerGeometry(colored,true);
  assert.deepEqual(trailer.groups.map(g=>g.materialIndex),[0,1,2,3,4,5,6]);
  assert.equal(trailer.attributes.aHub.count,trailer.attributes.position.count);
});
