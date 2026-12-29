// The park railway's small shade roof and the long structure exactly aligned
// with the Red Line. Measured outlines, inferred open sides and framing.
// Clearance is to the track centre. The two railways have different gauges.
const roofs = new Map([[78274, { gap:1.18, clear:3.1, bay:4.4 }],
                       [77350, { gap:2.1, clear:5.7, bay:8.4 }]]);
export function railShelter(b) {
  const rule=roofs.get(b.i);
  if(!rule || b.pts.length!==4) return null;
  const [a,b1,c,d]=b.pts;
  const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const [l0,l1,r0,r1]=length(a,b1)>length(b1,c)?[a,b1,d,c]:[a,d,b1,c];
  const span=length(l0,l1), width=length(l0,r0);
  const bays=Math.max(1,Math.round((span-1)/rule.bay)), beams=[], posts=[];
  const foot=(p,q,v,w,t)=>[0,1].map(k=>p[k]+(q[k]-p[k])*t+((v[k]-p[k])*(1-t)+(w[k]-q[k])*t)*(b.i===77350?.54:.24)/width);
  for(let i=0;i<=bays;i++){
    const t=(.45+(span-.9)*i/bays)/span;
    const a=foot(l0,l1,r0,r1,t),c=foot(r0,r1,l0,l1,t);
    posts.push(a,c); beams.push([a,c]);
  }
  return {...rule,top:b.h,soffit:b.h-.49,posts,beams};
}
export function railInterference(b,trackDistance){
  const s=b.railShelter;
  if(!s)return trackDistance(b.cx,b.cy)<1.2;
  return s.soffit<s.clear || s.posts.some(([x,y])=>trackDistance(x,y)<s.gap+.09);
}
