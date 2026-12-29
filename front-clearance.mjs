// Façade attachments reference the eaves line. A cantilever may cover a
// different area from the ground floor or cross a public right of way.
function inside(p,x,y){
  let c=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const a=p[i], b=p[j];
    if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) c=!c;
  }
  return c;
}
export function downpipeBase(b,x,y,nx,ny,h,clear){
  if (b.openG || b.onRoad ||
      b.arc?.ring && !inside(b.arc.ring,x-.025*nx,y-.025*ny) ||
      !clear(x+.07*nx,y+.07*ny,.102)) return b.arc?.y ?? h;
  return 0;
}

export function displayFits(at,u,half,blocked,clear){
  // A 2 m produce stand on a skewed corner can be on a lane even when
  // both centre-line probes are clear. Include the wheels and crate tips.
  for (const d of [.15,.55,.98]){
    for(let i=-2;i<=2;i++){
      const [x,z]=at(u+i*half/2,d);
      if (blocked(x,-z) || !clear(x,-z,.22)) return false;
    }
  }
  return true;
}
