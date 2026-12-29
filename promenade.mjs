// Local axes on the main hotel footprint. These four GIS outlines are
// separate records, including the link and the hotel pool terrace. Retain
// separate picking and terrain anchors for each one.
const a=-17*Math.PI/180;
const delta=(x,y)=>[x*Math.cos(a)-y*Math.sin(a), x*Math.sin(a)+y*Math.cos(a)];
const suite={g:'#467287',w:'#f3f0e8',a:'#a7b9bd',f:3.4,c:3.2,p:.109,
  s:.098,t:.063,k:0,b:0,l:5.8,o:.12,u:3,m:8,z:.36};
const lobby={...suite,w:'#898c8e',g:'#3c6577',p:.032,c:4.3,f:4.7,s:.044,t:.042,l:4.75,u:2};
const white='#eeede7', stone='#cebca6';

export const PROM = { x:-2584.125, y:-1441.125, angle:-17, top:134.6 };
export function promenadeBlocks(T) {
  const hotel=T.towers.find(r=>r.i===40960);
  if(!hotel) return;
  const slab=(u,v,w,d) => [...delta(u,v),w,d,PROM.angle];
  Object.assign(hotel,{c:suite,fl:34,shell:true,
    v:[
      {y:[0,11.02],d:0,c:lobby},
      {y:[11.02,70.4],d:0,c:{l:.54,f:3.49},
        f:[[287,19,'white',{c:4.17,p:.154}],[17,24,'white',{p:.075,c:2.46}]]},
      {b:slab(1.66,0,22.74,26.04),y:[70.4,83.24],d:0,c:{p:.08,c:4.18,f:4.28,l:1.92}},
      {y:[83.24,109.0],d:0,c:{f:3.68,l:2.28,p:.115,c:3.1}},
      {b:slab(1.64,0,22.78,26.04),y:[109,116.4],d:1.74,
        c:{p:.38,c:2.12,s:.06,t:.044,f:7.4,l:.1,m:0}},
      {b:slab(1.43,-1.8,10.95,10.84),y:[114.66,118.9],s:'louvre',d:.52,
        c:{w:'#a19f95',p:.9,m:128}},
    ],x:[]});
  // The municipal centroid includes the cylindrical entrance, several
  // metres inland from the centre of the actual residential shaft.
  const r=T.towers.find(o=>o.i===38223);
  if(r) {
    const centre=(u,v)=>{const [x,y]=delta(u,v);return [x-4.70394737,y-54.26973684];};
    const tower=(u,w,d)=>[...centre(u,52.97),w,d,-17];
    Object.assign(r,{n:'David Promenade Residences',fl:28,h:PROM.top,shell:true,x:[],
      c:{...suite,g:'#537b86',l:1.8,c:3.75,p:.048,f:4.18,s:.05,t:.033,u:3,m:12},
      v:[
        {b:tower(-26.2,22.3,21.4),y:[0,14.34],d:0,c:lobby},
        {e:[...centre(-5.04,53.71),4.51,4.51],y:[0,9.67],d:.47,c:lobby},
        {b:[...centre(-11.7,53.82),7.12,8.96,-17],y:[0,7.78],d:0,c:lobby},
        {b:tower(-26.61,23.2,21.9),y:[14.34,106.3],d:0},
        {b:tower(-25.81,21.6,21.9),y:[106.3,118.84],d:0},
        {b:tower(-24.03,18.04,21.9),y:[118.84,134.6],d:1.12,
          c:{f:4.82,l:3.16,p:.055}},
      ]});
  }
  for(const [i,h,n] of [[38044,11.2,'Promenade gallery'],[41229,10.7,'Hotel terrace']]){
    if(!T.towers.some(b=>b.i===i))T.towers.push({i,h,n,fl:2,s:'blue',c:lobby,shell:true,d:.46});
  }
}


function hotel({box,rail,plant,pool},low) {
  // The sea face has a double-height terrace and projecting ledge. Let
  // the other three faces carry the hotel's regular white window grid.
  const start=11.02;
  for(let i=0;i<=17;i++)box(0,0,start+3.49*i-.27,26.45,26.45,.29,white);
  for(const u of [-13.02,13.02]){
    for(const v of [-13.02,13.02])box(u,v,-.1,.54,.54,116.46,white);
    for(let i=1;i<6;i++)box(u,26*i/6-13,start,.35,.34,105.36,white);
  }
  for(const v of [-13.02,13.02]){
    const n=low?4:8;
    for(let i=1;i<n;i++)box(26*i/n-13,v,start,.23,.38,105.36,white);
  }
  box(-11.58,0,70.16,4.83,26.88,.36,white);
  rail(-13.76,-12.84,-13.76,12.84,70.52,1.18);
  for(let i=0;i<=7;i++)box(0,0,83.24+3.68*i-.25,26.49,26.49,.25,white);
  box(-11.64,0,116.04,3.25,26.54,.36,white);
  rail(-13.02,-12.88,-13.02,12.88,109.02,1.23);
  for(const i of [-7.91,-4.12,.26,4.52,8.32])box(-12.83,i,70.39,.43,.39,12.65,white);
  for(const s of [-1,1]){
    box(0,s*13.14,116.36,26.83,.16,.31,white);
    box(s*13.14,0,116.36,.16,26.12,.31,white);
    if(s===1)for(let i=0;i<4;i++)plant(9.45,-8.65+i*5.27,114.68,3.94,1.86,1.3);
    plant(s*3.1,9.14,114.68,4.48,1.76,1.4);
  }
  // The western strip and mechanical penthouse are seen even above the
  // floor at which balconies occupy less than a pixel.
  pool(-7.17,.2,114.68,3.39,21.31);
  box(-4.3,.2,114.69,1.59,21.8,.16,stone);
  plant(1.52,-1.94,118.39,6.4,2.42,.7);
}

function terraces({box,rail,plant,pool},low) {
  const v=52.97;
  for(const x of [-40.24,-14.81])for(let i=0;i<5;i++)
    box(x,41.63+i*5.67,-.25,.56,.57,14.63,white);
  for(let i=0;i<4;i++)box(-35.2+i*5.04,41.59,-.24,.61,.55,14.62,white);
  for(let i=0;i<=25;i++){
    const z=14.34+i*4.18, west=i>22?-40.63:-42.16;
    const east=-14.32, south=v-12.78, north=v+12.78;
    box((west+east)/2,v,z-.33,east-west,25.56,.34,white);
    rail(west+.14,south+.14,west+.14,north-.14,z+.012,1.06,!low);
    for(const y of [south+.14,north-.14])rail(west+.14,y,east-.16,y,z+.012,1.06,!low);
  }
  for(const z of [123.66,128.48,133.30]){
    box(-24.1,v,z-.26,19.06,22.69,.32,white);
    for(const y of [-11.27,11.27])for(const u of [-33.38,-29.17,-24.91,-20.73,-16.61])
      box(u,v+y,z-4.81,.29,.36,4.76,white);
  }
  // Upper west terraces step back in two runs. Keep the swim lane on
  // the inhabited terrace, clear of the rooftop service plant.
  pool(-38.54,v,118.87,2.86,17.72);
  for(const y of [-7.5,-4.5,3,7.5])plant(-17.75,v+y,133.49,3.97,2.2,1.33);
  for(const x of [-26.12,-21.75])plant(x,v,133.49,3.1,3.02,1.54);
  for(const d of [-1,1]){
    box(-24.1,v+d*10.84,134.58,18.3,.21,.29,white);
    box(-24.1+d*9.01,v,134.58,.29,21.54,.27,white);
  }
}



function loungers({box,xy},kit,low,x,y,z,seed,turn=false){
  const place=(u,v,h,w,d,t,col)=>turn?box(x+v,y+u,z+h,d,w,t,col):box(x+u,y+v,z+h,w,d,t,col);
  const p=(u,v,h)=>turn?[...xy(x+v,y+u),z+h]:[...xy(x+u,y+v),z+h];
  const canvas=seed%3?'#f1ecdb':'#e3e1d7';
  if(!low)for(const k of [-1,1]){
    place(0,k*.68,.08,1.87,.58,.21,'#88775f');
    place(-.09,k*.68,.277,1.61,.6,.087,white);
    kit.bar(p(.68,.68*k,.32),p(1.14,.68*k,.65),.59,.105,canvas);
  }
  if(seed%2)return;
  place(0,0,0,.076,.076,2.37,'#9c9386');
  if(low)place(0,0,2.22,2.78,2.82,.12,canvas);
  else {
    const apex=p(0,0,2.68);
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>p(a*1.39,b*1.43,2.24));
    for(let i=0;i<4;i++)
      kit.tri(corners[i],corners[(i+1)%4],apex,kit.col(i%2?canvas:white));
  }
}

function poolCourt(frame,kit,low) {
  const {box,rail,pool,xy}=frame;
  const z=10.32;
  box(-30.53,.1,z,29.7,33.7,.14,'#aea295');
  pool(-36.36,5.03,z+.14,8.58,22.44);
  for(const x of [-43.33,-28.53,-21.42])for(let i=0;i<7;i++)
    loungers(frame,kit,low,x,14.31-i*3.18,z+.14,(x>-25?2:i));
  box(-36.23,-11.42,z+.153,13.54,8.17,2.74,'#65676b');
  pool(-36.23,-11.42,z+2.884,11.87,6.72);
  for(const y of [-15.4,16.92])rail(-45.34,y,-15.67,y,z+.17);
  rail(-45.37,-15.4,-45.37,16.91,z+.17);
  if(!low)for(let i=0;i<3;i++){
    const y=-12.34+i*11;
    box(-16.84,y,z+.14,1.14,5.24,.55,'#dbd0be');
    for(let j=-2;j<=2;j++)
      kit.cyl(...xy(-16.84,y+j),z+.61,z+1.3+(j===1?.36:0),.65,.52,'#63724a',8);
  }
  // Roof over the connecting gallery. Give the panes thick edges so the
  // white mullions remain legible at the opening distance.
  const base=10.85;
  box(-27.87,27,base,24.68,16.67,.24,'#415f66');
  for(let i=0;i<=5;i++)box(-40.21+i*4.933,27,base+.24,.2,16.78,.16,'#c2c5c3');
  for(let i=0;i<=(low?3:9);i++){
    box(-27.87,18.68+i*(low?5.55:1.85),base+.245,24.72,.081,.088,'#848e91');
  }
  pool(-27.84,37.59,base,23.44,3.74);
}

export function promenadeDetails(list,kits,low,frameOf){
  const b=list[40960];
  if(!b)return;
  const frame=frameOf(b,PROM.angle,...kits);
  hotel(frame,low);
  if(list[38223])terraces(frame,low);
  if(list[38044] && list[41229])poolCourt(frame,kits[0],low);
}
export { loungers };
