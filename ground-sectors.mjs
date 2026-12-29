import * as T from 'three';

// Partition only immutable, indexed surfaces. Keep their original attributes
// and exact triangle indices. A long edge crossing a sector boundary extends
// its bounds, so neither the viewing frustum nor a shadow pass can cut it off.
export function sectors(g,span=1152,top=48) {
  const {position:p,aLift}=g.attributes,ix=g.index.array;
  const bins=new Map();
  for(let k=0;k<ix.length;k+=3){
    const a=ix[k],b=ix[k+1],c=ix[k+2];
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    const key=Math.floor(x/span)*100003+Math.floor(z/span);
    let ids=bins.get(key);
    if(!ids)bins.set(key,ids=[]);
    ids.push(a,b,c);
  }
  const parts=[],v=new T.Vector3();
  for(const ids of bins.values()){
    const part=new T.BufferGeometry(),box=new T.Box3();
    part.attributes=g.attributes;
    part.setIndex(new T.BufferAttribute(new ix.constructor(ids),1));
    for(const i of ids){
      v.fromBufferAttribute(p,i);
      if(aLift)v.y+=aLift.getX(i);
      box.expandByPoint(v);
    }
    if(!aLift)box.max.y+=top;
    box.expandByScalar(.15);
    part.boundingBox=box;
    part.boundingSphere=box.getBoundingSphere(new T.Sphere());
    parts.push(part);
  }
  return parts;
}
export function sectorise(root,span=1152,top=48){
  const layers=[];
  root.traverse(o=>{
    if(o.isMesh&&!o.isInstancedMesh&&!Array.isArray(o.material)&&!o.geometry.groups.length&&
       o.geometry.index?.count>36000&&o.geometry.drawRange.count===Infinity)layers.push(o);
  });
  for(const o of layers){
    const parts=sectors(o.geometry,span,top);
    if(parts.length<2)continue;
    o.geometry=parts[0];o.frustumCulled=true;
    for(let j=1;j<parts.length;j++){
      const q=new T.Mesh(parts[j],o.material);
      q.userData={...o.userData};
      q.castShadow=o.castShadow;q.receiveShadow=o.receiveShadow;
      q.onBeforeRender=o.onBeforeRender;q.onAfterRender=o.onAfterRender;
      q.raycast=o.raycast;q.renderOrder=o.renderOrder;q.matrixAutoUpdate=false;
      o.add(q);
    }
  }
  return root;
}
