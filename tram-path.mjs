// The four through-services share one GTFS centreline in both directions.
// In the local survey the two named surface tracks are directed, each
// connected end-to-end from Elifelet to Bat Yam. Use those chains only
// in the modelled corridor. Running direction is inferred from their
// order, while arrival distances remain in the original GTFS coordinates.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function chain(ways,inbound) {
  // Opposite sides of the tunnel mouth. Branches and the crossover at
  // Elifelet are separate, unnamed ways in this survey.
  let end=inbound?[-2976,-3270.8]:[-2977.6,-3264.6];
  const pts=[],used=new Set();
  while(end[0]>-4430){
    let next;
    for(const p of ways){
      if(distance(inbound?p.at(-1):p[0],end)>1) continue;
      if(next || used.has(p))return;
      next=p;
    }
    if(!next)return;
    used.add(next);
    for(let j=pts.length?1:0;j<next.length;++j){
      end=inbound?next[next.length-1-j]:next[j];
      pts.push(end);
      if(end[0]<=-4430)break;
    }
  }
  return inbound?pts.reverse():pts;
}

// Only accept an unambiguous projection. Adjacent segments of the same
// passage may overlap near a bend, separate visits must be rejected.
function project({pts,cum},[x,y]){
  let best=13**2,u;
  for(let i=1;i<pts.length;++i) {
    const [ax,ay]=pts[i-1],[bx,by]=pts[i];
    if(x<Math.min(ax,bx)-13 || x>Math.max(ax,bx)+13 ||
       y<Math.min(ay,by)-13 || y>Math.max(ay,by)+13)continue;
    const dx=bx-ax,dy=by-ay;
    const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
    const d=(ax+t*dx-x)**2+(ay+t*dy-y)**2;
    if(d>13**2)continue;
    const s=cum[i-1]+(cum[i]-cum[i-1])*t;
    if(u!=null && Math.abs(s-u)>35)return;
    if(d<=best){best=d;u=s;}
  }
  return u;
}

function at({pts,cum},s){
  let i=1;
  while(i<cum.length-1 && cum[i]<s)++i;
  const a=pts[i-1],b=pts[i],t=(s-cum[i-1])/(cum[i]-cum[i-1]||1);
  return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),s];
}

function attach(S,track){
  if(!track?.length)return;
  const u0=project(S,track[0]),u1=project(S,track.at(-1));
  if(!(u0>60 && u1>u0 && u1<S.len-60))return;
  const points=[];
  let last;
  for(const pt of track){
    const u=project(S,pt);
    if(u==null)return;
    if(last){
      const rate=(u-last[2])/distance(pt,last);
      if(!(rate>.5 && rate<2))return;
    }
    points.push(last=[pt[0],pt[1],u]);
  }
  // Return to the supplied shape just inside the tunnel and beyond the
  // modelled stations. Keep every other original vertex and chainage.
  const a=u0-55,b=u1+55,raw=S.pts.map(([x,y],i)=>[x,y,S.cum[i]]);
  const all=[...raw.filter(p=>p[2]<a-.05),at(S,a),...points,at(S,b),...raw.filter(p=>p[2]>b+.05)];
  const X=[],Y=[],E=[],V=[],U=[];
  let L=0;
  for(let i=0;i<all.length;++i) {
    const p=all[i];
    if(i)L+=distance(p,all[i-1]);
    X.push(p[0]);Y.push(p[1]);E.push(-1);V.push(L);U.push([p[2],L]);
  }
  return [{X,Y,E,V,L,U}];
}

export function tramPath(S,rails){
  if(!rails || !S.cum || !S.pts.some(([x,y])=>x<-4100&&y<-6300))return;
  const ways=[];
  for(const r of rails){
    if(r.t!=='light_rail'||r.tunnel||r.name!=='הקו האדום'||r.p.length<4)continue;
    const p=[];
    for(let i=0;i<r.p.length;i+=2)p.push([r.p[i],r.p[i+1]]);
    ways.push(p);
  }
  const out=attach(S,chain(ways,false)),back=attach(S,chain(ways,true));
  if(out && back)return;
  return out||back;
}
