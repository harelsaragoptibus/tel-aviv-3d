// Project a query onto roads. Reused stamps avoid allocating one Set per
// query. Scan in tile order: the first occurrence of a shared edge owns
// tie-breaking for the route matcher. Caller owns the returned objects.
export function edgeSearch({gx,gy,ea,eb,egrid,cell}){
  const visits=new Uint32Array(ea.length);
  const data=new Float64Array(ea.length*7);
  for(let e=0;e<ea.length;e++){
    const i=e*7, ax=gx[ea[e]], ay=gy[ea[e]];
    const dx=gx[eb[e]]-ax,dy=gy[eb[e]]-ay;
    const ll=dx*dx+dy*dy || 1e-6, len=Math.sqrt(ll);
    data[i]=ax;data[i+1]=ay;data[i+2]=dx;data[i+3]=dy;
    data[i+4]=ll;data[i+5]=dx/len;data[i+6]=dy/len;
  }
  let stamp=0;
  return function nearEdges(x,y,r){
    if(++stamp===0x100000000){visits.fill(0);stamp=1;}
    const rows=[],x1=Math.floor((x+r)/cell),y1=Math.floor((y+r)/cell);
    const y0=Math.floor((y-r)/cell),limit=r*r*(1+8*Number.EPSILON);
    for(let i=Math.floor((x-r)/cell);i<=x1;i++)for(let j=y0;j<=y1;j++){
      const entries=egrid.get(i*100003+j);
      if(!entries)continue;
      for(let k=0;k<entries.length;k++){
        const e=entries[k];
        if(visits[e]===stamp)continue;
        visits[e]=stamp;
        const o=e*7,ax=data[o],ay=data[o+1],dx=data[o+2],dy=data[o+3];
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/data[o+4]));
        const px=ax+t*dx,py=ay+t*dy,u=x-px,v=y-py;
        if(u*u+v*v>limit)continue;
        const d=Math.hypot(u,v);
        if(d<=r)rows.push({e,t,px,py,d,dx:data[o+5],dy:data[o+6]});
      }
    }
    return rows;
  };
}
