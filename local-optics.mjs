// The orbit target can be hundreds of metres closer to a tree than the
// eye. Use the apparent crown size when choosing branch density. A wide,
// tall specimen keeps the more detailed model longer than a young tree.
export function opticalReach(camera) {
  return Math.max(.9,Math.min(1.85,(camera?.zoom||1)*Math.tan(28*Math.PI/180)/
    Math.tan((camera?.fov||56)*Math.PI/360)));
}

export function crownDistance(tr,eye,ground,lens) {
  const radius=tr[7]*tr[11], height=tr[8]*tr[12];
  const size=Math.max(.74,Math.min(1.15,Math.sqrt((radius*2+height)/15)));
  const x=tr[0]-eye.x, y=eye.y-ground-.68*height, z=tr[1]+eye.z;
  return Math.sqrt(x*x+y*y+z*z)/(size*lens);
}

// Keep the full balcony assembly at street height. As the camera rises,
// the existing relief layer takes over in bands. Both draw the same bays.
// The centre follows the eye, biased towards what the viewer points at.
export function frontRange(x,y,camera,ground,max) {
  if(!camera)return [x,y,max];
  const p=camera.position, lens=opticalReach(camera);
  const dx=x-p.x, dy=y+p.z;
  const fraction=Math.min(1,Math.min(45,max*.45)/Math.max(.01,Math.hypot(dx,dy)));
  const above=Math.max(0,p.y-ground-24)/lens;
  const ratio=Math.max(0,1-(above/116)**2);
  const radius=ratio===1?max:Math.min(max,Math.round(max*ratio/12)*12);
  return [p.x+dx*fraction,-p.z+dy*fraction,radius<24?0:radius];
}

// Orbiting a distant target can leave a large foreground crown outside
// the target's search circle. Keep a bounded number of these trees in
// the normal instance batches. A street walk already has full coverage.
export function foregroundCrowns(ctx,x,y,eye,lens,active,next,distances) {
  const {camera,lowq,tgrid,TCELL,treeOk,ground}=ctx;
  if(!camera || camera.position.y>(lowq?86:112) ||
    Math.hypot(x-eye.x,y+eye.z)<(lowq?24:80))return;
  const frame=camera.matrixWorld.elements, projection=camera.projectionMatrix.elements;
  const max=lowq?12:8, radius=lowq?56:72, best=[];
  const i0=Math.floor((eye.x-radius)/TCELL), i1=Math.floor((eye.x+radius)/TCELL);
  const j0=Math.floor((-eye.z-radius)/TCELL), j1=Math.floor((-eye.z+radius)/TCELL);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
    const cell=tgrid.get(i*100003+j);
    if(!cell)continue;
    for(const tr of cell){
      if(next.has(tr)||!tr[5]||!(tr[7]>0)||!treeOk(tr))continue;
      const dx=tr[0]-eye.x, dz=-tr[1]-eye.z;
      if(dx*dx+dz*dz>radius*radius)continue;
      const floor=ground?.(tr[0],tr[1])??0, h=tr[8]*tr[12], r=tr[7]*tr[11];
      const dy=floor+.68*h-eye.y;
      const depth=-(frame[8]*dx+frame[9]*dy+frame[10]*dz);
      // Include crowns that straddle the view edge. Keep a larger margin
      // on an existing model to cover the nine metres between updates.
      const keep=active.has(tr), margin=Math.max(r,.4*h)+(keep?9:3);
      if(depth< -r || Math.abs(frame[0]*dx+frame[1]*dy+frame[2]*dz)>depth/projection[0]+margin ||
        Math.abs(frame[4]*dx+frame[5]*dy+frame[6]*dz)>depth/projection[5]+margin)continue;
      const projected=projection[5]*Math.max(r,h*.24)/Math.max(1,depth);
      if(projected<(keep ? .075 : .10))continue;
      const d=crownDistance(tr,eye,floor,lens);
      if(d>(lowq?62:80))continue;
      // Keep the incumbent when another tree is at a similar range.
      const rank=d-(keep?9:0);
      let at=best.length;
      while(at&&best[at-1].rank>rank)at--;
      if(at>=max)continue;
      best.splice(at,0,{tr,d,rank});
      if(best.length>max)best.pop();
    }
  }
  for(const {tr,d} of best){next.add(tr);distances.set(tr,d);}
}
