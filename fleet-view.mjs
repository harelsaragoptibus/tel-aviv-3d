import {Frustum,Matrix4} from 'three';

// Culling the shells is independent from tracking the fleet. The driver,
// hinge, route progress and the live bus slot keep running off screen.
// The vertical band covers the difference in terrain at the two ends
// plus decks, underpasses and coach height. Give objects a generous apron
// for cast shadows, a turn, mirrors and a trailer behind the reference point.
export function fleetView(){
  const frustum=new Frustum(),vp=new Matrix4();
  const planes=new Float64Array(12);
  let cx=0,cy=0;
  function begin(camera){
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    cx=camera.position.x;cy=-camera.position.z;
    for(let i=0;i<6;i++){
      const p=frustum.planes[i],n=p.normal;
      planes[2*i]=p.constant+82+Math.abs(n.y)*68;
      planes[2*i+1]=p.constant+36+Math.abs(n.y)*68;
    }
  }
  function visible(x,y,lowSun=false) {
    if((x-cx)**2+(y-cy)**2<150*150)return true;
    const j=lowSun?0:1;
    for(let i=0;i<6;i++){
      const n=frustum.planes[i].normal;
      if(n.x*x-n.z*y+planes[2*i+j]<0)return false;
    }
    return true;
  }
  return {begin,visible};
}
