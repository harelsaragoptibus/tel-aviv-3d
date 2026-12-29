// Centre lines are the consecutive OSM track ways in luna-plan.mjs. They
// do not contain vertical geometry. Bridge layers, the 35.5m shuttle peak,
// track type and crossing order constrain these illustrative curves.
import * as T from 'three';
import {shuttle,family,spin} from './luna-plan.mjs?v=143';
const at=(xy,h)=>new T.Vector3(xy[0],h,-xy[1]);
const mapPoint=(p,q,t,h)=>at([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],h);
export function shuttleRoute(){
  const a=shuttle,p=(i,h)=>at(a[i],h),between=(i,j,t,z)=>mapPoint(a[i],a[j],t,z);
  // Paired steep lifts, station, two reversing high turns and a loop.
  // Trace the two sides of the loop slightly apart as in the overhead line.
  const path=[
    p(0,35.5),between(0,1,.46,17),between(0,1,.79,6.2),p(1,3.2),
    p(3,2.65),p(4,2.65),between(4,5,.55,4.4),between(4,5,.9,9.1),
    p(7,14),between(9,10,.25,15.1),between(9,10,.8,16.65),
    p(12,15.6),p(14,14.2),between(14,15,.36,12.24),between(14,15,.66,12.24),
    p(15,14.2),p(17,15.6),between(19,20,.28,16.65),between(19,20,.76,15.1),
    p(22,14),between(25,26,.1,7.4),between(25,26,.36,3.1),between(25,26,.63,2.5),
    between(25,26,.87,4.5),p(28,9.5),between(30,31,.1,15.3),between(30,31,.55,17.85),
    p(32,16.85),p(34,11.35),between(35,36,.4,4.4),p(36,2.5),
    between(36,37,.25,5.3),between(36,37,.58,17.0),p(37,35.5)
  ];
  // Roll the top of the loop out on the other side of its approach.
  for(const [i,s] of [[22,.25],[23,.7],[24,.68],[25,.55],[27,-.42],[28,-.76],[29,-.94],[30,-.8],[31,-.4]]){
    path[i].x+=s;path[i].z-=s;
  }
  return new T.CatmullRomCurve3(path,false);
}
function circuit(plan,samples) {
  const points=plan.slice(0,-1).map((p,i)=>{
    const k=samples.findIndex(a=>a[0]>i),a=samples[k-1],b=samples[k];
    const t=(i-a[0])/(b[0]-a[0]);
    return at(p,a[1]+(b[1]-a[1])*t*t*(3-2*t));
  });
  return new T.CatmullRomCurve3(points,true);
}
export function familyRoute(){
  return circuit(family,[[0,1.9],[8,2.8],[17,9.3],[20,9.1],[28,8.2],[33,9.1],[38,9.7],[42,10.1],
    [49,10.3],[56,12.6],[60,13.65],[65,9.6],[73,5.8],[76,5.8],[79,5.4],[83,5.76],[88,4.85],[92,6.4],[98,2.21],[99,2.21],[104,2.61],[107,2.1],[108,1.7],[110,1.9]]);
}
export function spinRoute(){
  return circuit(spin,[[0,8.2],[11,3.2],[17,2.6],[21,2.6],[32,3.9],[40,7.8],[49,6.6],[53,8.8],[56,8.2]]);
}
// Parallel transport keeps the gauge and the ties stable through vertical
// tangents. Return a right-handed local frame at each working point.
export function sleepers(curve,count) {
  const pts=curve.getSpacedPoints(count),up=new T.Vector3(0,1,0),f=[];
  const delta=new T.Vector3(),side=new T.Vector3();
  for(let i=0;i<=count;i++) {
    const a=pts[i?i-1:curve.closed?count-1:0],b=pts[i<count?i+1:curve.closed?1:i];
    const tangent=delta.subVectors(b,a).normalize();
    if(!i)side.crossVectors(tangent,up);
    else side.addScaledVector(tangent,-side.dot(tangent));
    if(side.lengthSq()<.0001)side.crossVectors(tangent,Math.abs(tangent.y)<.99?up:new T.Vector3(1,0,0));
    side.normalize();
    if(curve.closed){
      const aim=new T.Vector3().crossVectors(tangent,up).normalize();
      side.lerp(aim,.43).normalize();
    }
    f.push({p:pts[i],side:side.clone(),up:new T.Vector3().crossVectors(side,tangent).normalize()});
  }
  if(curve.closed)f[count]=f[0];
  return f;
}



// Limit the corridor search to paths touching the park. Include footways
// and the passageways through the boarding areas, even those without paint.
export function parkPaths(roads) {
  const spans=[];
  for(const road of roads){
    const q=road.pts;if(!q?.length)continue;
    if(Math.abs(q[0][0]-1775)>600 || Math.abs(q[0][1]-2100)>590)continue;
    for(let j=1;j<q.length;j++){
      const [a,b]=q[j-1],[x,y]=q[j];
      if(Math.max(x,a)<1610||Math.min(x,a)>1910||Math.max(y,b)<1960||Math.min(y,b)>2220)continue;
      const dx=x-a,dy=y-b;
      spans.push({a,b,dx,dy,l2:dx*dx+dy*dy||1,r2:(.5*road.w+.53)**2});
    }
  }
  return (x,y)=>spans.some(s=>{
    const dx=x-s.a,dy=y-s.b,f=Math.max(0,Math.min(1,(dx*s.dx+dy*s.dy)/s.l2));
    return (dx-f*s.dx)**2+(dy-f*s.dy)**2<s.r2;
  });
}

// Each curve is one rigid assembly. The footings are individually cut to
// the field below. Dense clearance samples are independent of the mesh LOD.
export function parkRoutes(hillAt){
  return [shuttleRoute(),familyRoute(),spinRoute()].map(curve=>{
    curve.arcLengthDivisions=1024;
    curve.updateArcLengths();
    const length=curve.getLength(),samples=sleepers(curve,Math.ceil(length*2.5));
    const base=Math.max(...samples.map(({p})=>hillAt(p.x,-p.z)+1.72-p.y),
      samples.reduce((a,{p})=>a+hillAt(p.x,-p.z),0)/samples.length);
    return {curve,length,base,samples};
  });
}

export function parkSupports(route,all,hillAt,blocked) {
  const pts=route.samples,pillars=[],n=pts.length-1,closed=route.curve.closed;
  // The inverted sections hang from the arches on either side. No post
  // should pierce the train envelope below the point of attachment.
  const clear=(head,foot,i)=>{
    const dir=head.clone().sub(foot),l2=dir.lengthSq();
    for(const other of all){
      for(let j=0;j<other.samples.length;j++){
        const p=other.samples[j].p;
        if(Math.abs(p.x-head.x)>5.3 || Math.abs(p.z-head.z)>5.3)continue;
        const d=Math.abs(i-j);
        if(i>=0&&other===route && (d<8 || (closed&&d>n-8)))continue;
        const x=p.x-foot.x,y=p.y+other.base-route.base-foot.y,z=p.z-foot.z;
        const f=Math.max(0,Math.min(1,(dir.x*x+dir.y*y+dir.z*z)/l2));
        if((x-dir.x*f)**2+(z-dir.z*f)**2+(y-dir.y*f)**2 < 1.7**2)return false;
      }
    }
    return true;
  };
  const add=(i,allowLean)=>{
    const {p,side,up}=pts[i];
    if(up.y<=.15){
      // In a roll the track hangs from a transverse beam. Clear the
      // down-facing side of the train before bringing the column to ground.
      if(allowLean||up.y>-.43)return false;
      const crossbar=p.clone().addScaledVector(up,-.36);
      for(const d of [-2.36,2.36,-3.41,3.41]){
        const head=crossbar.clone().addScaledVector(side,d);
        const foot=head.clone();
        foot.y=hillAt(foot.x,-foot.z)-route.base;
        if(blocked(foot.x,-foot.z)||pillars.some(({foot:p})=>(p.x-foot.x)**2+(p.z-foot.z)**2<1.7**2))continue;
        if(!clear(head,foot,-1000)||!clear(crossbar,head,i))continue;
        pillars.push({foot,head,i,crossbar});return true;
      }
      return false;
    }
    const head=p.clone().addScaledVector(up,-.28);
    const shifts=allowLean?[1.7,-1.7,2.7,-2.7,3.5,-3.5]:[0];
    for(const shift of shifts) {
      if(Math.abs(shift)>head.y*.62)continue;
      const foot=head.clone().addScaledVector(side,shift);
      foot.y=hillAt(foot.x,-foot.z)-route.base;
      if(blocked(foot.x,-foot.z) || pillars.some(({foot:p})=>(p.x-foot.x)**2+(p.z-foot.z)**2<1.7**2))continue;
      if(clear(head,foot,i)){pillars.push({head,foot,i});return true;}
    }
    return false;
  };
  const spans=Math.ceil(route.length/6.5);
  for(let k=0;k<spans+(closed?0:1);k++) {
    const centre=Math.round(k*n/spans);
    outer:for(const lean of [false,true])for(const delta of [0,-2,2,-5,5,-7,7]){
      const i=centre+delta;
      if(i>=0&&i<=n&&add(i,lean))break outer;
    }
  }
  return pillars;
}
