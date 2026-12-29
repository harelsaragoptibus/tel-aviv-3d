import * as T from 'three';

// Local material IDs keep the fittings in a single draw per rigid section.
export function lining(low){
  const dark={value:0};
  const material=low ? new T.MeshLambertMaterial({vertexColors:true}) :
    new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.06});
  material.onBeforeCompile=sh=>{
    sh.uniforms.cDark=dark;
    sh.vertexShader='attribute float trimType;varying float layer;varying vec3 localP;\n'+
      sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n layer=trimType;localP=position;');
    sh.fragmentShader=`
      varying float layer; varying vec3 localP; uniform float cDark;
      float cRandom(vec2 v){vec3 p=fract(v.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float edge=abs(localP.z), h=localP.y;
      vec2 clothUv=vec2(localP.z,localP.x+localP.y*.96);
      float shade=mix(.6,1.,smoothstep(.36,.94,h))*mix(1.,.73,smoothstep(.99,1.25,edge));
      if(layer==1.) {
        // Seat jacquard, 19 mm staggered repeat with small thread variation.
        vec2 q=clothUv*vec2(53.,45.);
        float blend=1.-smoothstep(.46,1.1,length(fwidth(q)));
        q.x+=step(.5,fract(q.y*.5))*.5;
        float k=cRandom(floor(q));
        float mark=step(.25,k)*step(length((fract(q)-.5)*vec2(1.6,1.)),.35);
        diffuseColor.rgb=mix(diffuseColor.rgb*1.12,mix(vec3(.018,.079,.147),mix(vec3(.055,.213,.291),vec3(.22,.36,.39),step(.904,k)),mark),blend);
      }else if(layer==2.){
        // Slip-resistant floor with runners and local shadows under the seats.
        vec2 q=localP.xz*147.;
        float fleck=cRandom(floor(q));
        float fine=1.-smoothstep(.4,1.,length(fwidth(q)));
        diffuseColor.rgb*=mix(1.,.76+.37*fleck+.58*step(.95,fleck),fine);
        float seat=smoothstep(.26,.65,edge)*(1.-smoothstep(-1.,.1,localP.x));
        diffuseColor.rgb*=(1.-.61*seat)*(.88+.12*smoothstep(.018,.07,abs(edge-.43)));
      }else if(layer==3.) shade=1.;
      else if(layer==4.)shade*=.76+min(1.,edge)*.28;
      ${low?'':`else if(layer==5.){
        vec2 q=vec2(localP.x+.47*localP.z,localP.y+.76*localP.z)*472.;
        diffuseColor.rgb*=1.+(.5-cRandom(floor(q)))*.18*(1.-smoothstep(.37,1.4,length(fwidth(q))));
      }`}
      diffuseColor.rgb*=shade;
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=layer==1.?.90:layer==4.?.30:layer==2.?.69:layer==5.?.78:.52;`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=layer==4.?.68:.012;`)
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(layer==3.)totalEmissiveRadiance+=vec3(.92,.9,.82)*(.28+1.24*cDark);
      if(localP.x<-.48)totalEmissiveRadiance+=diffuseColor.rgb*(.07+.36*cDark);
      if(localP.x>-.49 && (layer==5.||layer==4.)) {
        float spill=1.-smoothstep(.22,1.28,distance(localP,vec3(.41,1.45,-.45)));
        totalEmissiveRadiance+=cDark*vec3(.65,.83,.98)*(.27+spill*.62)*diffuseColor.rgb;
      }
    `);
  };
  return {material,dark};
}
