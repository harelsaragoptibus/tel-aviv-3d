// The exposed strip of kurkar and low, salt-tolerant scrub between the
// two walks. The split around the short spur at 11941 is intentional.
// Edges read from the municipal aerial against paths 4255, 9954, 14518.
// [northing, west, east]. Individual stones and plant groups inferred.
import * as T from 'three';
import {publicGround,greenLawn} from './plaza-surface.mjs?v=143';
import {rockGeometry,rockMaterial} from './rocks.js?v=143';
import {hs} from './roof-layout.mjs?v=143';

export const banks=[
  [[9,-2260.2,-2253.1],[27,-2259.1,-2249.6],[48,-2255.9,-2245.9],
    [69,-2252.7,-2241.8],[83,-2250.8,-2233.7],[89,-2250.1,-2234.9],
    [102,-2247.3,-2235.8],[111,-2245.3,-2235.1],[126,-2241.8,-2232.6],
    [143,-2238.1,-2230.8],[154,-2235.4,-2227.2],[164,-2231.7,-2223.5],
    [174,-2225.5,-2220.2],[181,-2221.8,-2218.7]],
  [[237,-2212.6,-2206.2],[250,-2209.1,-2205.8],[258,-2207.3,-2206.1]],
  [[319,-2198.8,-2184.5],[328,-2196.8,-2179.6],[343,-2193.8,-2171.1],
    [362,-2189.3,-2161.2],[377,-2185.1,-2150.3],[392,-2181.2,-2143.6],
    [405,-2177.7,-2140.1],[413,-2171.7,-2137.5],[422,-2166.9,-2126.4],
    [442,-2154.2,-2119.7],[470,-2136.2,-2107.9],
    [492,-2123.2,-2098.8],[503,-2118.1,-2093.2]]
];
export function spans(section,y){
  for(let j=1;j<section.length;j++){
    const [a,x,u]=section[j-1],[b,t,v]=section[j];
    if(a<=y&&b>=y){
      const s=(y-a)/(b-a);
      return [x+s*(t-x),u+s*(v-u)];
    }
  }
}
const kurkar={id:'kurkar',body:`
  float sandMix=sN(p*vec2(.241,.143))*.47+.33*sN(p*.585)+.2*sN(p*2.47);
  float dry=smoothstep(.356,.557,sandMix+.21*(sN(.12*p)-.5));
  float weeds=(1.-smoothstep(.254,.499,sandMix))*(.73+.27*sN(p*3.72));
  float pebbles=sH(floor(p*8.))-.5;
  float dust=.174*(sN(p*vec2(1.13,.57))-.51)+.34*sAA(p*8.)*pebbles;
  diffuseColor.rgb*=mix(vec3(.506,.598,.53),vec3(1.04,1.01,.94),dry)+dust;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.079,.026)*(.884+2.*dust),weeds);
  sNr.xy+=vec2(.16*dust,.17*sAA(p*8.)*pebbles);
  sNr.z=.841-.193*uWet+.058*weeds;
`};
const ring=section=>section.flatMap(([y,x])=>[x,y]).concat(section.slice().reverse().flatMap(([y,,x])=>[x,y]));

export function bluffScatter({pathFree,openPaving=()=>true,roadGap,treeNear,lowq,inside,freePole,level}){
  const rocks=[],plants=[];
  for(const section of banks){
    for(let y=section[0][0]+1;y<section.at(-1)[0]-1;y+=1.163){
      const [x0,x1]=spans(section,y);
      for(let x=x0+.98;x<x1-.91;x+=1.286){
        const a=hs(x,y),b=hs(y,2*x);
        const u=x+.67*(a-.5),v=y+.77*(b-.5);
        const pack=.5+.21*Math.sin(.737*u+.34*v)+.27*Math.sin(.807*v-.44*u);
        if(hs(x+2.316,y)>pack*.81||level(u,v)<-.02||!pathFree(u,v,1.427)||
           inside(u,v)||treeNear(u,v,1.24)<1.24||roadGap(u,v)<1.66||!freePole(u,v))continue;
        // At the northern bend the surveyed kerb of 11944 lies up to
        // 4.75 m beyond the routing ribbon. Reserve the actual rock
        // footprint (up to .90 m) and a narrow shoulder at the kerb.
        if(!openPaving(u,v,1.12))continue;
        if(hs(v,x)<.42+.162*Math.cos(.63*x+.71*y)){
          if(lowq&&a>.49)continue;
          rocks.push([u,v,.26+.628*b,.109+a*a*.46,.25+.342*a]);
        }else if(!lowq||b>.35){
          plants.push([u,v,2*Math.PI*a,.535+.595*b,.126+.375*b,0]);
        }
      }
    }
  }
  return {rocks,plants};
}

function outcrops(options,list){
  if(!list.length)return;
  const {world,grain,lowq,Lit,LAYER}=options;
  const src=Array.from({length:4},(_,i)=>rockGeometry(i+33,0));
  const P=[],I=[],C=[],colors=['#9d7e56','#ab8e6b','#d1b085','#ae8d64'].map(s=>new T.Color(s));
  for(const [j,[x,y,w,h,r]] of list.entries()){
    const g=src[j&3],color=colors[Math.floor(hs(x,y)*4)],a=j*2.48;
    const off=P.length/3,p=g.attributes.position,c=Math.cos(a),s=Math.sin(a);
    for(let k=0;k<p.count;k++){
      const u=p.getX(k)*w,v=p.getZ(k)*r;
      P.push(x+u*c+v*s,-.066+p.getY(k)*h,-y-u*s+v*c);
      const f=.77+.23*p.getY(k);
      C.push(color.r*f,color.g*f,color.b*f);
    }
    for(const i of g.index.array)I.push(i+off);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));
  g.setAttribute('color',new T.Float32BufferAttribute(C,3));
  g.setIndex(I);g.computeVertexNormals();
  const m=new Lit({vertexColors:true,roughness:.83});
  const mesh=new T.Mesh(g,rockMaterial(grain(m,LAYER.stained,2.61,.56)));
  mesh.name='Independence gardens / kurkar';
  mesh.receiveShadow=true;mesh.castShadow=!lowq;mesh.raycast=()=>{};
  mesh.userData.noPhoto=true;
  world.add(mesh);
}

export function parkBluffs(options){
  const {areas,planting,SURF}=options;
  publicGround(options,banks.map(ring),SURF.gravel,0xab926c,kurkar,.088,'Independence gardens / bank');
  const plots=[5772,5773,5774,5775,5776,5777].map(i=>areas[i].r[0]);
  publicGround(options,plots,SURF.grass,0x697c48,greenLawn,.087,'Spiegel Garden / turf');
  const {rocks,plants}=bluffScatter(options);
  outcrops(options,rocks);
  for(const plant of plants)planting.addHedge(...plant);
}
