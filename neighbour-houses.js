import { streetHouses } from './street-homes.js?v=143';
import {eastHouse,westHouse} from './bridge-frontages.js?v=143';
import { exteriorEdge } from './exterior-edge.mjs?v=143';
// Municipal footprint IDs. Wall hues from patches of the dated Commons
// pictures credited in README. Brightness, returns and depths are inferred.
import * as THREE from 'three';

const plaster=0xe7e4da, aluminium=0xc7c7be, iron=0x484846;
function pane(t,e,u,y,z,w,h,c){
  t.box(e,u,y,z,w,h,.028,c);
  t.G.at(-1).userData.window=true;
}
function pipe(t,e,u,y,h,c,r=.032,z=.14) {
  t.wall(e,new THREE.CylinderGeometry(r,r,h,6),u,y+h/2,z,c);
}
function windowBay(t,e,u,y,z,w,h,n,frame=aluminium,closed=.14,c=0x36424a) {
  t.box(e,u,y,z,w,h,.10,frame);
  pane(t,e,u,y+.065,z+.056,w-.12,h-.13,c);
  t.box(e,u,y-.075,z+.03,w+.17,.077,.25,0xd1ccba);
  for(let k=1;k<n;k++)t.box(e,u-w/2+w*k/n,y+.03,z+.097,.045,h-.06,.05,frame);
  if(closed>0){
    t.box(e,u,y+h*(1-closed),z+.105,w-.056,closed*h,.05,0xd3d3cd);
    if(!t.low)for(let j=0;j<closed*h-.07;j+=.084)t.box(e,u,y+h*(1-closed)+j,z+.135,w-.06,.012,.018,0x939596);
  }
}
function conditioner(t,e,u,y,z){
  t.box(e,u,y,z,.76,.5,.32,0xd2cfc3);
  t.wall(e,new THREE.CylinderGeometry(.192,.192,.021,12).rotateX(Math.PI/2),u+.109,y+.244,z+.166,0x444846);
  for(let j=0;j<7;j++)t.box(e,u+.109,y+.11+j*.045,z+.185,.34,.013,.013,0x94928b);
  for(const s of [-.27,.27])t.box(e,u+s,y-.05,z-.095,.05,.05,.55,0x837565);
}

// The closed, three-sided bays on Ruhama. The upper band is green,
// the shop plinth and the projecting bays are patched in several greys.
function ruhama(t,b) {
  for(const side of [14,1,6,10]){
    const e=exteriorEdge(b,side);
    const l=t.len(e), n=l>30?9:4, span=l/n;
    t.box(e,l/2,0,.018,l-.04,3.56,.125,0xb3a591);
    t.box(e,l/2,3.52,.10,l,.17,.28,0xb0a98f);
    t.box(e,l/2,10.75,.08,l,.14,.27,0xc7c9ae);
    for(let i=0;i<n;i++){
      const a=i*span,u=a+span*.5, closed=(i+(side===14?1:0))%3!==1;
      const w=Math.min(span-.56,2.86);
      t.box(e,u,.04,.09,span-.31,2.88,.105,0x565855);
      if((i+e)%3===1){
        pane(t,e,u,.28,.16,span-.47,2.39,0x353c3f);
        t.box(e,u,.22,.19,.058,2.54,.06,0xa99c85);
      }else{
        t.box(e,u,.13,.159,span-.45,2.52,.065,0x959187);
        for(let k=0;k<15;k++)t.box(e,u,.2+k*.16,.207,span-.50,.021,.03,0x74746e);
      }
      t.box(e,u,2.78,.18,span-.28,.23,.18,0xc4bda7);
      if(i){
        t.box(e,a,3.36,.146,.18,7.61,.36,0x8f9c76);
        t.box(e,a,10.74,.16,.24,.2,.4,0xc3c4aa);
        if(i%3===1)pipe(t,e,a-.16,.03,10.87,0x796f5d,.047,.23);
      }
      for(let f=0;f<2;f++){
        const y=3.66+f*3.54,frame=(i+f)%3===1?0xe6e5df:0xc0beb2;
        if(closed){
          const d=w*.36;
          t.box(e,u,y,.32,w-.4,1.04,.81,0x9c957d);
          t.box(e,u,y-.04,.34,w-.27,.16,.90,0x6f6859);
          t.box(e,u,y+.94,.37,w-.26,.088,.9,0xb5ab94);
          windowBay(t,e,u,y+1.04,.72,w-.39,2.03,3,frame,(i+f)%4===0 ? .91 : (i+f)%3*.15,0x535f62);
          for(const k of [-1,1]){
            t.box(e,u+k*(w/2-.18),y,.36,.079,3.05,.74,0x8a897e);
            t.box(e,u+k*(w/2-.16),y+1.08,.38,.06,1.92,.54,0x718181);
            t.box(e,u+k*d,y+.95,.78,.04,2.11,.045,frame);
          }
          t.box(e,u,y+3.08,.34,w-.23,.18,.92,0xbdbba7);
        }else{
          windowBay(t,e,u,y+1.04,.034,w-.08,1.65,2,frame,i%4===2 ? .75 : .38);
          if((i+f)%2)conditioner(t,e,u-.26,y+.26,.24);
          else for(let k=0;k<6;k++)t.box(e,u-w/2+.16+k*(w-.32)/5,y+1.05,.25,.018,1.56,.034,iron);
        }
      }
    }
    for(const h of [3.19,3.27])t.box(e,l/2,h,.157,l,.021,.022,0x524a3c);
  }
  // The original survey breaks each chamfered corner into several short
  // edges. Carry the shop fascia, recessed panels and upper openings all
  // the way around them. At narrow seams keep just the corner pilaster.
  for(const side of [15,16,0,2,3,4,5,7,8,9,11,12,13]) {
    const e=exteriorEdge(b,side), l=t.len(e), u=l*.5;
    t.box(e,u,.012,.047,l+.065,3.52,.125,0xada392);
    t.box(e,u,3.26,.107,l+.14,.33,.235,0xbcb4a3);
    t.box(e,u,10.74,.048,l+.09,.15,.23,0x9e9b8a);
    t.box(e,.048,3.46,.106,.116,7.35,.202,0x89966e);
    if(l<.65)continue;
    const wide=l>1.54;
    if(l>1.10){
      const door=side===0 || side===8;
      t.box(e,u,.102,.115,l-.20,2.88,.11,0x43433f);
      pane(t,e,u,door?.19:.48,.191,l-.29,door?2.71:2.42,0x475354);
      t.box(e,u,2.38,.228,l-.21,.063,.081,iron);
      for(const s of [-1,1])t.box(e,u+s*(l*.5-.128),.09,.21,.07,2.91,.071,0xc6c2ad);
      if(door){
        t.box(e,u,.136,.236,.054,2.24,.063,aluminium);
        for(const s of [-1,1])t.box(e,u+.114*s,.87,.262,.024,.49,.057,aluminium);
      }else {
        t.box(e,u,.14,.18,l-.23,.4,.107,0xa09880);
        for(let k=0;k<4;k++)t.box(e,u,.56+k*.42,.224,l-.27,.014,.036,0x373733);
      }
    }
    for(let f=0;f<2;f++){
      const base=3.66+f*3.54, w=l-(wide?.42:.32);
      if(w<.49)continue;
      windowBay(t,e,u,base+.92,.062,w,1.75,wide?2:1,0xc5c4b3,
        [0,.28,.52,.91][(f*2+side)%4],0x4c5656);
      for(let j=0;j<(wide?6:3);j++)t.box(e,u+w*((j+.5)/(wide?6:3)-.5),base+.89,.29,.013,.94,.019,iron);
      for(const h of [1.17,1.76])t.box(e,u,base+h,.29,w+.11,.022,.023,iron);
      if(wide && side%3===0 && !f)conditioner(t,e,u,base+.14,.258);
    }
    if([0,8,13].includes(side)){
      pipe(t,e,l-.12,0,10.91,0x746953,.042,.217);
      t.box(e,.23,2.74,.253,.39,.24,.03,0x203871);
      for(const y of [2.82,2.89])t.box(e,.22,y,.279,.27,.022,.015,0xe2d8b6);
    }
  }

  // Stair head and laundry room are within the surveyed maximum.
  for(const side of [14,6]) {
    const e=exteriorEdge(b,side), x=t.len(e)*.34;
    t.box(e,x,10.86,-3.32,5.14,2.94,3.14,0xbdb9a6);
    t.box(e,x,13.8,-3.32,5.36,.18,3.36,plaster);
    windowBay(t,e,x,11.91,-1.725,1.72,.99,2,iron,.29);
    for(let k=0;k<4;k++){
      const u=x+5+k*3.86;
      t.box(e,u,10.87,-2.75,1.24,.07,1.82,iron);
      t.wall(e,new THREE.BoxGeometry(1.21,.08,1.97).rotateX(.42),u,11.4,-2.72,0x2c3a47);
      t.wall(e,new THREE.CylinderGeometry(.31,.31,1.25,8).rotateZ(Math.PI/2),u,11.89,-3.5,plaster);
      for(const dx of [-.4,.4])t.box(e,u+dx,10.91,-3.5,.06,.81,.07,iron);
    }
  }
}
// 17 Amzaleg. One-storey prayer hall, arched surrounds and two colours
// of wooden louvres, on the Amzaleg and Chelouche street frontages.
function synagogue(t) {
  const blue=0x295286, rose=0x923f64, stone=0xe0d8c3;
  for(let e=0;e<t.n;e++){
    const L=t.len(e);
    t.box(e,L/2,.012,.027,L,.37,.086,0xb9b2a4);
    t.box(e,L/2,3.91,.032,L,.16,.19,0xe0daca);
    if(e>2)continue;
    const xs=e===0?[2.1,5.55,8.92]:e===1?[2.03,5.98,9.27]:[2.28,5.74];
    for(const [i,x] of xs.entries()){
      const door=e===0&&i===1;
      const y=door ? .04 : 1.1, h=door?2.91:1.94, w=door?1.26:1.10;
      t.arch(e,x,y,w,h,0x302d2b,{ring:stone});
      t.box(e,x,y+.02,.116,w-.12,h-.48,.039,door?blue:0x302a2a);
      if(door){
        t.box(e,x,y,.15,.04,2.47,.02,0x172333);
        for(const s of [-1,1])for(const j of [.22,1.27])t.box(e,x+s*.273,j,.16,.4,.82,.035,0x264677);
        t.box(e,x,.018,.18,w+.25,.056,.46,stone);
        continue;
      }
      const inner=i===0?rose:blue, outer=i===0?blue:rose;
      for(const s of [-1,1]){
        t.box(e,x+s*.51,y,.147,.1,1.53,.086,inner);
        const u=x+s*.845;
        t.box(e,u,y+.016,.164,.49,1.55,.078,outer);
        for(let j=0;j<12;j++)t.box(e,u,y+.09+j*.118,.211,.391,.028,.026,0x25374b);
        for(const j of [.2,1.33])t.box(e,x+s*.613,y+j,.214,.18,.035,.033,iron);
      }
      for(let j=0;j<7;j++)t.box(e,x+.136*(j-3),y+.02,.178,.016,1.41,.025,iron);
      for(const j of [.42,1.06])t.box(e,x,y+j,.19,1.04,.03,.03,iron);
      t.box(e,x,y-.085,.117,w+.2,.09,.28,stone);
    }
    if(e<2){
      pipe(t,e,.27,.02,4.13,0x746d60,.056,.165);
      t.box(e,.33,1.08,.135,.29,.57,.22,0xb6b2a5);
      t.box(e,.78,2.88,.085,.72,.27,.062,0x243c6d);
      for(const j of [2.94,3.05])t.box(e,.72,j,.12,.46,.028,.012,plaster);
    }
  }
  conditioner(t,0,7.08,2.56,.242);
}

function whiteCity(t,b){
  // Curved solid balcony end and one continuous stair window at Pinsker 5.
  const W=0xf5f2e8, edge=17, L=t.len(edge);
  const c=L*.5-.22;
  t.box(edge,c,.55,.06,.8,13.67,.13,0x31393e);
  pane(t,edge,c,.62,.137,.69,13.44,0x515553);
  for(let j=0;j<34;j++)t.box(edge,c,.75+j*.389,.185,.76,.033,.075,0x79796d);
  for(const x of [-.168,.168])t.box(edge,c+x,.60,.179,.03,13.49,.035,0x605e58);
  for(let k=0;k<4;k++){
    const base=.33+k*3.18;
    for(const [x,s] of [[2.1,-1],[L-2.6,1]]){
      windowBay(t,edge,x,base+.79,.063,2.72,1.62,3,0xd5d5c8,(k+2)%4*.18);
      if(s>0 && (k===0||k===2))continue;
      if(k===0)continue;
      const w=s<0?4.04:3.32;
      const u=x-s*.1;
      t.box(edge,u,base-.18,.68,w,.19,1.45,W);
      t.box(edge,u,base,1.325,w-.12,.8,.169,W);
      t.box(edge,u,base+.78,1.33,w-.1,.06,.212,0xe4e2db);
      t.box(edge,u,base+1.12,1.35,w-.1,.052,.052,iron);
      t.box(edge,u,base+.96,1.35,w-.1,.024,.03,iron);
      for(const k of [-.4,0,.4])t.box(edge,u+w*k,base+.83,1.35,.029,.30,.04,iron);
      const x0=u+s*(w/2-.12);
      t.box(edge,x0,base,.58,.14,.84,1.23,W);
      t.wall(edge,new THREE.CylinderGeometry(.196,.196,.84,12),x0,base+.42,1.22,W);
      if(s<0)t.box(edge,u,base+2.9,.7,w+.06,.159,1.49,W);
    }
  }
  windowBay(t,edge,c-2.33,b.h-2,.07,2.88,1.16,3,0xc7c6b8,.12);
  windowBay(t,edge,c+2.24,b.h-2,.07,2.77,1.16,3,0xc7c6b8,.32);
}


// Listed here means it has a photo-based drawing. It says nothing about
// legal protection. Dimensions refer to the existing GIS edge ordering.
export const neighbourHouses = {
  13951:{name:'Chelouche Synagogue',style:1,h:4.2,floors:1,closed:true,noshop:true,
    plain:[0,1,2,3,4,5],paint:[218,215,209],make:synagogue},
  4957:{name:'Ruhama 11',style:3,h:10.9,wear:2,floors:3,closed:true,noshop:true,
    plain:Array.from({length:17},(_,i)=>i),paint:[135,154,117],make:ruhama},
  17569:{name:'Gutblat House',style:2,closed:true,noshop:true,
    plain:[17],paint:[239,238,232],make:whiteCity},
  // GIS roof peak 14.11 m, mean surface 10.58 m. The west elevation
  // shows two balcony floors above the garden. The hipped roof adds 2.2m.
  40393:{name:'Chelouche bridge, west',closed:true,noshop:true,h:11.9,floors:3,
    plain:[1,2],paint:[231,229,221],make:westHouse(windowBay)},
  13485:{name:'Chelouche 39',closed:true,noshop:true,
    plain:[11],paint:[242,239,229],make:eastHouse(windowBay)},
  ...streetHouses(windowBay,conditioner,pipe)
};
