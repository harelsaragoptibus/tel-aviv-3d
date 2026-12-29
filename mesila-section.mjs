// Offsets from the former railway, positive to the north. Keep the two
// mapped centre lines inside the retaining walls, narrowing where the
// cutting meets the street. A small verge separates the two wearing courses.
export function parkPaths(C,roads) {
  function cross(r,i,fallback) {
    if(!r?.pts)return fallback;
    const f=p=>(p[0]-C.x[i])*-C.ny[i]+(p[1]-C.y[i])*C.nx[i];
    const g=p=>(p[0]-C.x[i])*C.nx[i]+(p[1]-C.y[i])*C.ny[i];
    for(let k=0;k+1<r.pts.length;k++){
      const a=r.pts[k], b=r.pts[k+1], u=f(a), v=f(b);
      if(u*v>0 || Math.abs(u-v)<1e-6)continue;
      const o=g(a)+(g(b)-g(a))*u/(u-v);
      if(o<C.wl[i]+4 && o>-C.wr[i]-4)return o;
    }
    return fallback;
  }
  function offsets(key,fallback) {
    let a=C.x.map((_,i)=>cross(roads[key],i,fallback));
    for(let k=0;k<4;k++)a=a.map((v,i)=>((a[i-1]??v)+2*v+(a[i+1]??v))*.25);
    return a;
  }
  C.l=C.wl.map(w=>w-.45);
  C.pf=offsets(19060,2.4);
  C.cy=offsets(19026,-2.6);
  C.r=[]; C.verge=[]; C.pfLeft=[];
  for(let i=0;i<C.x.length;i++){
    const limit=C.l[i]-1.52;
    const cycle=C.cy[i]=Math.max(-C.wr[i]+2.64,Math.min(C.cy[i],limit-4.59));
    const foot=C.pf[i]=Math.min(limit,Math.max(C.pf[i],cycle+4.59));
    C.pfLeft.push(Math.min(foot+2.3,C.l[i]-.17));
    C.r.push(Math.min(-cycle+2.5,C.wr[i]-.5));
    C.verge.push(((foot-2.2)+(cycle+1.75))*.5);
  }
}

// Place a single park lamp on the dividing strip, well clear of the bridge.
// Existing survey lamps take precedence. Each candidate is indexed by the
// same 12m grid used by the other bridges.
export function parkMast(q,i) {
  if(q.name!=='mesila'||!q.verge||q.f[i]>-.55)return null;
  const o=q.verge[i];
  return [q.x[i]+q.nx[i]*o,q.y[i]+q.ny[i]*o];
}


// A surveyed lamp may sit just inside a running path after smoothing.
// Preserve its station along the path and move the post sideways only.
export function vergePoint(C,x,y) {
  let best=.9*.9, point;
  for(let i=0;i<C.x.length-1;i++) {
    const px=k=>C.x[k]+C.verge[k]*C.nx[k], py=k=>C.y[k]+C.verge[k]*C.ny[k];
    const ox=px(i),oy=py(i),dx=px(i+1)-ox,dy=py(i+1)-oy;
    const u=Math.max(0,Math.min(1,((x-ox)*dx+(y-oy)*dy)/(dx*dx+dy*dy || 1)));
    const X=ox+u*dx,Y=oy+u*dy,dist=(x-X)**2+(y-Y)**2;
    if(dist<best){best=dist;point=[X,Y]}
  }
  return point;
}
