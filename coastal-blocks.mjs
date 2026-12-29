import { promenadeBlocks, promenadeDetails, loungers } from './promenade.mjs?v=142';
import { operaBlocks, operaDetails } from './opera-terraces.mjs?v=142';
import { centreWings, geulaDetails } from './centre-wings.mjs?v=142';

// HaYarkon at HaRav Kook. Municipal building outlines, roof elevations and
// IView2Ortho2023 orthophoto. The frame arrangement and materials are interpreted from
// the dated photographs on Project TLV's HaYarkon 29 project page. Dimensions
// of individual facade panels, pergola bays and mechanical plant are inferred.
const graphite = '#38373b', bronze = '#514641', white = '#eee9df';
const limestone = '#ddcab6', concrete = '#b8b0a0', coping = '#f6f2e6', zinc = '#858b8e';
const glass = { g:'#405c71', w:graphite, a:bronze, m:31, p:.032, s:.038, t:.032, b:0, k:0, o:0, u:3, c:3.44, l:5.3, f:3.6, z:.18 };
const deg = a => a*Math.PI/180;
const rot = (x,y,a) => [Math.cos(a)*x-Math.sin(a)*y,Math.sin(a)*x+Math.cos(a)*y];
export const FRAME = { h:5.3, pitch:3.6, count:18, angle:-17.5, width:21.7, depth:18.9 };

// Recess the corner rooms inside the footprint. The slab extends over this
// space. This keeps the balcony, end windows and silhouette consistent at
// street height and at a distance.
function cornerFloor(w,d,inset,a) {
  const u=w/2,v=d/2,s=inset;
  return [[-u+s,-v],[u-s,-v],[u-s,-v+s],[u,-v+s],[u,v-s],[u-s,v-s],
    [u-s,v],[-u+s,v],[-u+s,v-s],[-u,v-s],[-u,-v+s],[-u+s,-v+s]]
    .map(([x,y])=>rot(x,y,deg(a)));
}

export function coastalBlocks(T) {
  centreWings(T,cornerFloor);
  promenadeBlocks(T);
  operaBlocks(T);
  const record = i => T.towers.find(r=>r.i===i);
  const r = record(38159);
  const { h, pitch, count, angle, width, depth } = FRAME;
  if (r) {
    const y = h+15*pitch, roof = h+pitch*count;
    r.c = glass;
    r.n = 'HaYarkon 29';
    r.fl = count+1;
    r.y = 2018;
    r.shell = true;
    r.v = [
      { b:[0,0,20,17.5,angle], y:[0,h], d:0 },
      { p:cornerFloor(width-.5,depth-.5,2.65,angle), y:[h,y], d:0 },
      { b:[...rot(1.76,.5,deg(angle)),14.7,13.65,angle], y:[y,roof], d:0 },
      { b:[-1.85,1.45,7.35,7.7,angle], y:[roof,70.85], d:0,
        c:{ m:128,p:.94,w:'#595557' } },
    ];
  }

  // Sea Pearl. A deep stone end wall with small openings faces inland.
  // The long sides have full-height setbacks and glazing facing the sea.
  const p=record(41689);
  if(p){
    const flank={g:'#436471',w:limestone,a:'#ccb8a4',p:.3,s:.21,t:.155,
      f:3.35,c:4.2,u:2,l:5.2,b:0,k:0,o:.13,m:4};
    const core={p:.648,s:.28,t:.33,c:3.4,u:1,g:'#2e5051',o:0,n:0};
    p.c=flank;
    p.v=[
      {y:[0,5.25],s:'bandO',c:{l:4.85,p:.09},d:0},
      {y:[5.25,72.18],d:.48,f:[[107,26,'white',core],
        [287,32,'white',{g:'#3e646e',k:1,b:1.42,o:.57,p:.065}],
        [197,24,'white',{k:4,b:1.12,p:.17}],[17,25,'white',{k:4,b:1.12,p:.17}]]},
      {b:[1.75,1.35,15.2,10.6,-17],y:[71.7,74.95],d:.36,c:{p:.93,m:128,w:'#c5b3a5'}},
    ];
  }
}


export function frameOf(b,angle,solid,glassKit,water) {
  const a=deg(angle);
  const xy=(x,y)=>{const q=rot(x,y,a);return [b.cx+q[0],b.cy+q[1]];};
  const box=(x,y,z,w,d,height,c)=>solid.box(...xy(x,y),z,w,d,height,angle,c);
  // One sheet shared from both sides. A pale top cap picks up the sun.
  function rail(x0,y0,x1,y1,h,t=1.09,cap=true){
    const a=xy(x0,y0),b=xy(x1,y1);
    glassKit.quad([...a,h],[...b,h],[...b,h+t],[...a,h+t],[.44,.68,.71]);
    if(cap)solid.bar([...a,h+t],[...b,h+t],.045,.053,zinc);
  }
  function pool(x,y,z,w,d){
    box(x,y,z,w+.42,d+.42,.16,coping);
    const q=(u,v)=>[...xy(x+u*w/2,y+v*d/2),z+.18];
    water.quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1),[.032,.37,.49]);
  }
  const plant=(x,y,z,w,d,h)=>{
    box(x,y,z,w,d,h,zinc);
    box(x,y,z+h,w+.12,d+.12,.088,'#c8cbd0');
    const n=Math.max(1,Math.floor(w/d));
    for(let i=0;i<n;i++){
      const q=xy(x+w*((i+.5)/n-.5),y),r=Math.min(w/n,d)*.385;
      solid.cyl(...q,z+h+.084,z+h+.147,r,r,'#4f5558',10);
      solid.cyl(...q,z+h+.146,z+h+.209,r*.23,r*.23,'#adaeb0',6);
    }
  };
  return {box,rail,pool,plant,xy};
}

function hayarkon(b,kits,low) {
  const {h,pitch,count,angle,width,depth}=FRAME;
  const {box,rail,pool,plant}=frameOf(b,angle,...kits);
  const x=width*.5,y=depth*.5,top=h+pitch*count;
  // Structural grid. The uprights change sides at the three-storey bands.
  // Above level fifteen the south-west corner opens into a roof terrace.
  for(let i=0;i<15;i++){
    const z=h+i*pitch, stripe=i%3===0, edge=stripe?white:graphite;
    box(0,0,z-.33,width+.57,depth+.57,.335,edge);
    for(const a of [-1,1])for(const c of [-1,1]){
      rail(a*(x-2.95),c*(y+.22),a*(x+.22),c*(y+.22),z,1.09,!low);
      rail(a*(x+.22),c*(y+.22),a*(x+.22),c*(y-2.95),z,1.09,!low);
    }
    if(stripe){
      const s=i%6===0 ? 1:-1;
      for(const c of [-1,1]){
        for(const u of [-6.48,1.03,7.64])box(u*s,c*(y+.14),z-.32,.53,.39,3*pitch,white);
        for(const v of [-6.21,.64,5.9])box(c*(x+.14),v*s,z-.32,.47,.39,3*pitch,white);
      }
    }
  }
  const first=h+pitch*15;
  box(0,0,first-.33,width+.7,depth+.7,.38,white);
  // Two-sided viewing terrace with a narrow pool at the southern edge.
  pool(4.05,-8.01,first+.055,10.45,1.72);
  for(const s of [-1,1]){
    rail(-x,s*(y+.04),x,s*(y+.04),first+.04);
    rail(s*x,-y,s*x,y,first+.04);
    for(const u of [-6.06,1.09,9.56])box(u,s*y,first,.53,.48,pitch*3,white);
    box(-x,s*3.56,first,.48,.52,pitch*3,white);
    box(s*(x+.1),0,top-.32,.59,depth+.83,.46,white);
    box(0,s*(y+.1),top-.32,width-.39,.59,.46,white);
  }
  for(let i=1;i<=3;i++){
    box(1.76,.5,first+i*pitch-.3,15.5,14.42,.3,i===3?white:graphite);
  }
  for(const u of [-6.06,1.09,9.56])box(u,0,top-.33,.42,depth-.41,.4,white);
  plant(-2.3,1.62,70.85,4.2,1.67,.59);
  plant(5.74,2.74,top,3.66,1.59,.63);
}


function seaPearl(b,kits,low){
  const {box,rail,pool,plant}=frameOf(b,-17,...kits);
  // Ventilation grille recessed between limestone service bays.
  box(16.98,-.4,5.18,.64,5.35,66.97,'#847263');
  for(const s of [-1,1]){
    box(17.35,-.4+2.74*s,5.18,.38,.34,67.08,limestone);
    box(17.25,-.4+.85*s,5.18,.19,.12,67.08,'#aa9685');
  }
  const n=low?20:120;
  for(let j=0;j<n;j++)box(17.38,-.4,5.19+j*67/n,.18,5.12,low?.23:.1,concrete);
  // Bronze fins and a stepped rooftop plant screen, with an uncovered
  // swim lane on the south edge of the deck.
  const z=71.72;
  box(0,0,z,32.96,19.29,.17,'#cec2ae');
  pool(-8.59,-7.15,z+.17,10.3,2.79);
  rail(-14.6,-9.26,-2.38,-9.26,z+.17);
  for(const s of [-1,1])box(s*9.48,1.04,72.05,.21,10.51,3.26,concrete);
  for(let i=0;i<3;i++)plant(11.83,-6.78+i*6.05,z+.17,4.2,2.23,1.15);
  plant(-9.32,4.57,z+.17,5.7,2.1,1.26);
  for(let i=0;i<6;i++)box(2,6.66+i*.54,z+.17,10,.18,1.24,zinc);
  // Two levels of screened penthouse above the vent.
  box(14.1,-.38,z+.17,3.87,5.33,2.33,'#8b9e98');
  box(14.1,-.38,z+2.5,4.02,5.65,.16,'#9cb4b4');
}

// Northern kerb is 8.25 m from the surveyed street centre in the
// parking bays. The west edge also clears the arc of the garage, #9194.
export const COURT = {cx:-2688.13,cy:-1781.295};
export const courtX = [-10.31,0,10.31], courtY = [-13.2,-4.4,4.4,13.2];
function publicCourt(kits,low) {
  // Four bays of the open shade structure to the north of HaYarkon 29.
  const {box,xy}=frameOf(COURT,-17.5,...kits);
  const roof=5.68;
  for(const x of courtX)for(const y of courtY){
    box(x,y,-.19,.56,.56,roof+.22,white);
    box(x,y,.03,.61,.61,.2,concrete);
  }
  for(const y of courtY)box(0,y,roof-.3,21.18,.55,.59,white);
  for(const x of courtX)box(x,0,roof-.28,.54,26.9,.55,white);
  for(const x of [-5.155,5.155])for(const y of [-8.8,0,8.8]){
    if((x>0&&y===0)||(x<0&&y<0))continue;
    const n=low?15:34;
    for(let i=1;i<n;i++)box(x+9.96*(i/n-.5),y,roof-.18,low?.33:.143,8.43,.21,'#d7d8d4');
  }
  const timber='#a28a74', earth='#54463b';
  for(const [x,y,w,d] of [[-5.35,-.4,7.9,3.4],[5.42,.48,6.1,4.31],[-5.1,9.0,5.7,2.8]]){
    box(x,y,-.08,w,d,.32,concrete);
    box(x,y,.235,w-.29,d-.29,.044,earth);
    for(let i=0;i<7;i++){
      const a=x+(i-3)*(w-1.34)/6,t=y+Math.sin(5*i)*d*.24,r=.54+(i%3)*.12;
      kits[0].cyl(...xy(a,t),.28,.81+.18*(i%3),r*.52,r,
        ['#4f713a','#657d3b','#355c35'][i%3],6);
    }
    for(const a of [-1.41,1.41])box(x+a,y-d/2-.28,-.07,.18,.59,.49,zinc);
    for(let i=0;i<4;i++)box(x,y-d/2-.5+.15*i,.415,3.24,.128,.076,timber);
  }
}


// South entrance from HaRav Kook. Preserve the central access aisle and
// the north-east drive. This court is missing from the old parking extract.
export const seaCourt = [-2702.4,-1710.3,-2711.35,-1738.67,-2695.24,-1743.74,-2686.27,-1715.37];

export function buildCourt({list,lowq,Kit}) {
  const kits=[new Kit(),new Kit(),new Kit()];
  hayarkon(list[38159],kits,lowq);
  seaPearl(list[41689],kits,lowq);
  publicCourt(kits,lowq);
  geulaDetails(list[37879],kits,lowq,frameOf);
  promenadeDetails(list,kits,lowq,frameOf);
  operaDetails(list,kits,lowq,frameOf,loungers);
  return kits;
}
