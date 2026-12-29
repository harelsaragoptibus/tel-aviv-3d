import {area,inPoly,edgeD} from './roof-layout.mjs?v=143';

// Some paved squares are exported twice, as an area and as a pedestrian
// way on its boundary. A full road ribbon on that line covers the bank,
// adjoining lawns and even the water below the quay. Match whole cycles,
// allowing only the rounding of the 0.25 m and 0.1 m survey grids.
const same=(p,q)=>Math.abs(p[0]-q[0])<=.176 && Math.abs(p[1]-q[1])<=.176;
function unpack(flat){
  const p=[];
  for(let i=0;i<flat.length;i+=2)p.push([flat[i],flat[i+1]]);
  if(p.length>1 && same(p[0],p.at(-1)))p.pop();
  return p;
}
function matches(p,q){
  const n=q.length;
  for(let k=0;k<n;k++){
    if(!same(p[0],q[k]))continue;
    for(const step of [1,-1]){
      let j=1;
      while(j<n && same(p[j],q[(k+j*step+n)%n]))j++;
      if(j===n)return true;
    }
  }
  return false;
}

export function plazaEdges(areas,roads,cls){
  const byLength=new Map(),edges=new Map();
  for(const a of areas){
    if(a.k!=='plaza' && a.k!=='pier')continue;
    const p=unpack(a.r[0]);
    if(p.length<3)continue;
    if(!byLength.has(p.length))byLength.set(p.length,[]);
    byLength.get(p.length).push({p,a});
  }
  for(const r of roads){
    if(!r?.pts || r.pts.length<4 || cls(r)!=='pedestrian' || (r.flags&2) || r.layer>0)continue;
    const p=r.pts;
    if(!same(p[0],p.at(-1)))continue;
    const ring=byLength.get(p.length-1)?.find(row=>matches(p,row.p));
    if(!ring)continue;
    const outer=ring.p,holes=ring.a.r.slice(1).map(unpack);
    // The tracer uses the right normal. Start a stride inside the square
    // and tighten the trial path where the paved area gets narrow.
    const s=area(p)>0?-1:1;
    const offsets=[1.35,1.85,.94,2.32,.71].map(x=>s*x);
    const fits=(x,y,r)=>inPoly(x,y,outer) && edgeD(x,y,outer)>=r &&
      !holes.some(h=>inPoly(x,y,h)||edgeD(x,y,h)<r);
    edges.set(r.i,{offsets,fits});
  }
  return edges;
}
