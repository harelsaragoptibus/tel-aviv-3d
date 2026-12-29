// Geula 14–18 and Beit Migdalor. The former is one municipal footprint,
// including the ground-floor connection, but two unequal residential wings.
// The east height follows the surface model, the west is inferred using the
// published storey counts. Local dimensions are in metres.
const pale = '#efece6', grey = '#515560', dark = '#393a40', ivory = '#e8e0cf';
const at = (a,x,y) => [x*Math.cos(a)-y*Math.sin(a), x*Math.sin(a)+y*Math.cos(a)];
const turn = -17*Math.PI/180;
export const GEULA=[
  {u:-21.58,v:1.02,w:21.52,d:20.46,floors:10},
  {u:9.55,v:.54,w:22.21,d:20.03,floors:14}
];
const glass = { g:'#4b6175',a:grey,w:'#6e7076',m:15,c:3.6,p:.18,s:.073,t:.056,
  l:5.2,f:3.54,b:0,k:0,o:0,u:3,z:.16 };
const blank = {p:.94,m:128,w:'#e4ded1',k:0,b:0,o:0,l:0,s:.24,t:.12};
const residence = q => 5.2+glass.f*(q.floors-1);
const lobby = {s:'bandO',c:{...glass,l:4.9,f:4.9,p:.068,t:.03,s:.045,w:dark},y:[0,5.2],d:0};

export function centreWings(T, cornerFloor) {
  const geula = T.towers.find(r=>r.i===37879);
  if(geula){
    Object.assign(geula,{n:'Geula 14–18',shell:true,fl:14,h:54.2,c:glass,v:[lobby]});
    for(const q of GEULA) {
      const [x,y]=at(turn,q.u,q.v), roof=residence(q);
      const p=cornerFloor(q.w-.75,q.d-.75,2.82,-17).map(([u,v])=>[u+x,v+y]);
      geula.v.push({p,y:[5.2,roof],d:0,
        f:[[107,22,'white',{p:.46,c:3.24,u:1}],[287,22,'white',{p:.092,c:4.9,u:3}]]});
      geula.v.push({b:[x,y,5.65,5.86,-17],y:[roof,roof+2.96],d:.2,c:blank});
    }
  }
  migdalor(T.towers.find(r=>r.i===19875));
}

function migdalor(r) {
  if(!r) return;
  // The office wing folds in plan, facing two streets. The lower floors
  // project past the glazed lobby. A sloped transfer slab carries the upper
  // ten recessed window bands above the gap in the middle.
  const plate=[[6,-23],[-21.5,-14.5],[-14,8],[-17,25],[6.8,32.25],
    [12.85,7],[13.05,1.1],[9.4,-20.15],[8,-22.48]].reverse();
  const scale=r=>plate.map(([x,y])=>[x*r,y*r]);
  const base={...glass,w:'#c8bbac',g:'#45555e',p:.115,s:.21,t:.075,c:3.8,u:3,
    l:4.2,f:3.95,b:0,m:8};
  const band={...base,w:ivory,g:'#4a4b49',a:'#b7b2a9',m:0,
    l:1.27,f:3.56,p:.088,s:.33,t:.13,c:3.25,u:2};
  Object.assign(r,{h:72,fl:16,shell:true,c:base,
    v:[
      {in:.9,y:[0,4.2],d:0},
      {in:.74,y:[4.2,16.05],d:.16},
      {p:scale(.88),y:[15.89,23.6],c:{...band,p:.18,s:.39,t:.27,f:3.85},d:0},
      {p:scale(.88),t:plate,y:[23.6,26.43],c:blank,d:0},
      {p:plate,y:[26.43,29.75],c:blank,d:0},
      {p:plate,y:[29.75,65.35],c:band,d:0},
      {p:plate,y:[65.35,70.53],c:{...blank,w:ivory},d:1.06},
      {b:[-2.9,14.6,12.6,15.35,16],y:[69.45,71.96],c:{...blank,w:'#8a8580'},d:.35},
    ],x:[]});
  for(let i=1;i<=3;i++)r.x.push(['ring',1,4.12+i*3.95-1.35,1.39,1.22,1.38,'#cfc3b1']);
  for(let i=0;i<=10;i++)r.x.push(['ring',5,29.75+i*band.f-.14,.45,.48,.56,pale]);
  r.x.push(['ring',6,70.51,.22,.14,.45,pale],
    ['cyl',-2,17,71.6,73.51,.34,.29,grey,8],['mast',-2,17,73.39,78.4,.081,'#838485']);
  for(let i=0;i<5;i++){
    r.x.push(['box',-6+i*2.78,-6.6-i*.42,69.485,2.35,2.42,1.39,-17,'#a8a7a4']);
    r.x.push(['cyl',-6+i*2.78,-6.6-i*.42,70.86,70.97,.82,.82,dark,8]);
  }
}


export function geulaDetails(b,kits,low,frameOf) {
  for(const q of GEULA) {
    const [x,y]=at(turn,q.u,q.v);
    const {box,rail,pool,plant}=frameOf({cx:b.cx+x,cy:b.cy+y},-17,...kits);
    const w=q.w/2,d=q.d/2,roof=residence(q);
    // Ground glazing has dark joints and projecting piers. A pair of
    // stacked floors fits between each set of precast white frames.
    for(const u of [-.98,-.45,0,.45,.98])box(u*w,d+.31,-.12,.44,.49,5.38,dark);
    for(let i=0;i<q.floors;i++){
      const z=5.2+i*glass.f,even=i%2===0;
      box(0,0,z-.33,q.w+.45,q.d+.45,.35,even?pale:dark);
      if(i===q.floors-1)continue;
      for(const side of [-1,1]){
        if(even){
          const dz=glass.f*Math.min(2,q.floors-1-i);
          for(const k of [-1,1]){
            const u=k*(w-(k*side===1?4.5:3.4));
            box(u,side*(d+.03),z,.53,.36,dz,pale);
            box(side*(w+.03),k*(d-3.48),z,.32,.55,dz,pale);
          }
          box((i%4===0?1:-1)*1.85,side*(d+.06),z,.5,.29,dz,pale);
        }
        for(const corner of [-1,1]){
          const A=(w+.16)*corner,B=(d+.16)*side;
          rail(A,B,A-3.49*corner,B,z+.028,1.04,!low);
          rail(A,B,A,B-3.49*side,z+.028,1.04,!low);
        }
        if(!low) {
          const u=i%4===0 || i%4===1 ? -1.68:1.68;
          box(u,side*(d-.29),z,2.32,.24,glass.f-.31,grey);
          box(side*(w-.29),1.8,z,.25,2.5,glass.f-.31,grey);
        }
      }
    }
    for(const side of [-1,1]){
      box(0,side*(d-.19),roof+.02,q.w,.21,.47,pale);
      box(side*(w-.105),0,roof+.02,.21,q.d-.58,.47,pale);
      // Narrow, dark collectors visible in the municipal orthophoto.
      for(let i=0;i<3;i++) {
        const y=side*(4.28+i*1.76);
        box(w-4.67,y,roof+.02,7.17,1.61,.28,'#969d9f');
        for(let j=0;j<5;j++)box(w-7.5+j*1.41,y,roof+.3,1.36,1.51,.046,'#334652');
      }
    }
    plant(-.27,.71,roof+2.77,4.18,1.73,.33);
    if(q.floors===10){
      for(const side of [-1,1]) {
        pool(-3.75,side*6.34,roof+.025,3.26,5.31);
        box(-7.42,side*6.32,roof+.023,3.56,5.31,.093,'#cba37c');
      }
    }else{
      for(const s of [-1,1]){
        box(-4.5,s*(d-.38),roof+3.12,11.42,.33,.32,pale);
        for(const u of [-w+1,-3.2])box(u,s*(d-.58),roof+.02,.35,.36,3.57,pale);
      }
      for(let i=0;i<=(low?12:32);i++)box(-w+.86+i*7.64/(low?12:32),0,roof+3.31,low?.29:.125,q.d-.49,.23,pale);
      for(const u of [-w+.85,-2.71])box(u,0,roof+3.43,.33,q.d-.29,.16,pale);
    }
  }
}
