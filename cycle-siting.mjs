// The widths and paint classes are from ways.json. Only replace the
// short stretches which conflict with a ground-floor outline. Coordinates
// and source chainage in the correction table are in centimetres.
import {profiles} from './cycle-profiles.mjs?v=142';
export function bikeLine(idx,way,P,line,table=profiles) {
  const [id,w,f]=way,rule=table[idx];
  if(!rule||rule[0]!==id||rule[1]!==w||rule[2]!==f[0]||rule[3]!==f[1])return P;
  const L=line({pts:P});
  if(Math.abs(L.L-rule[4]*.01)>.012)return P;
  const a=[];
  let i=0;
  for(const [lo,hi,pts] of rule[5]){
    while(i<lo){
      const p=P[i];a.push([p[0],p[1],w/8,L.s[i++]]);
    }
    for(let j=0;j<pts.length;j+=4)a.push([pts[j]*.01,pts[j+1]*.01,pts[j+2]*.01,pts[j+3]*.01]);
    i=hi+1;
  }
  while(i<P.length){
    const p=P[i];a.push([p[0],p[1],w/8,L.s[i++]]);
  }
  return a;
}

// Include a bus shelter's full footprint. The stop system draws its
// own roof and seats and checks pavement, driveways, rail and crossings.
export function shelterInLane(b,track){
  if(b.style!==10)return false;
  if(track(b.cx,b.cy,.27))return true;
  let prev=b.pts.at(-1);
  for(const q of b.pts){
    const n=Math.max(1,Math.ceil(Math.hypot(q[0]-prev[0],q[1]-prev[1])/.62));
    for(let i=0;i<n;i++)if(track(prev[0]+(q[0]-prev[0])*i/n,prev[1]+(q[1]-prev[1])*i/n,.22))return true;
    prev=q;
  }
  return false;
}

// Aerial review of small survey polygons. Catalogue entries stay in
// place. These do not enclose a room at street level.
// Rothschild 16589/19031: matching ~6.3 m² L-shapes on the green path.
// The tram corridor includes triangular landmarks on bare paving.
// Other readings include a narrow retaining edge and open asphalt.
// Heights forced up to the building renderer's minimum are not walls.
export const barePaving=[
  18962,20225,38232,38199,38196,44931,37417,41432,38766,
  37416,38233,39525,37460,41106,6931,9886,29873
];

// Supplementary traces have no traffic route of their own. Some
// include unpainted access stubs, e.g. through the City Hall terrace.
// Stop the clearance grid and the visible stripe at the same station.
export function paintLimits(id,z){
  if(id>=0||!z.includes('x'))return null;
  let a=0,b=z.length;
  while(a<b&&z[a]==='x')a++;
  while(b>a&&z[b-1]==='x')b--;
  return [16*a,b===z.length&&b>a?Infinity:16*b];
}

// Space cyclists by travelled distance. A taper can contain many short
// edges between successive samples. Always consume each edge's length.
// Offset is measured from the centre of the marked lane in each direction.
export function riderSamples(path,emit){
  let s=0;
  for(let i=1;i<path.length;i++){
    const [x,y,w=1]=path[i-1],[u,v,q=1]=path[i];
    const dx=u-x,dy=v-y,L=Math.hypot(dx,dy);
    if(!(L>0))continue;
    const yaw=Math.atan2(dy,dx);
    for(;s<L;s+=2){
      const t=s/L,r=w+(q-w)*t;
      emit(x+dx*t,y+dy*t,yaw,Math.max(.34,Math.min(.5,r-.32)));
    }
    s-=L;
  }
}
