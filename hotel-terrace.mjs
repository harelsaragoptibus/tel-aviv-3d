import {builder,fans,palmTrunk} from './trees.js?v=143';
import {offsetRing} from './towers.js?v=143';
import {roofFits,roofRect,roofSeparation,hs} from './roof-layout.mjs?v=143';

// UV coordinates are metres on the common hotel baseline. The pool
// footprints come from areas.json. Rows and furniture are interpretations
// of the aerial and the deck photographs, so leave a walking strip.
const cream='#eee5d2',edge='#a89881',silver='#9eaaa8',timber='#a78564';
const northCourt=[[-1.37,54.36],[.58,.66],[39.56,.66],[39.56,21.19],
  [30.12,31.21],[30.12,42.2],[38.84,51.44],[38.84,64.31],[6.02,64.31],
  [1.6,62.69],[-1,58.92]];
const southCourt=[[.86,-1.08],[40.12,-1.08],[40.12,-35.67],[7.27,-35.67],[1.6,-33.16]];

export function beachSeats(north,water){
  const deck=north?northCourt:southCourt;
  const rows=north?
    [[2.15,2.85,0,8],[2.2,15.82,0,10],[1.05,42.04,0,12],
     [4.32,39.86,-43,13],[13.52,62.26,-90,17],[5.06,28.48,44,12],
     [32.5,13.15,156,7],[26.14,55.02,-158,9],[5.73,5.18,36,6]]:
    [[3.05,-32.23,0,19],[7.52,-32.28,90,1],[20.13,-31.36,89,10],
     [35.35,-4.18,-179,10],[31.34,-2.47,-90,11],[23.86,-29.15,45,8]];
  const trunks=north?[[2.46,35.22],[10.43,13.54],[34.8,58.65],[27.24,6.88]]:
    [[4.61,-7.8],[30.51,-24.84],[9.11,-31.79]];
  const forbidden=north?[roofRect(20,7.53,0,4.65,5.14),roofRect(9.9,55.25,0,4.62,4.68)]:[];
  for(const [x,y] of trunks)forbidden.push(roofRect(x,y,0,.9,.9));
  const outer=offsetRing(water,-1.34);
  const seats=[],shade=[];
  function install(r){
    if(!roofFits(deck,r)||forbidden.some(b=>roofSeparation(r,b)<0))return false;
    if(roofFits(outer,r))return false;
    // The offset water edges bound the walking strip, including its
    // concave return. Check both containment and a boundary crossing.
    for(let i=0;i<outer.length;i++){
      const a=outer[i],b=outer[(i+1)%outer.length];
      const u=b[0]-a[0],v=b[1]-a[1];
      if(roofSeparation(r,roofRect((a[0]+b[0])*.5,(a[1]+b[1])*.5,Math.atan2(v,u),Math.hypot(u,v)*.5,.04))<0)return false;
    }
    forbidden.push(r);return true;
  }
  for(const [u,v,deg,n] of rows){
    const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    for(let j=0;j<n;j++){
      const d=j*1.13+Math.floor(j/2)*.44;
      const x=u-s*d,y=v+c*d;
      if(install(roofRect(x,y,a,1.04,.448)))seats.push([x,y,a]);
      if(j%4===1){
        const p=u-s*(d+.742)-.48*c,q=v+c*(d+.742)-.48*s;
        if(trunks.some(([x,y])=>Math.hypot(p-x,q-y)<2.18))continue;
        if(north&&(Math.hypot(p-9.9,q-55.25)<6.05||
          Math.hypot(Math.max(0,Math.abs(p-20)-4.56),Math.max(0,Math.abs(q-7.53)-5.14))<1.92))continue;
        if(shade.some(([x,y])=>Math.hypot(p-x,q-y)<3.94))continue;
        if(install(roofRect(p,q,a,.178,.178)))shade.push([p,q]);
      }
    }
  }
  return {seats,shade};
}

function sunbed(F,x,y,a,z,north,low,i){
  const {face}=F,c=Math.cos(a),s=Math.sin(a);
  const pt=(l,w,h)=>[x+c*l-s*w,y+s*l+c*w,z+h];
  const bands=low?1:north?7:1;
  for(let j=0;j<bands;j++){
    const v=(j/bands-.5)*.72,w=v+.72/bands;
    const cloth=north?(low?'#8aa9c3':j%2?'#f3eee2':'#3665a3'):
      hs(i,2)<.31?'#b5cbc8':'#8caeba';
    face(pt(-.23,v,.39),pt(.93,v,.35),pt(.93,w,.35),pt(-.23,w,.39),cloth);
    face(pt(-.925,v,.87),pt(-.23,v,.39),pt(-.23,w,.39),pt(-.925,w,.87),cloth);
  }
  // Two folding frames with cross braces at the pitch change and foot.
  for(const t of [-.48,.79]){
    const d=t<0?.25:-.18,h=t<0?.385:.36;
    for(const w of [-.326,.326]){
      face(pt(t-.055,w,0),pt(t+.055,w,0),pt(t+d+.033,w,h),pt(t+d-.033,w,h),edge);
      if(!low)face(pt(t,w-.035,0),pt(t,w+.035,0),pt(t+d,w+.035,h),pt(t+d,w-.035,h),cream);
    }
    face(pt(t+d,-.33,h-.05),pt(t+d,.33,h-.05),pt(t+d,.33,h),pt(t+d,-.33,h),edge);
  }
  for(const w of [-.358,.358]){
    face(pt(-.925,w,.84),pt(-.23,w,.34),pt(-.23,w,.4),pt(-.925,w,.88),cream);
    face(pt(-.23,w,.31),pt(.93,w,.28),pt(.93,w,.35),pt(-.23,w,.397),cream);
    if(!low){
      face(pt(-.675,w,.666),pt(-.619,w,.63),pt(-.49,w,.33),pt(-.545,w,.348),edge);
      face(pt(-.49,w,.33),pt(-.22,w,.319),pt(-.22,w,.373),pt(-.49,w,.392),edge);
      const outer=w*1.12;
      face(pt(-.23,w,.405),pt(.93,w,.35),pt(.93,outer,.35),pt(-.23,outer,.405),cream);
    }
  }
  face(pt(.93,-.36,.28),pt(.93,.36,.28),pt(.93,.36,.35),pt(.93,-.36,.35),cream);

}
function parasol(F,x,y,z,low,i){
  const {K,cyl,point}=F,open=hs(i,714)>.16;
  cyl(x,y,z,.151,.166,.15,edge,6);
  cyl(x,y,z+.14,2.57,.046,.038,timber,6);
  if(!open){
    cyl(x,y,z+.84,1.98,.229,.058,'#cbbca6',7);return;
  }
  const n=low?6:10,r=1.84;
  for(let j=0;j<n;j++){
    const at=(k,h)=>point(x+r*Math.cos(k/n*6.283185),y+r*Math.sin(k/n*6.283185),z+h);
    K.tri(at(j,2.19),at(j+1,2.19),point(x,y,z+2.66),K.col(j%2?cream:'#e2d4bc'));
    if(!low)K.quad(at(j,2.08),at(j+1,2.08),at(j+1,2.19),at(j,2.19),K.col('#c7b7a3'));
  }
  if(!low)cyl(x,y,z+2.53,.15,.51,.22,cream,10);
}
function palm(F,x,y,z,t,seed,low){
  const {K,cyl,box,point}=F;
  box(x,y,z,1.55,1.55,.51,'#cbb8a0');
  box(x,y,z+.509,1.30,1.30,.025,'#735e49');
  const B=builder(low?.13:.4),[u,v]=point(x,y,0);
  const dx=palmTrunk(B,t,.18,.13,0x94867a,(hs(seed,1)-.5)*.56,!low,low?5:9);
  fans(B,dx,t+.06,low?10:25,1.63+.31*hs(seed,2),0x708a41,low?4:11,.79);
  const attr=B.done().attributes,P=attr.position.array,C=attr.color.array;
  for(let j=0;j<P.length;j+=3){
    K.P.push(u+P[j],z+.511+P[j+1],-v+P[j+2]);
    K.C.push(C[j],C[j+1],C[j+2]);
  }
  if(!low)for(let j=0;j<5;j++){
    const a=j*2.398;
    cyl(x+.39*Math.cos(a),y+.39*Math.sin(a),z+.51,.19+hs(j,seed)*.25,.19,.286,'#697a3c',5);
  }
}

function coping(F,water,z,north,index=north?0:6){
  const {W,face,prism,cyl,bar}=F;
  // Preserve the survey edge. The pool shader supplies the animated
  // surface, its wet-weather normal and the local scene reflections.
  const lip=offsetRing(water,-.42),h=z+(north?.197:.141);
  prism(lip,z,.094,'#baa88b');
  prism(water,z+.078,h-z-.078,'#309ab0',W);
  for(let i=0;i<water.length;i++){
    const j=(i+1)%water.length,a=water[i],b=water[j],c=lip[j],d=lip[i];
    const overflow=north&&i>=2&&i<=7;
    const y=overflow?h-.011:h+.047;
    face([...a,y],[...d,y],[...c,y],[...b,y],overflow?'#738683':cream);
    face([...d,z],[...c,z],[...c,y],[...d,y],overflow?'#689d9e':edge);
    if(overflow)face([...d,z+.062],[...c,z+.062],[...c,y],[...d,y],'#96d9d9',W);
  }
  // Stainless access rails return to the pool on both sides of a ladder.
  const i=index,a=water[i],b=water[(i+1)%water.length];
  const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l;
  for(const j of [2.54,3.16]){
    const x=a[0]+j*u,y=a[1]+j*v;
    cyl(x+v*.66,y-u*.66,z,.82,.034,.034,silver,7);
    cyl(x-v*.24,y+u*.24,h,.82+z-h,.034,.034,silver,7);
    bar([x+v*.66,y-u*.66,z+.79],[x-v*.24,y+u*.24,z+.79],.07,.06,silver);
  }
}
export {sunbed,parasol,palm,coping};
export function terraceFurniture(F,water,base,north,low){
  const {box,bar,paving,cyl,rail}=F;
  const deck=north?northCourt:southCourt;
  paving(deck,base-.012,.102,north?'#b1947c':'#cebda8',north?1:2);
  const z=base+.09;
  coping(F,water,z,north);
  // A covered overflow edge and glass rails toward the sea.
  const rim=north?[[-.12,.48],[109.21,.48]]:[[.64,-.48],[78.74,-.48]];
  const boundary=north?[[.33,.64],[-1.7,55.73],[-.47,59.23],[2.79,63.47],[7.96,64.71],[43.72,65.22]]:
    [[.5,-.64],[1.07,-41.48],[6.28,-44.54]];
  for(let i=1;i<boundary.length;i++){
    const a=boundary[i-1],b=boundary[i];
    bar([...a,z-.13],[...b,z-.13],.4,.29,cream);
    rail(a,b,z+.16);
    const n=Math.round(Math.hypot(a[0]-b[0],a[1]-b[1])/3.9);
    for(let j=1;j<n;j++){
      const u=a[0]+j*(b[0]-a[0])/n,v=a[1]+j*(b[1]-a[1])/n;
      cyl(u,v,z-.31,.64,.284,.53,'#698250',7);
    }
  }
  bar([...rim[0],base],[...rim[1],base],.41,.87,'#c4b194');
  if(north){
    for(const v of [1.1,3.65,6.35])bar([-.24,0,v],[-2.36,55.76,v],.35,.16,chalkStone);
    for(let i=0;i<14;i++){
      const v=1.95+i*3.81;
      box(-.032*v-.2,v,2.26,.23,2.95,1.17,'#7b7568');
    }
    cyl(9.9,55.25,z,.37,4.12,4.12,timber,18);
    cyl(9.9,55.25,z+.36,2.28,.23,.23,edge,8);
    cyl(9.9,55.25,z+.36,1.08,1.95,1.9,'#97724c',16);
    cyl(9.9,55.25,z+1.44,.102,2.07,2.07,cream,16);
    cyl(9.9,55.25,z+2.61,.58,4.09,3.27,'#d5b792',18);
    cyl(9.9,55.25,z+3.19,.48,3.27,.18,'#ceb18b',18);
    for(let i=0;i<12;i++){
      const t=i*Math.PI/6,c=Math.cos(t),s=Math.sin(t);
      if(i%3===1)cyl(9.9+c*3.4,55.25+s*3.4,z+.36,2.31,.086,.093,timber,6);
      else if(!low){
        cyl(9.9+c*2.39,55.25+s*2.39,z+.36,.75,.093,.064,'#7f8074',6);
        cyl(9.9+c*2.39,55.25+s*2.39,z+1.11,.095,.256,.246,cream,8);
      }
      if(!low)bar([9.9+c*4.1,55.25+s*4.1,z+2.57],[9.9+c*.36,55.25+s*.36,z+2.62],.115,.145,timber);
    }
    for(const [x,y,h] of [[2.46,35.22,5.8],[10.43,13.54,4.57],[34.8,58.65,5.12],[27.24,6.88,4.18]]){
      palm(F,x,y,z,h,y,low);
    }
  }else{
    for(const v of [.61,2.93])bar([-.09,-.11,v],[1.13,-43.52,v],.31,.12,'#acab9e');
    for(const [x,y,h] of [[4.61,-7.8,5.87],[30.51,-24.84,4.7],[9.11,-31.79,5.26]]){
      palm(F,x,y,z,h,y,low);
    }
    box(55.0,-8.65,base,32,15,.134,'#859067');
    for(const x of [48.5,54.3]){
      box(x,-8.3,base+.14,5.22,9.36,2.62,'#a8a398');
      box(x,-8.3,base+2.75,5.44,9.62,.27,cream);
    }
  }
  const {seats,shade}=beachSeats(north,water);
  seats.forEach(([x,y,a],i)=>sunbed(F,x,y,a,z,north,low,i));
  shade.forEach(([x,y],i)=>parasol(F,x,y,z,low,i));
}
const chalkStone='#d6d0c2';
