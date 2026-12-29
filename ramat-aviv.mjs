// Beit Tsuri 2 and 4, at KKL. Outlines and floor counts from the municipal
// building survey. Use the DSM peaks for the tops of the equipment rooms,
// not as the height of the entire facade. Details of the two street corners
// follow the 2016 view from KKL and the 2022 orthophoto. Rear bays, roofs,
// plant layout, stone profiles and the fit within each floor are inferred.
export const KKL=[
  {i:44566,name:'בית צורי 2',floors:11,h:39.38,lobby:3.72,pitch:3.17,
    south:-9.02,north:19.8,east:17.43,join:-5.73,retreat:2.46},
  {i:40117,name:'בית צורי 4',floors:8,h:30.07,lobby:3.65,pitch:3.12,
    south:-11.05,north:4.57,east:12.35,join:-5.16,retreat:1.92},
];
const angle=-8, a=angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
const rel=([x,y])=>[x*c-y*s,x*s+y*c];
const top=q=>q.lobby+(q.floors-1)*q.pitch;
const ivory='#f3f1eb', sill='#fcf9ef', zinc='#c4c6c5', graphite='#36373a';
const blank={p:.94,m:128,w:ivory,s:0,t:0,o:0};
const dark={g:'#324952',w:graphite,a:'#303139',m:13,
  c:3.63,p:.05,s:.043,t:.041,z:.12,l:0,u:3,o:0};
const white={...dark,w:ivory,g:'#2f343c',a:'#626569',m:4,p:.7,c:2.32,s:.18,t:.18,u:1};
const lounge={...dark,a:'#191c20',g:'#334b52',m:9,s:.03,c:3.32,u:2};

function wall(q){
  const {south:y,north:v,east:u,join:x}=q;
  return (q.i===44566 ?
    [[x,y],[ -2.42,y],[-1.93,-3.6],[.72,-3.72],[.54,-7],[u,-7],
      [u,v-2.28],[u-2.74,v-2.28],[u-2.74,v],[x,v]]:
    [[x,y],[u,y],[u,6.31],[3.69,6.31],[3.46,v],[x,v]]).map(rel);
}
// Keep the continuous glazed corners inside the surveyed balcony edges.
function curtain(q,inset){
  const {south:y,north:v,join:x}=q;
  const p=-15.97+inset;
  return [[p,y+.48],[x,y+.48],[x,v-.33],[p,v-.33],
    [p,v-4.72],[p-.88,v-4.72],[p,y+5.62],[p,y+4.73]].map(rel);
}
export function ramatBlocks(T){
  for(const q of KKL){
    const {i,h,floors,lobby:l,pitch:f,join:x,north:v,south:y,east:u}=q;
    const z=top(q),d=z-f, core=rel([x+(u-x)*.44,(v+y)*.5]),high=rel([.2,(v+y)*.5+.7]);
    const volume=(p,a,b,style)=>({p,y:[a,b],d:0,c:style});
    const panels=[
      volume(curtain(q,3.25),0,l,{...lounge,f:l}),
      volume(wall(q),0,l,{...white,p:.52,f:l}),
      volume(curtain(q,q.retreat),l,d,{...dark,f}),
      volume(wall(q),l,d,{...white,f}),
      {b:[...core,u-x-3.2,v-y-3.84,angle],y:[d,z],c:{...white,f,p:.42},d:0},
      {b:[...rel([x-2.81,(v+y)*.5]),5.82,v-y-5.1,angle],y:[d,z-.07],c:{...dark,f},d:0},
      {b:[...high,7.48,6.13,angle],y:[z,h],c:{...blank,w:'#deddd8'},d:.34},
    ];
    const row=T.towers.find(r=>r.i===i);
    const record={i,n:q.name,y:2015,h,fl:floors,shell:true,c:white,v:panels};
    if(row)Object.assign(row,record);else T.towers.push(record);
  }
}
export const fountain={x:407.6,y:3867.25,r:3.93};
export function atFountain(x,y,r=0){
  return Math.abs(x-fountain.x)<fountain.r+r &&
    Math.hypot(x-fountain.x,y-fountain.y)<fountain.r+r;
}

function terraces(q,b,kits,low,frameOf){
  const {box,rail,plant}=frameOf(b,angle,...kits);
  const {south:y,north:v,east:u,join:x,floors:n,lobby:l,pitch:f}=q;
  const z=top(q), end=-15.97, w=x-end, deep=v-y;
  const shelf=(x0,x1,y0,y1,z,h,col)=>box((x0+x1)*.5,(y0+y1)*.5,z,x1-x0,y1-y0,h,col);
  for(let k=0;k<n-1;k++){
    const h=l+k*f, kTop=k===n-2;
    // Clean soffits below the cantilevers, a shadow line above each lip.
    shelf(end-.14,x+.05,y-.07,v+.08,h-.3,.3,sill);
    if(q.i===44566)shelf(.58,u+.05,-7.07,-6.94,h-.15,.123,ivory);
    else shelf(x+.1,u+.05,y-.072,y+.04,h-.15,.123,ivory);
    if(q.i===44566){
      const by=v-1.95;
      shelf(u-2.86,u+.08,by-.37,v+.06,h-.27,.27,sill);
      rail(u,by,u,v,h,1.07,!low);
      rail(u,v,u-2.73,v,h,1.07,!low);
    }
    const west=end+.08;
    for(const [a,b] of [[y+.08,y+5.5],[v-4.71,v-.08]]){
      rail(west,a,west,b,h,1.12,!low);
      rail(west,a,west+(kTop?4:q.retreat),a,h,1.12,!low);
      rail(west,b,west+(kTop?4:q.retreat),b,h,1.12,!low);
      if(low)continue;
      for(let j=1;j<4;j++)box(west,a+(b-a)*j/4,h,.029,.029,1.12,zinc);
      if((k+(a>y+3?1:0))%3===0){
        box(west+.81,a+1,h,.62,1.41,.26,'#7b766c');
        box(west+.81,a+1,h+.26,.62,1.41,.13,'#d4d0c9');
        box(west+1.1,a+1,h+.35,.09,1.41,.31,'#b6b6b4');
      }
    }
    if(kTop){
      rail(end+.06,y+.11,u-.1,y+.11,h,1.14,!low);
      rail(end+.06,y+5.52,end+.06,v-4.73,h,1.14,!low);
      shelf(x,u,q.i===44566?-7:y,v,h-.24,.24,sill);
    }
    if(!low){
      const front=q.i===44566?-7:y;
      // Flush dark window frames on the white cores. Recessed vertical
      // joints run continuously between panels of the stone cladding.
      for(let i=q.i===44566?3:x+3;i<u-.6;i+=3.07)box(i,front-.014,h,.018,.022,f-.02,'#cdcac5');
      for(let j=0;j<4;j++)box(x-(j+.5)*w/5,y+.444,h,.061,.081,f-.18,graphite);
    }
  }
  const pent=z-f;
  box(-12.74,(v+y)/2,pent+f-.11,4.35,deep-2.32,.19,ivory);
  box(x+(u-x)*.44,(y+v)/2,z-.11,u-x-2.74,deep-3.32,.26,sill);
  for(let k=0;k<3;k++){
    const by=y+2.03+(deep-4.06)*k/2;
    box(-14.72,by,pent,.11,.11,f-.04,ivory);
  }
  for(const py of [y+2.53,v-2.41]){
    box(-14.29,py,0,.47,.47,l-.22,ivory);
  }
  box(-12.24,y+.67,0,.33,.29,l-.19,graphite);
  if(low)return;
  for(let k=0;k<6;k++)box(-12.57,y+2.2+.93*k,z+.12,4.68,.09,.113,zinc);
  const hx=x+(u-x)*.44;
  for(const side of [-1,1]){
    const py=(v+y)*.5+side*(deep*.5-1.82);
    box(hx,py,z+.15,u-x-3.03,.22,.64,ivory);
    box(hx,py,z+.79,u-x-2.84,.31,.079,sill);
  }
  plant(u-5.2,(y+v)/2,z+.15,3.12,1.48,1.04);
  for(let i=0;i<4;i++)plant(-7.84,(y+v)/2+(i-1.5)*1.94,z-.065,1.94,1.32,.71);
}

function stone(B,x,y,z,w,d,h,angle,colour,low){
  const rings=low?6:14,sides=low?12:24,tint=B.col(colour),u=Math.cos(angle),v=Math.sin(angle);
  const p=(t,a)=>{
    const f=(t/rings-.5)*Math.PI,k=2*Math.PI*a/sides;
    const m=Math.pow(Math.cos(f),.86);
    const px=Math.cos(k)*w*m,py=Math.sin(k)*d*m;
    return [x+u*px-v*py,y+v*px+u*py,z+h*Math.sin(f)+.064*px];
  };
  for(let i=0;i<rings;i++)for(let j=0;j<sides;j++)
    B.quad(p(i,j),p(i,j+1),p(i+1,j+1),p(i+1,j),tint);
}
function court([solid,,pool],low){
  const {x,y,r}=fountain,n=low?24:52;
  solid.cyl(x,y,-.18,.24,r,r,'#9c9488',n);
  solid.cyl(x,y,.239,.34,r+.06,r+.06,'#c3bbab',n);
  pool.cyl(x,y,.341,.36,r-.23,r-.23,'#23515b',n);
  stone(solid,x,y,1.06,2.46,1.12,.81,-.99,'#767875',low);
  stone(solid,x+.13,y-.13,2.39,2.19,1.01,.69,-.95,'#d7b598',low);
  if(!low)for(let k=0;k<14;k++){
    const a=2*Math.PI*k/14;
    solid.cyl(x+Math.cos(a)*2.93,y+Math.sin(a)*2.93,.344,.395,.083,.071,zinc,7);
  }
}

export function ramatDetails({list,lowq,Kit,frameOf,terrain,seat}){
  const kits=[new Kit(),new Kit(),new Kit()],lifts=[[],[],[]];
  function mark(h){
    for(let j=0;j<kits.length;j++){
      const a=lifts[j],n=kits[j].P.length/3;
      while(a.length<n)a.push(h);
    }
  }
  for(const q of KKL){
    const b=list[q.i]; if(!b?.tw)continue;
    terraces(q,b,kits,lowq,frameOf);
    mark(b.hl||0);
  }
  court(kits,lowq);
  mark(terrain(fountain.x,fountain.y));
  return kits.map((k,j)=>seat(k.geometry(),lifts[j]));
}
