// Meshes for individually drawn enclosures keep the same reflection path
// as other polished glass. Interpolate the window coordinates in the room
// frame. Curtain position and lamplight stay attached as the viewer moves.
import { BufferAttribute } from 'three';

export function roomCoordinates(g,house,index) {
  const p=g.getAttribute('position'), n=p.count;
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  const horizontal=max.x-min.x>max.z-min.z ? 'x':'z';
  const value=horizontal==='x' ? i=>p.getX(i) : i=>p.getZ(i);
  const width=Math.max(.01,max[horizontal]-min[horizontal]);
  const height=Math.max(.01,max.y-min.y);
  const f=Math.sin(house*6.21+index*13.6)*13235.13;
  const a=new Uint8Array(3*n);
  for(let i=0;i<n;i++){
    a[3*i]=Math.round(255*(value(i)-min[horizontal])/width);
    a[3*i+1]=Math.round(255*(p.getY(i)-min.y)/height);
    a[3*i+2]=Math.round(255*(f-Math.floor(f)));
  }
  g.setAttribute('aRoom',new BufferAttribute(a,3,true));
}

export function domesticGlass(Lit,night) {
  const mat=new Lit({vertexColors:true,roughness:.105,metalness:.06});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uRoomNight=night;
    sh.vertexShader='attribute vec3 aRoom; varying vec3 vRoom;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvRoom=aRoom;');
    sh.fragmentShader='uniform float uRoomNight; varying vec3 vRoom;\n'+sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        float s=vRoom.z, y=vRoom.y, x=mix(vRoom.x,1.-vRoom.x,step(.5,s));
        float gap=fract(s*15.78);
        float wave=cos(84.*x+y*(gap-.5)*3.);
        float edge=x+.036*y-.006*wave;
        float curtain=1.-smoothstep(.04+gap*.42,.051+gap*.42,edge);
        float weave=curtain*(.81+.18*wave);
        float roomshade=.50+.42*smoothstep(-.31,.94,y)+.14*s;
        vec3 linen=mix(vec3(.24,.21,.174),vec3(.22,.235,.249),gap);
        diffuseColor.rgb=mix(diffuseColor.rgb*roomshade,linen,weave*.64);
        float on=smoothstep(.34,.43,s)*smoothstep(fract(s*9.)*.38,.95,uRoomNight);
        vec3 tint=mix(vec3(.69,.36,.149),vec3(.57,.53,.43),fract(s*3.26));
        totalEmissiveRadiance+=tint*(.52+.51*fract(s*8.))*
           roomshade*on*(1.-.63*weave);
      }`);
  };
  return mat;
}
