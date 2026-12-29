import {publicGround} from './plaza-surface.mjs?v=143';

// Rokach by the University station. The two carriageways split around
// a paved western and partly planted eastern refuge. Resolve the inner
// edges against the actual road widths so the finish and plants never
// sit in a lane. The two crosswalks remain entirely open.
const south=[[1010.25,1621,5],[1075.5,1639,5],[1088.5,1642.25,5],[1111,1648.5,5],
  [1152.25,1662.25,6.625],[1212.75,1682.75,6.625]];
const north=[[1023.75,1643.25,5],[1077.25,1657,6.625],[1091.5,1661.5,6.625],
  [1137.25,1675,6.625],[1176.5,1687,5],[1207.5,1697,5]];
function edge(arr,x,side){
  let j=1;
  while(j+1<arr.length&&arr[j][0]<x)j++;
  const [x0,y0,r]=arr[j-1],[x1,y1,d]=arr[j],m=(y1-y0)/(x1-x0);
  const hw=Math.max(r,d)*Math.hypot(m,1);
  return y0+(x-x0)*m+side*(hw+.455);
}
export function verge(x){return [edge(south,x,1),edge(north,x,-1)];}
function clip(from,to,scale,cap){
  const a=[],b=[],n=Math.ceil((to-from)*.67);
  for(let j=0;j<=n;j++){
    const x=from+(to-from)*j/n,[low,high]=verge(x),m=(low+high)*.5;
    const w=Math.min(cap,(high-low)*.5*scale)*Math.min(1,(to-x+.58)*.47,(x-from+.58)*.47);
    a.push([x,m-w]);b.push([x,m+w]);
  }
  return a.concat(b.reverse()).flat();
}
export const refugeWalk=()=>[clip(1024.5,1064.89,1,5),clip(1102.2,1203.45,1,4.89)];
export const refugeSoil=()=>[clip(1030.18,1056.4,.43,1.19),clip(1113.18,1199.22,.84,2.32)];
const schist={id:'stationBed',body:`
  float shade=.34*sN(p*.917)+.66*sN(p*.288);
  float grit=sAA(p*14.)*(sH(floor(p*14.))-.5);
  diffuseColor.rgb*=.702+.396*shade+.233*grit;
  sNr.z=.877-.16*uWet;
`};
const paving={id:'stationWalk',body:`
  vec2 q=mat2(.961,.277,-.277,.961)*p;
  vec2 tile=q/vec2(.375,.5625);
  vec2 pw=max(.001*vec2(1.),fwidth(tile));
  tile.y+=.5*mod(floor(tile.x),2.);
  vec2 margin=abs(fract(tile)-.5);
  float dx=1.-smoothstep(.375,.829,max(pw.x,pw.y));
  vec2 joint=smoothstep(.485-pw*.48,.495+pw*.48,margin);
  diffuseColor.rgb*=.96+dx*(.103*(sH(floor(tile))-.5)-.212*max(joint.x,joint.y));
  sNr.z=.712-.244*uWet;
`};
export function stationRefuges(ctx){
  publicGround(ctx,refugeWalk(),ctx.SURF.slabs,0xb0a38e,paving,.104,'Rokach / paving');
  publicGround(ctx,refugeSoil(),ctx.SURF.grass,0x767450,schist,.106,'Rokach / planted strip');
  for(const [a,b] of [[1032.9,1054.24],[1115.96,1196.42]]){
    for(let x=a;x<b;x+=1.022){
      const [l,h]=verge(x);
      const y=(l+h)/2+.21*Math.cos(x*.929);
      if(ctx.roadGap(x,y)<.93||!ctx.pathFree(x,y,1.12)||ctx.treeNear(x,y,.83)<.83||!ctx.freePole(x,y))continue;
      if(Math.sin(x*.69)<-.88)continue;
      const wide=x>1110&&h-l>2.4;
      const size=wide?.482:.327;
      ctx.planting.addHedge(x,y,.299,.865+.115*Math.cos(9*x),size+.077*Math.cos(2.31*x),0);
      if(wide&&Math.sin(x*.41)>.42&&ctx.freePole(x,y-.616)&&ctx.treeNear(x,y-.616,.71)>.71&&ctx.roadGap(x,y-.616)>.893){
        ctx.planting.addHedge(x,y-.616,.299,.753,.222+.086*Math.sin(x),0);
      }
    }
  }
}

// The western signal is at the end of a one-way link with no crossing.
// Do not paint a fictitious zebra in order to obtain the stop bar.
export function stationApproach(road,line,stop,arrow){
  if(!road||road.i!==31753||road.lanes!==3||!(road.flags&1))return;
  const L=line(road);
  if(L.L<55)return;
  const start=L.L-8.82,p=L.at(start);
  stop(p.x,p.y,-p.dy,p.dx,road.w-.37,.396);
  for(const distance of [9,28]){
    const a=L.at(start-distance);
    for(const k of [-1,0,1]){
      const offset=k*road.w/3;
      arrow(a.x-a.dy*offset,a.y+a.dx*offset,a.dx,a.dy,k===-1?'SR':'S');
    }
  }
}
