// One phase clock per uninterrupted lane. A vehicle keeps its colour,
// length and headway through every visibility cell and camera move.
const gap=[19.8,24.7,26,30,24],speed=[20.6,16.2,11.1,10.1,13.5];
export function mixSeed(x) {
  x=Math.imul(x^x>>>16,0x7feb352d);
  x=Math.imul(x^x>>>15,0x846ca68b);
  return (x^x>>>16)>>>0;
}
export function flowSections(routes){
  const out=[];
  for(const r of routes){
    const {P,id,kind,length}=r,phase=mixSeed(id);
    const spacing=gap[kind]*(.93+(phase&255)*.00055);
    const rate=speed[kind]*(.84+(phase>>>8&255)*.00108);
    const stream={P,length,kind,spacing,rate,phase};
    for(let a=0;a+3<P.length;){
      let b=a+3;
      let x0=Math.min(P[a],P[b]),x1=Math.max(P[a],P[b]);
      let y0=Math.min(P[a+1],P[b+1]),y1=Math.max(P[a+1],P[b+1]);
      while(b+3<P.length&&P[b+5]-P[a+2]<188){
        b+=3;
        x0=Math.min(x0,P[b]);x1=Math.max(x1,P[b]);
        y0=Math.min(y0,P[b+1]);y1=Math.max(y1,P[b+1]);
      }
      const x=(x0+x1)*.5,y=(y0+y1)*.5;
      out.push({stream,a,b,x,y,r:Math.hypot(x-x0,y-y0)+4});
      a=b;
    }
  }
  return out;
}

// Jitter is bounded by 0.29 of a slot. Even two adjacent occupied slots
// at opposite extremes have room for a full car and a clear gap.
export function eachCar(section,t,density,emit){
  const {stream,a,b}=section,{P,length,kind,spacing,rate,phase}=stream;
  const last=P[b+2],first=P[a+2],s0=rate*t+(phase>>>16)*spacing/65536;
  const j=Math.floor((first-s0)/spacing),end=Math.ceil((last-s0)/spacing);
  let k=a+3;
  for(let i=j;i<=end;i++){
    const seed=mixSeed((i^phase)>>>0);
    if((seed&255)>=density*256)continue;
    const s=s0+spacing*(i+((seed>>>8&255)/255-.5)*.58);
    if(s<first||s>=last||s<3.1||s>length-3.1)continue;
    while(k<b&&s>P[k+2])k+=3;
    const u=s-P[k-1],v=P[k+2]-s,f=u/(u+v);
    const dx=P[k]-P[k-3],dy=P[k+1]-P[k-2];
    const x=P[k-3]+f*dx,y=P[k-2]+f*dy;
    emit(x,y,dx,dy,kind,mixSeed(seed),Math.min(s,length-s));
  }
}
