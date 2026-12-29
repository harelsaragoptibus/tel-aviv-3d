// Kikar HaMedina. Coordinates in metres, east and north. The existing
// three tower envelopes date from 2026. The undated local orthophoto
// shows an earlier phase with three round cores and a hooked access court.
// Keep its service loop, court, tree stands and public western entrance.
// The equipment and exact gate positions represent the fit-out phase.
import {ParkKit} from './luna-kit.mjs?v=142';
import {crawler,tipper} from './site-plant.mjs?v=142';

// Limit stationary groups and pigeons to the garden between the two
// buildings. Keep the full named plaza for the map and search.
const gathering=[-458,-74,-425,-79,-416,-76,-416,-66,-427,-64.7,-438,-70,-452,-71.8];
export function plazaVisits(areas){
  return areas.filter(a=>a.k==='plaza').map(a=>a.n==='כיכר המדינה'
    ? {...a,r:[gathering]} : a);
}

// Inside the mapped works (2952), following the exposed deck. Pull back
// from the historical tree line and the buildings flanking garden 5239.
export const hoarding=[
  [-376,27],[-358,28],[-337,27],[-314,24],[-298,18],[-285,9],[-273,-4],
  [-261,-18],[-250,-36],[-242,-59],[-240,-80],[-243,-99],[-247,-117],
  [-257,-140],[-275,-156],[-294,-171],[-313,-182],[-328,-189],
  [-346,-193],[-368,-191],[-385,-187],[-402,-181],[-417,-172],[-424,-162],
  [-415,-130],[-413,-92],[-390,-95],[-365,-101],[-350,-102],
  [-340,-100],[-331,-94],[-326,-86],[-325,-77],[-330,-68],[-339,-63],
  [-352,-60],[-370,-57],[-388,-53],[-392,-31],[-386,11]
];

const mix=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
const at=(p,z)=>[p[0],p[1],z];
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);

// Road 19037 follows the inner rim. A separate narrow footway skirts
// the surviving trunks. The radial changes are clearances in that row.
function rim(){
  const control=[[-180,126.5],[-159,128],[-146,126],[-132,126],[-116,126],
    [-110,122],[-105,122],[-95,121.2],[-88,124],[-68,122],[-63,125.45],
    [-58,125.35],[-49,128.9],[-43,129.3],[-31,123.5],[-21,124],[-8,123],[25,122],[64,123],
    [72,123.6],[81,124.2],[119,124.5],[163,126.8],[166,124.4],[171,124.4],[180,126.5]];
  const pts=[];
  for(let i=1;i<control.length;i++){
    const a=control[i-1],b=control[i],n=Math.ceil((b[0]-a[0])/4);
    for(let j=0;j<n;j++){
      const [t,r]=mix(a,b,j/n),angle=t*Math.PI/180;
      pts.push([-344+r*Math.cos(angle),-75+r*Math.sin(angle)]);
    }
  }
  return [...pts,pts[0]];
}
export const walks=[
  [2.5,rim()],
  [3.4,[[-475,-74],[-465,-75.2],[-451,-77.2],[-425,-81],[-417,-82.4],[-414.3,-84.2],[-413,-85.8],
    [-408,-86],[-399,-87.5],[-390,-87.3],[-378,-91],[-363,-95],[-347,-95],
    [-338,-93],[-333,-89],[-331,-82],[-332,-76],[-336,-71],[-345,-68],
    [-373,-64],[-379,-59.2],[-384.4,-57.9],[-387.8,-56.2],[-390.6,-56.6],[-393,-59.6],[-398,-62],[-405,-61.65],[-414,-56.7],[-423,-51.8],[-427,-51],[-437,-48],[-445,-48.5],[-451,-49],[-462,-47],[-475,-51]],
  ],
  [2.25,[[-462,-75.3],[-455,-68.7],[-436,-65.4],[-426,-62.2],[-414,-56.7]]],
];

// Offset both edges from the same joint so changing directions leave no
// cracks. The walks are flush with their own cut limestone margins.
function jointsOf(P,z=0){
  const closed=P[0]===P.at(-1);
  const side=P.slice(1).map(([x,y],i)=>{
    const d=dist(P[i],P[i+1]);
    return [(P[i][1]-y)/d,(x-P[i][0])/d];
  });
  return P.map(([x,y],i)=>{
    const a=side[i-1]||(closed?side.at(-1):side[0]);
    const b=side[i]||(closed?side[0]:side.at(-1));
    const f=1/(1+a[0]*b[0]+a[1]*b[1]);
    return (d,h=z)=>[x+d*(a[0]+b[0])*f,y+d*(a[1]+b[1])*f,h];
  });
}

// Where a short branch joins the loop, replace its intervening kerb
// with level pavers. The opposite side of the loop stays continuous.
function turn(a,b){
  const [w,P]=walks[2];
  for(const [o,v] of [[P[0],P[1]],[P.at(-1),P.at(-2)]]){
    const d=dist(o,v),ux=(v[0]-o[0])/d,uy=(v[1]-o[1])/d;
    const side=([x,y])=>ux*(y-o[1])-uy*(x-o[0]),s=side(a),delta=side(b)-s;
    if(Math.abs(delta)<.01)continue;
    const t=-s/delta,r=w*.5/Math.abs(delta),l=Math.max(0,t-r),h=Math.min(1,t+r);
    if(l>=h)continue;
    const [x,y]=mix(a,b,(l+h)*.5),u=(x-o[0])*ux+(y-o[1])*uy;
    if(u>0&&u<d)return [l,h];
  }
}
function path(K,[width,P],index){
  const n=P.length-1,w=width*.5,z=[.021,.032,.027][index],joints=jointsOf(P,z);
  const stone=K.col('#bbb4a6'),curb=K.col('#877d6c'),joint=K.col('#766f63');
  const paving=['#aca597','#a59f95','#aaa497','#a19a8d'].map(c=>K.col(c));
  for(let i=0;i<n;i++){
    const a=joints[i],b=joints[i+1],m=w-.159;
    const color=paving[(3*i+index)%4];
    K.quad(a(-m),b(-m),b(m),a(m),color);
    for(const e of [-1,1]){
      const gap=index===1&&turn(a(w*e),b(w*e));
      const edge=(l,r,open)=>{
        if(l>=r)return;
        const p=(s,f,h=z)=>at(mix(a(s*e),b(s*e),f),h);
        K.quad(p(m,l),p(m,r),p(w,r),p(w,l),open?color:stone);
        if(!open)K.quad(p(w,l,0),p(w,r,0),p(w,r),p(w,l),curb);
      };
      if(gap){edge(0,gap[0]);edge(gap[0],gap[1],true);edge(gap[1],1);}
      else edge(0,1);
    }
    // Shorter courses through the school garden. Leave the corner
    // stones continuous and keep all joints entirely inside the margin.
    const count=index?Math.ceil(dist(P[i],P[i+1])/1.21):1;
    for(let j=0;j<count;j++){
      const bar=(u,t)=>at(mix(a(u),b(u),t),z+.003);
      const t=(j+.45)/count,r=.009/dist(P[i],P[i+1]);
      K.quad(bar(-m,t-r),bar(-m,t+r),bar(m,t+r),bar(m,t-r),joint);
    }
  }
}

// The western school garden is municipal polygon 8062 inside park
// 5239. Preserve the existing survey records and use the normal ground
// shader for dry earth, grass, canopy shade, concrete and paved walks.
// Clip centre samples to plaza 4, including when crossing the y=0 tile.
export function medinaGround(areas){
  const points=a=>a.r[0].flatMap((x,i,r)=>i%2?[[r[i-1],x]]:[]);
  if(areas[4]?.n!=='כיכר המדינה'||areas[5239]?.k!=='park'||
     areas[2952]?.k!=='construction'||areas[8062]?.k!=='garden_tlv')return ()=>{};
  const plaza=points(areas[4]);
  const court=[[-379,-69],[-356,-65],[-345,-69],[-346,-78],[-353,-81],
    [-354,-89],[-366,-91],[-377,-89],[-379,-84]];
  const masks=[[11,points(areas[5239])],[11,points(areas[2952])],
    [6,points(areas[8062])],[9,court],...decks.map(p=>[9,p])];
  for(const [width,P] of walks){
    const joints=jointsOf(P),r=width/2-.23;
    for(let i=1;i<P.length;i++){
      const a=joints[i-1],b=joints[i];
      masks.push([3,[a(-r),b(-r),b(r),a(r)]]);
    }
  }
  return function renew(classes,x0,top,n,metres){
    if(x0>=-210||x0+metres<=-478||top<=-208||top-metres>=60)return;
    const unit=n/metres,cut=[];
    // This particular plaza has a single span on every east-west scanline.
    const left=new Int32Array(n),right=new Int32Array(n);
    const column=x=>Math.max(0,Math.min(n,Math.ceil((x-x0)*unit-.5)));
    function fill(p,code){
      let low=top,high=top-metres;
      for(const q of p){low=Math.min(low,q[1]);high=Math.max(high,q[1]);}
      const a=Math.max(0,Math.floor((top-high)*unit)),b=Math.min(n,Math.ceil((top-low)*unit));
      for(let v=a;v<b;v++){
        const y=top-(v+.5)/unit;
        cut.length=0;
        for(let i=0,j=p.length-1;i<p.length;j=i++){
          const u=p[j],w=p[i];
          if((u[1]>y)!==(w[1]>y))cut.push(column(u[0]+(w[0]-u[0])*(y-u[1])/(w[1]-u[1])));
        }
        cut.sort((x,y)=>x-y);
        if(!code){left[v]=cut[0];right[v]=cut[1];continue;}
        for(let j=1;j<cut.length;j+=2){
          const lo=Math.max(left[v],cut[j-1]),hi=Math.min(right[v],cut[j]);
          for(let k=v*n+lo;k<v*n+hi;k++){
            // Fine rasters keep edge confidence above the class bits.
            const previous=classes[k]&15;
            if(previous!==1&&previous!==10)classes[k]=code;
          }
        }
      }
    }
    fill(plaza,0);
    for(const [code,p] of masks)fill(p,code);
  };
}

function garden(K){
  for(const [x,y,a] of [[-456,-65,17],[-438,-68,9],[-430,-56,-22]]){
    const P=(u,v,h)=>[x+Math.cos(a*.017453)*u-Math.sin(a*.017453)*v,
      y+Math.sin(a*.017453)*u+Math.cos(a*.017453)*v,h];
    for(const e of [-1,1])K.bar(P(e*.73,-.25,0),P(e*.73,.25,0),.15,.424,'#606561');
    for(const v of [-.2,0,.2])K.bar(P(-.97,v,.421),P(.97,v,.421),.186,.066,'#926848');
    K.bar(P(-.94,.24,.484),P(.94,.24,.484),.059,.294,'#765239');
  }
  const shrubs=[[-461,-56],[-450,-54],[-444,-52],[-433,-53.5],[-424,-59],[-416,-63]];
  shrubs.forEach(([x,y],i)=>{
    if(K.plant){
      for(let j=-1;j<=1;j++)K.plant(x+1.16*j,y+Math.sin(i+j)*.35,.03,.6+.07*Math.sin(i*6+j),17*i+3*j);
    }else K.dome(x,y,.01,.87,.68,'#596d43',6,2);
  });
}

// Galvanised seams, folded cap and dark protective base. The gates
// punctuate the perimeter in line with three mapped service approaches.
function fence(K,low){
  const tin=K.col('#b6bcb8'),toe=K.col('#5e6764'),door=K.col('#42676b');
  const panels=['#abbcb6','#aab9b4','#9db4ae','#b7c4bc'].map(c=>K.col(c));
  for(let i=0;i<hoarding.length;i++){
    const a=hoarding[i],b=hoarding[(i+1)%hoarding.length],d=dist(a,b);
    const ux=(b[0]-a[0])/d,uy=(b[1]-a[1])/d;
    const p=(s,z,r=0)=>[a[0]+s*ux-uy*r,a[1]+s*uy+ux*r,z];
    const face=(l,r,z,h,c,o=0)=>K.quad(p(l,z,o),p(r,z,o),p(r,h,o),p(l,h,o),c);
    const wall=(l,r)=>{
      const n=Math.ceil((r-l)/(low?4.4:3.1)),w=(r-l)/n;
      for(let j=0;j<n;j++){
        const u=l+j*w;
        face(u,u+w-.074,.2,2.08,panels[(j+3*i)%4]);
        face(u+w-.074,u+w,.2,2.08,tin);
      }
      face(l,r,0,.2,toe);
      K.quad(p(l,2.08,-.08),p(r,2.08,-.08),p(r,2.08,.09),p(l,2.08,.09),tin);
      if(!low)face(l,r,2.01,2.08,tin,.09);
    };
    if(i!==2&&i!==10&&i!==17){wall(0,d);continue;}
    const u=d/2;
    wall(0,u-3.5);wall(u+3.5,d);
    face(u-3.5,u+3.5,.075,2.04,door);
    for(const s of [-3.5,0,3.5]){
      const [x,y]=p(u+s,0);
      K.box(x,y,0,.132,.132,s?2.26:2.11,0,'#535957');
    }
    for(let j=0;j<12;j++)
      face(u-3.42+j*.57,u-2.85+j*.57,.81,.971,K.col(j%2?'#d4a23c':'#343e42'),.045);
  }
}

// A broad, unfinished deck at the three surveyed tower bases. Its
// footprint leaves the existing service buildings and the court intact.
export const decks=[
  [[-382,-49],[-375,16],[-356,24],[-319,20],[-295,12],[-277,-8],
    [-307,-48],[-332,-59],[-355,-55]],
  [[-416,-156],[-397,-178],[-367,-183],[-352,-150],[-372,-107],[-410,-99]],
  [[-316,-137],[-284,-163],[-265,-147],[-249,-121],[-282,-87],[-299,-99]]
];
function works(K,low){
  decks.forEach((p,i)=>K.prism(p,0,.074,'#787669',{top:['#a5a49c','#9e9d94','#b0ada5'][i]}));
  // A concrete haul strip entering between the southern pair.
  K.prism([[-341,-191.7],[-332,-189.9],[-332,-165],[-325,-118],
    [-311,-88],[-315,-84],[-332,-115],[-339,-164]],0,.038,'#a59888');
  for(const x of [-336.9,-334.4])K.bar([x,-189,.038],[x+1,-164,.038],.52,.008,'#8f8679');
  // Temporary site offices facing the round-ended central court.
  const white='#d4d5cc',frame='#616e71';
  for(const [x,y,a] of [[-370,-72,-9],[-369,-79,-9],[-360,-84,-9],[-355,-71,-9]]){
    const angle=a*Math.PI/180;
    K.box(x,y,0,8.7,3.25,2.74,a,white);
    K.box(x,y,2.73,9.02,3.58,.188,a,'#829695');
    for(const [u,w,h] of [[-2.37,1.59,1.18],[.09,1.54,1.18],[2.86,.92,2.21]]){
      const y0=h>2?.02:.96,px=x+u*Math.cos(angle)+1.66*Math.sin(angle),py=y+u*Math.sin(angle)-1.66*Math.cos(angle);
      K.box(px,py,y0,w,.082,h,a,frame);
      if(!low&&w>1)K.box(px+.069*Math.sin(angle),py-.069*Math.cos(angle),y0+.053,.065,.045,h-.11,a,white);
    }
  }
  for(const [x,y] of [[-362,-113],[-290,-71],[-268,-62],[-344,-141]]){
    for(let i=0;i<4;i++)K.box(x,y,.018+.33*i,6.3,2.18,.294,13,i%2?'#907253':'#b59265');
    for(const s of [-1,1])K.box(x+1.81*s,y+.418*s,0,.103,2.223,1.349,13,'#555955');
  }
  // Reuse the low-detail construction vehicles and fold their indexed
  // triangles into this same static civic mesh.
  const tools=new ParkKit();
  crawler(tools,-271,72,0,-.17,true);
  if(!low)tipper(tools,-335.3,176,.041,Math.PI/2,true);
  for(const j of tools.indices){
    const i=j*3;
    K.P.push(tools.vertices[i],tools.vertices[i+1],tools.vertices[i+2]);
    K.C.push(tools.rgb[i],tools.rgb[i+1],tools.rgb[i+2]);
  }
}
export function medinaSquare(K){
  const low=!K.plant;
  garden(K);
  walks.forEach((walk,i)=>path(K,walk,i));
  fence(K,low);
  works(K,low);
}
