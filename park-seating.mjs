// Store a reference and a segment index, not thousands of points sampled
// along each walk. Projection gives the correct side even at a bend.
export function parkWalks(roads,path,cell=48) {
  const bins=new Map(),key=(i,j)=>i*100003+j,bin=x=>Math.floor(x/cell);
  if(path)for(const r of roads){
    if(!r.pts || (r.flags&6) || !(r.w>0) || !path(r))continue;
    for(let k=1;k<r.pts.length;k++) {
      const [x,y]=r.pts[k-1],[u,v]=r.pts[k];
      if(x===u&&y===v)continue;
      for(let i=bin(Math.min(x,u));i<=bin(Math.max(x,u));i++)
        for(let j=bin(Math.min(y,v));j<=bin(Math.max(y,v));j++){
          const id=key(i,j);
          let list=bins.get(id);
          if(!list)bins.set(id,list=[]);
          list.push(r,k);
        }
    }
  }
  return (x,y)=>{
    let hit=null, best=26;
    const i=bin(x),j=bin(y);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const list=bins.get(key(a,b));
      if(!list)continue;
      for(let n=0;n<list.length;n+=2){
        const r=list[n],k=list[n+1],p=r.pts[k-1],q=r.pts[k];
        const u=q[0]-p[0],v=q[1]-p[1];
        const t=Math.min(1,Math.max(0,((x-p[0])*u+(y-p[1])*v)/(u*u+v*v)));
        const dx=p[0]-x+u*t, dy=p[1]-y+v*t, d2=dx*dx+dy*dy;
        if(d2>=(best+r.w/2)**2)continue;
        const d=Math.sqrt(d2),gap=d-r.w/2;
        if(gap>=best)continue;
        best=gap;
        hit={gap,dx:dx/(d||1),dy:dy/(d||1)};
      }
    }
    return hit;
  };
}

// The existing slab extends 0.85 m to the front and 0.61 m behind.
// Shorten or lengthen it to meet a nearby walk, without paving over it.
// The full front/back width still has to carry all four steel feet.
export function seatPadScale(yaw,path) {
  if(!path || path.gap>1.65)return 1;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const run=path.gap-.025-1.188*Math.abs(c*path.dx+s*path.dy);
  const dot=s*path.dx-c*path.dy;
  if(run<=0)return 0;
  const depth=dot>=0 ? .85*dot : -.61*dot;
  const scale=Math.min(1.42,run/Math.max(.01,depth));
  return scale<.57?0:scale;
}

// The slide runs to x=4.35 m on a two-tower frame. Centre the fall
// zone under the whole structure, not under the middle of its bridge.
export function playFootprint(kit,x,r) {
  const tower=kit==='pMetal'||kit==='pWood';
  return {tower, x:tower?x+.9:x, radius:tower?3.5:r, pad:r+.7};
}

// The two continuous rubber courts at Charles Clore already have their
// own equipment schedule. Neither footprint needs a second default set.
export const cloreCourts=[[-3129.7,-2641.2,17.2],[-3107.8,-2660.2,6.8]];
export const cloreOutline=g=>cloreCourts.some(([x,y,r])=>
  Math.hypot(x-g.cx,y-g.cy)<r+1 && g.L<=2*r+5 && g.W<=2*r+5);
