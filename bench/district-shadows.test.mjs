import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { districtShadows } from '../district-shadows.mjs';
import { planTile } from '../tile-plan.mjs';
import { shadowShell, UNITS } from '../shadow-shell.mjs';

const tile = { cx:-2150,cy:1450 };
const pts = [[-2152,1449],[-2140,1449],[-2140,1455],[-2147,1455],[-2147,1460],[-2152,1460]];
const shape = { pts, y0:.25,y1:23 };
const house = { pts, volumes:[shape], style:1, lift:16.25, centre:tile };
test('a concave footprint casts the same shadow before and after its display geometry is evicted', () => {
  const r = planTile([house, { ...house,hidden:true }],T);
  const d = districtShadows();
  const m = d.houses(tile,r.shadowPositions,r.shadowIndices);
  assert.ok(m.castShadow);
  assert.equal(m.parent,d.scene);
  assert.equal(m.geometry.attributes.position.count, 12);
  assert.ok(r.shadowPositions instanceof Int16Array);
  assert.equal(r.shadowIndices.length, 3*(12+4));
  const b = new T.Box3().setFromObject(m);
  assert.deepEqual(b.min.toArray(),[-2152,16.5,-1460]);
  assert.deepEqual(b.max.toArray(),[-2140,39.25,-1449]);
  const hits = x => new T.Raycaster(new T.Vector3(x,60,-1457),new T.Vector3(0,-1,0)).intersectObject(m);
  assert.equal(hits(-2146).length,0);
  assert.equal(hits(-2150)[0].point.y,39.25);
  const phone = planTile([{ ...house,centre:null }]);
  assert.equal(phone.shadowPositions,undefined);
});

test('sloping and outlying outlines keep roof vertices and never wrap packed positions', () => {
  const v = { ...shape,p1:pts.map(([x,y]) => [x+1,y-2]) };
  const source=[{...house,volumes:[v]}];
  const {shadowPositions:p} = shadowShell(source,tile,T);
  assert.deepEqual(Array.from(p.slice(3,6)),[-1*UNITS,39.25*UNITS,3*UNITS]);
  const {shadowPositions:q} = shadowShell(source,{cx:2000,cy:2000},T);
  assert.ok(q instanceof Float32Array);
  assert.equal(q[0], -4152*UNITS);
});

test('tree shadows use fitted crowns above local street levels and respect layer visibility', () => {
  const d = districtShadows();
  const tree = (type, s, h) => {
    const m = new T.Matrix4().makeTranslation(tile.cx, h,-tile.cy);
    return [tile.cx,tile.cy,0,type,0,{instanceMatrix:{array:m.elements}},0,s,1,0,0,3,8];
  };
  d.crowns({...tile,trees:[tree(0,1,3),tree(1,1,1),tree(1,0,2)]},()=>12);
  const visible = () => { const list=[];d.scene.traverseVisible(o=>{if(o.isMesh)list.push(o)});return list; };
  assert.equal(visible().length,2);
  d.show(true,false);
  assert.equal(visible().length,1);
  const geometry=visible()[0].geometry;
  assert.equal(geometry.instanceCount,1);
  assert.ok(geometry.attributes.crown.getY(0)/UNITS > 18);
  assert.ok(geometry.boundingSphere.radius > 0);
  d.show(false,true);
  assert.equal(visible().length,0);
});
