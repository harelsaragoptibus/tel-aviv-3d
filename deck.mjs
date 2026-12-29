import * as THREE from 'three';
import {film,wetGLSL} from './damp.js?v=142';
import {MAT_GLSL} from './look.js?v=142';
import {area,inPoly,edgeD} from './roof-layout.mjs?v=142';

// The boards curve with the long, continuous promenade. Work in metres
// about the centre of the north apron. No texture tiling or double layer
// at the joins. A 4 mm shadow gap gradually averages out in the distance.
export function timberDeck(mat,low){
  mat.customProgramCacheKey=()=>low?'deck-mobile':'deck-ipe';
  mat.onBeforeCompile=sh=>{
    film(sh,low);
    sh.vertexShader='varying vec2 vBoard;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBoard=(modelMatrix*vec4(transformed,1.)).xz;');
    sh.fragmentShader=`
      varying vec2 vBoard;
      ${MAT_GLSL}
      ${wetGLSL(low)}
      vec3 boardN=vec3(0.,0.,.7);
      float deckHash(vec2 p){
        vec3 k=fract(p.xyx*vec3(.1031,.11369,.13787));
        k+=dot(k,k.yzx+19.19);
        return fract((k.x+k.y)*k.z);
      }
    `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      {
        vec2 p=vec2(vBoard.x+1880.,-vBoard.y-1320.);
        vec2 axis=vec2(.407,.9134);
        float along=dot(p,axis);
        float turn=.000249*along*along;
        vec2 q=vec2(along,dot(p,vec2(axis.y,-axis.x))-turn);
        vec2 px=max(fwidth(q),vec2(.0001));
        float row=floor(q.y/.146);
        float batch=deckHash(vec2(row,12.8));
        vec2 size=vec2(2.48+1.56*batch,.146);
        vec2 part=q/size+vec2(batch,0.);
        vec2 board=floor(part),local=(fract(part)-.5)*size;
        vec2 edge=size*.5-abs(local);
        vec2 visible=1.-smoothstep(size*.23,size*.92,px);
        vec2 joint=(1.-smoothstep(.002+.0*px,.004+.56*px,edge))*(.006/(px+.006))*visible;
        float seed=deckHash(board);
        float salt=.14*sin(.26*q.x+.12*q.y)+.33*sin(.53*q.y+.261*q.x)+.14*sin(.8*q.x-.42*q.y);
        float mottled=.94+.09*salt;
        float streak=(seed-.5)*visible.y;
        diffuseColor.rgb*=mottled+vec3(.29,.34,.393)*streak;
        diffuseColor.rgb*=1.-.81*max(joint.x,joint.y);
        boardN.z=.647+.13*streak+.061*salt;
        ${low?'':`
        if(px.y<.109){
          float wood=q.y+.003*sin(q.x*3.+seed*42.)+.009*sin(q.x*1.64+28.*seed);
          float grain=sin(wood*588.)*.036*(1.-smoothstep(.002,.009,px.y));
          grain+=.062*cos(wood*171.)*(1.-smoothstep(.01,.033,px.y));
          diffuseColor.rgb*=1.+grain;
          vec2 pin=vec2(edge.x-.047,edge.y-.033);
          float dotR=length(pin),aa=min(.028,.5*max(px.x,px.y));
          float nail=(1.-smoothstep(.004,.008+aa,dotR))*(1.-smoothstep(.005,.023,aa));
          diffuseColor.rgb*=1.-nail*.58;
          float tilt=sign(local.y)*joint.y*.49+.043*grain+.018*streak;
          boardN.xy=tilt*axis.yx+sign(local.x)*joint.x*.267*vec2(axis.x,-axis.y);
          boardN.z-=nail*.31;
        }`}
        wetGround(vBoard,.73,diffuseColor.rgb,boardN);
      }
    `)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       normal=normalize(normal+mat3(viewMatrix)*vec3(boardN.x,0.,boardN.y));
    `)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
       roughnessFactor=clamp(boardN.z,.115,.92);`);
  };
  return mat;
}

// The opening in the deck and the mapped sand polygon coincide. Spread
// a curved lip out from that exact contour. Keep broad access points at
// the south and north ends. Profile heights are estimates, not a DEM.
// Store the triangles in a small lookup so feet touch the same surface.
export function portRim(site,low){
  const flat=site.r[0],p=[];
  for(let i=0;i<flat.length;i+=2)p.push([flat[i],flat[i+1]]);
  if(area(p)<0)p.reverse();
  const ox=-1876,oy=1319;
  if(!inPoly(ox,oy,p))return null;
  const P=[],I=[],cells=new Map(),bands=low?7:13,stride=bands+1;
  const key=(x,y)=>Math.floor((x-ox)/2)+64*Math.floor((y-oy)/2);
  function sample(x,y){
    const dx=x-ox,dy=y-oy,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
    const lobe=Math.pow(Math.max(.0,Math.abs(Math.cos(a+.58))),1.7);
    const width=3.73+.96*lobe+.74*Math.sin(3*a+.24);
    const high=.045+lobe*(.584-.126*Math.sin(4*a));
    const top=.43+.127*Math.sin(a*3.);
    for(let j=0;j<=bands;j++){
      const t=j/bands,k=width*t/r;
      const f=t<=top?t/top:(1-t)/(1-top);
      const h=high*(f*f*(3-2*f))+.041*(1-t);
      P.push(x+dx*k,h,-y-dy*k);
    }
  }
  for(let i=0;i<p.length;i++){
    const [x,y]=p[i],[u,v]=p[(i+1)%p.length];
    const n=Math.ceil(Math.hypot(u-x,v-y)/(low?1.53:.63));
    for(let j=0;j<n;j++)sample(x+(u-x)*j/n,y+(v-y)*j/n);
  }
  function tri(a,b,c){
    I.push(a,b,c);
    const x=P[3*a],y=-P[3*a+2],u=P[3*b],v=-P[3*b+2],s=P[3*c],t=-P[3*c+2];
    const m=1/((u-x)*(t-y)-(s-x)*(v-y));
    const test=[x,y,(t-y)*m,(x-s)*m,(y-v)*m,(u-x)*m,P[3*a+1],P[3*b+1],P[3*c+1]];
    for(let i=Math.floor((Math.min(x,u,s)-ox)/2);i<=Math.floor((Math.max(x,u,s)-ox)/2);i++)
      for(let j=Math.floor((Math.min(y,v,t)-oy)/2);j<=Math.floor((Math.max(y,v,t)-oy)/2);j++){
        const k=i+64*j;
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(test);
      }
  }
  const count=P.length/3;
  for(let i=0;i<count;i+=stride){
    const k=(i+stride)%count;
    for(let j=0;j<bands;j++){
      tri(i+j,i+j+1,k+j+1);tri(i+j,k+j+1,k+j);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geometry.setIndex(I); geometry.computeVertexNormals();
  const rise=(x,y)=>{
    if(x<ox-30||x>ox+30||y<oy-30||y>oy+32)return 0;
    const a=cells.get(key(x,y));
    if(a)for(const q of a){
      const dx=x-q[0],dy=y-q[1];
      const u=dx*q[2]+dy*q[3],v=dx*q[4]+dy*q[5];
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)return q[6]*(1-u-v)+q[7]*u+q[8]*v;
    }
    return 0;
  };
  const inPlayArea=(x,y,pad=0)=>Math.abs(x-ox)<25+pad&&Math.abs(y-oy)<25+pad &&
    (inPoly(x,y,p)||edgeD(x,y,p)<pad);
  return {geometry,rise,inPlayArea};
}

// The grid can put inferred promenade lamps in the sand pit. Search
// outward on this same deck, preserving all surveyed lamp coordinates.
// Give these single-head infill lamps the curved arms used by the port.
export function deckLights(L,rim,site,free){
  const flat=site.r[0],outline=[];
  for(let i=0;i<flat.length;i+=2)outline.push([flat[i],flat[i+1]]);
  const safe=(x,y)=>inPoly(x,y,outline)&&edgeD(x,y,outline)>.88&&
    !rim.inPlayArea(x,y,1.22)&&rim.rise(x,y)<.018&&free(x,y);
  let changed=0;
  for(let i=0;i<L.list.length;i++){
    const l=L.list[i];
    let [x,y]=l;
    if(x< -1980||x> -1690||y<1190||y>1550||l[3]!==1||l[6]!=='disc'||
      l[4]!==1||l[7]>=0||l.gone||!inPoly(x,y,outline))continue;
    if(rim.inPlayArea(x,y,1.2)||rim.rise(x,y)>.018){
      let moved=false;
      for(let r=1;r<=20&&!moved;r++)for(let j=0;j<24;j++){
        const a=.2617994*j-.56,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
        if(!safe(px,py)||L.list.some(q=>q!==l&&Math.abs(q[0]-px)<7&&Math.hypot(q[0]-px,q[1]-py)<7))continue;
        L.move(i,px,py); x=px;y=py;moved=true;break;
      }
      if(!moved)continue;
    }
    const a=y<1260?1.39:-.61;
    l[2]=a;l[6]='swan';
    const j=L.begin(i);
    L.pos[j*3]=x+2.65*Math.cos(a);
    L.pos[j*3+1]=l[5]+3.01;
    L.pos[j*3+2]=-y-2.65*Math.sin(a);
    L.size[j]=9;
    changed++;
  }
  return changed;
}
