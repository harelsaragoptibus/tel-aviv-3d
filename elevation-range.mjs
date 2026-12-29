import {Frustum} from 'three';

// Each square is raised when one of its four surveyed corners is raised.
// Summing the vertices once answers a query on any rectangle in four
// reads, including a long empty stretch of water next to the Jaffa ridge.
export function elevationRange(rect,step,read) {
  const nx=Math.ceil((rect.x1-rect.x0)/step)+1;
  const ny=Math.ceil((rect.y1-rect.y0)/step)+1;
  const stride=nx+1, sum=new Uint32Array((ny+1)*stride);
  for(let j=0;j<ny;j++){
    const y=rect.y0+j*step, p=j*stride;
    let active=0;
    for(let i=0;i<nx;i++){
      if(read(rect.x0+i*step,y)>.004)active++;
      sum[p+stride+i+1]=sum[p+i+1]+active;
    }
  }
  return (x0,y0,x1,y1)=>{
    if(x1<=rect.x0||x0>=rect.x1||y1<=rect.y0||y0>=rect.y1)return false;
    const x=Math.max(0,Math.floor((x0-rect.x0)/step));
    const y=Math.max(0,Math.floor((y0-rect.y0)/step))*stride;
    const u=Math.min(nx,Math.floor((x1-rect.x0)/step)+2);
    const v=Math.min(ny,Math.floor((y1-rect.y0)/step)+2)*stride;
    return sum[v+u]-sum[v+x]-sum[y+u]+sum[y+x]>0;
  };
}

// The scene normally owns flat bounds. The streaming, light and
// occlusion lists have already expanded their own boxes and spheres.
// Capture the raw tests before hill.install decorates Three's frustum.
const {intersectsBox,intersectsSphere}=Frustum.prototype;
export function includesBox(view,raised) {
  if(!(view instanceof Frustum))return view.intersectsBox(raised);
  return intersectsBox.call(view,raised);
}
export function includesBall(view,raised) {
  if(!(view instanceof Frustum))return view.intersectsSphere(raised);
  return intersectsSphere.call(view,raised);
}
