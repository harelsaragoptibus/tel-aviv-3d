// Paint only a visible shelter's standing area. The local +Z axis faces
// the bus. The four footplates are at (±2.05, -.85/.6) and the timetable
// pole is at (2.55,.75). Keep the surrounding soil and terrace textures.
export function shelterGround(stops,gap,clear) {
  const rows=[];
  for(const p of stops){
    if(p.hidden || p.poleOnly || p.found || !Number.isFinite(p.rot))continue;
    const {x,y,rot}=p;
    // At nearby kerbs allow the boarding strip to meet the road's edge.
    // A shelter farther back does not claim the entire verge.
    const depth=Math.max(.92,Math.min(2.15,gap(x,y)-.08));
    rows.push({x,y,c:Math.cos(rot),s:Math.sin(rot),depth});
  }
  return (classes,x0,top,n,metres)=>{
    const cell=metres/n,r=cell*Math.SQRT1_2;
    for(const q of rows) {
      if(q.x<x0-4 || q.x>x0+metres+4 || q.y<top-metres-4 || q.y>top+4)continue;
      const i0=Math.max(0,Math.floor((q.x-x0-4)/cell));
      const i1=Math.min(n,Math.ceil((q.x-x0+4)/cell));
      const j0=Math.max(0,Math.floor((top-q.y-4)/cell));
      const j1=Math.min(n,Math.ceil((top-q.y+4)/cell));
      for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
        const at=j*n+i,k=classes[at]&15;
        if(k!==6 && k!==7 && k!==11)continue;
        const x=x0+(i+.5)*cell,y=top-(j+.5)*cell;
        const u=(x-q.x)*q.c+(y-q.y)*q.s,v=(x-q.x)*q.s-(y-q.y)*q.c;
        if(u< -2.23 || u>2.70 || v< -1.02 || v>q.depth)continue;
        if(gap(x,y)>r+.025 && clear(x,y,r))classes[at]=3;
      }
    }
  };
}
