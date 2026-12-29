// Building numbers are stable municipal indices. Date, licence and view
// sources are in README. Façade offsets, infill, shutter positions and
// the value of the render under diffuse daylight are inferred.
import * as T from 'three';
import { exteriorEdge } from './exterior-edge.mjs?v=143';

const tin=0xb7b9b6,rail=0x555451,ivory=0xe4e3db,slate=0x344350;
function lintel(t,e,x,z,w,d,y,c){
  t.box(e,x,y,z+d*.5,w,.14,d,c);
  if(!t.low)t.box(e,x,y+.135,z+d-.018,w,.034,.051,0x77746a);
}

function barrier(t,e,u,y,z,w,h,colour=rail){
  for(const k of [.07,h])t.box(e,u,y+k,z,w,.039,.038,colour);
  const n=Math.max(1,Math.round(w/(t.low?1.3:.53)));
  for(let j=0;j<=n;j++)t.box(e,u+w*(j/n-.5),y,z,.034,h,.047,colour);
}

function canvas(t,e,u,y,w,d,c){
  const g=new T.BoxGeometry(w,.052,d);
  g.rotateX(.276);
  t.wall(e,g,u,y,d*.48+.1,c);
  t.box(e,u,y-.139*d-.21,d+.064,w,.22,.047,c);
  if(!t.low)for(const k of [-1,1]){
    const a=new T.BoxGeometry(.032,.036,d*1.12);
    a.rotateX(-.46);
    t.wall(e,a,u+k*(w/2-.12),y-.38*d,d*.48+.1,rail);
  }
}

function windows(wb,t,e,x,y,z,w,h,n,close,colour){
  wb(t,e,x,y,z,w,h,n,tin,close,colour);
  if(!t.low)t.box(e,x,y+.48*h,z+.147,w,.034,.022,0xb6b7ae);
}

// Tverya and Bograshov. Section of the shop is set in under the plaster
// return. The ribbon above it has been closed by individual tenants.
function corner(t,b,wb,ac,pipe){
  const pale=0xcac3b3,rust=0x706356,H=b.h,fh=H/3;
  for(const [side,n] of [[9,3],[8,1],[6,3]]){
    const e=exteriorEdge(b,side),l=t.len(e),span=(l-.38)/n;
    const ext=side===9?.85:.43;
    lintel(t,e,l/2,0,l+.07,ext+.16,fh-.16,pale);
    if(side===9)canvas(t,e,l*.22,2.92,Math.min(l*.39,4.28),1.36,0x9e8868);
    for(let i=0;i<2;i++){
      const y=fh*(1+i);
      t.box(e,l/2,y,.5*ext,l,fh,ext,pale);
      const shade=i?0xb0aa9f:0xada390;
      t.box(e,l/2,y+.22,ext+.019,l,.04,.06,shade);
      lintel(t,e,l/2,0,l+.09,ext+.14,y+fh-.19,i?ivory:0xbeb39f);
      for(let j=0;j<n;j++){
        const u=.19+(j+.5)*span;
        const close=side===8?(i?.16:.74):[.09,.78,.38,.92,.15,.27][(i*n+j+side)%6];
        windows(wb,t,e,u,y+.72,ext+.061,span-.1,fh-1.04,t.low?3:5,close,i?0x4b565a:0x3a4046);
        barrier(t,e,u,y+.62,ext+.326,span-.13,.61);
        if(!t.low && j===0 && i===0){
          for(const d of [-.5,.47])ac(t,e,u+d,y+.19,ext+.27);
          pipe(t,e,u-.94,y-.19,1.03,rust,.028,ext+.17);
        }
      }
    }
    pipe(t,e,l-.11,.05,H-.01,rust,.053,ext+.13);
  }
}

function terraces(t,b,wb,ac,pipe){
  const e=exteriorEdge(b,5),l=t.len(e),h=b.h/4;
  const chalk=0xdddfdb, tint=0x97a0a1, edge=0x8d9390;
  // Alternating enclosed bays and bedrooms, interrupted by two stacks
  // of narrow landings. Most of the old roller boxes have been retained.
  const bays=12,w=(l-.44)/bays;
  for(let i=0;i<bays;i++){
    const x=.22+(i+.5)*w, stair=i===3||i===9;
    if(stair){
      t.box(e,x,.03,.018,w-.18,b.h-.18,.12,chalk);
      for(let j=0;j<3;j++)
        windows(wb,t,e,x,(j+.61)*h,.146,w*.51,1.22,2,0,0x3e5156);
      continue;
    }
    const glazed=i%4===0 || i%4===2;
    if(i%2===1)pipe(t,e,x-w*.5,.05,b.h+.24,edge,.043,.28);
    for(let j=0;j<4;j++){
      const y=j*h, width=w*(glazed?.938:.67), closed=[.37,.9,.08,.77,.6,.05][(j+i*5)%6];
      const z=glazed&&j?.84:.053;
      if(glazed&&j){
        t.box(e,x,y-.045,.438,w-.074,h,.86,chalk);
        lintel(t,e,x,.004,w,.98,y-.09,tint);
        if(j===3)lintel(t,e,x,.004,w+.12,1.16,b.h-.16,edge);
      }
      windows(wb,t,e,x,y+.86,z+.081,width,h-1.37,glazed&&!t.low?5:3,closed,glazed?0x4b5556:slate);
      if(!t.low || glazed){
        t.box(e,x,y+h-.47,z+.176,width+.08,.25,.21,0xc7c8c4);
        if(!t.low && (i+j)%4===0)barrier(t,e,x,y+.78,z+.31,width,.92,edge);
        if(!t.low && (i+2*j)%7===2 && j)ac(t,e,x+.51,y+.25,z+.23);
      }
    }
  }
  for(const x of [6.43,18.6,28,37.71]){
    t.box(e,x,b.h-.51,-3.9,2.26,1.67,3.46,0xc5c0b2);
    t.box(e,x,b.h+1.145,-3.89,2.45,.145,3.69,0xaaa798);
  }
}

// The mean roof over the low row is just under 4 m. Surface readings
// also pick up the much shorter enclosed attic on the street corner.
function cornerRoom(t,b,wb,ac){
  const e=exteriorEdge(b,1),south=exteriorEdge(b,2);
  const L=t.len(e),y=b.h-.54,room=6.63,stucco=0xe0e2dc;
  const u=L-room/2-.16;
  t.box(e,u,y,-2.62,room,6.49-y,5.19,stucco);
  t.box(e,u,6.49,-2.58,room+.4,.155,5.6,0xa4adb3);
  windows(wb,t,e,u,4.35,.078,room-.48,1.94,t.low?4:9,.14,0x48555f);
  windows(wb,t,south,2.02,4.34,.074,2.94,1.91,3,.86,slate);
  canvas(t,south,1.94,6.05,3.12,.74,0xd2c7a5);
  const stair=4.93;
  for(let i=0;i<(t.low?8:18);i++){
    const f=(i+.5)/(t.low?8:18);
    t.box(south,.87+stair*f,4.25*(1-f),.48,stair/(t.low?8:18),.25,.95,0xc4bcab);
    if(i%4===0)pipeAt(.87+stair*f,4.25*(1-f));
  }
  function pipeAt(x,h){t.box(south,x,h,.91,.051,.95,.05,tin);}
  const a=-Math.atan2(4.25,stair);
  for(const k of [.5,1.12])t.wall(south,new T.BoxGeometry(Math.hypot(4.25,stair),.06,.053).rotateZ(a),
      .87+stair*.5,2.12+k,.91,ivory);
  if(!t.low)ac(t,e,u-2.42,3.65,.23);
}

function ochre(t,b,wb,ac){
  const ochre=0xdbb473,trim=0xe6d3aa,blue=0x5795b9;
  // East along HaDolphin, south on the church side. Chalk cornice and
  // slim blue frames. The terracotta roof comes from the roof survey.
  for(const side of [6,7]){
    const e=exteriorEdge(b,side),l=t.len(e),n=side===7?4:2;
    const span=(l-1.55)/n;
    lintel(t,e,l/2,0,l+.2,.29,b.h-.28,trim);
    t.box(e,l/2,b.h-.47,.05,l,.19,.21,0xc4a578);
    if(!t.low)for(let i=.25;i<l;i+=.45)t.box(e,i,b.h-.64,.12,.18,.23,.21,trim);
    for(let j=0;j<n;j++){
      const x=.8+(j+.5)*span;
      for(const y of [1.08,5.16,8.94]){
        if(side===6 && j===0 && y>7)continue;
        const open=(j+Math.round(y))%3;
        const w=y<3?1.57:1.22;
        wb(t,e,x,y,.063,w,2.29,2,trim,.04,0x204863);
        for(const d of [-1,1]){
          const u=x+d*w*(open?.75:.246);
          t.box(e,u,y,.257,w*.493,2.23,.052,blue);
          if(!t.low)for(const dy of [.17,1.19,2.01])
            t.box(e,u,y+dy,.29,w*.46,.056,.046,0x356184);
        }
        if(!t.low && y===5.16)barrier(t,e,x,y-.19,.52,w+.22,.75);
      }
    }
    if(side===7){
      t.box(e,l*.45,4.1,.34,l*.88,.26,.68,ochre);
      for(const u of [l*.1,l*.54,l*.91])t.box(e,u,.02,.226,.23,4.26,.42,trim);
      if(!t.low)ac(t,e,l*.08,7.86,.365);
    }
  }
}

export function streetHouses(wb,ac,pipe){
  return {
    17446:{name:'Bograshov 37',plain:[6,8,9],closed:true,
      paint:[208,202,190],make:(t,b)=>corner(t,b,wb,ac,pipe)},
    12921:{name:'Haviva Reik 4',plain:[5],closed:true,noshop:true,
      paint:[229,232,231],make:(t,b)=>terraces(t,b,wb,ac,pipe)},
    36753:{name:'Haviva Reik 6',paint:[231,232,225],make:(t,b)=>cornerRoom(t,b,wb,ac)},
    // Mean relative surface 13.22 m and peak 15.82 m. Three visible
    // window rows. The pitched roof rises separately above the eaves.
    1892:{name:'HaDolphin 18',plain:[6,7],h:12.91,floors:3,style:1,
      closed:true,noshop:true,paint:[219,180,115],make:(t,b)=>ochre(t,b,wb,ac)},
    7241:{name:'HaShahaf 17',paint:[226,213,190]}
  };
}
