// Local coordinates of the Charles Bronfman Auditorium. The overhanging
// straight canopy belongs to the foyer. This higher, fan-shaped cover
// sits a full bay behind the white service roof. Both curved edges were
// traced on the municipal ortho. The crossfall between them is estimated.
import {T} from './habima-kit.js?v=141';

export function hallPoint(t,r){
  const s=t*t;
  const front=92.27+7.96*s,back=148.2-2.94*s;
  const u=9.48-.21*r+(29.08-15.78*r)*t;
  const z=19.18+.07*r+.12*Math.sin(Math.PI*r)-(2.12-1.02*r)*s;
  return [u,front+(back-front)*r,z];
}
export function hallHeight(u,v){
  let r=0,t=0;
  for(let i=0;i<5;i++){
    t=(u-9.48+.21*r)/(29.08-15.78*r);
    r=(v-92.27-7.96*t*t)/(55.93-10.9*t*t);
  }
  return hallPoint(t,r)[2];
}

const offset=(p,dz)=>[p[0],p[1],p[2]+dz];
const blend=(a,b,s)=>a.map((x,i)=>x*(1-s)+b[i]*s);

export function hallRoof(S,D,low,z4,I){
  const cols=low?12:28,rows=low?4:10;
  const point=(i,j)=>hallPoint(2*i/cols-1,j/rows);
  // Continuous membrane, dark rolled joints, narrow zinc coping. Ribs
  // follow the fall of the roof instead of hanging above the side bays.
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    S.as(['#686966','#696966','#666764','#6a6b68'][((i>>1)+j*3)%4],T.FELT);
    S.quad(a,b,c,d);
    if(!low && i>0 && i%4===2){
      D.as('#434746',T.FELT).bar(offset(a,.014),offset(d,.014),.084,.033);
    }
    if(!low && (j===3||j===8)){
      D.as('#535452',T.FELT).bar(offset(a,.012),offset(b,.012),.074,.028);
    }
  }
  const ring=[];
  for(let i=0;i<cols;i++)ring.push(point(i,0));
  for(let j=0;j<rows;j++)ring.push(point(cols,j));
  for(let i=cols;i>0;i--)ring.push(point(i,rows));
  for(let j=rows;j>0;j--)ring.push(point(0,j));
  ring.forEach((p,i)=>{
    const q=ring[(i+1)%ring.length],a=[p[0],p[1],z4-.35],b=[q[0],q[1],z4-.35];
    S.as(['#d2c4a8','#cabea6','#cec2ab','#d0c3aa'][(i*7)%4],T.STONE).quad(a,b,q,p);
    S.as('#716f69',T.METAL).bar(offset(p,.022),offset(q,.022),.28,.16);
    if(!low){
      I.as('#9f9686',T.STONE).bar(a,offset(p,-.04),.043,.075);
      for(const dz of [.28,.72])I.bar(blend(a,p,dz),blend(b,q,dz),.072,.031);
    }
  });
}

// Light steel rigging above the parapet. The open frames and diagonal
// webs are visible from the far side of the reflecting pool.
export function flyFrames(S,low,V,z4,I){
  const v=V+.58,base=z4-.28,z=z4+2.16;
  for(const centre of [.4,10.12,19.65]){
    const l=centre-3.58,r=centre+3.58;
    S.as('#69605a',T.METAL);
    if(!low)I.as('#69605a',T.METAL);
    for(const x of [l,r]){
      S.bar([x,v,base],[x,v,z],.094,.102);
      S.bar([x,v+1.23,base],[x,v,z-.27],.075,.085);
      if(!low){
        I.bar([x+.24,v,base],[x+.24,v,z],.046,.058);
        for(let j=0;j<5;j++)I.bar([x+.24*(j%2),v,base+.46*j],[x+.24*(1-j%2),v,base+.46*(j+1)],.033,.038);
      }
    }
    for(const h of [z-.29,z])S.bar([l,v,h],[r+.1,v,h],.063,.061);
    if(!low){
      I.bar([l,v+.34,z],[r,v+.34,z],.058,.073);
      for(let i=0;i<16;i++){
        const x=l+i*(r-l)/16;
        I.bar([x,v,z-.29*(i%2)],[x+(r-l)/16,v,z-.29*(1-i%2)],.035,.031);
        if(i%2===0)I.bar([x,v,z],[x,v+.34,z],.036,.044);
      }
      I.as('#9a9086',T.METAL);
      for(let i=1;i<4;i++){
        const x=l+i*(r-l)/4;
        I.bar([x,v,z-.29],[x,v,z-.64],.023,.03);
        I.box(x-.065,v-.067,z-.76,x+.065,v+.08,z-.62);
      }
    }
  }
}

// Colour and scale from the 2024 square photograph, original abstract
// panels instead of reproducing an exhibitor's artwork or logotype.
export function seasonBanners(S,low,B0,BAY,V){
  const tops=['#803968','#157d90','#8e5461','#126057','#c87527'];
  const v=V+2.21;
  for(let k=0;k<5;k++){
    const x=B0+(k+1)*BAY;
    S.as('#eee4d2',T.METAL).bar([x-.48,v,9.48],[x+.48,v,9.48],.04,.042);
    for(const u of [x-.39,x+.39])S.quad([u-.011,v,9.45],[u+.011,v,9.45],
      [u+.011,v,9.82],[u-.011,v,9.82]);
    const panel=(x0,h0,x1,h1,c,z=v)=>S.as(c,T.FABRIC)
      .quad([x+x0,z,h0],[x+x1,z,h0],[x+x1,z,h1],[x+x0,z,h1]);
    panel(-.43,5.34,.43,9.47,tops[k]);
    panel(-.43,6.12,.43,8.36,k%2?'#4c4596':'#458099',v-.015);
    panel(-.43,5.34,.43,6.18,k%2?'#b43054':'#863257',v-.019);
    if(!low){
      const tilt=k%2?1:-1;
      for(let i=0;i<5;i++){
        const h=6.05+i*.38,q=x+(i-2)*.043*tilt;
        S.as(['#d1a157','#f1c1b9','#f2e6c9','#bcd4dd','#8a3465'][i],T.FABRIC)
          .quad([q-.19,v-.031,h],[q+.04,v-.031,h],[q+.19,v-.031,h+.37],[q-.04,v-.031,h+.37]);
      }
      panel(-.14,8.79,.14,9.06,'#ede3d3',v-.021);
      panel(-.29,8.56,.29,8.61,'#ddd9c6',v-.02);
    }
  }
}
