// Daniel Rowing Centre. b513 #41015, 2 floors, Simplex rise 14.63 m.
// The survey ring includes the upper floor above two public paths.
// The aerial and both elevations distinguish the concrete boathouse,
// the glass club and the longer overhanging roof. See README for sources.
export const daniel=39559, peak=14.63, hall=1014.14, reach=994.25;
const X=-1331.72;
export function housePlan(b,p){
  if(b.i!==daniel)return p;
  // Crop only the occupation at ground level. Keep the original outline
  // intact in the survey, including its bow. Leave path 25038 clear too.
  const ring=[];
  let a=p.at(-1);
  for(const q of p){
    if((a[1]<hall)!==(q[1]<hall)){
      ring.push([a[0]+(q[0]-a[0])*(hall-a[1])/(q[1]-a[1]),hall]);
    }
    if(q[1]>=hall)ring.push(q);
    a=q;
  }
  return ring;
}
export function clubBuilding(list){
  const b=list[daniel];
  if(!b?.pts||b.onRoad)return;
  b.h=peak;b.floors=2;b.vols=[];b.lm='Daniel Rowing Centre';
}

// The bridge crosses the mouth of the marina. The bank in front of
// the centre lies at the foot of that ramp, not part way up it.
export function marinaApproach(w){
  if(w?.id!==546||w.rail||w.kind!==3||w.br)return false;
  const n=w.pts.length-1;
  if(Math.abs(w.pts[n][0]+1417.5)>.3||w.z[n]<1||w.z[n]>2.2)return false;
  const rise=w.z[n];
  let len=0;
  for(let i=n-1;i>=0;i--){
    len+=w.d[i][2];
    const t=Math.max(0,1-len/57);
    w.z[i]=rise*(t*t*(3-2*t));
  }
  return true;
}

const deck=4.11,eave=7.53,centre=1011.8,stone='#c0bbad',metal='#434547',lead='#5a514b';
const pi=Math.PI;
function arch(t,z,r=13.5,tip=reach){
  // t in [-1,1]. The hull draws to a point on its centre seam.
  const a=Math.abs(t)*1.188;
  return [X+Math.sign(t)*r*(Math.cos(1.188-a)-Math.cos(1.188))/(1-Math.cos(1.188)),
    tip+(centre-tip)*(1-Math.sin(1.188-a)/Math.sin(1.188)),z];
}
function hullRing(t,z,back=1080.2,n=22){
  const pts=[],w=1.76+t*11.74,end=1003.76-9.51*t;
  for(let j=0;j<=n;j++)pts.push(arch(j*2/n-1,z,w,end));
  pts.push([X+w,back,z],[X-w,back,z]);
  return pts;
}
function roof(k,low){
  // Courses bend round the bow, then run the full length of the hall.
  const h=t=>eave+3.68*(1-Math.pow(t,1.57)),N=low?11:19,m=low?14:24;
  for(let i=0;i<N;i++){
    const a=i/N,b=(i+1)/N,ledge=low?.046:.086;
    const strip=hullRing(a,h(a),1080.35,m),lip=hullRing(b,h(b)+ledge,1080.35,m),
      seam=hullRing(b,h(b),1080.35,m);
    const colour=k.col([lead,'#605650','#645a54','#5e564e','#625751'][i%5]),joint=k.col('#1c1c1d');
    for(let j=0;j<m+3;j++){
      const u=(j+1)%(m+3);
      k.quad(strip[j],lip[j],lip[u],strip[u],colour);
      k.quad(lip[j],seam[j],seam[u],lip[u],joint);
    }
  }
  const ring=hullRing(1,0,1080.35,m).map(v=>v.slice(0,2));
  k.prism(ring,eave-.23,eave,metal,{under:true});
  // The open spine carries a row of clerestories and plant.
  k.box(X,1042,10.89,3.57,76.4,.24,0,'#484746');
  for(const side of [-1,1]){
    k.box(X+side*1.65,1041.97,11.08,.24,76.64,.32,0,'#a49f93');
    for(let i=0;i<10;i++){
      const y=1016.4+i*5.4;
      k.box(X+side*.73,y,11.13,1.22,4.88,.21,0,i%3===2?'#635c50':'#5f767a');
    }
  }
  for(let i=0;i<4;i++){
    const y=1070.46+i*2.47;
    k.box(X,y,11.13,2.1,1.85,.76,0,'#b7b3aa');
    if(!low)for(const u of [-.53,.53])k.cyl(X+u,y,11.89,11.95,.427,.43,'#484b47',12);
  }
}

export const bowPiers=[-6.24,-1.96,1.96,6.24].map(dx=>[X+dx,996.68+Math.abs(dx)*.108]);
function front(k,g,low){
  const m=low?14:24;
  const ring=hullRing(.957,0,1015.28,m).map(v=>v.slice(0,2));
  k.prism(ring,deck-.42,deck,stone,{under:true,top:'#a49c8d'});
  for(const [x,y] of bowPiers){
    k.cyl(x,y,-.13,deck-.4,.298,.295,'#bcb7ab',low?8:14);
    k.cyl(x,y,deck-.58,deck-.394,.32,.45,'#a8a295',10);
  }
  for(const d of [-9.8,9.8]){
    k.cyl(X+d,1006.18,-.14,deck-.4,.29,.29,stone,10);
    k.box(X+d,1009.47,deck-.64,.58,8.8,.24,0,'#a9a699');
  }
  const post=(x,y,h,z,width=.085)=>k.box(x,y,h,width,width,z,0,metal);
  for(let j=0;j<m;j++){
    const a=j*2/m-1,b=(j+1)*2/m-1;
    const p=t=>arch(t,0,11.95,996.08);
    const [x,y]=p(a),[u,v]=p(b);
    const tint=g.col(j%4===2?'#738890':'#8d9c9f');
    g.quad([x,y,deck],[u,v,deck],[u,v,eave-.18],[x,y,eave-.18],tint);
    post(x,y,deck,3.21,.082);
    k.bar([x,y,deck+.026],[u,v,deck+.026],.091,.116,metal);
    const [r,s]=ring[j],[t,w]=ring[j+1];
    post(r,s,deck,1.02,.047);
    for(const z of low?[1]:[.15,.35,.55,.76,1]){
      const h=deck+z;
      if(z===1)k.bar([r,s,h],[t,w,h],.058,.058,metal);
      else k.quad([r,s,h],[t,w,h],[t,w,h+.023],[r,s,h+.023],k.col(metal));
    }
  }
  k.box(X,1010.1,deck,14.7,.32,3.25,0,'#807668');
  for(const dx of [-4.6,0,4.6]){
    k.box(X+dx,1009.9,deck+.26,2.52,.2,2.94,0,'#48433d');
    k.box(X+dx,1009.77,deck+1.11,2.07,.09,1.72,0,'#3b5156');
    if(!low)for(const d of [0,.78]){
      k.cyl(X+dx,1004.8+d*4,deck,deck+.79,.061,.044,metal,7);
      k.cyl(X+dx,1004.8+d*4,deck+.75,deck+.825,.68,.68,'#946745',12);
    }
  }
  for(const d of [-9.1,-6.13,6.13,9.1])k.cyl(X+d,1007.69,deck,eave-.21,.108,.104,stone,9);
}
function boathall(k,g,low){
  k.box(X,1047,-.15,20.8,65.72,7.57,0,stone);
  k.box(X,1047,deck-.39,25.1,66,.39,0,'#aca798',{under:true});
  for(const s of [-1,1]){
    for(let i=0;i<13;i++){
      const y=1016.59+5.04*i;
      const x=X+s*10.48;
      k.box(x,y,.045,.24,4.61,3.44,0,i%3===0?'#76736b':'#8e8e81');
      if(!low)for(let z=.4;z<3.44;z+=.43){
        const a=x+s*.14,d=2.256*s;
        k.quad([a,y-d,z],[a,y+d,z],[a,y+d,z+.046],[a,y-d,z+.046],k.col('#616359'));
      }
      k.box(X+s*11.66,y,deck+.014,.29,5,.39,0,'#b0aba2');
      k.box(X+s*11.59,y+2.49,deck,.3,.17,3.27,0,'#77796f');
      k.box(X+s*10.45,y,deck+.31,.144,4.88,2.73,0,'#353833');
      const u=X+s*11.63;
      const v=s*2.46;
      g.quad([u,y-v,deck+.4],[u,y+v,deck+.4],[u,y+v,eave-.11],[u,y-v,eave-.11],g.col('#9daea7'));
    }
    // Walls at the sides of the landing. Keep the cross path clear.
    k.box(X+s*10,1014.64,-.06,.46,1,4.21,0,'#aca695');
    k.box(X+s*11.67,1012.86,deck,.18,2.4,3.26,0,'#716f67');
  }
  // Concrete fin and square apertures over the prow.
  k.box(X,1008.38,10.82,3.59,9.36,peak-10.82,0,'#cac6ba');
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=X+(i-1)*1.039,z=11.58+j*1.06;
    k.box(x,1003.65,z,.82,.13,.86,0,j===2?'#9b988d':'#5d605b');
    k.box(x,1003.55,z+.09,.648,.106,.68,0,j===2?'#bdb9af':'#363c3d');
  }
  // The other end of the service spine seen in plan.
  k.box(X,1080.05,-.08,6.86,9.63,10.96,0,'#bbb7ab');
  k.box(X,1084.9,.012,4.3,.21,3.55,0,'#686c63');
  for(const dx of [-2,0,2])k.box(X+dx,1084.9,4.76,1.86,.18,2.04,0,'#4b5956');
}

// Landings meet the existing bank, with a flight down to the water.
// Use a separate flat layer for the concourse so the two paths and
// cycle paint can pass over it on the same ground as the rest of the park.
const paving=[[6.08,989.6,995.8],[12.35,995.8,1014.3],[10.94,1014.3,1081]];
export function onApron(x,y,r=0){
  return y>989.6-r&&y<1081+r&&Math.abs(x-X)<12.35+r&&
    paving.some(([w,a,b])=>y>=a-r&&y<=b+r&&Math.abs(x-X)<=w+r);
}
export function boathouseApron(Kit){
  const k=new Kit();
  for(const [w,a,b] of paving){
    k.quad([X-w,a,0],[X+w,a,0],[X+w,b,0],[X-w,b,0],k.col('#b8ab9a'));
  }
  return k.geometry();
}

export const onLanding=(x,y)=>x>X-8.2&&x<X+8.2&&y>984&&y<996 ||
  x> -1376 && x< -1369 && (Math.abs(y-1040.4)<2.16 ||
  Math.abs(y-1052.9)<1.56 || Math.abs(y-1065.2)<1.56);
function landing(k,lamps,low){
  for(let j=0;j<5;j++){
    const y=989.7+j*.736,w=12.15-j*.29;
    k.box(X,y,-.46,w,.762,.567+.114*j,0,j%2?'#aaa08c':'#b6ad9b');
    if(!low)k.box(X,y-.378,.07+.114*j,w,.058,.048,0,'#847b70');
  }
  for(const s of [-1,1]){
    // Timber benches on the bank, facing the water.
    const bx=X+s*4.5;
    for(const u of [-.72,.72])k.box(bx+u,995.68,-.09,.103,.484,.53,0,metal);
    for(let j=0;j<4;j++)k.box(bx,995.47+.14*j,.427,2.08,.121,.062,0,'#715444');
    for(const dx of [-.72,.72])k.box(bx+dx,995.95,.419,.056,.06,.451,0,metal);
    k.box(bx,995.91,.677,2.08,.078,.212,0,'#654738');
    // Retaining steps flank the recessed courts, clear of both promenades.
    for(let i=0;i<4;i++){
      const x=X+s*(14.59+.71*i);
      k.box(x,1006.42,-.08,.73,5.69,.396+.26*i,0,'#afa897');
    }
    for(let i=0;i<20;i++){
      const x=X+s*13.572,y=1003.91+i*.312;
      k.box(x,y,-.09,1.94,.323,.29+i*.2045,0,'#b9b2a3');
    }
    for(const d of [-1,1]){
      const x=X+s*13.572+d*.919;
      k.bar([x,1003.8,.118],[x,1010.03,4.113],.163,.224,stone);
      k.bar([x,1003.8,1.063],[x,1010.03,5.058],.064,.076,metal);
      for(let j=0;j<=6;j++){
        const z=.267+j*.666;
        k.cyl(x,1003.83+1.03*j,z,z+.84,.023,.023,metal,6);
      }
    }
    k.box(X+s*13.42,1012.03,deck-.38,2.34,4.19,.38,0,stone,{under:true});
    k.box(X+s*14.47,1012.13,deck,.22,4.21,1.11,0,stone);
    k.cyl(X+s*14.07,1014,-.17,deck-.379,.163,.163,stone,9);
    k.box(X+s*12.25,1012.11,deck-.381,.91,4.17,.381,0,stone,{under:true});
    if(!low)for(const j of [0,1,2]){
      const x=X+s*(7.8+j*2.22);
      k.box(x,1008.91,deck+.341,1.46,.58,.61,0,'#77584a');
    }
  }
  k.cyl(X-16.84,1008.57,.79,13.4,.096,.044,'#c1c1bb',10);
  for(const z of [9.1,10.86,12.3])k.box(X-16.84,1008.57,z,1.22,.05,.056,0,'#b4b2ac');
  // The ground floor is deep in shade, behind the cantilever.
  k.box(X,hall-.057,.043,20.81,.148,3.69,0,'#746f63');
  for(const dx of [-6.8,0,6.8]){
    const x=X+dx;
    k.box(x,hall-.225,.02,5.92,.182,3.43,0,'#5d5c54');
    k.box(x,hall-.33,.05,5.48,.09,3.22,0,'#424845');
    k.box(x,hall-.395,2.55,5.4,.086,.57,0,'#334245');
    if(!low)for(let j=0;j<10;j++)k.box(x,hall-.383,.081+j*.24,5.51,.025,.023,0,'#282c2b');
  }
  for(let j=-2;j<=2;j++){
    const y=1006.52+.63*(j%2);
    k.cyl(X+3.49*j,y,6.21,eave-.207,.022,.022,metal,6);
    lamps.cyl(X+3.49*j,y,6.17,6.45,.218,.121,'#fed899',10);
    lamps.box(X+j*3.49,1009.736,deck+2.014,1.22,.136,.18,0,'#bc7649');
  }
  for(let j=-1;j<=1;j++)for(const y of [1001.63,1007.33]){
    k.box(X+j*5.8,y,deck-.498,1.73,.31,.083,0,metal);
    lamps.box(X+j*5.8,y,deck-.523,1.53,.167,.041,0,'#f2cb9b');
  }
}

export function shellHouse({Kit,list,lowq,seat}){
  const b=list[daniel];
  const concrete=new Kit(),skin=new Kit(),glass=new Kit(),lamps=new Kit();
  landing(concrete,lamps,lowq);
  front(concrete,glass,lowq);
  boathall(concrete,glass,lowq);
  roof(skin,lowq);
  return [concrete,skin,glass,lamps].map(k=>{
    const g=k.geometry(),heights=new Float32Array(g.attributes.position.count).fill(b.hl||0);
    return seat(g,heights);
  });
}
