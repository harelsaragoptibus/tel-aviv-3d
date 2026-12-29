import test from 'node:test';
import assert from 'node:assert/strict';
import * as beach from '../beachkit.js';
test('distant boats and beach roofs preserve height, waterline and broadside scale',()=>{
 for(const [a,b] of [[beach.yacht(),beach.boatFar('sail')],[beach.motorYacht(),beach.boatFar('power')],
    [beach.fishingBoat(),beach.boatFar('fish')],[beach.barRoof(),beach.barRoof(3.95,2.42,.78,true)]]){
   for(const g of [a,b])g.computeBoundingBox();
   assert.ok(b.attributes.position.count<a.attributes.position.count*.21);
   for(const k of ['min','max']){
     for(const axis of ['x','y','z'])assert.ok(Math.abs(a.boundingBox[k][axis]-b.boundingBox[k][axis])<(axis==='y'?.04:.21),a.name+' '+axis);
   }
   assert.equal(b.attributes.normal.count,b.attributes.position.count);
   assert.equal(b.attributes.color.count,b.attributes.position.count);
 }
});
