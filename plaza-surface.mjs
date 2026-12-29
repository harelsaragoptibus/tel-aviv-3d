import * as T from 'three';

// Exact vector boundaries for public spaces and temporary sites. Submit
// through flatLayer so all three ground passes and terrain agree. The
// level is the painter's order below street paint and above the area map.
export function publicGround(ctx,rings,kind,tint,finish,level,name){
  const pos=[],norm=[],idx=[];
  for(const ring of rings){
    const pts=[];
    for(let i=0;i<ring.length;i+=2)pts.push(new T.Vector2(ring[i],ring[i+1]));
    const triangles=T.ShapeUtils.triangulateShape(pts,[]),first=pos.length/3;
    for(const p of pts){pos.push(p.x,0,-p.y);norm.push(0,1,0);}
    for(const [i,j,k] of triangles)idx.push(first+i,first+j,first+k);
  }
  if(!idx.length)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  g.setIndex(idx);
  const m=new T.Mesh(g,ctx.surface(new ctx.Lit({color:tint,side:T.DoubleSide}),kind,finish));
  m.name=name;m.receiveShadow=true;m.raycast=()=>{};
  m.userData.noPhoto=true;m.userData.kind='area';
  ctx.flatLayer(m,level);ctx.world.add(m);
  return m;
}

export const squareStone={id:'rabin',body:`
  // The two successive rows meet on alternating short returns. Measure
  // the same joints in world metres at the ground and aerial cameras.
  vec2 rb=vec2(p.x+1224.5,p.y-712.6);
  float foot=max(.011,.52*max(fwidth(rb.x),fwidth(rb.y)));
  float run=mod(rb.x,14.6);
  float yJoint=mod(rb.y+2.525,5.05)-2.525;
  float stepHeight=step(7.30,run)*1.25;
  float hGap=abs(yJoint+stepHeight)-.125;
  float vGap=max(min(abs(run-7.3),min(run,14.6-run))-.125,abs(yJoint+.625)-.746);
  float lightBand=1.-smoothstep(-foot,foot,min(hGap,vGap));
  float field=step(-1259.6,p.x)*step(710.4,p.y)*step(p.y,776.)*step(p.x,-1170.);
  float fade=1.-smoothstep(.24,.79,foot);
  float weathering=.94+.095*sN(p*.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.505,.422)*weathering,lightBand*field*fade);
  sNr.z=mix(sNr.z,.69,lightBand*field);
`};

export const greenLawn={id:'civicGrass',body:`
  float blade=sH(floor(p*36.));
  float row=sin(dot(p,vec2(.13,1.17))+.24*sN(p*.39));
  float density=sN(p*.19)*.46+sN(p*.33)*.32+.22*sN(p*1.65);
  float dry=(1.-smoothstep(.28,.46,density))*.7;
  diffuseColor.rgb*=mix(vec3(.96,1.02,.91),vec3(1.47,1.16,.98),dry);
  diffuseColor.rgb*=.967+.031*row+.34*sAA(p*36.)*(blade-.42);
`};
export const roadBase={id:'aggregate',body:`
  float line=sN(p*vec2(.11,.88));
  float gravel=(sN(p*.86)-.56)*.28+(sN(p*2.1)-.54)*.23;
  float grain=sAA(p*15.5)*(sH(floor(p*15.5))-.52);
  diffuseColor.rgb*=.83+.18*line+gravel+grain*.38;
  sNr.z=clamp(.78+gravel+.12*grain-.18*uWet,.47,.91);
`};
