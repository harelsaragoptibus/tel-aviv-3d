// Nahalat Binyamin from Gruzenberg to the edge of Magen David square.
// The drain follows the pedestrian way #1. Widths to shopfronts are
// approximate, checked against the municipal outlines and aerial.
// Keep the road/route IDs and measured intersections unmodified.
export const stripe=2.17;
const guide=[
  // x, y, west, east. Taper off at the two junctions.
  [-2191.15,-2297.35,5.57,3.7],[-2192.05,-2291,7.65,8.42],
  [-2194.5,-2274,7.75,9.2],[-2197.84,-2250,7.72,7.3],
  [-2201.23,-2226,8.49,6.85],[-2204,-2205.7,8.41,7.56],
  [-2205.24,-2197.75,8.64,7.15],[-2207.84,-2174.2,7.51,7.75],
  [-2210.5,-2150,8.1,7.14],[-2212.25,-2134.5,8.25,7.7],
  [-2214.4,-2115,7.39,8.17],[-2216.56,-2095,8.02,7.9],
  [-2218.46,-2077,8.8,9.04],[-2218.71,-2071.5,8.48,9.25],
  [-2218.29,-2067.33,7.62,9.18],[-2217.19,-2063.29,6.68,9.22],
  [-2215.68,-2059.47,6.05,9.02],[-2213.49,-2055.08,6.14,8.85],
  [-2205.18,-2040.2,6.3,9],[-2193.62,-2020,7.16,7.78],
  [-2182.22,-2000.36,7.16,7.49],[-2179.76,-1995.32,6.06,6.31],
  [-2178.42,-1990.43,5.25,5.43],[-2177.46,-1986.83,4.26,4.41]
];

const start=guide[0][1],end=guide.at(-1)[1];
const strips=[];
let s=0;
for(let i=1;i<guide.length;i++){
  const [x,y,w,e]=guide[i-1],[X,Y,W,E]=guide[i];
  const l=Math.hypot(X-x,Y-y),dx=(X-x)/l,dy=(Y-y)/l;
  strips.push({x,y,w,e,l,s,dx,dy,dw:(W-w)/l,de:(E-e)/l});s+=l;
}
export const length=s;
const possible=(x,y,r)=>x>=-2229-r&&x<=-2170+r&&y>=start-1.4-r&&y<=end+2-r;
function covers(x,y,r,full){
  if(!possible(x,y,r))return false;
  for(const a of strips){
    if(y<a.y-5-r||y>a.y+a.l*a.dy+5+r)continue;
    const u=x-a.x,v=y-a.y,t=u*a.dx+v*a.dy;
    if(t< -r-.61||t>a.l+r+.61)continue;
    const d=u*a.dy-v*a.dx;
    const limit=full?(d<0?a.w+t*a.dw:a.e+t*a.de):stripe;
    if(Math.abs(d)<limit+r)return true;
  }
  return false;
}
export const craftFloor=(x,y,pad=0)=>covers(x,y,pad,true);
export const craftAisle=(x,y,pad=0)=>covers(x,y,pad,false);

export function craftSections(){
  return guide.map(([x,y,w,e],i)=>{
    const a=strips[Math.max(0,i-1)],b=strips[Math.min(strips.length-1,i)];
    const d=1+a.dx*b.dx+a.dy*b.dy;
    const nx=(a.dy+b.dy)/d,ny=-(a.dx+b.dx)/d;
    return {x,y,w,e,nx,ny,s:i?a.s+a.l:0};
  });
}

// The three shades are aligned with the street rather than an arbitrary
// nearby road. The local Z axis follows the lamp's crossbar.
export function craftLamp(x,y,treeNear){
  return !craftFloor(x,y) ||
    (!craftAisle(x,y,.88) && treeNear(x,y,1.48)>1.42);
}
export function craftYaw(y) {
  const a=strips.find(k=>y<k.y+k.l*k.dy) ?? strips.at(-1);
  return Math.atan2(-a.dx,a.dy);
}
