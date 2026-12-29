// A walk can be validated permanently once the full set of fences along
// its length is present. Retain the unbroken survey line for future trips.
// Distances are in map metres. Paths this short also limit the amount of
// shoulder clearance testing that any one animation frame has to absorb.
export function splitPath(points, count, limit=88) {
  const distance=points.dist, total=distance[distance.length-1];
  const pieces=Math.max(1,Math.min(Math.ceil(total/limit), Math.floor((points.length-1)/10)));
  const rows=[];
  for(let i=0, a=0; i<pieces; i++){
    const b=Math.round((points.length-1)*(i+1)/pieces);
    const path=pieces===1?points:points.slice(a,b+1);
    if(pieces>1) path.dist=distance.slice(a,b+1).map(v=>v-distance[a]);
    const n=Math.round(count*distance[b]/total)-Math.round(count*distance[a]/total);
    let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
    for(const [x,y] of path){
      west=Math.min(west,x);south=Math.min(south,y);
      east=Math.max(east,x);north=Math.max(north,y);
    }
    // Account for the full pavement, including both possible shoulders.
    rows.push({p:path,L:path.dist[path.length-1],n,
      bounds:[west-3,south-3,east+3,north+3]});
    a=b;
  }
  return rows;
}

// Make the closest uncached streets ready first. A move simply replaces
// this list. A partially surveyed long street keeps its paused iterator.
export function neighbourhoodWork(clock=()=>performance.now()){
  let work=[],at=0;
  function set(rows){ work=rows.sort((a,b)=>a.d-b.d);at=0; }
  function next(ms) {
    const end=clock()+ms;
    let progressed=false;
    while(at<work.length){
      if(work[at].step()){ at++;progressed=true; }
      if(clock()>=end)break;
    }
    if(at===work.length){work=[];at=0;}
    return progressed;
  }
  return {set,next,get pending(){return work.length-at;}};
}


const shoulders=[.25,.5,.75,1,1.35,1.7,2];
const across=[0,.3,.5,.7,1];
function smoothMargin(raw) {
  // The local minimum gives time to turn round an obstacle. Smoothing
  // over an equal window cannot increase the margin at the obstacle.
  const narrow=raw.map((_,i)=>{
    let v=9;
    for(let j=Math.max(0,i-3);j<=Math.min(raw.length-1,i+3);j++)v=Math.min(v,raw[j]);
    return v;
  });
  return narrow.map((_,i)=>{
    let s=0;
    for(let j=-3;j<=3;j++)s+=narrow[Math.min(narrow.length-1,Math.max(0,i+j))];
    return .94*s/7;
  });
}

// A vertex is shared by two segments. Measure each independently.
// Using the preceding margin as a search limit would silently turn
// every lane into single file after the first tree or parked vehicle.
export function widen(P,blocked) {
  const lo=new Float32Array(P.length).fill(9);
  const hi=new Float32Array(P.length).fill(9);
  for(let i=0;i+1<P.length;i++){
    const [x,y]=P[i],dx=P[i+1][0]-x,dy=P[i+1][1]-y;
    const len=Math.hypot(dx,dy)||1,nx=dy/len,ny=-dx/len,angle=Math.atan2(dy,dx);
    for(let side=-1;side<=1;side+=2){
      let max=0;
      search: for(const w of shoulders){
        const u=x+side*nx*w, v=y+side*ny*w;
        for(const t of across)if(blocked(u+t*dx,v+t*dy,angle))break search;
        max=w;
      }
      const margin=side===1?hi:lo;
      margin[i]=Math.min(margin[i],max);
      margin[i+1]=max;
    }
  }
  P.lo=smoothMargin(lo);
  P.hi=smoothMargin(hi);
}
