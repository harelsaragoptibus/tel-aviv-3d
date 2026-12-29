import * as T from 'three';
import {channelStrip} from './channel-section.mjs?v=142';
import {swimmingSurface} from './pool-finish.js?v=142';
import {surfaceWeather} from './daylight.mjs?v=142';

// Low flow follows the eastern runnel. Each vertex carries its own
// displacement toward the top of the wet bed for sustained rain. Water
// never reaches a road surface. There is no flood prediction here.
export function channelWater(B,floor) {
  const {position,delta,index}=channelStrip(floor);
  if(!index.length)return 0;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('aFlood',new T.Float32BufferAttribute(delta,3));
  const normal=new Float32Array(position.length);
  for(let i=1;i<normal.length;i+=3)normal[i]=1;
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();geometry.boundingSphere.radius+=32;
  const mat=new B.Lit({color:0x455946,roughness:.132,metalness:0,envMapIntensity:.42});
  swimmingSurface(mat,`
    float stain=.48+.27*sin(dot(p,vec2(.23,.42)))+.24*sin(dot(p,vec2(.16,-.18)));
    diffuseColor.rgb*=mix(vec3(.74,.78,.84),vec3(1.31,1.20,.92),stain);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.117,.096,.056),uChannel*.54);
  `,surfaceWeather.uRainTime,B.lowq,sh=>{
    sh.uniforms.uChannel=surfaceWeather.uWet;
    sh.fragmentShader='uniform float uChannel;\n'+sh.fragmentShader;
    sh.vertexShader='uniform float uChannel; attribute vec3 aFlood;\n'+
      sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed+=aFlood*smoothstep(.025,1.,uChannel);`);
  });
  const name=mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey=()=>name()+'|ayalon';
  mat.defines={...mat.defines,SK_OFF:1};
  const water=new T.Mesh(geometry,mat);
  water.raycast=()=>{};water.receiveShadow=true;
  water.name='Ayalon / seasonal flow';
  water.userData.noPhoto=true;
  B.world.add(water);
  return index.length/3;
}
