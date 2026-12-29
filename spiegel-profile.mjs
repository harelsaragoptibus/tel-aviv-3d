// The narrow coastal ridge from the marina approach through Spiegel
// and Independence gardens. Coordinates in map metres. The samples
// are *residuals* over the coarse district spline. Insert them after
// the Jaffa table in the same std140 block, no texture or extra draw.
export const X=-2336,Y=-416,C=16,W=48,H=72,STEP=.05;
export const inBluff=(x0,y0,x1,y1)=>x1>X+C*.5&&x0<X+C*(W-1.5)&&y1>Y+C*.5&&y0<Y+C*(H-1.5);
export function rise(q,x,y,out){
  const u=(x-X)/C-.5,v=(y-Y)/C-.5;
  if(u<0||v<0||u>=W-2||v>=H-2)return 0;
  const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
  const a=(1-s)*(1-s)*.5,b=.5+s*(1-s),c=.5*s*s;
  const d=.5*(1-t)*(1-t),e=.5+t*(1-t),f=.5*t*t;
  let z=0,dx=0,dy=0;
  for(let n=0;n<3;n++){
    const k=(j+n)*W+i,p=q[k],m=q[k+1],r=q[k+2];
    const h=p*a+m*b+r*c,wt=n===0?d:n===1?e:f;
    z+=h*wt;
    dx+=(m-p+s*(p-2*m+r))*wt;
    dy+=h*(n===0?t-1:n===1?1-2*t:t);
  }
  if(out){
    out[0]+=z*STEP;
    out[1]+=dx*STEP/C;
    out[2]+=dy*STEP/C;
  }
  return z*STEP;
}
export function bluffShader(offset){
  return `
vec3 townG(vec2 p){
  vec3 t=districtG(p);
  vec2 g=(vec2(p.x,-p.y)-vec2(${X}.0,${Y}.0))/${C}.0-.5;
  if (g.x<0.||g.y<0.||g.x>=${W-2}.0||g.y>=${H-2}.0)return t;
  ivec2 i=ivec2(g);
  vec2 f=fract(g),a=.5*(1.-f)*(1.-f),b=.5+f*(1.-f),c=.5*f*f;
  vec3 z,dx;
  for(int j=0;j<3;j++){
    int k=${offset}+(i.y+j)*${W}+i.x;
    vec3 v=vec3(hlRaw(k),hlRaw(k+1),hlRaw(k+2));
    z[j]=dot(v,vec3(a.x,b.x,c.x));
    dx[j]=v.y-v.x+f.x*(v.x-2.*v.y+v.z);
  }
  vec3 wt=vec3(a.y,b.y,c.y);
  return t+vec3(dot(dx,wt)/${C}.0,(z.x-z.y-f.y*(z.x-2.*z.y+z.z))/${C}.0,dot(z,wt))*${STEP};
}
`;
}
