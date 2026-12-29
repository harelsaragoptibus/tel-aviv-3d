// The two hotel blocks either side of the shared podium edge. Local u
// goes inland, v north along Kaufmann. The origin and angle follow the
// junction of survey polygons 42728 and 31666. All distances are metres.
import {Uint8BufferAttribute} from 'three';
import {terraceFurniture} from './hotel-terrace.mjs?v=141';
const turn=-19.35,rad=Math.PI/180,c=Math.cos(turn*rad),s=Math.sin(turn*rad);
export const hotelXY=(u,v)=>[-2895.75+c*u-s*v,-2458.75+s*u+c*v];
export const hotelUV=([x,y])=>[(x+2895.75)*c+(y+2458.75)*s,(y+2458.75)*c-(x+2895.75)*s];
const plan=points=>points.map(p=>hotelXY(...p));
const masonry='#d2bda0',chalk='#e2d6c0',bronze='#76716b',limestone='#e0d2b8';
const wall={w:masonry,g:'#576165',p:.91,f:3.4,c:3.8,b:0,k:0,u:0,l:0,t:.09,m:0,n:0,o:0};
// Podium levels are estimates. The survey maximum for each podium
// includes an adjoining tower. The pool footprints are the mapped ones.
export const kauDeck=[
  {pool:2549,i:42728,base:6.6,anchor:[42727,42728,9104,11732]},
  {pool:2550,i:31666,base:3.6,anchor:[31666,41227,40958]}
];
const david={...wall,w:'#d9cabc',g:'#426878',a:'#a9b0b1',c:3.78,p:.043,f:3.46,
  t:.04,s:.289,u:3,l:6.6,o:.135,m:8};
const atrium={...david,g:'#5f8f9d',w:'#cfc1ab',p:.025,s:.25,u:2};
const dan={...wall,w:'#dbcbaa',g:'#475761',a:'#988d7b',c:3.8,p:.37,f:3.42,
  t:.096,s:.165,u:2,l:7.4,o:.047,m:8};

// Six rising terrace strips on either side of the central spine. The
// diagonals follow the measured outside wings and leave the pool clear.
export function guestTerraces(){
  const blocks=[];
  for(const sign of [1,-1])for(let i=0;i<6;i++){
    const far=sign>0?61.1-i*2.38:5.98+i*3.25;
    const ends=sign>0?
      [[46.48,46.65],[79.84,46.49],[79.84+far-46.49,far],[46.48+far-46.65,far]]:
      [[40.75+25.15-far,far],[74.93+25.15-far,far],[74.93,25.31],[40.75,25.44]];
    const y=6.6+i*3.46;
    blocks.push({ring:plan(ends),y:[y,y+3.46],c:atrium,d:0});
  }
  return blocks;
}
export function kaufmannBlocks(T){
  const entry=(i,fields)=>{
    let r=T.towers.find(o=>o.i===i);
    if(!r)T.towers.push(r={i});
    Object.assign(r,fields,{shell:true,x:[]});
  };
  entry(42728,{h:6.6,fl:2,s:'plain',c:{...wall,w:'#baa795'},v:[{y:[0,6.6],d:0}]});
  entry(31666,{h:3.6,fl:1,s:'plain',c:{...wall,w:'#baae9c'},v:[{y:[0,3.6],d:0}]});
  entry(9104,{h:10.55,fl:1,s:'old',c:{...atrium,l:6.6,f:3.95},v:[{y:[6.6,10.55],d:0}]});
  entry(11732,{h:31.33,fl:8,s:'old',c:{...david,c:3.2,p:.45,f:3.92,l:6.6},w:true,
    v:[{y:[0,7],s:'plain',c:wall,d:0},{y:[7,29.1],d:0},{y:[29.1,31.33],c:wall,d:1.16}]});
  entry(42727,{h:77.83,fl:22,s:'old',c:david,w:false,
    v:[{y:[0,6.6],d:0,c:wall},{y:[6.6,75.8],d:0},
       {y:[75.8,77.83],c:{...wall,p:1,w:'#d8caba'},d:1.46},...guestTerraces()]});
  const upper=plan([[11,-53.45],[14.5,-55.8],[63.5,-55.8],[63.5,-63.6],
    [76.66,-63.6],[76.66,-34.2],[61.2,-34.2],[61.2,-41.3],[14.5,-41.3],[11,-43.9]]);
  entry(41227,{h:65.43,fl:18,s:'concO',c:dan,w:false,
    v:[{y:[0,7.4],s:'bandO',d:.49,c:{...david,l:0,f:3.7}},
      {ring:upper,y:[7.4,62.12],d:.98},
      {ring:plan([[58,-53],[75,-53],[75,-40],[58,-40]]),
        y:[61.14,65.43],d:1.17,c:{...wall,p:.96,w:chalk}}]});
}
export function hotelLevels(list){
  for(const {i,anchor} of kauDeck)for(const k of anchor){
    if(list[k]&&list[i])list[k].hl=list[i].hl||.0001;
  }
}

// One geometry per finish. Furniture and the water use exactly the
// same coordinate frame, height and terrain offset as their podium.
export function hotelFrame(kits,origin=hotelXY,angle=turn){
  const [K,G,W]=kits,courts=[];
  function paving(r,z,h,col,id){
    const start=K.P.length/3;
    prism(r,z,h,col);
    courts.push({start,end:K.P.length/3,id});
  }
  function label(g){
    const kind=new Uint8Array(g.attributes.position.count);
    for(const {start,end,id} of courts)kind.fill(id,start,end);
    g.setAttribute('aCourt',new Uint8BufferAttribute(kind,1));
    return g;
  }
  const point=(u,v,z)=>[...origin(u,v),z];
  const box=(u,v,z,w,d,h,col,a=0,Q=K)=>Q.box(...origin(u,v),z,w,d,h,angle+a,col);
  const cyl=(u,v,z,h,r,q,col,n=10)=>K.cyl(...origin(u,v),z,z+h,r,q,col,n);
  const bar=(a,b,w,h,col,Q=K)=>Q.bar(point(...a),point(...b),w,h,col);
  const prism=(r,z,h,col,Q=K)=>Q.prism(r.map(p=>origin(...p)),z,z+h,col);
  const face=(a,b,d,e,col,Q=K)=>Q.quad(point(...a),point(...b),point(...d),point(...e),Q.col(col));
  function rail(a,b,z,h=1.08){
    face([...a,z+.12],[...b,z+.12],[...b,z+h],[...a,z+h],'#93b7c1',G);
    bar([...a,z+h],[...b,z+h],.057,.055,bronze);
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/2.44);
    for(let i=0;i<=n;i++)box(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,z,.05,.05,h,bronze);
  }
  return {K,G,W,point,box,cyl,bar,prism,face,rail,paving,label};
}

// Continuous window bands above the terraced guest rooms. Add a broad
// glazed end to the angled block, plus the radial grille on the rotunda.
function davidExterior(F,low){
  const {K,box,rail,bar,cyl,prism,face,point}=F;
  const top=76.37;
  for(const v of guestTerraces()){
    const [a,b,d,e]=v.ring.map(hotelUV);
    const sign=a[1]>0&&a[1]<26?-1:1;
    const left=sign>0?e:a,right=sign>0?d:b,z=v.y[1];
    bar([...left,z-.2],[...right,z-.2],.35,.33,chalk);
    rail(left,right,z,.94);
    const size=right[0]-left[0];
    for(let j=1;j<7;j++){
      const u=left[0]+size*j/7;
      bar([u,left[1],z],[u-sign*1.95,left[1]-sign*1.95,z],.115,1.02,limestone);
    }
    if(!low)for(const j of [1,3,6]){
      const u=left[0]+size*(j-.46)/7-sign;
      box(u,left[1]-sign*1.2,z,.5,1.09,.29,'#847766',-sign*16);
    }
  }
  const a=[32.99,33.58],b=[46.92,47.48];
  for(let i=0;i<=20;i++){
    const z=6.6+i*3.46;
    if(i<7){
      const u=2.12-i*.29,r=[[a[0]-u,a[1]+u],[b[0]-u,b[1]+u],b,a];
      prism(r,z,.36,chalk);
      rail(r[0],r[1],z+.36,1.06);
    }else bar([...a,z],[...b,z],.43,.32,chalk);
    bar([40.87,25.48,z],[74.87,25.23,z],.34,.25,'#d6cabd');
    bar([46.92,47.48,z],[80.14,46.43,z],.34,.25,'#d6cabd');
  }
  for(let j=0;j<6;j++){
    const u=41.2+5.8*j;
    box(u,35.1,top,4.15,5,1.19,'#b9afa1');
    for(const k of [-1,1])cyl(u,35.1+k,top+1.18,.26,.85,.85,bronze,low?6:12);
  }
  for(const v of [21.09,45.55]){
    box(93.43,v,top,10.2,6.7,1.32,'#c1b4a3',(v<25?-44:44));
    box(93.43,v,top+1.32,10.45,6.95,.2,'#ede5d8',(v<25?-44:44));
  }
  // Pool-facing portal, shaded walk and glazing on the inland atrium.
  for(const v of [1.15,64.03]){
    const left=v<2?25.4:9.3;
    box(left+6.28,v,6.66,12.56,.51,.46,limestone);
  }
  box(42.9,55.5,6.66,2.2,13.1,3.81,'#748c90');
  box(42.52,55.42,10.44,4.26,13.75,.25,chalk);
  for(let i=0;i<6;i++)box(40.54,49.18+i*2.5,6.6,.22,.28,3.85,masonry);
  // The circular drum on the east is its own mapped building.
  const cx=139.78,cy=48.54;
  cyl(cx,cy,30.17,.49,12.25,12.25,'#656563',32);
  cyl(cx,cy,30.66,.53,4.97,5.17,'#c9bea7',24);
  const n=low?16:34;
  for(let i=0;i<n;i++){
    const t=i*2*Math.PI/n,co=Math.cos(t),sn=Math.sin(t);
    bar([cx+co*5,cy+sn*5,31.05],[cx+co*12.61,cy+sn*12.61,30.7],.135,.19,chalk);
  }
  // Above the loading yard, an inset glass lightwell on the eastern face.
  const p=[96.59,30.75],q=[96.68,36.31],r=[107.91,20.15],t=[108.35,47.59];
  face([...r,6.67],[...t,6.67],[...q,25.6],[...p,25.6],'#58737a');
  for(let i=0;i<6;i++){
    const f=i/5;
    const pick=(a,b)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
    K.bar(point(...pick(r,t),6.69),point(...pick(p,q),25.61),.16,.21,chalk);
  }
  // The lift well walls close the two sides. Transoms split the glazed
  // slope into floors, with divisions following the taper of the opening.
  for (const [u,v] of [[r,p],[t,q]]){
    const a=point(...u,6.67),b=point(...v,6.67),d=point(...v,25.6);
    K.tri(a,b,d,K.col('#52727b'));
  }
  if(!low)for(let i=1;i<9;i++){
    const f=i/9,z=6.68+f*18.93;
    const roofAt=(a,b)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,z];
    bar(roofAt(r,p),roofAt(t,q),.109,.119,bronze);
  }
  // White parking marks read on the eastern roof in the local ortho.
  // Keep the service aisle, rotunda and ambulance approach clear.
  const yard=[[95.64,6.28],[140.35,6.28],[149.16,39.64],[144.57,36.23],
    [139.75,35.11],[135.56,35.6],[131.33,37.85],[128.01,41.88],[126.5,47.04],
    [126.99,52.03],[128.69,56.09],[133.72,60.78],[96.25,60.78],[108.72,47.76],[108.44,20.25]];
  prism(yard,6.575,.093,'#969288');
  const stripe=(x,y,u,v,w=.085)=>bar([x,y,6.664],[u,v,6.664],w,.017,'#e0d8c6');
  for(const [x,y,n,d] of [[99.62,7.1,16,4.69],[115.49,18.76,7,4.88],[115.49,23.64,7,4.87],[118.03,35.51,3,4.76]]){
    for(let j=0;j<=n;j++)stripe(x+j*2.516,y,x+j*2.516,y+d);
    stripe(x,y,x+n*2.516,y);
    stripe(x,y+d,x+n*2.516,y+d);
  }
  for(let j=0;j<8;j++){
    const v=16.34+2.51*j,u=142.75+.286*(v-16.34);
    stripe(u,v,u-4.71,v+1.33);
  }
  for(const v of [14.69,31.95,43.42]){
    const u=v<20?120:124.8;
    stripe(u-1.18,v,u+1.21,v,.187);
    stripe(u+.34,v+.48,u+1.22,v,.17);
    stripe(u+.34,v-.48,u+1.22,v,.17);
  }
  for(const [a,b] of [[[110.74,5.89],[140.64,5.89]],[[140.64,5.89],[151.14,42.34]],
     [[97.18,61.14],[136.45,61.14]]])bar([...a,6.55],[...b,6.55],.23,.92,limestone);

}

// A run of triangular bay windows between projecting stone fins. The
// sill, cheek and rail have actual depth from both street and sea.
function danExterior(F,low){
  const {prism,box,face,bar,G,cyl}=F;
  const stone='#d4c3a3',light='#eadbc0';
  function chain(x,y,dx,dy,n){
    const w=Math.hypot(dx,dy),nx=dy/w,ny=-dx/w;
    const ob=(u,r)=>[x+dx*u+nx*r,y+dy*u+ny*r];
    for(let i=0;i<n;i++){
      const a=ob(i-.016,-.17),b=ob(i+.99,-.17),e=ob(i+.31,1.931),d=ob(i+1,1.06);
      prism([a,e,ob(i+.39,1.931),ob(i+.25,-.11)],7.34,54.49,stone);
      prism([a,b,d,e],61.15,2.28,stone);
      for(let j=0;j<16;j++){
        const z=7.4+j*3.42;
        const l=ob(i+.32,-.11),r=ob(i+.99,-.11);
        face([...l,z+.24],[...r,z+.24],[...d,z+.24],[...e,z+.24],light);
        face([...e,z],[...d,z],[...d,z+.24],[...e,z+.24],stone);
        face([...d,z],[...r,z],[...r,z+.24],[...d,z+.24],stone);
        face([...e,z+.24],[...d,z+.24],[...d,z+1.15],[...e,z+1.15],'#707c83',G);
        if(!low){
          face([...r,z+.24],[...d,z+.24],[...d,z+1.15],[...r,z+1.15],'#76838a',G);
          face([...e,z+1.15],[...d,z+1.15],[...d,z+1.23],[...e,z+1.23],bronze);
          face([...l,z],[...r,z],[...d,z],[...e,z],'#b5a995');
        }
      }
    }
  }
  chain(60.31,-41.3,-3.81,0,11);
  chain(18.33,-55.8,3.81,0,11);
  chain(76.38,-34.2,-3.75,0,4);
  box(15.86,-40.98,7.33,4.42,.7,54.86,stone);
  box(61.36,-38,7.33,.43,7.08,54.91,stone);
  box(21.45,-48.52,61.14,10.04,11.89,1.79,'#b7a990');
  box(15.24,-48.22,61.04,3.6,5.08,3.12,chalk);
  for(let i=0;i<7;i++)box(16.32+i*.16,-48.22,64.16,.05,.04,.3+i*.14,bronze);
  bar([27.62,-48.4,61.16],[59.08,-48.4,61.16],.68,.64,'#888885');
  for(let i=0;i<6;i++){
    const v=-49.5+i%2*4.17,u=61.57+Math.floor(i/2)*4.14;
    box(u,v,64.25,3.27,3.33,.72,'#aaa398');
    cyl(u,v,64.97,.26,1.19,1.19,'#6c7370',12);
  }
  box(41.5,-37.99,6.91,34.6,4.5,.49,limestone);
  for(let i=0;i<8;i++)cyl(25.7+4.49*i,-36.29,3.66,3.28,.17,.17,limestone);
}


export function hotelDetails({Kit,list,areas,lowq,seat}){
  const kits=[new Kit(),new Kit(),new Kit()],lifts=[[],[],[]];
  const frame=hotelFrame(kits);
  for(const {i,pool,base} of kauDeck){
    const r=areas[pool]?.r[0],b=list[i];
    if(!b?.tw||!r)continue;
    const water=[];
    for(let j=0;j<r.length;j+=2)water.push(hotelUV([r[j],r[j+1]]));
    const north=i===42728;
    if(north)davidExterior(frame,lowq);
    else danExterior(frame,lowq);
    terraceFurniture(frame,water,base,north,lowq);
    for(let j=0;j<kits.length;j++){
      while(lifts[j].length<kits[j].P.length/3)lifts[j].push(b.hl||.0001);
    }
  }
  return kits.map((k,i)=>seat(i?k.geometry():frame.label(k.geometry()),lifts[i]));
}
