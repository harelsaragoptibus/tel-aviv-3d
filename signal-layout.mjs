// A mapped control point can stand in the middle of several arms.
// Build the faces from incoming lane directions. Local +Z looks back up
// the road, +X is the driver's right and the cantilever points to -X.
const key=(x,y)=>Math.round(x*4)*131071+Math.round(y*4);
export function approaching(points,roads,street){
  const byNode=new Map(), links=new Map();
  for(const p of points){
    const entry=[];
    links.set(p,entry);
    byNode.set(key(p.x,p.y),entry);
  }
  for(const r of roads){
    if(!r.pts || r.flags&6 || !street(r))continue;
    for(let i=0;i<r.pts.length;i++){
      const [x,y]=r.pts[i],out=byNode.get(key(x,y));
      if(!out)continue;
      for(const dir of [-1,1]){
        if(dir>0 && (r.flags&1))continue;
        let j=i+dir;
        while(j>=0 && j<r.pts.length){
          const [u,v]=r.pts[j];
          if(Math.hypot(u-x,v-y)>2 || j===0 || j===r.pts.length-1){
            const a=Math.atan2(v-y,u-x);
            if((u!==x||v!==y) && !out.some(p=>Math.cos(p.a-a)>.91))
              out.push({a,w:r.w,road:r});
            break;
          }
          j+=dir;
        }
      }
    }
  }
  return links;
}

export async function signalLayout({points,roads,street,wide,free,armFree,tick}){
  const links=approaching(points,roads,street);
  const placed=[],grid=new Map();
  const id=(i,j)=>i*100003+j;
  function crowded(x,y,a){
    const ix=Math.floor(x/12),iy=Math.floor(y/12);
    for(let i=ix-1;i<=ix+1;i++)for(let j=iy-1;j<=iy+1;j++){
      const s=grid.get(id(i,j));
      if(!s)continue;
      for(const p of s){
        const d=(p.x-x)**2+(p.y-y)**2;
        if (d<1.72 || (d<84 && Math.cos(a-p.rot)>.85))return true;
      }
    }
    return false;
  }
  function insert(p){
    const k=id(Math.floor(p.x/12),Math.floor(p.y/12));
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(p);
    placed.push(p);
  }
  let n=0,missing=0;
  for(const p of points){
    if((++n%100)===0 && tick)await tick();
    const legs=links.get(p), start=placed.length;
    if(!legs.length){
      legs.push({a:p.a,w:p.w||7},{a:p.a+Math.PI,w:p.w||7});
    }
    // Straight approaches and T-junctions share a pole search. Start
    // behind the zebra at a corner. Do not push a stranded post into
    // the next block or across a parallel street.
    for(const {a,w,road} of legs){
      const dx=Math.cos(a),dy=Math.sin(a),rot=a+Math.PI/2;
      const cross=legs.reduce((r,v)=>Math.abs(Math.sin(v.a-a))>.53?Math.max(v.w/2,r):r,0);
      const forward=cross>0?cross+2.24:2.08;
      let installed=false;
      for(const [along,outward] of [[0,0],[1,0],[0,.8],[2,0],[1,1.45],[-1,.76],[2.85,1.13],[.24,2.04],[3.92,0],[4.65,2.25],[1.2,3.12],[-1.62,2.07],[3.44,3.28],[5.72,1.1]]){
        const u=along+forward,v=w*.5+.89+outward;
        const x=p.x+dx*u-dy*v, y=p.y+dy*u+dx*v;
        if(crowded(x,y,rot)||!free(x,y))continue;
        const arm=w>=5.5 && (road?wide(road):w>7) && outward<2.22 &&
          armFree(x+dy*3.55,y-dx*3.55) && armFree(x+dy*1.85,y-dx*1.85);
        insert({x,y,rot,arm,source:p});
        installed=true;
        break;
      }
      if(!installed)missing++;
      // A vehicle on a narrow one-way street may have passed the near
      // corner when it stops at the line. Provide a second face across
      // the junction, but only where another head does not already serve it.
      if(cross && road && (road.flags&1) && wide(road) && w<4.9){
        for(const [step,k] of [[1.14,.84],[1.72,1.49],[2.44,2.17],[1.31,2.75],[3.59,1.83],[2.24,3.36],[4.21,3.25]]){
          const u=-cross-step,v=w*.5+k,x=p.x+dx*u-dy*v,y=p.y+dy*u+dx*v;
          if(crowded(x,y,rot)||!free(x,y))continue;
          insert({x,y,rot,arm:false,source:p,repeat:true});
          break;
        }
      }
    }
    if(placed.length===start && !legs.some(l=>crowded(p.x,p.y,l.a+Math.PI/2))){
      // Dense corners sometimes have room only at the opposite kerb.
      for(const {a,w} of legs){
        const dx=Math.cos(a),dy=Math.sin(a),rot=a+Math.PI/2;
        for(let j=0;j<6;j++){
          const d=w*.5+.86+j*.46;
          const x=p.x+dx*2.16+dy*d,y=p.y+dy*2.16-dx*d;
          if(crowded(x,y,rot)||!free(x,y))continue;
          insert({x,y,rot,arm:false,source:p});
          break;
        }
      }
    }
  }
  return {placed,missing};
}
