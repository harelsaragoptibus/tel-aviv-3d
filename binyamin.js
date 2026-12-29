// Continuous dressed-stone floor for the craft market. Coordinates in
// metres follow the centre channel around the bend at Rambam. Stone
// size, fan courses and drainage are inferred from the ground photograph.
import * as THREE from 'three';
import {film,wetGLSL} from './damp.js?v=141';
import {MAT_GLSL,LAYER,matU} from './look.js?v=141';
import {craftSections,stripe} from './binyamin-row.mjs?v=141';

export function paving(){
  const pos=[],norm=[],uv=[],axis=[],indices=[];
  const q=craftSections();
  for(const p of q){
    const k=pos.length/3,n=Math.hypot(p.nx,p.ny);
    for(const d of [-p.w,p.e]){
      pos.push(p.x+p.nx*d,0,-p.y-p.ny*d);
      norm.push(0,1,0);uv.push(d,p.s);
      axis.push(p.nx/n,p.ny/n);
    }
    if(k)indices.push(k-2,k-1,k,k-1,k+1,k);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('across',new THREE.Float32BufferAttribute(axis,2));
  g.setIndex(indices);
  return g;
}

function setts(mat,low){
  mat.customProgramCacheKey=()=>low?'craft-row-small':'craft-row';
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,matU);film(sh,low);
    sh.vertexShader=`attribute vec2 across;varying vec2 vStreet,vAlong,vField;
    `+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vStreet=uv;vAlong=across;vField=(modelMatrix*vec4(transformed,1.)).xz;
    `);
    sh.fragmentShader=`
      varying vec2 vStreet,vAlong,vField;
      ${MAT_GLSL}
      ${wetGLSL(low)}
      vec3 stoneN=vec3(0.,0.,.77);
      float lineSet(float d,float width,float px){
        return (1.-smoothstep(max(.0,width-.5*px),width+.5*px,d))*min(1.,2.*width/px);
      }
    `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      {
        vec2 q=vStreet;
        float x=abs(q.x);
        vec2 px=max(fwidth(q),vec2(.0002));
        float hw=max(px.x,px.y),nearG=1.-smoothstep(.043,.148,hw);
        float wear=mV(q*.58)+.6*mV(q*2.94)-.8;
        float inside=1.-smoothstep(2.11,2.23,x);
        vec3 col=mix(vec3(.191,.157,.126),vec3(.201,.177,.153),inside);
        col*=.973+.16*wear;
        col*=1.-.14*smoothstep(4.,7.6,x);
        float seam=0.;
        vec2 slope=vec2(0.);
        if(nearG>.001){
          // Diamond courses flank the east edge of the drain. The
          // west side rises in shallow fan-shaped arcs. Both shoulders
          // have finer courses, running across the whole forecourt.
          vec2 a=vec2(.70710678,.70710678),b=vec2(-a.y,a.x);
          vec2 grid=vec2(dot(q,a),dot(q,b))/.135;
          vec2 size=vec2(.135);
          if(q.x<-.155||x>2.17){
            float k=fract(q.x/1.248)-.5;
            float wave=sqrt(.40-k*k);
            float row=(q.y-.74*wave)/.112;
            size=vec2(.1248,.112);
            grid=vec2(q.x/size.x+.5*mod(floor(row),2.),row);
            b=normalize(vec2(.593*k/wave,1.));
            a=vec2(b.y,-b.x);
          }
          vec2 lo=(fract(grid)-.5)*size;
          vec2 edge=.5*size-abs(lo);
          vec2 fw=vec2(dot(abs(a),px),dot(abs(b),px));
          float pattern=mH(floor(grid));
          vec2 valley=vec2(lineSet(edge.x,.0036,fw.x),lineSet(edge.y,.0038,fw.y));
          seam=max(valley.x,valley.y);
          vec2 bevel=vec2(lineSet(edge.x,.008,fw.x),lineSet(edge.y,.008,fw.y));
          slope=.62*(a*sign(lo.x)*bevel.x+b*sign(lo.y)*bevel.y)*nearG;
          col*=1.+nearG*(.34*(pattern-.5)-.62*seam-.083*max(bevel.x,bevel.y));
          stoneN.z-=.073*inside+.08*(pattern-.5)*nearG;
        }
        ${low?'':`
        vec3 chips,micro;
        mSample(${LAYER.concrete}.0,q*.89,false,chips,micro);
        col*=mix(vec3(1.),clamp(chips,.55,1.6),.54);
        // The narrow course alongside the drain is polished by footfall.
        float resolved=1.-smoothstep(.005,.026,hw);
        float sand=(mV(q*125.3)-.5)*resolved;
        col*=1.+.39*sand;
        slope+=micro.xy*.55+vec2(sand*.14,-sand*.07);
        stoneN.z-=.04*inside+.09*sand;
        stoneN.z+=.15*(micro.z-.75);
        `}
        // Shallow bluestone drain, its running joint and the slotted
        // iron inlets laid into it. Keep it flush enough to walk over.
        float rim=lineSet(x,.246,px.x);
        float centre=lineSet(x,.153,px.x);
        float cut=lineSet(abs(x-.149),.0057,px.x);
        float bed=lineSet(abs(x-.233),.0047,px.x);
        float joint=lineSet(abs(fract(q.y/.546)-.5)*.546,.006,px.y);
        float gutter=lineSet(x,.018,px.x);
        vec3 border=vec3(.141,.122,.109)*(.917+.24*wear-.38*joint);
        vec3 drain=vec3(.158,.146,.14)*(.875+.18*wear-.54*joint-.62*gutter);
        col=mix(mix(col,border,rim),drain,centre)*(1.-.5*max(cut,bed));
        slope=mix(slope,vec2(-sign(q.x)*.085,0.),rim);
        stoneN.z=mix(stoneN.z,.53,rim);
        float slot=abs(fract((q.y-1.35)/16.38)-.5)*16.38;
        if(slot<.51&&x<.27){
          float plate=lineSet(x,.181,px.x)*lineSet(slot,.36,px.y);
          float pit=lineSet(x,.145,px.x)*lineSet(slot,.301,px.y);
          float mouth=lineSet(abs(fract(q.y/.062)-.5)*.062,.015,px.y)*pit;
          col=mix(col,vec3(.076,.065,.059)*(1.-.91*mouth),plate);
          stoneN.z=mix(stoneN.z,.49,plate);
        }
        // Mineral yellow edge paint, scuffed through over joints.
        float marking=lineSet(abs(x-${stripe.toFixed(3)}),.054,px.x);
        float flecks=(mV(q*66.5)-.5)*(1.-smoothstep(.006,.028,hw));
        float age=smoothstep(.16,.48,mV(q*7.5)+wear*.28+flecks*1.4+px.y);
        col=mix(col,vec3(.78,.487,.109)*(.83+.24*wear),marking*(.39+.58*age)*(1.-.65*seam));
        vec2 n=normalize(vAlong);
        stoneN.xy=slope.x*vec2(n.x,-n.y)+slope.y*vec2(-n.y,-n.x);
        diffuseColor.rgb=col;
        wetGround(vField,.76,diffuseColor.rgb,stoneN);
      }
    `)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(stoneN.x,0.,stoneN.y));`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(stoneN.z,.11,.93);`);
  };
  return mat;
}

export function buildCraftWalk({Lit,lowq,world,flatLayer}){
  const m=new THREE.Mesh(paving(),setts(new Lit({color:0x94837a,roughness:.78}),lowq));
  m.name='Nahalat Binyamin';
  m.receiveShadow=true;
  m.userData.kind='area';
  flatLayer(m,.121);
  world.add(m);
  return m;
}
