// A mip-filtered mask under the detailed ribbons. At several kilometres
// a two-lane street occupies one or two pixels but is still perceptible as
// part of the network. Keep the measured width and sub-pixel coverage.
// The underlying terrain is shared by the base plane and surveyed hills.
import * as T from 'three';
export const roadSpan=16384;
export function roadStroke(mask,n,pts,width,span=roadSpan) {
  const scale=n/span, r=width*.5*scale, edge=r+.6;
  if (r<=0 || !pts?.length) return;
  let x=pts[0][0]*scale+n/2-.5, y=n/2-pts[0][1]*scale-.5;
  for(let k=1;k<pts.length;k++){
    const a=pts[k][0]*scale+n/2-.5,b=n/2-pts[k][1]*scale-.5;
    const dx=a-x,dy=b-y,inv=1/(dx*dx+dy*dy||1);
    // Long diagonal segments are subdivided for rasterisation only.
    const pieces=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/14));
    for(let h=0;h<pieces;h++){
      const x0=x+dx*h/pieces, y0=y+dy*h/pieces;
      const x1=x+dx*(h+1)/pieces, y1=y+dy*(h+1)/pieces;
      const ix=Math.max(0,Math.ceil(Math.min(x0,x1)-edge)),ex=Math.min(n-1,Math.max(x0,x1)+edge);
      const iy=Math.max(0,Math.ceil(Math.min(y0,y1)-edge)),ey=Math.min(n-1,Math.max(y0,y1)+edge);
      for(let j=iy;j<=ey;j++)for(let i=ix;i<=ex;i++){
        const u=Math.max(0,Math.min(1,((i-x)*dx+(j-y)*dy)*inv));
        const d=Math.sqrt((x+dx*u-i)**2+(y+dy*u-j)**2);
        const coverage=Math.min(1,r*2,edge-d);
        if(coverage>0){
          const at=j*n+i;
          mask[at]=Math.max(mask[at],Math.round(coverage*255));
        }
      }
    }
    x=a;y=b;
  }
}

export async function distantRoads(roads, eligible, low, tick) {
  const n=low?2048:4096, mask=new Uint8Array(n*n);
  let begin=performance.now();
  for (const r of roads){
    if (!r.pts || (r.flags&4) || !eligible(r)) continue;
    roadStroke(mask,n,r.pts,r.w);
    if(r.i%64===0 && performance.now()-begin>6){
      await tick();begin=performance.now();
    }
  }
  const t=new T.DataTexture(mask,n,n,T.RedFormat);
  t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  t.generateMipmaps=true;
  t.needsUpdate=true;
  return t;
}

export function roadGround(mat, map) {
  const surface=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.onBeforeCompile=(shader,renderer)=>{
    surface(shader,renderer);
    shader.uniforms.uNetwork={value:map};
    shader.fragmentShader='uniform sampler2D uNetwork;\n'+shader.fragmentShader
      .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
        vec2 delta=vSW.xz-cameraPosition.xz;
        float remote=smoothstep(530.*530.,1070.*1070.,dot(delta,delta));
        float fade=texture2D(uNetwork,vSW.xz/${roadSpan.toFixed(1)}+.5).r*remote;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.094,.094,.105),fade*.93);
      `);
  };
  mat.customProgramCacheKey=()=>key+'-lane-map';
  return mat;
}
