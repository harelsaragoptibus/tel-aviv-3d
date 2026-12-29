import test from 'node:test';
import assert from 'node:assert/strict';
import { oldModel } from '../trees.js?v=143';
import { growTree } from '../grow.js?v=143';

// Compare the material inputs on the leaf cards, excluding bark. Phone
// cards have extra brightness to offset the simpler leaf sheet. Keep it
// in the range of broadleaf and ficus when a model replaces the atlas.
function green(geo) {
  const {color,uv}=geo.attributes;
  let total=0,n=0;
  for(let i=0;i<color.count;i++)if(uv.getX(i)>=0){
    total+=color.getY(i);
    n++;
  }
  assert.ok(n>0);
  return Math.sqrt(total/n);
}

test('fine-leaved phone trees stay close to the palette of their baked models',()=>{
  for(const id of [7,10,13]){
    const it=growTree(id,0);
    let step=it.next();
    while(!step.done)step=it.next();
    const ratio=green(oldModel(id,.22))/green(step.value[1]);
    assert.ok(ratio>.95 && ratio<1.4,`kind ${id} green ratio ${ratio}`);
  }
});
