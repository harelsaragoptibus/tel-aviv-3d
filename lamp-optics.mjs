// Apertures in fixture-local metres, matching furniture-kits.js. X runs
// along the arm. The narrow glow belongs at its emitting face. The wide
// ground pools retain their original count and energy per luminaire.
const spots=[],crown=[];
for(let i=0;i<4;i++)for(const sign of [-1,1])
  spots.push([sign*Math.cos(i*.8)*.535,-.615-.6*i,sign*Math.sin(i*.8)*.535]);
for(let i=0;i<8;i++)crown.push([1.05*Math.cos(i*.785),-.307,-1.05*Math.sin(i*.785)]);

export const apertures={
  aFlat:[[1.6,-.046,0]],aLow:[[.72,-.040,0]],aCobra:[[1.95,.034,0]],
  aSwan:[[2.65,2.952,0]],aDisc:[[0,.289,0]],aLantern:[[0,.35,0]],
  aDome:[[0,.798,0],[0,.421,-.452],[0,.421,.452]],
  aGlobes:[[0,.5,0],[0,.38,-.42],[0,.38,.42]],
  aCrown:crown,aSpots:spots,aWall:[[.38,-.056,0]],
  // Embedded pavement spots get an emissive lens only, with no air halo.
  aGround:[]
};

export function lampBase(kit,post,arm){
  return kit==='aGround'?0:
    kit==='aFlat'||kit==='aLow'||kit==='aCobra'||kit==='aWall'?arm:post;
}

export function lensPosition(post,arm,local,base,output){
  const [[,angle],height,kit,scale]=arm;
  const x=local[0]*scale,z=local[2],c=Math.cos(angle),s=Math.sin(angle);
  output[0]=post[0]+c*x+s*z;
  output[1]=base+lampBase(kit,post[5],height)+local[1];
  output[2]=-post[1]-s*x+c*z;
  return output;
}

export async function lampSources(L,heads,level,tick){
  const pos=[],power=[],point=[0,0,0];
  let time=performance.now();
  for(let i=0;i<L.list.length;i++){
    if(i%1000===0&&performance.now()-time>4){
      await tick();time=performance.now();
    }
    const l=L.list[i];
    if(l.gone||!l[4])continue;
    // Use the ground at the foot, just as the arm mesh does. A tip can
    // hang over an entirely different shore level or a gap between decks.
    const base=level(l[0],l[1]);
    const arms=heads(l);
    for(const a of arms){
      const lenses=apertures[a[2]];
      for(const local of lenses){
        lensPosition(l,a,local,base,point);
        pos.push(point[0],point[1],point[2]);
        power.push(Math.round(255*Math.min(4/arms.length,1)/lenses.length));
      }
    }
  }
  // Separately modelled viaducts and the stadium supply world-space bulbs
  // after the last registered pole. They do not have a furniture transform.
  for(let j=L.begin(L.list.length);j<L.size.length;j++){
    pos.push(L.pos[j*3],L.pos[j*3+1],L.pos[j*3+2]);
    power.push(255);
  }
  return {pos:new Float32Array(pos),power:new Uint8Array(power)};
}

export function lampGlass(material,night,T){
  const old=material.onBeforeCompile,key=material.customProgramCacheKey();
  const colour=new T.Color(0xf4f0df);
  material.onBeforeCompile=(sh,r)=>{
    old.call(material,sh,r);
    sh.uniforms.uLampPower=night;
    sh.uniforms.uOpal={value:colour};
    sh.fragmentShader='uniform float uLampPower;\nuniform vec3 uOpal;\n'+
      sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n'+
        'totalEmissiveRadiance += vec3(2.15,1.61,.90)*uLampPower*(1.-step(.006,distance(vColor.rgb,uOpal)));');
  };
  material.customProgramCacheKey=()=>key+'-opal';
  return material;
}
