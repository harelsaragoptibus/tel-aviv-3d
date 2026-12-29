import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Preserve the mapped station axis, endpoints and names from places.json.
// The boarding edge is modelled 1.48 m from the nearest rail centreline:
// 1.325 m for each half of the vehicle plus clearance at bends.
const BOARD=1.48, Z=.30, RAMP=6.25, LIP=.003;
// In flatLayer the paving is at zero. Its material value specifies
// draw order. Keep the seam 3 mm high and both approach grades < 5%.
const deckZ=(s,length)=>LIP+(Z-LIP)*Math.min(1,s/RAMP,(length-s)/RAMP);
const color=hex=>new THREE.Color(hex);
const edge=color(0xc5c0b4),stripe=color(0xd4b856),side=color(0x88837d);
const slab=[color(0xa09b92),color(0x9d9990)];

export function tramIsland(p,width,railGap,treesAt=()=>[]){
  const cuts=[];
  let length=0;
  for(let i=1;i<p.length;++i){
    const [x,y]=p[i-1],dx=p[i][0]-x,dy=p[i][1]-y,L=Math.hypot(dx,dy);
    if(L<.01)continue;
    const n=Math.ceil(L/3.8);
    for(let j=0;j<n;++j)cuts.push({x:x+dx*j/n,y:y+dy*j/n,s:length+L*j/n});
    length+=L;
  }
  if(length<40)return;
  cuts.push({x:p.at(-1)[0],y:p.at(-1)[1],s:length});
  // Add a cut at each crest. Otherwise the post at the beginning of
  // a waiting area can land on a face still rising toward the next cut.
  for(const s of [RAMP,length-RAMP]){
    const i=cuts.findIndex(c=>c.s>=s),a=cuts[i-1],b=cuts[i];
    if(Math.min(s-a.s,b.s-s)<1e-6)continue;
    const f=(s-a.s)/(b.s-a.s);
    cuts.splice(i,0,{s,x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y)});
  }
  for(let i=0;i<cuts.length;++i){
    const c=cuts[i],a=cuts[Math.max(0,i-1)],b=cuts[Math.min(cuts.length-1,i+1)];
    const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
    c.nx=-dy/L;c.ny=dx/L;
    // Start at the surveyed width or a conservative estimate. Off-centre
    // islands require a different correction on each side of the survey.
    const guess=width?width/2:Math.min(3.2,Math.max(1.2,railGap(c.x,c.y)-BOARD));
    const reach=sign=>{
      let d=guess;
      for(let k=0;k<2;++k){
        const gap=railGap(c.x+c.nx*sign*d,c.y+c.ny*sign*d);
        if(!(gap>0 && gap<3.5))break;
        d=Math.min(guess+1.6,Math.max(1,d+gap-BOARD));
      }
      return sign*d;
    };
    c.lo=reach(-1);c.hi=reach(1);
    const offset=(c.lo+c.hi)/2;
    c.cx=c.x+c.nx*offset; c.cy=c.y+c.ny*offset;
    // Short modelled end slopes meet the surrounding footway at grade.
    c.z=deckZ(c.s,length);
  }
  function at(s){
    let i=1;
    while(i<cuts.length-1 && cuts[i].s<s)++i;
    const a=cuts[i-1],b=cuts[i],f=(s-a.s)/(b.s-a.s);
    return {x:a.cx+(b.cx-a.cx)*f,y:a.cy+(b.cy-a.cy)*f,
      w:a.hi-a.lo+((b.hi-b.lo)-(a.hi-a.lo))*f};
  }
  const m=at(length*.5);
  const trees=treesAt(m.x,m.y,length*.5+4);
  const shelters=[];
  for(let i=0;i<4;++i){
    const q=bay(at,length,i,trees);
    if(q)shelters.push(q);
  }
  return {cuts,shelters,wells:treeSquares(cuts,trees)};
}

// The local aerial at Shalma shows mature trees sharing the island.
// Fit a shelter only where there is room for its posts, roof and bench.
// Keep the mapped trees, including those between two waiting areas.
function bay(at,length,i,trees){
  const center=(i+.5)*length/4;
  let best,score=Infinity;
  for(let j=0;j<=length/8-4.55;j+=.5){
    if(j>=score)break;
    for(const ds of j?[j,-j]:[0]){
      const s=center+ds;
      if(s<RAMP+3.30 || length-s<RAMP+3.30)continue; // 3.1 m to the last post, plus its foot
      const p=at(s),a=at(s-4.3),b=at(s+4.3);
      const angle=Math.atan2(b.y-a.y,b.x-a.x),c=Math.cos(angle),sn=Math.sin(angle);
      const w=Math.min(a.w,b.w,p.w),full=Math.min(2.9,w-.6);
      for(const width of full>2?[full,1.8]:[full]){
        const room=Math.max(0,(w-width)*.5-.75);
        for(const offset of room>.1?[0,room,-room]:[0]){
          const value=j+Math.abs(offset)*1.3+(full-width)*1.5;
          if(value>=score)continue;
          const x=p.x-sn*offset,y=p.y+c*offset;
          const blocked=trees.some(t=>{
            const dx=t[0]-x,dy=t[1]-y;
            const u=Math.max(0,Math.abs(dx*c+dy*sn)-4.3);
            const v=Math.max(0,Math.abs(dy*c-dx*sn)-width*.5);
            const r=Math.min(1.35,.85+(t[4]||0)*.18);
            return u*u+v*v<r*r;
          });
          if(!blocked){best={x,y,angle,width,i};score=value;}
        }
      }
    }
  }
  return best;
}
function treeSquares(cuts,trees){
  const wells=[];
  for(const [x,y] of trees)for(let i=1;i<cuts.length;++i){
    const a=cuts[i-1],b=cuts[i],dx=b.cx-a.cx,dy=b.cy-a.cy;
    const L=Math.hypot(dx,dy),s=((x-a.cx)*dx+(y-a.cy)*dy)/L;
    if(s<0 || s>L)continue;
    const d=Math.abs((y-a.cy)*dx-(x-a.cx)*dy)/L;
    const along=a.s+(b.s-a.s)*s/L,length=cuts.at(-1).s;
    if(d+1.17>Math.min(a.hi-a.lo,b.hi-b.lo)*.5 || along<4.6 || length-along<4.6)continue;
    if(wells.every(q=>Math.hypot(q.x-x,q.y-y)>1.55))wells.push({x,y,c:dx/L,sn:dy/L,along,length});
    break;
  }
  return wells;
}
function treeGrate(B,{x,y,c,sn,along,length}){
  const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([u,v])=>[x+c*u-sn*v,deckZ(along+u,length)+.012,-(y+sn*u+c*v)]);
  const a=square(.55),b=square(.45);
  for(let i=0;i<4;++i){
    const j=(i+1)%4;
    B.quad(a[i],a[j],b[j],b[i],side);
  }
  B.quad(...b,color(0x514b3f));
}

// Share the exact deck vertices between sections. Cast the two tactile
// strips and edge stones in the surface itself to avoid coplanar overlays.
function deck(B,solidAt,cuts){
  let last;
  for(let i=0;i<cuts.length;++i){
    const c=cuts[i],{x,y,nx,ny,lo,hi,z}=c;
    const point=(d,h=z)=>[x+nx*d,h,-(y+ny*d)];
    const q=[lo,lo+.28,lo+.55,hi-.55,hi-.28,hi].map(d=>point(d));
    q.push(point(lo,0),point(hi,0));
    if(!last)B.quad(q[6],q[0],q[5],q[7],side);
    else {
      for(let j=0;j<5;++j) B.quad(last[j],q[j],q[j+1],last[j+1],j===2?slab[i&1]:j&1?stripe:edge);
      B.quad(last[6],q[6],q[0],last[0],side);
      B.quad(q[7],last[7],last[5],q[5],side);
      const a=cuts[i-1],dx=c.cx-a.cx,dy=c.cy-a.cy;
      solidAt((a.cx+c.cx)/2,(a.cy+c.cy)/2,Math.atan2(dy,dx),Math.hypot(dx,dy),Math.max(a.hi-a.lo,hi-lo));
    }
    last=q;
  }
  B.quad(last[6],last[7],last[5],last[0],side);
}

export function tramStation(island,B,solidAt,mat,world,groups){
  deck(B,solidAt,island.cuts);
  for(const well of island.wells)treeGrate(B,well);
  const signs=[];
  for(const {x,y,angle:a,width:rw,i} of island.shelters){
    const c=Math.cos(a),sn=Math.sin(a);
    B.box(x,y,Z+2.62,Z+2.74,8.6,rw,a,0x33383e);
    for(let k=-10;k<=10;++k) B.box(x+c*k*.41,y+sn*k*.41,Z+2.54,Z+2.62,.07,rw,a,0x4a5057);
    for(const u of [-3.1,0,3.1]) B.box(x+c*u,y+sn*u,Z,Z+2.62,.26,.26,a,0x262a31);
    const sx=x+c*1.55,sy=y+sn*1.55;
    B.glass(sx,sy,Z+.35,Z+1.70,2.88,a);
    B.box(sx-sn*.35,sy+c*.35,Z+.42,Z+.47,2.3,.42,a,0xb4b8bb);
    for(const u of [.6,2.5])B.box(x+c*u-sn*.35,y+sn*u+c*.35,Z,Z+.42,.06,.36,a,0x9a9ea1);
    if(i===1||i===2){
      B.box(x-c*1.55,y-sn*1.55,Z,Z+2.15,1.9,.62,a,0x9da1a2);
      B.box(x-c*1.1,y-sn*1.1,Z+.7,Z+1.9,.8,.66,a,0x1f2d4d);
      B.box(x-c*2.05,y-sn*2.05,Z+.6,Z+1.95,.8,.66,a,0xd9ddd6);
    }else B.glass(x-c*1.55,y-sn*1.55,Z+.35,Z+2.2,2.88,a);

    // An opaque case slots into both posts, with separate readable
    // front and rear faces. All eight faces share one draw and one atlas.
    B.box(sx,sy,Z+1.69,Z+2.55,2.88,.08,a,0x1b2644);
    for(const sign of [-1,1]){
      const g=new THREE.PlaneGeometry(2.6,.8);
      g.rotateY(sign===1?a:a+Math.PI);
      g.translate(sx+sign*sn*.045,Z+2.12,-sy+sign*c*.045);
      signs.push(g);
    }
  }
  if(!signs.length){mat.map?.dispose();mat.dispose();return;}
  mat.side=THREE.FrontSide;
  const m=new THREE.Mesh(mergeGeometries(signs),mat);
  m.userData.kind='furniture'; // use the same terrain field as the posts and cabinet
  m.raycast=()=>{};
  world.add(m);groups.push([m,260]);
}
