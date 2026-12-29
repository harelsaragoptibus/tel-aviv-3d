// Lossless ground samples have the public class in round(red / 20).
// Small signed offsets from that centre encode the distance to a nearby
// border, in sixteenths of a half-metre sample. An old or newly painted
// sample with no offset is a valid half-cell. Save the high bits for
// rendering only. Street planning still sees just the public classes.
export const surfaceCode=Uint8Array.from({length:256},(_,value)=>{
  const k=Math.round(value/20), q=Math.max(1,Math.min(15,8+value-20*k));
  return k | ((8^q)<<4);
});

export function fillSurface(data,coarse,fine,n,stride,width){
  const ratio=stride/n;
  for(let y=0,q=0;y<n;y++){
    let i=y*stride*ratio*4;
    for(let x=0;x<n;x++,q++,i+=4*ratio)coarse[q]=surfaceCode[data[i]]&15;
  }
  if(width===n){
    fine.set(coarse);
  }else{
    for(let j=0,i=0;j<stride*stride;j++,i+=4)fine[j]=surfaceCode[data[i]];
  }
}

export const edgeSample=`
  int rawSurface(ivec2 p){
    ivec2 q=clamp(p,ivec2(0),ivec2(CLASS_LIMIT));
    return int(texelFetch(tCls,q,0).r*255.+.5);
  }
  int cAt(ivec2 p){ return rawSurface(p)&15; }

  // Four surrounding centres, signed by class. With two classes this is
  // the zero crossing of their interpolated distance. At a junction let
  // the two largest supports compete. Never mix 0 with a colour code.
  void materialBorder(vec2 gt,float px,out int k,out int k2,out float b,out float b2){
    vec2 t=gt-.5;
    ivec2 j=ivec2(floor(t));
    b=1.;b2=0.;
    if(px>=1.5){k=cAt(ivec2(floor(gt)));k2=k;return;}
    ivec4 raw=ivec4(rawSurface(j),rawSurface(j+ivec2(1,0)),rawSurface(j+ivec2(0,1)),rawSurface(j+ivec2(1)));
    ivec4 ids=raw&ivec4(15);
    k=ids.x;k2=k;
    if(all(equal(ids,ids.xxxx)))return;
    vec2 f=fract(t);
    vec4 s=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    s*=vec4((raw>>ivec4(4))^ivec4(8));
    b=dot(s,vec4(equal(ids,ids.xxxx)));
    for(int i=1;i<4;i++){
      int code=ids[i];
      if(code==k || code==k2)continue;
      float v=dot(s,vec4(equal(ids,ivec4(code))));
      if(v>b){b2=b;k2=k;b=v;k=code;}
      else if(v>b2){b2=v;k2=code;}
    }
    float inv=1./max(b+b2,.0001);
    b*=inv;b2*=inv;
  }
`;

// A narrow sand joint along a paved edge, with worn-in grit toward the
// soil. Real road kerbs have their own geometry and stone material.
export const pavedJoint=`
  if(pav && px<.2 && b2>0. && (k2==6 || k2==7 || k2==11 || k2==8 || k2==1)){
    float u=(b-b2)*CLASS_SCALE;
    float sand=1.-smoothstep(.006,.081+px,u);
    float line=1.-smoothstep(.0,.014+px,u);
    float fall=1.-smoothstep(.062,.19,px);
    stone=(.34*sand+.49*line)*fall;
    col=mix(col,vec3(.146,.122,.084)*(.8+.4*mV(p*5.4)),stone);
  }
`;


// Turf, mulch and bare earth have a worn, irregular transition. Both
// sides meet at the same sampled dirt colour, roughness and normal.
// Keep the hard stone, sand, asphalt and cycle boundaries independent.
export const looseEdge=`
  if(px<.43 && b2>.01 && (k==6 || k==7 || k==11) && (k2==6 || k2==7 || k2==11)){
    float edgeMix=1.-smoothstep(.0,.46+.45*mV(p*2.14),b-b2);
    edgeMix*=1.-smoothstep(.16,.43,px);
    vec3 edgeDetail,edgeNormal;
    mSample(SOIL_TEX,p/2.7,true,edgeDetail,edgeNormal);
    float moss=smoothstep(.26,.76,.62*mV(p*1.13)+.38*mV(p*7.1));
    vec3 transition=mix(vec3(.142,.105,.056),vec3(.113,.145,.055),moss);
    diffuseColor.rgb=mix(diffuseColor.rgb,transition*edgeDetail,edgeMix);
    sNr=mix(sNr,edgeNormal,edgeMix);
  }
`;
