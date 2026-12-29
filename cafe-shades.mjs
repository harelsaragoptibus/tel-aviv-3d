// Four possible separating axes for a pair of square café canopies.
// At full width each rim projects 1.22 m to either side.
// The end of a rib can extend a further 9 mm. Leave 4 cm in the air. Both neighbours
// contribute to the clearance, even when their poles stand in different rows.
export function canopyScale(a,b){
  const x=a.x-b.x,y=a.y-b.y;
  if(x*x+y*y>3.53*3.53)return 1;
  const ca=Math.cos(a.yaw),sa=Math.sin(a.yaw),cb=Math.cos(b.yaw),sb=Math.sin(b.yaw);
  const d=Math.max(Math.abs(x*ca+y*sa),Math.abs(y*ca-x*sa),
    Math.abs(x*cb+y*sb),Math.abs(y*cb-x*sb));
  const projected=1.23*(1+Math.abs(ca*cb+sa*sb)+Math.abs(ca*sb-sa*cb));
  return Math.max(0,Math.min(1,(d-.04)/projected));
}

// Compute once per terrace refresh. Table placement and occupant selection
// keep their original order even if there is no room for a further shade.
export function cafeShades(tables,cap=Infinity) {
  const fit=[];
  for(const t of tables){
    if(fit.length>=cap)break;
    let scale=1;
    for(const q of fit)scale=Math.min(scale,canopyScale(t,q.t));
    if(scale<.69)continue;
    if(scale<1)for(const q of fit)q.scale=Math.min(q.scale,canopyScale(t,q.t));
    fit.push({t,scale});
  }
  return fit;
}
