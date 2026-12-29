import {hs} from './roof-layout.mjs?v=141';
import {Float32BufferAttribute} from 'three';
import {AZ,hotelRow,balconyPlan,podium,crown,storey,tower,count,deckRim,poolShape} from './spiegel-hotel.mjs?v=141';
import {hotelFrame} from './kaufmann.mjs?v=141';
import {sunbed,parasol,palm,coping} from './hotel-terrace.mjs?v=141';

const cream='#f2e9d6',cast='#cabfa7',pearl='#f3eee4',rail='#dfdfd6',shadow='#746455',smoke='#576979';
function balconies(F,low) {
  const {G,box,face}=F;
  for(const sign of [-1,1])for(let i=0;i<(sign===-1?24:23);i++){
    const q=balconyPlan(sign,i);
    if(!q)continue;
    const {x,w,a,b,back}=q;
    const u=x+w,mid=(a+b)/2;
    const decl=(b-a)/w;
    for(let j=0;j<=count;j++){
      const h=podium+storey*j,d=j===count?.86:.387;
      const top=h+d,shade=hs(i+sign*42,j+18);
      // The soffit reaches all the way back to the recessed window.
      face([x,a,h],[u,b,h],[u,back,h],[x,back,h],j?cast:shadow);
      face([x,a,h],[u,b,h],[u,b,top],[x,a,top],j===count?cast:cream);
      face([x,a,top],[u,b,top],[u,back,top],[x,back,top],cast);
      face([u,b,h],[u,back,h],[u,back,top],[u,b,top],cast);
      if(!i||sign===1&&i===8)face([x,a,h],[x,back,h],[x,back,top],[x,a,top],cast);
      if(j===count)break;
      // Side cheek, aluminium stiles and smoked balcony panels. Reuse a
      // single vertical plane at each joint instead of stacked coplanar bars.
      const r=h+1.36;
      if(shade<.42){
        // Retractable shade or light curtain just behind the door.
        const v=back+sign*.274,closed=shade<.086;
        const pu=x+.144,pv=closed?u-.146:x+.935+shade*3;
        face([pu,v,top],[pv,v,top],[pv,v,h+storey],[pu,v,h+storey],closed?'#948f85':'#afa899');
      }
      face([x,a+sign*.017,top],[u,b+sign*.017,top],[u,b+sign*.017,r],[x,a+sign*.017,r],smoke,G);
      face([x,a+sign*.027,r],[u,b+sign*.027,r],[u,b+sign*.027,r+.106],[x,a+sign*.027,r+.106],pearl);
      const flank=b-sign*.416;
      face([u,flank,top],[u,back,top],[u,back,h+storey],[u,flank,h+storey],cast);
      if(!i||sign===1&&i===8)face([x,a,top],[x,back,top],[x,back,h+storey],[x,a,h+storey],cast);
      if(!low){
        const edges=[x+.108,x+w*.46,u-.141];
        for(const p of edges){
          const v=mid+decl*(p-x-w*.5)+sign*.037;
          face([p-.036,v,top],[p+.036,v,top],[p+.036,v,r],[p-.036,v,r],rail);
        }
        // Thin band under the glass, plus the edge of the partition.
        face([x,a+sign*.043,top],[u,b+sign*.043,top],[u,b+sign*.043,top+.063],[x,a+sign*.043,top+.063],pearl);
        face([u-.112,flank,top],[u+.092,flank,top],[u+.092,flank,h+storey],[u-.112,flank,h+storey],cream);
        face([u,b,top],[u,flank,top],[u,flank,r],[u,b,r],smoke,G);
        face([u,b,r],[u,flank,r],[u,flank,r+.103],[u,b,r+.103],pearl);
      }
    }
    if(sign===-1&&i<21)box(x+w/2,-.04-.011*x,crown+2.99,w-.167,1.26,1.37,cream);
    if(!low&&sign===-1&&i<20)box(x+.145,.48-.011*x,crown+.57,.117,1.22,2.7,rail);
  }
  // Thin blind b, stair head and crown. Keep the silhouette clear
  // where the service rooms step down at the far end of the terrace.
  box(.376,9.21,podium,.46,17.44,crown-podium+.53,cast,-2.6);
  box(28.34,24.45,podium,9.27,.54,crown-podium+.44,cream);
  for(let j=0;j<count;j++)box(28.56,24.745,podium+1.22+j*storey,6.67,.21,1.573,'#64696b');
}
function rooftop(F,low){
  const {box,cyl}=F;
  {
    const x=42.27,y=9.68,w=81.76,d=15.8,z=crown+3.16;
    for(let j=0;j<=25;j++)box(x-w*.5+j*w/25,y,z,.31,d+.15,.25,pearl);
    box(x,y+d*.5,z,w+.54,.33,.61,cream);
    box(x,y-d*.5,z,w+.54,.33,.61,cream);
  }
  for(const x of [5.12,43.57,59.65,72.063,91.87]){
    const z=x>87?crown+.72:crown+3.413;
    if(x>87)box(x,8.51,crown,18.66,15.11,.72,cream);
    box(x,8.51,z,5.8,9.4,.88,cast);
    if(!low)for(let l=0;l<9;l++)box(x,4.873+l*.935,z+.87,5.28,.561,.085,shadow);
  }
  cyl(29.26,11.44,69,13.1,.139,.067,'#9d8172',low?4:8);
  for(const i of [-1,0,1])box(29.26,11.44,76+i*1.225,1.64,.086,.114,rail);
  // Collector racks on the low conference roof are visible in the ortho.
  for(let i=0;i<5;i++){
    const x=2.15+i*10.17,z=9.23;
    for(let j=0;j<3;j++){
      const v=-18.705+j*5.203;
      box(x+4.1,v,z,8.594,4.56,.237,shadow);
      for(let k=0;k<(low?2:7);k++){
        const w=8.26/(low?2:7);
        box(x+.02+(k+.5)*w,v,z+.236,w-.056,4.32,.093,'#3c5262');
      }
    }
  }
  for(const [x,v,w,d] of [[37.85,71.1,24.4,37.49],[39.6,112,45.69,19.94]]){
    box(x,v,10.735,w,d,.96,cream);
    for(let k=0;k<(low?6:14);k++)box(x-w*.47+k*w*.94/(low?5:13),v,11.68,.227,d+.1,.135,cast);
  }
}

// A low seasonal fit-out. Keep clear walks on both sides of the pool
// and around the ladder on its short southern edge. Its outline and
// the pool's surveyed re-entrant corner are shared at both resolutions.
export function deckFurniture(){
  const chairs=[],umbrellas=[];
  for(const [x,y,n,deg] of [[6.491,65,20,0],[-16.3,75.33,14,180],
    [-12.79,97.39,13,270],[-9.31,66.07,12,90],[-8.7,55.36,15,90]]){
    const a=deg*Math.PI/180;
    for(let i=0;i<n;i++){
      const u=(i*1.127+Math.floor(i/2)*.397)*(deg===180?-1:deg===90?-1:1);
      const px=x-Math.sin(a)*u,py=y+Math.cos(a)*u;
      chairs.push([px,py,a]);
      if(i%4===1&&i+1<n){
        const v=u+.759*(deg===180||deg===90?-1:1);
        const p=x-Math.sin(a)*v-.43*Math.cos(a),q=y+Math.cos(a)*v-.43*Math.sin(a);
        if(umbrellas.every(([i,j])=>Math.hypot(i-p,j-q)>3.84))umbrellas.push([p,q]);
      }
    }
  }
  return {chairs,umbrellas};
}
function poolDeck(F,areas,low){
  const {paving,box,rail,bar}=F,z=.89;
  paving(deckRim,-.047,z+.047,'#bdae94',3);
  coping(F,poolShape(areas),z+.002,false,0);
  for(let i=0;i<deckRim.length;i++){
    const a=deckRim[i],b=deckRim[(i+1)%deckRim.length];
    if(i>=2&&i<=6)continue;
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(d/4.25);
    rail(a,b,z,1.13);
    if(i>=10||i===0){
      for(let j=0;j<n;j++){
        const x=a[0]+(b[0]-a[0])*j/n,y=a[1]+(b[1]-a[1])*j/n;
        box(x,y,-.083,.397,.412,.87,cast);
      }
      if(!low){
        for(let h=-4;h<z-.39;h+=2.32)bar([...a,h],[...b,h],.22,.157,shadow);
      }
    }
  }
  const {chairs,umbrellas}=deckFurniture();
  if(!low)chairs.forEach(([x,y,a],i)=>sunbed(F,x,y,a,z+.001,false,true,i));
  umbrellas.forEach(([x,y],i)=>parasol(F,x,y,z+.003,low,i));
  for(const [i,x,y,h] of [[1,-12.88,53.1,6.76],[2,-8.019,46.009,5.85],[3,13.17,56,5.287]]){
    palm(F,x,y,z+.003,h,41+i,low);
  }
}
function entrance(F,low){
  const {box,face,bar}=F;
  // Porte-cochere on the car court and its V-shaped concrete piers.
  box(81.1,-6.78,5.126,38.96,12.876,.463,cream);
  for(let j=0;j<5;j++){
    const x=64.166+8.51*j;
    for(const sign of [-1,1])bar([x,-11.32,-.031],[x+sign*2.82,-11.43,5.176],.53,.341,cast);
  }
  for(let i=0;i<24;i++){
    const {x,w,a,b}=balconyPlan(-1,i);
    const h=podium-.021;
    // Slab returns shade the recessed lower wall.
    const foot=i>=14?5.51:9.18;
    const u=x+w;
    face([x,a-1.21,h],[u,b-1.21,h],[u,b-1.21,h+.298],[x,a-1.21,h+.298],cream);
    face([x,a-1.21,h],[u,b-1.21,h],[u,b+.08,h],[x,a+.08,h],cast);
    const left=(x+u)*.5;
    F.K.tri(F.point(x,a-1.09,h),F.point(u,b-1.09,h),F.point(left,a-.019,foot),F.K.col('#a29078'));
  }
  // The deep western basement stands against the lower walk. Horizontal
  // movement joints and a shaded service grille give the retaining wall scale.
  for(const [x,v,d] of [[-6.966,-21.37,20.43],[-7.217,14.91,20.39]]){
    for(let j=0;j<5;j++)box(x,v+d*.5,-6.396+j*1.59,.279,d,.102,cast);
    for(let j=0;j<4;j++){
      const y=v+2.91+j*4.828;
      box(x-.1,y,-4.2,.352,3.634,1.63,'#47504f');
      if(!low)for(let k=0;k<6;k++)box(x-.302,y,-4.11+k*.275,.146,3.68,.048,cast);
    }
  }
}

export function spiegelDetails({Kit,list,lowq,terrain,areas}){
  const kits=[new Kit(),new Kit(),new Kit()];
  const f=hotelFrame(kits,hotelRow,AZ);
  balconies(f,lowq);
  rooftop(f,lowq);
  entrance(f,lowq);
  poolDeck(f,areas,lowq);
  const hl=list[tower].hl;
  return kits.map((k,i)=>{
    const g=i?k.geometry():f.label(k.geometry()),p=g.attributes.position;
    // Extend only the footing of the deck. Keep the lower service
    // storeys on the same rigid floor as the main slab.
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      if(Math.abs(y+.047)<.001||Math.abs(y+.083)<.001||Math.abs(y+.031)<.001){
        p.setY(i,Math.min(y,terrain(p.getX(i),-p.getZ(i))-hl-.238));
      }
    }
    g.setAttribute('aLift',new Float32BufferAttribute(new Float32Array(p.count).fill(hl),1));
    return g;
  });
}
