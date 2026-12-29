// Smooth, broad topography for districts outside the 24 m Jaffa field.
// The CPU and all cameras use the same quadratic spline as the GPU. Keep the
// coefficients in one 14 KiB uniform block, with no additional texture unit.
import {C,X,Y,W,H,STEP,controls} from './city-heights.mjs?v=142';
const grid=Uint8Array.from(atob(controls),c=>c.charCodeAt(0));
export const site={x0:X+.5*C,y0:Y+.5*C,x1:X+(W-1.5)*C,y1:Y+(H-1.5)*C};
export const maxHeight=grid.reduce((a,b)=>Math.max(a,b),0)*STEP;
const prefix=new Uint16Array((W+1)*(H+1));
export const broadBlock=new Uint32Array(grid.length/4);
for(let j=0;j<H;j++){
  let n=0;
  for(let i=0;i<W;i++){
    const k=j*W+i;
    if(grid[k])n++;
    prefix[(j+1)*(W+1)+i+1]=n+prefix[j*(W+1)+i+1];
    broadBlock[k>>2]|=grid[k]<<((k&3)*8);
  }
}

// Prefix sums give a constant-time conservative test for a whole tile, a
// parked car or a building. Each sample touches at most 3 x 3 coefficients.
export function aboveDatum(x0,y0,x1,y1){
  if(x0>=site.x1||x1<=site.x0||y0>=site.y1||y1<=site.y0)return false;
  const x=Math.max(0,Math.floor((x0-X)/C-.5)), y=Math.max(0,Math.floor((y0-Y)/C-.5));
  const u=Math.min(W,Math.floor((x1-X)/C-.5)+3),v=Math.min(H,Math.floor((y1-Y)/C-.5)+3);
  const a=y*(W+1),b=v*(W+1);
  return prefix[b+u]-prefix[b+x]-prefix[a+u]+prefix[a+x]>0;
}
export function broadAt(x,y,out){
  const u=(x-X)/C-.5,v=(y-Y)/C-.5,i=Math.floor(u),j=Math.floor(v);
  if(i<0||j<0||i>=W-2||j>=H-2){
    if(out)out[0]=out[1]=out[2]=0;
    return 0;
  }
  const s=u-i,t=v-j,k=j*W+i;
  const a=.5*(1-s)*(1-s),b=.5+s*(1-s),c=.5*s*s;
  const d=.5*(1-t)*(1-t),e=.5+t*(1-t),f=.5*t*t;
  const r=grid[k],m=grid[k+1],n=grid[k+2];
  const p=grid[k+W],q=grid[k+W+1],w=grid[k+W+2];
  const l=grid[k+2*W],h=grid[k+2*W+1],z=grid[k+2*W+2];
  const A=r*a+m*b+n*c,B=p*a+q*b+w*c,D=l*a+h*b+z*c;
  const height=STEP*(d*A+e*B+f*D);
  if(out){
    out[0]=height;
    out[1]=STEP/C*((m-r+s*(r-2*m+n))*d+(q-p+s*(p-2*q+w))*e+(h-l+s*(l-2*h+z))*f);
    out[2]=STEP/C*(B-A+t*(A-2*B+D));
  }
  return height;
}

export const broadShader=`
layout(std140) uniform DistrictHeight { highp uvec4 dhTable[${broadBlock.length/4}]; };
float districtC(int k){
  return float((dhTable[k >> 4][(k >> 2)&3] >> uint((k&3)*8)) & 255u);
}
vec3 districtG(vec2 p) {
  vec2 u=(vec2(p.x,-p.y)-vec2(${X}.0,${Y}.0))/${C}.0-.5;
  if(u.x<0.||u.y<0.||u.x>=${W-2}.||u.y>=${H-2}.)return vec3(0.);
  ivec2 i=ivec2(u);
  vec2 t=fract(u),a=.5*(1.-t)*(1.-t),b=.5+t*(1.-t),c=.5*t*t;
  vec3 r=vec3(0.),dx=vec3(0.);
  for(int j=0;j<3;j++){
    int k=(i.y+j)*${W}+i.x;
    vec3 v=vec3(districtC(k),districtC(k+1),districtC(k+2));
    r[j]=dot(v,vec3(a.x,b.x,c.x));
    dx[j]=v.y-v.x+t.x*(v.x-2.*v.y+v.z);
  }
  vec3 wt=vec3(a.y,b.y,c.y);
  return vec3(dot(dx,wt)/${C}.0,(r.x-r.y-t.y*(r.x-2.*r.y+r.z))/${C}.0,dot(r,wt))*${STEP};
}
`;
