import { walkwayClearance } from './walkway-clearance.mjs?v=142';

// Share one path mask between the surveyed plants, the short grass and
// the foreground clusters. Bridge and tunnel footways do not claim a bed
// at ground level. Work in batches so the first close view needn't build it.
export async function gardenPaths(paths,tick,redrawn){
  const grid=walkwayClearance();
  let added=0;
  for(const p of paths){
    if(p.flags&6 || !(p.w>0))continue;
    const sourceOnly=!!redrawn?.(p);
    for(let i=1;i<p.pts.length;i++){
      const [x,y]=p.pts[i-1],[u,v]=p.pts[i];
      grid.add({x,y},{x:u,y:v},p.w*.5,p.w*.5,sourceOnly);
      if(++added%2400===0)await tick();
    }
  }
  const free=(x,y,m=.45)=>!grid.has(x,y,m);
  // Only for sites that also test the final, painted cycle alignment.
  free.withoutRedrawn=(x,y,m=.45)=>!grid.has(x,y,m,true);
  return free;
}

// One capsule per clipped hedge section. Long sections also need interior
// samples. A narrow bed beside a path can remain where its width permits.
export function gardenFit(free){
  const cache=new WeakMap();
  return (e,bed=false)=>{
    if(cache.has(e))return cache.get(e);
    const [x,y,angle,len,,depth]=e;
    let ok=true;
    if(bed)ok=free(x,y,angle*.52);
    else if(depth===0)ok=free(x,y,len*.5);
    else {
      const w=(depth||1.12)*.5, run=Math.max(0,len*.5-w*.53);
      const n=Math.max(1,Math.ceil(run*2/Math.max(.32,w)));
      const cos=Math.cos(angle),sin=Math.sin(angle);
      for(let i=0;i<=n&&ok;i++){
        const s=run*(2*i/n-1);
        ok=free(x+cos*s,y+sin*s,w+.055);
      }
    }
    cache.set(e,ok);
    return ok;
  };
}
