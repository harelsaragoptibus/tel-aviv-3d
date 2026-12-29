// Round mild bends in the painted line only. Keep the surveyed centreline for routing
// and leave sharp turns, intersections and the two ends exactly where they are.
export function fairPaint(points) {
  if(points.length<3)return points;
  const result=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const p=points[i],a=points[i-1],b=points[i+1];
    const ax=a[0]-p[0],ay=a[1]-p[1],bx=b[0]-p[0],by=b[1]-p[1];
    const l=Math.hypot(ax,ay),r=Math.hypot(bx,by),cos=-(ax*bx+ay*by)/(l*r||1);
    if(cos<.72||cos>.99996||Math.min(l,r)<.8){result.push(p);continue}
    const reach=Math.min(3.5,.42*l,.42*r,.66/Math.sqrt(2-2*cos));
    for(let n=0;n<=4;n++){
      const t=n/4,u=(1-t)*(1-t)*reach/l,v=t*t*reach/r;
      result.push([p[0]+u*ax+v*bx,p[1]+u*ay+v*by]);
    }
  }
  result.push(points.at(-1));return result;
}

// Keep the *whole* marked crossing and tactile landing free, including
// parking bays beyond the routing graph. A point can hash to negative cells.
export function crossings(){
  const cells=new Map(), key=(x,y)=>Math.floor(x/18)*100003+Math.floor(y/18);
  function add(x,y,u,v,width,left,right){
    const box=[x,y,u,v,width/2,left,right],d=Math.max(Math.abs(left),Math.abs(right))+width/2+2;
    for(let a=Math.floor((x-d)/18);a<=Math.floor((x+d)/18);a++)
      for(let b=Math.floor((y-d)/18);b<=Math.floor((y+d)/18);b++){
        const k=a*100003+b;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(box);
      }
  }
  function has(x,y,r=.48){
    const list=cells.get(key(x,y));if(!list)return false;
    for(const [a,b,u,v,w,l,h] of list){
      const dx=x-a,dy=y-b,t=-v*dx+u*dy;
      if(Math.abs(dx*u+dy*v)<w+r&&t<l+1+r&&t>-h-1-r)return true;
    }
    return false;
  }
  return {add,has};
}
