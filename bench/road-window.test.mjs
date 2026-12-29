import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { updateLayer } from '../road-layer.mjs';

const levels = {cut(){}};
const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const make = g => new THREE.Mesh(g,material);
const update = (mesh,parts) => updateLayer(mesh,parts,make,levels,2.4);

function page(id, order, count, n=3) {
  const box = new THREE.Box3(new THREE.Vector3(0,0,0),new THREE.Vector3(1,1,0));
  const p = { pos:new Float32Array(n*3), rid:new Float32Array(n).fill(id), n, box, lowBox:box };
  p.pos.set([0,0,0, 1,0,0, 0,1,0]);
  // A single hit per page makes the tie order in Mesh.raycast observable.
  const data = new Uint32Array(count);
  data.set([0,1,2]);
  for (let k=3; k<count; k+=3) data[k] = id%3;
  p.idx = p.low = p.hill = data;
  p.runs = [{part:p, order, start:0,end:count,lowStart:0,lowEnd:count,hillStart:0,hillEnd:count}];
  return p;
}

test('one contiguous draw retains its centre through insertions, picks and deferred uploads', () => {
  const pages = Array.from({length:8},(_,i)=>page(i,i+1,3000));
  const before = page(10,0,90), after = page(11,9,60);
  const mesh = update(null,pages);
  const all=[mesh,...mesh.children], gpu=new Map();
  for (const {geometry:g} of all) {
    const {start,count}=g.drawRange;
    assert.equal(start%3,0);
    assert.ok(start>=90 && start+count+60<=g.index.count);
    gpu.set(g.index,g.index.array.slice());
  }
  function check(parts,visible) {
    assert.ok(update(mesh,parts)===mesh);
    for (const {geometry:g} of all) {
      const {start,count}=g.drawRange;
      const copy=gpu.get(g.index);
      assert.ok(start>=0 && start%3===0 && start+count<=g.index.count);
      assert.ok(g.index.updateRanges.length<=2);
      if (visible) {
        for (const range of g.index.updateRanges) {
          assert.ok(range.count>0);
          copy.set(g.index.array.subarray(range.start,range.start+range.count),range.start);
        }
        g.index.clearUpdateRanges();
      }
      let i=start;
      for (const p of parts) for (const value of p.idx) {
        assert.equal(g.index.array[i],p.offset+value);
        if (visible) assert.equal(copy[i],p.offset+value);
        i++;
      }
      assert.equal(i,start+count);
    }
  }
  check([before,...pages,after],false);
  for (const {geometry:g} of all) assert.deepEqual(g.index.updateRanges.map(r=>r.count), [90,60]);
  const ray = new THREE.Raycaster(new THREE.Vector3(.1,.1,2),new THREE.Vector3(0,0,-1));
  const ids = () => ray.intersectObject(mesh,false).map(s=>mesh.geometry.attributes.rid.getX(s.face.a));
  assert.deepEqual(ids(),[10,0,1,2,3,4,5,6,7,11]);
  check([before,...pages.slice(1),after],false);
  check([...pages.slice(1),after],true);
  assert.deepEqual(ids(),[1,2,3,4,5,6,7,11]);
  check(pages,true);
  assert.deepEqual(ids(),[0,1,2,3,4,5,6,7]);
});

test('a 32-bit layer can trim either edge without resending the remaining roads', () => {
  const parts=Array.from({length:4},(_,i)=>page(i,i,4500,17000));
  const m=update(null,parts), {index,drawRange}=m.geometry;
  const start=drawRange.start, version=index.version;
  assert.ok(index.array instanceof Uint32Array);
  assert.ok(start>0);
  assert.ok(update(m,parts.slice(1,3))===m);
  assert.deepEqual(drawRange,{start:start+4500,count:9000});
  assert.equal(index.version,version);
  assert.equal(index.updateRanges.length,0);
  assert.deepEqual([...index.array.slice(drawRange.start,drawRange.start+3)],
    [parts[1].offset,parts[1].offset+1,parts[1].offset+2]);
});
