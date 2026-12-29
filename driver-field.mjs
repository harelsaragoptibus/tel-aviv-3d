// Road and building queries made during the driver's path fit. Consecutive
// tests are usually a few centimetres apart in one of four adjacent cells.
// Keep a short direct lookup in front of each lazy city-wide table.
export function driverField(c) {
  const roads = new Map(), cells = new Map();
  const roadKeys=new Int32Array(256).fill(-2147483648), recentRoads=Array(256);
  const wallKeys=new Int32Array(256).fill(-2147483648), recentWalls=Array(256);
  function road(key,slot) {
    let a=roads.get(key);
    if(!a){
      const edges=c.agrid.get(key) || [];
      a=new Float64Array(6*edges.length);
      let i=0;
      for(const [x,y,bx,by,r] of edges) {
        const u=bx-x,v=by-y;
        a[i++]=x; a[i++]=y; a[i++]=u; a[i++]=v;
        a[i++]=u*u+v*v || 1e-6; a[i++]=r;
      }
      roads.set(key,a);
    }
    roadKeys[slot]=key;
    return recentRoads[slot]=a;
  }
  // A caller checking a lower bound needs no more segments once that
  // bound is met. A clearance measurement still uses the full maximum.
  function depth(x,y,limit=Infinity) {
    const key=Math.floor(x/c.ACELL)*100003+Math.floor(y/c.ACELL);
    const slot=key&255;
    const a=roadKeys[slot]===key ? recentRoads[slot] : road(key,slot);
    let best=-99;
    for(let i=0;i<a.length;i+=6){
      const px=x-a[i], py=y-a[i+1], dx=a[i+2], dy=a[i+3];
      let u=(px*dx+py*dy)/a[i+4];
      u=u<0 ? 0 : u>1 ? 1 : u;
      const qx=px-dx*u, qy=py-dy*u, d=a[i+5]-Math.sqrt(qx*qx+qy*qy);
      if(d>=limit)return d;
      if(d>best)best=d;
    }
    return best;
  }
  function survey(i,j,key,slot){
    let a=cells.get(key);
    if(a===undefined) {
      a=null;
      for(let u=0;u<=25&&!a;u+=1.25)for(let v=0;v<=25&&!a;v+=1.25) {
        const x=i*25+u, y=j*25+v;
        if(depth(x,y,0)>-.6 && c.solid(x,y))a=new Uint8Array(125*125);
      }
      cells.set(key,a);
    }
    wallKeys[slot]=key;
    return recentWalls[slot]=a;
  }
  function wall(i,j){
    const key=i*100003+j,slot=key&255;
    return wallKeys[slot]===key ? recentWalls[slot] : survey(i,j,key,slot);
  }
  // This is the existing broad phase over surveyed footprints. Whether
  // streamed wall meshes are ready is irrelevant to the survey. Cache
  // only its four cell addresses and flag, never a vehicle's point test.
  const footprint = {};
  function walls(x,y,cursor){
    const a=Math.floor((x-7)/25), b=Math.floor((x+7)/25);
    const u=Math.floor((y-7)/25), v=Math.floor((y+7)/25);
    const box=cursor?.wallWindow;
    if(box?.field===footprint && box.a===a && box.b===b && box.u===u && box.v===v)
      return box.possible;
    const possible=!!(wall(a,u) || u!==v && wall(a,v) ||
                       a!==b && (wall(b,u) || u!==v && wall(b,v)));
    if(cursor){
      const q=cursor.wallWindow ??= {};
      q.field=footprint;
      q.a=a; q.b=b; q.u=u; q.v=v; q.possible=possible;
    }
    return possible;
  }
  // The corner probes are all within 6.15 m of the axle midpoint. Skip
  // them only if every overlapping cell was surveyed and empty. A cold
  // or displaced entry falls back to solid(), without new eager surveys.
  function empty(i,j){
    const key=i*100003+j,slot=key&255;
    return wallKeys[slot]===key && recentWalls[slot]===null;
  }
  function clearFootprint(x,y){
    const a=Math.floor((x-7)/25),b=Math.floor((x+7)/25);
    const u=Math.floor((y-7)/25),v=Math.floor((y+7)/25);
    return empty(a,u) && (u===v || empty(a,v)) &&
           (a===b || empty(b,u) && (u===v || empty(b,v)));
  }
  function solid(x,y){
    const i=Math.floor(x/25), j=Math.floor(y/25), a=wall(i,j);
    if(!a)return false;
    const u=Math.min(124,Math.floor((x-i*25)*5)), v=Math.min(124,Math.floor((y-j*25)*5));
    const z=u*125+v;
    if(!a[z])a[z]=c.solid(i*25+u/5+.1,j*25+v/5+.1)?2:1;
    return a[z]===2;
  }
  return {depth,walls,solid,clearFootprint};
}

// The recorded time series is ordered but not necessarily uniformly
// sampled. Find the last report at or before the current clock.
export function reportAt(T,t){
  const p = advanceReport(T,t,{});
  if(p.end)return {w:p.w,v:0,end:true};
  if(p.last===undefined)return {w:p.w,v:0};
  return {w:p.w,v:p.v,last:p.last};
}

// Consecutive planning steps normally sample the same two reports.
// The present and the look-ahead each keep their own cursor. Recheck
// both endpoints so a rewind or a new report list cannot reuse stale data.
export function advanceReport(T,t,out){
  let lo=out.lo,hi=T.length-1;
  if(t<=T[0][0] || t>=T[hi][0]){
    const end=!(t<=T[0][0]);
    out.w=T[end?hi:0][1]; out.v=0;
    out.last=undefined; out.end=end;
    return out;
  }
  if(!(lo>=0 && lo<hi && T[lo][0]<=t && T[lo+1][0]>t)){
    if(lo>=0 && lo+1<hi && T[lo+1][0]<=t && T[lo+2][0]>t)lo++;
    else {
      lo=0;
      while(hi-lo>1){
        const k=(lo+hi)>>1;
        if(T[k][0]<=t)lo=k;
        else hi=k;
      }
    }
    out.lo=lo;
  }
  const a=T[lo], b=T[lo+1], v=(b[1]-a[1])/Math.max(1,b[0]-a[0]);
  out.w=a[1]+v*(t-a[0]); out.v=v;
  out.last=a[0]; out.end=false;
  return out;
}

// All body parts attached to this rigid section have the same axle
// length and heading. The source includes the terrain and deck tilt.
export function attachedCoach(target,index,source){
  target.instanceMatrix.copyAt(index,source.instanceMatrix,source.count-1);
}

// The same ride advances through one or two successive samples in most
// steps. Keep the bracket on the driver (the road is shared between rides).
export function lineDistance(d,U,v){
  let lo=d.alongIndex,hi=U.length-1;
  if(v<=U[0][1])return U[0][0]+0;
  if(v>=U[hi][1])return U[hi][0];
  if(!(lo>=0 && lo<hi && U[lo][1]<=v && U[lo+1][1]>v)){
    if(lo>=0 && lo+1<hi && U[lo+1][1]<=v && U[lo+2][1]>v)lo++;
    else {
      lo=0;
      while(hi-lo>1){
        const k=(lo+hi)>>1;
        if(U[k][1]<=v)lo=k;
        else hi=k;
      }
    }
    d.alongIndex=lo;
  }
  const a=U[lo],b=U[lo+1];
  return a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]||1);
}
