// Chelouche Street, overlooking the old railway. The window positions,
// planting and rail sections are inferred from the PikiWiki 99478 view.
// The two paint colours are white plaster estimates. Highlights clip in
// that photograph. The shutter and metal shades use its unsaturated patches.
import * as THREE from 'three';
const ivory=0xf0ebdd, charcoal=0x373f45, shutter=0x593a35, timber=0x402d27;

// A loose mass of leaves and trailing sprays drawn with the same two static
// materials as the balconies. No individual object per leaf or image texture.
function foliage(t,e,u,y,z,w,h,d,seed,trail=false) {
  const verts=[],normals=[],colors=[];
  let state=Math.round(seed*1317+71629)>>>0;
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const c=new THREE.Color();
  function leaf(x,b,v,size,light,phi,dy) {
    const dx=Math.cos(phi),dz=Math.sin(phi),r=size*(.48+.34*rand());
    const pts=[[x-dx*r,b,v-dz*r],[x+dz*size,b+dy*size,v-dx*size],[x+dx*r,b,v+dz*r],[x-dz*.78*size,b+.32*size,v+dx*.78*size]];
    const dark=.53+light*.54+rand()*.32;
    c.setHSL(.208+.066*rand(),.36+.27*rand(),(.211+.105*rand())*dark);
    if(rand()<.009)c.set(0xa47b5d);
    for(const k of [0,1,2,0,2,3]) {
      verts.push(...pts[k]);
      const nx=dz*dy+.16*(k-1),nz=-dx*dy+.08,ny=.68,inv=1/Math.hypot(nx,ny,nz);
      normals.push(nx*inv,ny*inv,nz*inv);
      const m=k===3?.73:k===1?1.1:.96;
      colors.push(c.r*m,c.g*m,c.b*m);
    }
  }
  const bunches=Math.max(12,Math.round(w*14));
  for(let a=0;a<bunches;a++){
    const x=w*((a+rand())/bunches-.5),top=h*(.72+.25*rand()),front=d*(rand()-.45);
    const sag=trail&&rand()<.56 ? (.35+rand()*rand()*1.05):0;
    const count=Math.round(7+h*14+sag*9);
    for(let j=0;j<count;j++){
      const k=j/count,b=top*(1-k)-sag*k,sz=.094+.074*rand();
      const reach=b<0?.054:.15;
      leaf(x+reach*(rand()*2-1),b,front+reach*(rand()-.3)+(b<0?.22:0),sz,b/h,rand()*6.283,rand()*2.6-1.7);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  t.wall(e,geo,u,y,z,0xffffff);
  t.G.at(-1).setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
}

function rail(t,e,u,y,w,front,high=1.03){
  for(const off of [.10,high-.035])t.box(e,u,y+off,front,w,.04,.05,charcoal);
  const n=Math.ceil(w/.125);
  for(let i=0;i<=n;i++){
    const x=u+w*(i/n-.5);
    t.box(e,x,y,front,.021,high,.025,charcoal);
  }
  for(const k of [-1,1]){
    const x=u+w*.5*k,n=Math.round(front/.16);
    for(let j=0;j<n;j++)t.box(e,x,y,j*front/n,.022,high,.026,charcoal);
    t.box(e,x,y+high-.035,front/2,.048,.04,front,charcoal);
  }
}
function pot(t,e,u,y,front,w,soil,trail=false){
  t.box(e,u,y,front,w,.24,.36,0x5a5347);
  t.box(e,u,y+.20,front,w+.05,.075,.4,0x38362d);
  foliage(t,e,u,y+.24,front,w,soil,.32,u*117+y*12,trail);
}

export function westHouse(windowBay){
  return function(t,b){
    const e=1,L=t.len(e);
    const f=b.h/3;
    t.box(e,L/2,.02,.075,L,.54,.18,0xbab3a4);
    for(let floor=0;floor<3;floor++){
      const y=.1+f*floor;
      for(const [u,w] of [[3.89,6.28],[L-4.36,6.82]]){
        const shade=floor===2 && u>5;
        windowBay(t,e,u-.8,y+.13,.07,3.5,2.61,3,charcoal,shade?.85:.05,0x374450);
        windowBay(t,e,u+w*.5-1.2,y+.84,.065,1.64,1.95,2,charcoal,floor===1?.06:.35);
        if(!floor)continue;
        t.box(e,u,y-.27,.66,w+.1,.27,1.4,charcoal);
        t.box(e,u,y-.072,.71,w+.14,.07,1.46,0x79786d);
        rail(t,e,u,y,w-.12,1.33);
        for(const j of [-1,1]) {
          const a=u+(w/2-.13)*j;
          t.box(e,a,y+.02,1.33,.061,f-.1,.061,charcoal);
        }
        pot(t,e,u+w*.22,y+.79,1.33,2.84,shade?.7:.44,shade);
        if(!shade)pot(t,e,u-2.24,y+.03,1.03,1.23,.73,true);
      }
      windowBay(t,e,L*.465,y+1.08,.059,.86,1.73,1,charcoal,.13);
      const side=2,D=t.len(side);
      for(const x of [D*.2,D*.73])windowBay(t,side,x,y+.96,.061,1.1,1.75,2,charcoal,.08);
      if(floor===0)windowBay(t,side,D*.48,y+.05,.084,1.42,2.63,2,charcoal,0);
      else windowBay(t,side,D*.48,y+1.2,.061,.73,1.28,1,charcoal,.5);
    }
    // A deep planted cornice and thin painted roof supports.
    t.box(e,L/2,b.h-.32,.61,L+.04,.18,1.39,0xc3baaa);
    for(let j=0;j<22;j++)t.box(e,j*(L-.24)/21+.12,b.h-.53,.53,.074,.21,1.31,timber);
    for(let j=0;j<4;j++)pot(t,e,L*(j+.5)/4,b.h-.42,1.16,L/4-.09,.34,true);
    // Lower garden occupies the strip behind the retaining wall.
    t.box(e,L-4.3,0,.48,7.1,.68,.86,0xb8a388);
    foliage(t,e,L-4.3,.62,.52,6.84,2.05,.95,128,true);
  };
}

function shutters(t,e,x,y,w,h,ajar){
  t.box(e,x,y,.056,w,h,.13,timber);
  t.box(e,x,y-.061,.094,w+.19,.08,.23,0xd9d7c7);
  for(const s of [-1,1]){
    const wing=w*(ajar?.31:.472),cx=x+s*(w*.5-wing*.5);
    t.box(e,cx,y+.044,.135,wing,h-.077,.062,shutter);
    for(let j=0;j<12;j++)t.box(e,cx,y+.119+j*(h-.2)/12,.171,wing-.073,.036,.023,0x301f20);
    for(const k of [.19,h-.22])t.box(e,x+s*(w*.5-.04),y+k,.18,.085,.061,.036,charcoal);
  }
  if(ajar){
    t.box(e,x,y+.055,.127,.36*w,h-.11,.035,0x282828);
    t.G.at(-1).userData.window=true;
  }
}

export function eastHouse(windowBay){
  return function(t,b){
    const e=11,L=t.len(e),f=b.h/3;
    t.box(e,L/2,.02,.051,L,.53,.123,0xd1c9b9);
    for(let k=0;k<3;k++){
      const y=k*f+.08;
      for(let j=0;j<8;j++){
        const x=4.68+(L-5.89)*j/7;
        shutters(t,e,x,y+.88,1.03,1.55,(k+2*j)%5===0);
      }
      windowBay(t,e,1.27,y+.05,.073,2.08,2.57,2,timber,.013,0x495e6c);
      if(k){
        t.box(e,1.29,y-.235,.588,2.58,.235,1.28,ivory);
        t.box(e,1.29,y-.10,.619,2.63,.055,1.33,0xd5cfc0);
        rail(t,e,1.3,y,2.33,1.154);
      }
    }
    t.box(e,L/2,b.h-.113,.14,L+.14,.135,.37,timber);
    for(let j=0;j<Math.floor(L/.54);j++)t.box(e,.22+j*.54,b.h-.25,.128,.092,.18,.38,0x704633);
    for(let j=0;j<3;j++){
      t.box(e,2.1+8*j,b.h-1.36,.092,.28,.12,.24,0x786954);
      t.box(e,2.1+8*j,b.h-1.32,.226,.175,.05,.04,0xc6c8b7);
    }
    // Lush growth from the garden side obscures the lowest balcony.
    t.box(e,1.93,.02,.67,3.49,.73,1.22,0xcabb9d);
    foliage(t,e,1.95,.66,.86,3.31,2.65,.92,42,true);
    foliage(t,e,1.33,1.12,.74,2.53,2.68,1.35,779);
  };
}
