// Offline only. Fit a rideable corridor to the geometry that actually
// reaches the ground. The reference line and paint stations stay immutable.
// Costs choose the least displacement and width change on the same side
// of the road, with a penalty for lateral slope. Units are metres.
import {bikeLine,paintLimits} from '../cycle-siting.mjs';
const cell=12,step=.08,range=78,precision=.47;
const key=(x,y)=>Math.floor(x/cell)*100003+Math.floor(y/cell);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function offsetTo(p,x,y){
  let inside=false,d2=Infinity,a=p.at(-1);
  for(const b of p){
    const dx=b[0]-a[0],dy=b[1]-a[1],u=x-a[0],v=y-a[1];
    if((a[1]>y)!==(b[1]>y)&&u<dx*v/dy)inside=!inside;
    const t=clamp((dx*u+dy*v)/(dx*dx+dy*dy||1),0,1);
    d2=Math.min(d2,(u-dx*t)**2+(v-dy*t)**2);
    a=b;
  }
  return (inside?-1:1)*Math.sqrt(d2);
}

// At Elifelet the municipal polygon wraps both the slung roof and
// the open railway cut. Use the outer rails and braces of south.js.
// Under Bloomfield's folded shell the columns stand at least 4.2 m
// inside the surveyed edge. Protect the complete inner apron.
export function groundRings(b){
  if(b.lm==='Elifelet Station'){
    const project=([x,y])=>[-2895+(x-320)*190/640,-3235-(y-320)*190/640];
    return [
      [[274,328],[568,174],[591,238],[303,371]].map(project),
      [[128,392],[272,326],[302,372],[150,430]].map(project)
    ];
  }
  if(b.lm==='Bloomfield Stadium'){
    return [b.pts.map(([x,y])=>{
      const t=3.65/Math.hypot(x+3015,y+3960);
      return [x+(-3015-x)*t,y+(-3960-y)*t];
    })];
  }
  // The arcade wall is recessed, but its load-bearing columns are on
  // the old frontage. Keep a continuous corridor outside the pier line.
  if(b.arc?.ring)return [b.arc.E.length?b.pts:b.arc.ring];
  return b.vols?.length?b.vols.filter(v=>(v.y0??0)<2.55&&v.pts?.length>=3).map(v=>v.pts):[b.pts];
}

export function footprints(blocks){
  const grid=new Map(),known=new Set();
  for(const b of blocks){
    if(!b.pts||b.onRoad||b.hidden||b.h<=0||b.style===10||known.has(b.i))continue;
    known.add(b.i);
    // Check ground walls, not the shadow of a canopy or a stadium's
    // outer stands. The closed loop at the velodrome is its racing track.
    if(b.lm==='Canopy'||b.lm==='Footbridge'||b.lm==='Tent'||b.i===37830)continue;
    const rings=groundRings(b);
    for(const p of rings){
      let l=Infinity,r=-Infinity,t=-Infinity,s=Infinity;
      for(const [x,y] of p){
        l=Math.min(l,x);r=Math.max(r,x);t=Math.max(t,y);s=Math.min(s,y);
      }
      const f={id:b.i,p,l,r,t,s};
      for(let u=Math.floor((l-4)/cell);u<=Math.floor((r+4)/cell);u++)
        for(let v=Math.floor((s-4)/cell);v<=Math.floor((t+4)/cell);v++){
          const k=u*100003+v;
          if(!grid.has(k))grid.set(k,[]);
          grid.get(k).push(f);
        }
    }
  }
  return function nearest(x,y,r=3,bad=null){
    const q=grid.get(key(x,y));if(!q)return r;
    for(const f of q){
      if(x<f.l-r||x>f.r+r||y<f.s-r||y>f.t+r)continue;
      const d=offsetTo(f.p,x,y);
      if(d>=r)continue;
      bad?.add(f.id);
      if(d<0)return d;
      r=d;
    }
    return r;
  }
}

export function collisionZones(P,L,hw,nearest,ids,paint=null){
  const zones=[];
  for(let i=1;i<P.length;i++){
    const [x,y]=P[i-1],[u,v]=P[i],m=Math.ceil((L.s[i]-L.s[i-1])/.37);
    let hit=false;
    for(let j=0;j<=m;j++){
      const t=j/(m||1);
      if(paint&&paint[Math.min(paint.length-1,Math.floor((L.s[i-1]+t*(L.s[i]-L.s[i-1]))/16))]==='x')continue;
      if(nearest(x+(u-x)*t,y+(v-y)*t,hw+.205,ids)<hw+.2049){hit=true;break}
    }
    if(!hit)continue;
    let a=i-1,b=i;
    while(a>0&&L.s[i-1]-L.s[a]<15)a--;
    while(b<P.length-1&&L.s[b]-L.s[i]<15)b++;
    if(zones.length&&zones.at(-1)[1]+1>=a)zones.at(-1)[1]=b;
    else zones.push([a,b]);
  }
  return zones;
}
function sample(L,t){
  const a=L.at(Math.max(0,t-1.5)),b=L.at(Math.min(t+1.5,L.L));
  const d=Math.hypot(b.x-a.x,b.y-a.y)||1;
  return {...L.at(t),nx:(a.y-b.y)/d,ny:(b.x-a.x)/d,s:t};
}
function guides(L,A,B){
  const start=L.s[A],end=L.s[B],N=Math.max(1,Math.ceil((end-start)/precision));
  const marks=[];
  for(let i=0;i<=N;i++)marks.push(sample(L,start+(end-start)*i/N));
  return marks;
}
function curbAt(S,p){
  const s=S.onStreet(p.x,p.y,23);
  if(!s||Math.abs(s.dx*p.ny-s.dy*p.nx)<.926)return null;
  const c=S.line(s.r).at(s.s),lat=(p.x-c.x)*-s.dy+(p.y-c.y)*s.dx;
  const sign=lat>0?1:-1,d=S.kerbOff(s.r,s.s,sign);
  if(d==null)return null;
  return {gap:Math.abs(lat)-d,dot:sign*(-s.dy*p.nx+s.dx*p.ny)};
}

// Dynamic programme along the line. A state is a lateral offset, never
// a point on any other way. Softly narrow both edges together only at
// a pinch. Existing crossings may cross the road, a detour may not.
export function detour(marks,hw,nearest,roadGap,S,first,last,relax=0){
  const K=range*2+1,n=marks.length,table=[];
  const min=Math.min(hw,relax?.74:.865);
  const reach=relax?.56:.39;
  const change=Math.max(1,Math.floor((marks[1].s-marks[0].s)*reach/step+.17));
  let prev=null,at=-1;
  for(let i=0;i<n;i++){
    const p=marks[i],curb=curbAt(S,p);
    const orig=roadGap(p.x,p.y),origKerb=curb?.gap??Infinity;
    const fixed=i===0&&!first||i===n-1&&!last;
    const cost=new Float64Array(K).fill(Infinity),parent=new Int16Array(K);
    const width=new Float32Array(K);
    let best=Infinity;
    at=-1;
    for(let j=fixed?range:0;j<=(fixed?range:K-1);j++){
      const shift=step*(j-range),x=p.x+p.nx*shift,y=p.y+p.ny*shift;
      const free=nearest(x,y,hw+.34)-(relax?.176:.226);
      if(free<min)continue;
      let r=Math.min(hw,free),penalty=0;
      if(shift){
        const gap=roadGap(x,y);
        const kerb=curb?origKerb+curb.dot*shift:Infinity;
        if(orig>.03&&gap<Math.min(orig,.2)-.075)continue;
        if(orig<-.3&&gap<orig-.46)continue;
        if(curb&&origKerb>=0&&kerb<-.015)continue;
        if(curb&&origKerb<=-.2&&kerb>-.03)continue;
        const clear=Math.min(gap,kerb-.14);
        const loss=Math.max(0,Math.min(orig,origKerb-.14,r)-clear);
        if(loss>0){
          r=Math.min(r,Math.max(min,clear));
          const debt=Math.max(0,loss-(hw-r));
          if(debt>(relax?.47:.095))continue;
          penalty=26*debt*debt;
        }
      }
      let c=0,k0=0;
      if(prev){
        c=Infinity;
        for(let k=Math.max(0,j-change);k<=Math.min(K-1,j+change);k++){
          const m=prev[k]+56*(step*(j-k))**2;
          if(m<c){c=m;k0=k}
        }
      }
      if(c===Infinity)continue;
      // Keep the profile aligned where ways join or the path continues
      // on the adjacent segment, unless the endpoint itself needs a fix.
      const end=i===0||i===n-1;
      const score=c+penalty+shift*shift*(end?19:1)+12*(hw-r)**2;
      cost[j]=score;parent[j]=k0;width[j]=r;
      if(score<best){best=score;at=j}
    }
    if(at<0)return {fail:i};
    table.push({parent,width});
    prev=cost;
  }
  let out=[];
  for(let i=n-1;i>=0;i--){
    const {parent,width}=table[i],shift=step*(at-range);
    const p=marks[i];
    out.push([p.x+p.nx*shift,p.y+p.ny*shift,width[at],p.s]);
    at=parent[at];
  }
  out.reverse();
  // Several forward/backward passes tame the 8 cm quantisation.
  // Reject a move toward the wall if it costs the safety margin.
  for(let n=0;n<14;n++){
    const next=out.slice();
    for(let j=1;j<out.length-1;j++){
      const q=out[j],a=out[j-1],b=out[j+1];
      const x=(a[0]+2*q[0]+b[0])/4,y=(a[1]+2*q[1]+b[1])/4;
      if(Math.hypot(x-marks[j].x,y-marks[j].y)>step*range+.008)continue;
      const d=nearest(x,y,hw+.22);
      if(d<q[2]+.163)continue;
      next[j]=[x,y,Math.min(d-.163,(a[2]+2*q[2]+b[2])/4),q[3]];
    }
    out=next;
  }
  for(let i=1;i<out.length;i++)out[i][2]=Math.min(out[i][2],out[i-1][2]+.054);
  for(let i=out.length-2;i>=0;i--)out[i][2]=Math.min(out[i][2],out[i+1][2]+.054);
  return {out};
}

function compress(points){
  // Douglas–Peucker in x,y and clearance, parameterised by original
  // chainage. Centimetre rounding is checked on the decoded path.
  const used=new Set([0,points.length-1]);
  function split(i,j){
    if(j<=i+1)return;
    const a=points[i],b=points[j];
    let worst=.014**2,k=-1;
    for(let m=i+1;m<j;m++){
      const q=points[m],t=(q[3]-a[3])/(b[3]-a[3]);
      const x=q[0]-a[0]-t*(b[0]-a[0]),y=q[1]-a[1]-t*(b[1]-a[1]);
      const w=q[2]-a[2]-t*(b[2]-a[2]),d=x*x+y*y+w*w;
      if(d>worst){k=m;worst=d}
    }
    if(k>0){used.add(k);split(i,k);split(k,j)}
  }
  split(0,points.length-1);
  return points.filter((_,i)=>used.has(i)).flat().map(x=>Math.round(x*100));
}

// Tight pairs of digitised endpoints are often separated by a metre.
// The same kerb can push the two ends apart. Meet at one point when
// both approaches can do so without a reversal or any loss of clearance.
// Move only the final vertex on each approach. Keep source distances.
function connect(bike,base,line,profiles,nearest,roadGap){
  const ends=[],joints=[];
  for(let idx=0;idx<base.length;idx++){
    const P=base[idx],[id,w,f,z]=bike[idx];
    if(id<0||P.length<2)continue;
    const last=P.length-1,cuts=profiles[idx]?.[5]||[];
    for(const tail of [false,true]){
      if((tail?z.at(-1):z[0])==='x')continue;
      const i=tail?last:0,j=tail?last-1:1;
      const cut=tail?cuts.at(-1):cuts[0];
      const rawX=f.at(tail?-2:0)/4,rawY=f.at(tail?-1:1)/4;
      const packed=cut&&(tail?cut[1]===last:cut[0]===0)?cut[2]:null;
      if(!packed&&cut&&(tail?cut[1]>=last-1:cut[0]<=1))continue;
      const vertex=(pos,delta)=>{
        if(!packed)return [...P[pos],w/8];
        const off=tail?packed.length-4-delta*4:delta*4;
        return [packed[off]/100,packed[off+1]/100,packed[off+2]/100];
      };
      const [x,y,r]=vertex(i,0),[u,v,q]=vertex(j,1),l=Math.hypot(x-u,y-v);
      if(l<.04)continue;
      ends.push({idx,tail,x,y,r,u,v,q,dx:(x-u)/l,dy:(y-v)/l,rawX,rawY,packed});
    }
  }
  const pairs=[];
  for(let i=0;i<ends.length;i++){
    const a=ends[i];
    for(let j=i+1;j<ends.length;j++){
      const b=ends[j];
      if(a.idx===b.idx||Math.abs(a.rawX-b.rawX)>1.43||Math.abs(a.rawY-b.rawY)>1.43)continue;
      const d=Math.hypot(a.rawX-b.rawX,a.rawY-b.rawY);
      const dot=a.dx*b.dx+a.dy*b.dy;
      if(d>1.43||dot>.15)continue;
      const r=Math.hypot(a.x-b.x,a.y-b.y);
      if(r<.06||r>3.4)continue;
      pairs.push([d+dot*.75,a,b]);
    }
  }
  function reaches(a,x,y){
    const dx=x-a.u,dy=y-a.v,l=Math.hypot(dx,dy);
    if(l<.1||a.dx*dx+a.dy*dy<.48*l)return false;
    const n=Math.ceil(l/.09);
    for(let k=0;k<=n;k++){
      const t=k/n,r=a.q*(1-t)+a.r*t,u=a.u+dx*t,v=a.v+dy*t;
      if(nearest(u,v,r+.17)<r+.14)return false;
      const old=roadGap(a.u+(a.x-a.u)*t,a.v+(a.y-a.v)*t);
      if(roadGap(u,v)<Math.min(old,r+.12)-.21)return false;
    }
    return true;
  }
  function move(a,x,y){
    a.used=true;
    if(a.packed){
      const offset=a.tail?a.packed.length-4:0;
      a.packed[offset]=x;a.packed[offset+1]=y;
      return;
    }
    const P=base[a.idx],L=line({pts:P}),last=P.length-1;
    const [id,w,f]=bike[a.idx];
    const plan=profiles[a.idx]??=[id,w,f[0],f[1],Math.round(L.L*100),[]];
    const pkt=(j)=>[...P[j],w/8,L.s[j]].map(v=>Math.round(v*100));
    const j=a.tail?last-1:0,p=[...pkt(j),...pkt(j+1)];
    p[a.tail?4:0]=x;p[a.tail?5:1]=y;
    if(a.tail)plan[5].push([j,last,p]);
    else plan[5].unshift([0,1,p]);
  }
  const short=new Set();
  for(const [,a,b] of pairs.sort((a,b)=>a[0]-b[0])){
    if(a.used||b.used||short.has(a.idx)||short.has(b.idx))continue;
    for(const t of [.5,.25,.75,0,1]){
      const x=Math.round((a.x*(1-t)+b.x*t)*100),y=Math.round((a.y*(1-t)+b.y*t)*100);
      if(!reaches(a,x/100,y/100)||!reaches(b,x/100,y/100))continue;
      for(const e of [a,b]){
        if(!e.packed&&base[e.idx].length<4||e.packed?.length<12)short.add(e.idx);
        move(e,x,y);
      }
      joints.push([a.idx,b.idx]);break;
    }
  }
  return joints;
}

// Re-read the actual compressed profiles, including rounding and chords
// spanning a bend. The distance field is 1-Lipschitz outside a wall, so
// for a segment of length l and width change dr, the bound between two
// tests is (l+abs(dr))/2. Include paint end caps as well.
export function verify(bike,base,line,profiles,nearest){
  let samples=0,min=Infinity,margin=Infinity,metres=0;
  const failures=[];
  for(let idx=0;idx<base.length;idx++){
    const Q=base[idx],w=bike[idx],limits=paintLimits(w[0],w[3]);
    if(Q.length<2)continue;
    const P=bikeLine(idx,w,Q,line,profiles),L=line({pts:P});
    if(P===Q&&profiles[idx])throw Error('Stale profile at way '+idx);
    for(let j=1;j<P.length;j++){
      const [x,y,h=w[1]/8,s=L.s[j-1]]=P[j-1],[u,v,r=w[1]/8,t=L.s[j]]=P[j];
      if(t-s<.001||L.s[j]-L.s[j-1]<.0001)continue;
      const l=limits?Math.max(0,(limits[0]-s)/(t-s)):0;
      const z=limits?Math.min(1,(limits[1]-s)/(t-s)):1;
      if(z<=l)continue;
      const dist=Math.hypot(u-x,v-y)*(z-l),change=dist+Math.abs(h-r)*(z-l);
      metres+=dist;
      const steps=Math.max(1,Math.ceil(change/.125));
      for(let k=0;k<=steps;k++){
        const a=l+(z-l)*k/steps,hw=h+(r-h)*a;
        const gap=nearest(x+(u-x)*a,y+(v-y)*a,hw+.5)-hw;
        samples++;
        min=Math.min(min,gap);
        const bound=gap-change/(2*steps);
        margin=Math.min(margin,bound);
        if(bound<=0){failures.push([idx,j,bound]);break}
      }
    }
  }
  return {metres,samples,min,margin,failures};
}

export async function solve(city,bike){
  const S=city.streets,base=S.cycleSource(),blocks=[];
  for(const t of city.tiles.values())for(const b of t.buildings)blocks.push(b);
  const nearest=footprints(blocks);
  const profiles={},blocked=[],solved=[],ids=new Set();
  for(let idx=0;idx<base.length;idx++){
    const P=base[idx];if(P.length<2)continue;
    const [id,w4,f,z]=bike[idx],L=S.line({pts:P}),hw=w4/8;
    const cuts=collisionZones(P,L,hw,nearest,ids,id<0?z:null),moves=[];
    for(const [a,b] of cuts){
      const marks=guides(L,a,b);
      let result,relaxed=0;
      for(;relaxed<=1;relaxed++){
        result=detour(marks,hw,nearest,city.roadGap,S,a===0,b===P.length-1,relaxed);
        if(result.out)break;
      }
      if(!result.out){
        const p=marks[result.fail],hit=new Set();
        for(let m=-2;m<=2;m+=.5)nearest(p.x+m*p.nx,p.y+m*p.ny,3.2,hit);
        blocked.push([idx,id,a,b,Math.round(p.x),Math.round(p.y),Math.round(L.s[b]-L.s[a]),[...hit]]);
        continue;
      }
      const {out}=result;
      const packed=compress(out);
      const shift=Math.max(...out.map(([x,y],i)=>Math.hypot(x-marks[i].x,y-marks[i].y)));
      if(shift<.012&&out.every(p=>p[2]>=hw-.016))continue;
      solved.push([idx,id,a,b,Math.round(L.s[b]-L.s[a]),+shift.toFixed(2),
        +Math.min(...out.map(p=>p[2])).toFixed(2),relaxed]);
      moves.push([a,b,packed]);
    }
    if(moves.length)profiles[idx]=[id,w4,f[0],f[1],Math.round(L.L*100),moves];
  }
  const joints=connect(bike,base,S.line,profiles,nearest,city.roadGap);
  const coverage=verify(bike,base,S.line,profiles,nearest);
  return {profiles,blocked,solved,ids:[...ids],joints,coverage};
}
