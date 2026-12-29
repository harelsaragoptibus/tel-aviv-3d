import { fountain } from './ramat-aviv.mjs?v=142';

// Planted centre strips visible in the municipal orthophotos. Their edges
// follow the two surveyed road axes, leaving the crossings and ends open.
// The plants, including gaps in the bedding, are illustrative.
export const beds=[
  [[-828.7,20.76,.42],[-810,16.56,.56],[-783,10.79,.64],[-756,4.88,.67],
    [-732,-.26,.6],[-715,-3.8,.52],[-711,-4.52,.31]],
  [[390.6,3851.7,1.28],[394,3851.14,2.44],[411,3847.42,2.37],
    [418,3846.13,2.31],[450,3840.04,2.27],[495,3831.5,2.24],
    [531,3824.62,2.28],[539,3823.08,2.07]],
];
function segment(p,q){
  const dx=q[0]-p[0],dy=q[1]-p[1],n=Math.hypot(dx,dy);
  return {dx:dx/n,dy:dy/n,n,yaw:Math.atan2(dy,dx)};
}
export function layBeds(S,plaza){
  for(const bed of beds){
    for(let i=0;i<bed.length;i++){
      const [x,y,w]=bed[i],{dx,dy}=segment(bed[Math.max(0,i-1)],bed[Math.min(i+1,bed.length-1)]);
      const k=S.n;
      for(const d of [-w,w])S.pos.push(x-dy*d,0,-y-dx*d);
      if(i)S.idx.push(k-2,k,k-1,k-1,k,k+1);
      S.n+=2;
    }
  }
  // Circular paved apron in the corner garden, tied to the waterline.
  const {x,y,r}=fountain,steps=32,k=plaza.n;
  plaza.pos.push(x,0,-y);
  for(let j=0;j<steps;j++){
    const a=2*Math.PI*j/steps;
    plaza.pos.push(x+(r+2.12)*Math.cos(a),0,-y-(r+2.12)*Math.sin(a));
    plaza.idx.push(k,k+j+1,k+(j+1)%steps+1);
  }
  plaza.n+=steps+1;
}
export function plantBeds(planting,poleFree){
  let count=0;
  for(const bed of beds){
    for(let j=1;j<bed.length;j++){
      const p=bed[j-1],q=bed[j],{dx,dy,n,yaw}=segment(p,q);
      const wide=p[2]>1,rows=wide?[-1,1]:[0];
      for(const side of rows)for(let t=.64;t<n-.35;t+=1.03){
        const d=side*(p[2]+(q[2]-p[2])*t/n-.45),x=p[0]+dx*t-dy*d,y=p[1]+dy*t+dx*d;
        const h=Math.sin(7.13*x+5.37*y),f=Math.sin(1.02*x+.51*y+side);
        if(f<-.89||!poleFree(x,y,.76))continue;
        const depth=wide?.54+.16*h:.62+.07*h;
        planting.addHedge(x,y,yaw,1.06,.23+.13*(h+.75)+.12*f,depth);
        count++;
        if(side && f>.52 && poleFree(x+dy*side*.53,y-dx*side*.53,.58)){
          planting.addHedge(x+dy*side*.53,y-dx*side*.53,yaw,.83,.36+.13*h,0);
          count++;
        }
      }
    }
  }
  return count;
}
