// A batch contains either a detailed stop (including case and glass) or
// its distant silhouette. The same source object is the raycast result
// through either representation. Never sort the stops themselves.
export function stopRange(meshes,low){
  const detail=low?78:127;
  const parts=meshes.map(m=>{
    const list=m.userData.list.slice(), matrices=m.instanceMatrix.array.slice();
    m.userData.list=list.slice();
    const far=m.userData.distant;
    return {m,list,matrices,min:far?detail:0,
      max:m.userData.short?(low?134:244):far?(low?435:865):detail};
  });
  let ox=Infinity,oz=Infinity,oh=Infinity;
  function update(eye){
    if((eye.x-ox)**2+(eye.z-oz)**2+(eye.y-oh)**2<9)return;
    ox=eye.x;oz=eye.z;oh=eye.y;
    for(const {m,list,matrices,min,max} of parts){
      const out=m.userData.list, buf=m.instanceMatrix.array;
      let n=0,first=Infinity;
      if(oh<max+6)for(let i=0;i<list.length;i++){
        const p=list[i],d=(p.x-ox)**2+(p.y+oz)**2+(oh-1.7)**2;
        if(d<min*min || d>=max*max)continue;
        if(out[n]!==p){
          first=Math.min(first,n);
          out[n]=p;buf.set(matrices.subarray(i*16,i*16+16),16*n);
        }
        n++;
      }
      if(n===m.count && first===Infinity)continue;
      // Keep the inactive mapping too. Instances restored to the same
      // slot already have the right matrix in both CPU and GPU storage.
      const oldCount=m.count; m.count=n;m.visible=n!==0;
      m.boundingSphere=null;m.boundingBox=null;
      if(n>0 && (first<n || n>oldCount)){
        const a=m.instanceMatrix;
        // A culled batch may have updates outstanding from a previous turn.
        a.clearUpdateRanges();a.addUpdateRange(0,n*16);
        a.needsUpdate=true;
      }
    }
  }
  // Use the same eye as the displayed batches, including the 3 m
  // refresh interval. The distant silhouette has no seat slats.
  update.hasSeat=p=>!p.poleOnly&&(p.x-ox)**2+(p.y+oz)**2+(oh-1.7)**2<detail*detail;
  return update;
}
