import {craftAisle, craftSections, length} from './binyamin-row.mjs?v=142';

// The market's established Tuesday/Friday schedule (Israel time).
// Pitches, individual sellers and wares are illustrative.
export function fairOpen(d,h){
  return (d===2 && h>=9.5 && h<17) || (d===5 && h>=9.5 && h<16.5);
}
export function rand(n,k=0){
  const v=Math.sin(n*127.1+k*311.7+7.3)*43758.5453;
  return v-Math.floor(v);
}
export const half=1.23,depth=1.015;
export function insidePitch(p,x,y,pad=0){
  const u=x-p.x,v=y-p.y;
  return Math.abs(u*p.c+v*p.s)<half+pad &&
    Math.abs(v*p.c-u*p.s)<depth+pad;
}
export function separate(p,q,gap=.16){
  // Separating axes of both rectangles, including tapered corners.
  function own(a,b){
    const u=a.x-b.x,v=a.y-b.y;
    const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.c*b.s-a.s*b.c);
    return Math.abs(u*a.c+v*a.s)>half*(1+c)+depth*s+gap ||
      Math.abs(v*a.c-u*a.s)>depth*(1+c)+half*s+gap;
  }
  return own(p,q)||own(q,p);
}
const sections=craftSections();
function pitch(side,at,d,id){
  const i=sections.findIndex(p=>p.s>at);
  const p=sections[i-1],q=sections[i];
  const len=q.s-p.s,t=(at-p.s)/len;
  const dx=(q.x-p.x)/len,dy=(q.y-p.y)/len;
  const k=side===1?'e':'w',width=(1-t)*p[k]+t*q[k];
  if(d+depth+1.28>width)return null; // leave access to the shops
  const x=p.x+dx*t*len+side*d*dy,y=p.y+dy*t*len-side*d*dx;
  const c=dx*side,s=dy*side,a=Math.atan2(s,c);
  return {id,x,y,a,c,s,at};
}

export function placeCraft({free,trees,taken,clear}){
  const pitches=[];
  function fits(p){
    if(!p||!free(p.x,p.y,p.a,2*half+.5,2*depth+.48,.8))return false;
    const {x,y,c,s}=p;
    for(const q of pitches)if(Math.abs(p.at-q.at)<7 && !separate(p,q))return false;
    // A circle at the centre used to miss trunks at the four corners.
    for(const [tx,ty] of trees(x,y,3.25))if(insidePitch(p,tx,ty,.76))return false;
    for(const i of [-1,0,1]){
      if(craftAisle(x+half*c*i-depth*s,y+half*s*i+depth*c,.21))return false;
    }
    // Halve the grid step at the border of each pitch so posts,
    // bollards and bins just outside it cannot hit a guy or a pole.
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const u=i*.51,v=j*.408,px=x+c*u-s*v,py=y+s*u+c*v;
      if(taken(px,py,.361)||!clear(px,py,.23))return false;
    }
    return true;
  }
  for(const side of [-1,1])for(let i=0;i*3.14<length-14;i++){
    const at=6.5+i*3.14+(side>0?1.63:0),id=i+(side===1?3461:147);
    // Leave occasional breaks for people crossing or waiting in shade.
    if(rand(id,0)<.084 || (i+side)%13===0)continue;
    for(const [shift,d] of [[0,3.58],[0,4.17],[-.45,3.64],[.47,3.64],[0,4.92]]){
      const p=pitch(side,at+shift,d,id);
      if(fits(p)){pitches.push(p);break;}
    }
  }
  return pitches;
}

// A permanent walking corridor follows the two painted limits. Temporary
// displays occupy only the outside bays. Keep market activity time-specific.
export function craftIndex(pitches){
  const rows=new Map();
  for(const p of pitches){
    const k=Math.floor(p.y/5);
    for(let j=k-1;j<=k+1;j++){
      let row=rows.get(j);if(!row)rows.set(j,row=[]);
      row.push(p);
    }
  }
  return (x,y,r=.25)=>{
    if(x< -2240||x> -2150||y< -2320||y> -1970)return false;
    const row=rows.get(Math.floor(y/5));
    if(row)for(const p of row)if(insidePitch(p,x,y,r))return true;
    return false;
  };
}
