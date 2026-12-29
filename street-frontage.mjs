// Local survey corrections. Coordinates east and north in metres.
// A municipal envelope can include the projection of an upper floor,
// gate or construction cover. Preserve the register and all its IDs.
// Distances from the kerb are estimates from the 2022 city orthophoto.
function halfPlane(p,distance){
  const q=[];
  let a=p.at(-1),h=distance(...a);
  for(const b of p){
    const k=distance(...b);
    if((h<0)!==(k<0)){
      const t=h/(h-k);
      q.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
    if(k>=0)q.push(b);
    h=k;a=b;
  }
  const r=q.filter(([x,y],i)=>{
    const [u,v]=q[(i+1)%q.length];
    return Math.hypot(x-u,y-v)>.035;
  });
  return r.length>=3?r:p;
}
function north(a,b,dx,dy,d){
  const h=d*Math.hypot(dx,dy);
  return (x,y)=>(y-b)*dx-(x-a)*dy-h;
}
const frontage=new Map();
// The five low workshop fronts on HaGdud HaIvri share a building
// line. The former saw-tooth projects as far as the middle of the
// street in the map. Follow the line of the covered shops at the north.
for(const i of [1799,21016,1503,5119,3756]){
  frontage.set(i,north(-1662.5,-3057.25,174.25,-88,3.72));
}
// Gate canopy and the adjacent frontage on Mahrozet.
for(const i of [11693,13178]){
  frontage.set(i,north(-3665.75,-5965.25,72.25,-12.5,6.47));
}
// South end of the long exhibition shed. Its apron is part of the
// pavement. The road bends in front of the exhibition grounds.
frontage.set(21534,north(1241,1725.5,17,4.5,1.42));
// The red-tiled house, the freestanding shelter, a garden corner
// and the school entrance at the end of the western basketball court.
frontage.set(36123,(x,y)=>-2297.53-(y+5790.5)*.194-x);
frontage.set(78671,north(-4254,-6348.75,12,-8,2.99));
frontage.set(13326,(x,y)=>x+3570.26-(y+5509)*.36);
frontage.set(35107,north(-.75,5057.5,25.25,-10.75,1.6));
// Short return on Dizengoff and the outer balcony on Ibn Gabirol.
frontage.set(18130,(x,y)=>-1862.96-x);
frontage.set(21716,(x,y)=>-1150.37-x-(y+1215.75)*.127);

// Elifelet. White marquee at the south of the open cut, not across
// the bracing and pavement. At the sports grounds the yard and the
// trees previously formed one 1,450 m² slab (b513 oid 42855, mean
// DSM .37 m, no surveyed roof height). Keep its small northern hall.
const marquee=[[-2936.6,-3274],[-2929.6,-3287.4],[-2895.4,-3269.6],[-2902.4,-3256.2]];
export function streetPlan(b,p){
  if(b.i===42895&&p.length===6&&Math.abs(p[0][0]-3037)<38){
    // West-to-east roofline, parallel to the main road.
    return [[3016,2106.5],[3043.8,2112.2],[3046.1,2123.8],[3018.3,2118.1]];
  }
  if(b.i===12905&&p.length===6&&Math.abs(p[0][0]+2920)<37)return marquee.map(q=>q.slice());
  const cut=frontage.get(b.i);
  return cut?halfPlane(p,cut):p;
}

// Both Alon buildings have overlapping OSM parts. The broad parent
// outline was drawn to its overall height in addition to the actual
// tower, obscuring the top, the setbacks and a public footway. The
// surveyed street outline is the podium, the parent gives total height.
export function alonPodium(b){
  const vols=b?.vols;
  if(!vols||!b.pts||![41428,38047].includes(b.i))return false;
  const base=vols.find(p=>p.y0===0&&p.y1>150);
  const stem=vols.find(p=>p.y0>8&&p.y0<16&&p.y1>140);
  if(!base||!stem)return false;
  base.y1=stem.y0;
  base.pts=b.pts;
  base.wrap=true;
  b.h=Math.max(...vols.map(v=>v.y1));
  return true;
}

const foyers=new Map([
  // Grey plinth set back beneath the white upper floor on Moses.
  [7064,north(119.75,-1311.75,43.5,-14.5,6.14)],
  // The upper outline of the Midtown tower reaches almost to the
  // edge of the service road. Its lobby is behind the zebra crossing.
  [37516,north(31.75,-1169.75,26.5,-9.75,1.91)],
  // Glass lobby on the north side of the service road.
  [37837,north(31.75,-1169.75,26.5,-9.75,2.34)],
  // The tower's upper balconies cantilever beyond the shopfront.
  [26026,north(-1713.5,-1347.25,15.75,-21.5,1.67)],
  // Green lane on Ibn Gabirol. The mapped podium includes the
  // covered walk in front of two shop entrances.
  [22171,(x,y)=>x+1085.05+(y+1649)*.0355],
  [22081,(x,y)=>x+1085.05+(y+1649)*.0355],
  [21813,(x,y)=>x+1085.05+(y+1649)*.0355],
]);
export function streetLevels(list){
  for(const i of [41428,38047])alonPodium(list[i]);
  for(const [i,f] of foyers){
    const b=list[i],v=b?.vols?.find(q=>q.y0===0&&q.y1>3);
    if(!v)continue;
    const ring=halfPlane(v.pts,f);
    if(ring.length===v.pts.length&&ring.every((p,j)=>p===v.pts[j]))continue;
    if(v.y1>5.2){
      const h=i===37516?8.25:i===26026?4.3:3.65;
      b.vols.push({...v,pts:ring,p1:undefined,skE:undefined,y1:h,ry:h+.25});
      v.y0=h;
      v.open=true;
    }else v.pts=ring;
  }
}

// Westbound Marmorek at Bilu. The northern carriageway has no bay on
// the approach. A 2.15 m shoulder in the lateral readings extended
// through the cycle path, almost to the faces of the houses. Widths
// in 5 cm steps in addition to the road width. Keep the junction gap.
export function marmorek(records){
  const k=records.get(6346);
  if(k?.m!==12||k.r[0]!==43||k.r[11]!==255)return false;
  const r=k.r.slice();
  r.set([3,3,3,3,3,3,2,2,2,6,10]);
  records.set(6346,{...k,r});
  return true;
}

// Shallow cantilevers along the west end of Marmorek. Reuse the
// recessed-shopfront path for the ground floor only. With projections
// under 1.5 m there is no line of columns in the pavement. The upper
// perimeter and roof remain registered to the original survey.
export function marmorekFronts(list){
  const street=north(-1257,-1764,61,-21.5,4.47);
  for(const i of [22156,22021,26690,22688,22098]){
    const b=list[i];
    if(!b?.pts||b.vols||b.arc||b.onRoad)continue;
    if(b.pts.every(p=>street(...p)>=0))continue;
    const ring=halfPlane(b.pts,street);
    b.arc={ring,E:[],back:new Map(),d:0};
  }
}
