import * as THREE from 'three';

// Existing station axes and extents. The track centrelines come from the
// local railway survey and the deck levels from the bridge model. Platform
// widths, 95 cm boarding height and markings are inferred.
export const STATIONS = [
  {name:'Savidor', a:[462,-340.7], b:[434.9,-465.6], start:-40, end:176,
    offsets:[-16.9,0,16.6], drift:-.012, width:4.6, busy:16},
  {name:'University', a:[1044.5,1813], b:[1022,1762.8], start:-112, end:124,
    offsets:[4.6,19.6], drift:-.105, width:3.6, busy:8},
];
const CLEAR=1.76, STEP=4;
const clamp = x=>Math.min(1,Math.max(0,x));

// Coordinates relative to a single island. Work with the tracks at their
// own level even where another street runs over the station.
function tracksAt({rails,byRail},A,u,v,length) {
  const out=[];
  for (const [id,rail] of byRail) {
    if (rails[id]?.t!=='rail' || rails[id].tunnel) continue;
    const {pts,z}=rail;
    let a;
    for(let i=0;i<pts.length;++i) {
      const x=pts[i][0]-A[0], y=pts[i][1]-A[1];
      const b={s:x*u[0]+y*u[1], d:x*v[0]+y*v[1], h:z[i]};
      if (a && Math.max(a.s,b.s)>-CLEAR && Math.min(a.s,b.s)<length+CLEAR &&
          Math.max(a.d,b.d)>-13 && Math.min(a.d,b.d)<13)
        out.push(a.s<=b.s?[a,b]:[b,a]);
      a=b;
    }
  }
  return out;
}

// Bound the two edges over the WHOLE span. A track point closer than
// CLEAR must also fall in this extended longitudinal interval. Since each
// track segment is linear, the extrema occur at the ends of its overlap.
function span(track,s,t,maxWidth) {
  let left=-Infinity, right=Infinity, h0, h1;
  for (const [a,b] of track) {
    if (b.s<s-CLEAR || a.s>t+CLEAR) continue;
    const ds=b.s-a.s, dd=b.d-a.d;
    const d0=ds ? a.d+dd*clamp((s-CLEAR-a.s)/ds) : a.d;
    const d1=ds ? a.d+dd*clamp((t+CLEAR-a.s)/ds) : b.d;
    const lo=Math.min(d0,d1), hi=Math.max(d0,d1);
    if (lo<=0 && hi>=0) return;
    const h=ds ? a.h+(b.h-a.h)*clamp(((s+t)*.5-a.s)/ds) : a.h;
    if (hi<0 && hi>left) {left=hi; h0=h;}
    if (lo>0 && lo<right) {right=lo; h1=h;}
  }
  if (h0===undefined || h1===undefined || Math.abs(h0-h1)>1) return;
  const lo=Math.max(-maxWidth,left+CLEAR), hi=Math.min(maxWidth,right-CLEAR);
  if (hi-lo<2.6) return;
  return {lo,hi,h:(h0+h1)*.5};
}

// Adjacent pieces share an edge with the narrower clearance on each
// side. This avoids both racing coplanar faces and open wedges on curves.
function join(s,a,b) {
  if(!a && !b)return;
  const lo=Math.max((a||b).lo,(b||a).lo), hi=Math.min((a||b).hi,(b||a).hi);
  return {s,lo,hi,h:((a||b).h+(b||a).h)*.5};
}

export function islands(station,tracks) {
  const {a,b,start,end,drift,width,busy}=station;
  const dl=Math.hypot(b[0]-a[0],b[1]-a[1]), ox=(b[0]-a[0])/dl, oy=(b[1]-a[1])/dl;
  const k=Math.hypot(1,drift), u=[(ox-oy*drift)/k,(oy+ox*drift)/k], v=[-u[1],u[0]];
  const count=(end-start)/STEP, step=STEP*k, length=(end-start)*k;
  const result=[];
  for (const c of station.offsets) {
    const A=[a[0]+ox*start-oy*(c+drift*start), a[1]+oy*start+ox*(c+drift*start)];
    const at=(s,d)=>[A[0]+u[0]*s+v[0]*d,A[1]+u[1]*s+v[1]*d];
    const [x,y]=at(length/2,0);
    const rail=tracksAt(tracks,A,u,v,length);
    const intervals=Array.from({length:count},(_,i)=>span(rail,i*step,(i+1)*step,width));
    const cuts=Array.from({length:count+1},(_,i)=>join(i*step,intervals[i-1],intervals[i]));
    const sec=[], runs=[];
    let run=null;
    for(let i=0;i<count;++i) {
      const p=cuts[i],q=cuts[i+1];
      if (!intervals[i] || Math.min(p.hi-p.lo,q.hi-q.lo)<2.6) {run=null; continue;}
      if (!run) runs.push(run=[p]);
      run.push(q);
      const lo=Math.max(p.lo,q.lo), hi=Math.min(p.hi,q.hi);
      sec.push([...at((i+.5)*step,(lo+hi)*.5),(hi-lo)*.5,(p.h+q.h)*.5,(q.h-p.h)/step]);
    }
    if(sec.length) result.push({x,y,u,v,busy,slab:true,sec,runs,at});
  }
  return result;
}

const palette = [0xb8b5ab,0xb6b3a9,0xe7bd34,0xd4cec0,0x968f81,0x7c786e]
  .map(hex=>new THREE.Color(hex).toArray().map(k=>Math.round(k*255)));
export function platformGeometry(platforms) {
  const faces=platforms.reduce((n,p)=>n+p.runs.reduce((m,r)=>m+(r.length-1)*8+2,0),0);
  const pos=new Float32Array(faces*12), rgb=new Uint8Array(pos.length), ix=new Uint16Array(faces*6);
  let n=0, j=0;
  function quad(a,b,c,d,col) {
    const f=n/3;
    for (const p of [a,b,c,d]) { pos.set(p,n); rgb.set(palette[col],n); n+=3; }
    ix[j++]=f; ix[j++]=f+1; ix[j++]=f+2;
    ix[j++]=f; ix[j++]=f+2; ix[j++]=f+3;
  }
  for(const p of platforms) for(const run of p.runs) {
    let last;
    for (const {s,lo,hi,h} of run) {
      const pt=(d,z)=>{ const [x,y]=p.at(s,d); return [x,z,-y]; };
      const next=[lo,lo+.32,lo+.46,hi-.46,hi-.32,hi].map(d=>pt(d,h+.95));
      next.push(pt(lo,h),pt(hi,h));
      if(!last) quad(next[6],next[0],next[5],next[7],4);
      else {
        const tone=Math.floor(s*.25)&1;
        for(let i=0;i<5;++i) quad(last[i],next[i],next[i+1],last[i+1],i===2?tone:i&1?2:3);
        quad(last[6],next[6],next[0],last[0],4);
        quad(next[7],last[7],last[5],next[5],4);
        quad(last[6],last[7],next[7],next[6],5);
      }
      last=next;
    }
    quad(last[6],last[7],last[5],last[0],4);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.BufferAttribute(rgb,3,true));
  g.setIndex(new THREE.BufferAttribute(ix,1));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

export async function addStationPlatforms(ctx,people,mark) {
  const material=new ctx.Lit({vertexColors:true});
  for(const station of STATIONS) {
    await ctx.yieldBatch();
    const p=islands(station,ctx.city.stationTracks);
    if(!p.length) continue;
    const mesh=new THREE.Mesh(platformGeometry(p),material);
    mesh.userData={station:station.name,bridge:true,flatBase:true};
    mesh.receiveShadow=true; mesh.raycast=()=>{};
    ctx.world.add(mesh);
    if(ctx.lowq) continue;
    for (const {at,runs,...island} of p) {
      people.push(island);
      const {u,v,sec}=island;
      for (const [x,y,w] of sec) for (let k=-2;k<2;++k)
        for (let t=-w;t<=w;t+=1) mark(x+u[0]*k+v[0]*t,y+u[1]*k+v[1]*t);
    }
  }
}
