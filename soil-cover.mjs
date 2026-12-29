// Keep the public land-use codes unchanged. Each 1024 m tile has 128
// bearing samples in its bottom 128 rows. The spare columns can also
// hold a 4 m canopy field with a one-sample border on all four sides.
// Three rows of 258 samples occupy columns 128..901. Works with both
// the 1024 and 2048 pixel class rasters, without another texture.
export const coverIndex=(n,u,v)=>n*(n+Math.floor(v/3))+128+(v%3)*258+u;
export function canopies(out,n,x0,y1,grid,cell,well) {
  if(!grid)return;
  const edge=18;
  for(let a=Math.floor((x0-edge)/cell);a<=Math.floor((x0+1024+edge)/cell);a++)
    for(let b=Math.floor((y1-1024-edge)/cell);b<=Math.floor((y1+edge)/cell);b++){
      const row=grid.get(a*100003+b);
      if(!row)continue;
      for(const tr of row){
        if(!tr[7])continue;
        if(well&&tr[0]>=x0&&tr[0]<x0+1024&&tr[1]<=y1&&tr[1]>y1-1024)well(tr);
        const kind=tr[2],palm=kind===1||kind===2||kind===28;
        if(kind>=24&&kind<=26)continue;
        const radius=Math.min(12,Math.max(1.25,tr[11]*tr[7]))+2.58;
        const density=palm?114:kind===4?85:kind===5?185:247;
        const u=(tr[0]-x0)*.25+.5,v=(y1-tr[1])*.25+.5,r=radius*.25;
        const l=Math.max(0,Math.ceil(u-r)),h=Math.min(257,Math.floor(u+r));
        const j0=Math.max(0,Math.ceil(v-r)),j1=Math.min(257,Math.floor(v+r));
        for(let j=j0;j<=j1;j++){
          let dst=coverIndex(n,l,j);
          const yy=(j-v)*(j-v);
          for(let i=l;i<=h;i++,dst++){
            const d=(i-u)*(i-u)+yy;
            if(d>=r*r)continue;
            const a=Math.min(1,(1-d/(r*r))*1.37);
            out[dst]=Math.max(out[dst],Math.round(density*a));
          }
        }
      }
    }
}

export function shadeAt(tile,n,x,y,offset=0){
  const fx=x*.25+.5,fy=y*.25+.5,u=Math.floor(fx),v=Math.floor(fy);
  const a=coverIndex(n,u,v)-offset,b=coverIndex(n,u,v+1)-offset;
  const s=fx-u,t=fy-v;
  return ((tile[a]*(1-s)+tile[a+1]*s)*(1-t)+(tile[b]*(1-s)+tile[b+1]*s)*t)/255;
}

// The desktop ground material includes both this and SURF_GLSL.
export const leafShader=`
#ifndef CITY_FALLEN_LEAVES
#define CITY_FALLEN_LEAVES
vec4 fallenLeaves(vec2 p, float density, float px, bool street){
  vec4 best=vec4(0.);
  if(px>=.05 || density<=0.)return best;
  // World metres, independent of tile origin and camera. Allow centres anywhere
  // in a cell. A leaf can cross a corner, so inspect the cells within 6.25 cm.
  const float scale=4.5, reach=.28125;
  vec2 q=mat2(.8,.6,-.6,.8)*p*scale;
  ivec2 first=ivec2(floor(q-reach));
  vec2 here=q-vec2(first);
  for(int y=0;y<2;y++)for(int x=0;x<2;x++){
    vec2 d=here-vec2(x,y);
    if(min(d.x,d.y)<-reach)continue;
    // Separate bits for density, x, y, angle, size and colour. A sine of
    // large city coordinates can lose all variation on mobile GPUs.
    uvec2 cell=uvec2(first+ivec2(x,y));
    uint h=cell.x*1664525u+cell.y*1013904223u+374761393u;
    h=(h^(h>>16u))*2246822519u;
    h=(h^(h>>13u))*3266489917u;
    h=h^(h>>16u);
    float chance=(float(h>>24u)+.5)/256.;
    if(chance>=density)continue;
    d-=(vec2(uvec2(h,h>>6u)&63u)+.5)/64.;
    if(dot(d,d)>reach*reach)continue;
    float angle=float((h>>12u)&31u)*.19634954;
    vec2 axis=vec2(cos(angle),sin(angle));
    float size=float((h>>17u)&15u)/15.;
    uint tint=(h>>21u)&7u;
    // Taper both tips, curve the centre vein and shade the two halves.
    float len=scale*mix(.026,.058,size);
    float u=dot(d,axis)/len;
    float v=dot(d,vec2(-axis.y,axis.x))+.11*len*u*u;
    float width=len*mix(.29,.43,float(tint&1u));
    float a=smoothstep(0.,.004+px*scale,width*(1.-u*u)-abs(v));
    a*=smoothstep(chance,chance+min(.08,density*.28),density);
    if(a<=best.a)continue;
    vec3 c=tint<4u ? mix(vec3(.139,.073,.028),vec3(.332,.209,.078),float(tint)/3.)
      : tint<6u ? vec3(.246,.125,.044) : tint==6u ? vec3(.145,.154,.057)
      : street && size<.3 ? vec3(.462,.421,.348) : vec3(.354,.271,.103);
    best=vec4(c*mix(.79,1.08,smoothstep(-.012,.012,v)),a);
  }
  best.a*=1.-smoothstep(.015,.05,px);
  return best;
}
#endif
`;

export const coverShader=n=>`
  ${leafShader}
  float soilRead(ivec2 ij){
    ivec2 loc=ivec2(128+ij.x+258*(ij.y%3),${n}+ij.y/3);
    return texelFetch(tCls,loc,0).r;
  }
  float soilCover(vec2 pos){
    vec2 uv=clamp(pos,0.,1024.)*.25+.5;
    ivec2 ij=ivec2(floor(uv)); vec2 f=fract(uv);
    return mix(mix(soilRead(ij),soilRead(ij+ivec2(1,0)),f.x),
      mix(soilRead(ij+ivec2(0,1)),soilRead(ij+ivec2(1,1)),f.x),f.y);
  }
`;

// A tree canopy suppresses grass. Fine dry leaves break up the mulch
// near the eye. Filter them away before they start flickering.
export const bedFinish=grass=>`
  float cover=soilCover(g);
  float coarse=.61*mV(.32*p+7.)+.39*mV(1.58*p);
  float fleck=mV(5.1*p+2.);
  float turf=smoothstep(.346,.632,coarse-.37*cover+.13*(fleck-.5));
  vec3 mulch=mix(vec3(.152,.099,.058),vec3(.084,.055,.032),cover);
  vec3 stubble=mix(vec3(.187,.153,.079),vec3(.081,.106,.038),smoothstep(.39,.76,coarse));
  col=mix(mulch,stubble,turf);
  det1+=(fleck-.5)*.338*sAA(p*5.);
  if(turf>.64)lay=${grass}.0;
`;

// Share the litter pass with the dry ground class beneath large trees.
export const leafFall=`
  if(k==7||k==11){
    float cover=soilCover(g);
    if(k==11)col=mix(col,col*vec3(.68,.594,.456),cover*.74);
    if(px<.05&&cover>.14){
      float cluster=smoothstep(.32,.65,mV(p*.57+17.)+.29*(mV(p*.164)-.5));
      vec4 leaves=fallenLeaves(p,.79*cluster*smoothstep(.14,.94,cover),px,false);
      col=mix(col,leaves.rgb,leaves.a);
    }
  }
`;
