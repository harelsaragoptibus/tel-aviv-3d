// The full cab and wheels still draw at driving distance. Once a wheel
// covers about two pixels, a tyre and underframe keep the same silhouette.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function distantChassis(colored, trailer=false) {
  const pieces=[];
  const box=(x,h,l,w,d,color)=>pieces.push(colored(
    new THREE.BoxGeometry(l,d,w).translate(x,h,0),color));
  box(0,.22,trailer?5.8:11.2,2.33,.16,0x191c22);
  for(const x of trailer?[0]:[-3.6,3.6])for(const side of [-1,1]){
    const tire=new THREE.CylinderGeometry(.5,.5,.28,8);
    pieces.push(colored(tire.rotateX(Math.PI/2).translate(x,.38,1.165*side),0x181a1b));
  }
  if(!trailer)box(-1.2,3.23,2.9,1.7,.36,0xc6c7ca);
  return mergeGeometries(pieces);
}
