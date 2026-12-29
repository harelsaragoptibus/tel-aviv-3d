// Three survey records overlap at Allenby 1. OSM 87700339 and the parts
// of 491273220 describe one stepped complex, split here into its three
// selectable municipal entries. Axes follow its 3.2 m bays. The screened
// ends, south flight of terraces and pool furniture are photo estimates.
const a=-17*Math.PI/180;
const c=Math.cos(a), s=Math.sin(a);
const origin=[-2603.9375,-1489.625];
export const operaXY=([u,v])=>[origin[0]+u*c-v*s,origin[1]+u*s+v*c];
const west=-33.5, east=28.94, front=-6.14, north=11.55;
const rise=3.2, westEdge=i=>west+3.2*i, southEdge=i=>-37.82+3.22*i;
const glaze={w:'#535354',a:'#97a9ad',g:'#223947',p:.045,s:.055,t:.038,u:2,f:3.2,c:3.1,m:8,l:.05};
const stone={w:'#dfdcd6',a:'#ccc6b6',g:'#46525c',p:.409,s:.214,t:.152,u:2,f:3.2,c:3.19,l:.02,m:12};
const blue='#304354',ivory='#efede7',slate='#52606a';

function volume(r,z,h,skin,change,d=0){
  return {ring:r.map(operaXY),y:[z,h],s:skin,c:change,d};
}
function plate(l,b,r,t,z,h,skin='operaT',change=stone,d=0){
  return volume([[l,b],[r,b],[r,t],[l,t]],z,h,skin,change,d);
}
export function operaBlocks(T){
  const tower=T.towers.find(t=>t.i===42729);
  if(!tower)return;
  // Do not draw the other record's tower parts through the pool deck.
  // Lower floors follow the angled plaza, including the recessed entrance.
  const foot=[[-39,-23.8],[-32.9,-30],[-27.1,-24.4],[-19,-32.8],[-24.8,-38.3],
              [-17.4,-46],[east,-46],[east,north],[-39,north]];
  const mid=[[-36.3,-20],[-29.7,-26.8],[-35.9,-32.7],[-27.7,-41.2],[-21.3,-34.9],
             [-14.4,-42],[east,-42],[east,north],[-36.3,north]];
  const deck=[[west,-18],[-13.6,-38.1],[east,-38.1],[east,north],[west,north]];
  const add=r=>{
    const rec=T.towers.find(x=>x.i===r.i);
    if(rec)Object.assign(rec,r);
    else T.towers.push(r);
  };
  add({i:42443,h:14,n:'Opera arcade',fl:3,s:'operaP',shell:true,v:[
    volume(foot,0,4.7,'operaP',{...glaze,f:4.72}),
    volume(mid,4.7,9.3,'operaP',{f:4.6,p:.36}),
    volume(deck,9.3,14,'operaP',{f:4.7,p:.32},.72)
  ]});
  // An inset glazed wall in the re-entrant angle. Leave a full open bay
  // between the corner balcony and the south side of the main slab.
  const corner=(x,l,h)=>volume([
    [west,-2.83],[-30.24,-2.83],[-30.24,front],[x,front],[x,-1.64],
    [13,-1.64],[13,front],[east,front],[east,north],[west,north]
  ],l,h,'operaT',stone);
  const v=[corner(-5.23,14,33.2),
    plate(-5.23,front+.21,12.97,-1.63,14,33.2,'blue',glaze)];
  for(let i=0;i<3;i++){
    const z=33.2+i*rise, x=-5.23+3.2*(i+1);
    v.push(corner(x,z,z+rise),plate(x,front+.21,12.97,-1.63,z,z+rise,'blue',glaze));
  }
  for(let i=1;i<=8;i++){
    const z=42.8+(i-1)*rise, l=westEdge(i);
    const p=plate(l,front,east,north,z,z+rise);
    p.f=[[287,17,'blue',glaze]];
    v.push(p);
  }
  const crown=plate(-.99,front,east,north,68.4,78,'operaT',
    {...stone,c:3.36,p:.47,f:9.57,t:.09,s:.08,u:1,m:0},.6);
  crown.f=[[287,17,'blue',glaze]];
  v.push(crown,plate(.9,-2.2,18.3,6.77,77.4,82,'louvre',{w:'#c8b9a0',m:128,p:.9},.23));
  // A vp binding uses the old single rectangular box on this entry.
  delete tower.vp;
  Object.assign(tower,{h:82,fl:23,v,shell:true});
  const wing=[plate(13, southEdge(0),east,front,14,20.4,'operaP',{...glaze,f:3.19})];
  for(let i=0;i<7;i++){
    const z=20.4+i*rise;
    const p=plate(13,southEdge(i+1),east,front,z,z+rise);
    p.f=[[197,17,'blue',glaze]];
    wing.push(p);
  }
  add({i:41183,h:42.8,n:'Southern terraces',fl:12,s:'operaT',shell:true,v:wing});
}

function terrace({box,rail},low,side,x,z){
  // The two perpendicular flights have a solid fascia and slim blue
  // recessed glazing. Keep air between the slabs, also on the phone.
  const place=(a,b,h,w,d,k,t)=>side?box(b,a,h,d,w,k,t):box(a,b,h,w,d,k,t);
  const screen=(a,b,c,d,z)=>side?rail(b,a,d,c,z,1.18,!low):rail(a,b,c,d,z,1.18,!low);
  const l=side?12.93:front-.12, r=side?east+.1:north+.14, y=(l+r)*.5;
  place(x+1.57,y,z-.28,3.47,r-l,.31,ivory);
  place(x-.061,y,z+.021,.25,r-l,1.06,ivory);
  place(x-.052,y,z+1.08,.18,r-l,.1,slate);
  for(const b of [l+.1,r-.1])screen(x,b,x+3.19,b,z+.02);
  // Pale awnings over the darker terrace beds. A gap in each screen
  // leaves room for the stair access and furniture.
  place(x+1.62,y,z+.031,3.02,r-l-.33,.038,'#ad9983');
  place(x+1.56,y,z+.068,2.56,2.52,.075,'#6c6e6d');
  for(const j of [-1,1]){
    const v=y+(side?3.61:4.05)*j;
    place(x+1.63,v,z+2.25,2.48,4.83,.145,(z>55?ivory:'#bbc4c4'));
    place(x+1.77,v,z+2.381,2.47,4.63,.053,side?'#596573':'#747d86');
    place(x+.48,v-j*2.22,z+.03,.14,.16,2.28,slate);
    if(!low)place(x+.48,v+j*2.22,z+.03,.14,.16,2.28,slate);
  }
  if(!low) {
    for(const j of [1,2]){
      const v=y+(j===1?-4.79:4.79);
      place(x+1.59,v,z+.075,.61,1.67,.36,blue);
      place(x+1.63,v,z+.432,.68,1.72,.13,j===1?'#ede6d1':'#a2afb4');
    }
  }
}
export function operaDetails(list,kits,low,frameOf,furnish) {
  if(!list[42729])return;
  const frame=frameOf(list[42729],-17,...kits);
  const {box,xy,rail,plant,pool}=frame;
  const [kit,glass]=kits;
  const path=(u,v,h)=>[...xy(u,v),h];
  for(let i=0;i<8;i++)terrace(frame,low,false,westEdge(i),42.8+i*rise);
  for(let i=0;i<7;i++)terrace(frame,low,true,southEdge(i),20.4+i*rise);
  for(let i=0;i<=8;i++){
    const z=14+i*rise;
    box(-31.84,-4.51,z-.25,3.3,3.24,.28,ivory);
    rail(-33.44,-6.04,-33.44,-2.82,z+.04,1.12,!low);
    rail(-33.44,-6.04,-30.15,-6.04,z+.04,1.12,!low);
  }
  // Two penthouse loggias and the full-width canopy at the head.
  for(let i=0;i<3;i++){
    const z=68.4+i*rise;
    box(-6.18,2.7,z-.25,3.46,17.9,.28,ivory);
    box(-7.8,2.7,z+.01,.21,17.88,1.01,ivory);
    for(const y of [front,north])rail(-7.89,y,-4.55,y,z+.04,1.09,!low);
  }
  for(const z of [68.4,71.6,74.8,78]){
    box(-2.69,2.7,z-.27,3.89,17.73,.29,ivory);
    if(z<78)rail(-4.52,front,-4.52,north,z+.02,1.11,!low);
  }
  box(-6.19,2.71,77.64,3.52,17.96,.35,ivory);
  box(-7.79,2.71,78,.21,17.97,.86,ivory);
  box(-4.55,2.71,78,6.37,17.63,.07,'#b8ae99');
  for(const p of [front,north]){
    box(12.01,p,77.69,33.87,.22,1.16,ivory);
    for(let i=0;i<4;i++)box(-.98+i*8.93,p,78.58,.17,.31,.62,slate);
  }
  for(let i=0;i<5;i++)plant(24.27,-3.78+3.17*i,77.46,5.32,1.61,.87);
  for(let i=0;i<4;i++)plant(1.86+i*4.6,9.01,77.46,3.72,1.93,1.12);
  box(9.58,2.29,81.82,16.88,8.38,.09,'#b29f8c');
  if(!low){
    for(let i=0;i<4;i++)box(18.14,2.31+i*.66,81.95,3.42,.24,.19,slate);
    for(const x of [3.83,11.12,14.31])plant(x,-3.98,77.49,2.86,1.57,.66);
  }
  // Swimming terrace and pyramid skylight over the shopping arcade.
  const z=13.35;
  kit.prism([[-22.46,-26.9],[-15.68,-33.62],[10.11,-33.62],[10.11,-6.65],[-22.46,-6.65]].map(operaXY),
      z,z+.12,'#8d8274');
  pool(-7.94,-12.25,z+.12,20.86,8.64);
  const ax=-6.54,ay=-21.88;
  box(ax,ay,z+.119,9.69,9.27,.47,'#485359');
  const apex=path(ax,ay,z+4.82);
  const ring=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>path(ax+x*4.7,ay+y*4.5,z+.57));
  for(let i=0;i<4;i++){
    const l=ring[i],r=ring[(i+1)%4];
    glass.tri(l,r,apex,[.051,.149,.236]);
    kit.bar(l,apex,.13,.14,slate);
    if(!low)for(let j=1;j<=3;j++)kit.bar(l.map((x,k)=>x+(r[k]-x)*j/4),apex,.058,.069,blue);
  }
  for(let i=0;i<4;i++)furnish(frame,kit,low,-15.85+i*5.75,-30.84,z+.15,i*2,true);
  for(let i=0;i<3;i++)furnish(frame,kit,low,6.7,-11.24-i*5.25,z+.15,i+1);
  for(const y of [-11.27,-17.95])furnish(frame,kit,low,-21.66,y,z+.15,2);
  if(!low){
    for(let k=0;k<3;k++)box(-7.94,-14.48+2.16*k,z+.31,20.78,.075,.015,'#254a62');
    for(const [x,y] of [[-19.94,-24.88],[-15.46,-25.82],[8,-28.59]]){
      box(x,y,z+.13,1.65,1.51,.48,ivory);
      kit.cyl(...xy(x,y),z+.58,z+1.12,.84,.68,'#55683c',8);
    }
  }
}
