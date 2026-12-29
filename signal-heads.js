import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SIGNAL_ARM={x:-3.55,raise:2.94,z:.292};
const steel=0x7e868a, dark=0x24282a;
export function makeSignals(colored,boxAt,low){
  let pieces;
  const box=(c,...args)=>pieces.push(colored(boxAt(...args),c));
  function post(x,h,X,H,r,c=steel){
    const len=Math.hypot(X-x,H-h),g=new T.CylinderGeometry(r*.87,r,len,low?5:8);
    g.rotateZ(Math.atan2(x-X,H-h));
    g.translate((x+X)/2,(h+H)/2,0);
    pieces.push(colored(g,c));
  }
  function head(x,y){
    box(dark,.357,1.013,.216,x,y+2.415,.155);
    for(let i=0;i<3;i++){
      const h=y+3.185-i*.28;
      box(0x15191c,.259,.042,.20,x,h+.109,.329);
      if(!low)for(const side of [-1,1])box(dark,.025,.164,.125,x+side*.117,h-.043,.297);
    }
  }
  function pole(arm){
    pieces=[];
    post(0,0,0,arm?4.91:3.59,.082);
    post(0,.02,0,.33,.11);
    box(0x303638,.199,.083,.199,0,.313,0);
    box(dark,.245,.53,.161,0,1.83,.16);
    head(0,0);
    if(arm){
      // The overhead heads hang over the nearest lane. Their lowest
      // edge clears even the tallest vehicles in the model.
      post(0,4.88,-.23,5.34,.081);
      post(-.23,5.34,-.61,5.62,.079);
      post(-.61,5.62,-3.55,6.04,.075);
      post(-3.55,5.58,-3.55,6.57,.062);
      head(SIGNAL_ARM.x,SIGNAL_ARM.raise);
    }
    return mergeGeometries(pieces);
  }
  function refuge(){
    pieces=[];
    post(0,0,0,7.52,.114);
    post(-5.47,5.38,5.47,5.38,.064);
    for(const d of [-1,1]){
      post(0,6.19,d*.8,7.37,.085);
      post(d*.8,7.37,d*2,7.9,.076);
      box(0x555a57,.78,.128,.42,d*2.26,7.81,0);
      box(0xd1cfb4,.59,.063,.36,d*2.3,7.76,0);
      box(dark,1.01,.418,.22,d*3.49,5.04,0);
      box(0x353a39,.876,.872,.136,d*5.18,4.93,0);
      box(0xd3d4cc,.821,.82,.181,d*5.18,4.956,0);
      box(0x244e8e,.735,.735,.192,d*5.18,4.997,0);
      const x=d*5.18, mesh=new T.BufferGeometry();
      mesh.setAttribute('position',new T.Float32BufferAttribute([
        x-.31,5.09,.1, x+.31,5.09,.1, x,5.655,.1,
        x-.31,5.09,-.1,x,5.655,-.1,x+.31,5.09,-.1
      ],3));
      mesh.computeVertexNormals();
      pieces.push(colored(mesh,0xefede1));
      box(dark,.117,.286,.22,x,5.152,0);
    }
    return mergeGeometries(pieces);
  }
  return {simple:pole(false),arm:pole(true),beacon:refuge()};
}

// Matrices in the lens pass and in the static frame share the local axes.
export function signalLenses(p,phase,time,emit){
  if(p.beacon){
    const on=(Math.floor(time*2)&1)?1:-1;
    for(const dir of [-1,1])
      for(const d of [-1,1])emit(dir*3.49+d*.25,5.245,dir*.132,1,d===on,dir<0);
    return;
  }
  for(let j=0;j<(p.arm?2:1);j++){
    const dz=j?SIGNAL_ARM.raise:0;
    for(let k=0;k<3;k++)emit(j?SIGNAL_ARM.x:0,3.185-.28*k+dz,SIGNAL_ARM.z,k,k===phase,false);
  }
  emit(0,2.192,.252,0,phase!==0,false);
  emit(0,1.991,.252,2,phase===0,false);
}
