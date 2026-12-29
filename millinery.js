// Goods for the textile section at the northern end of HaCarmel.
// All shapes made here, instanced by carmel.js. Local +Z faces the aisle.
import { LatheGeometry,Vector2,BufferGeometry,Float32BufferAttribute } from 'three';
import { bx,ln,tone,cy } from './furniture-kits.js?v=141';

const cream=0xfff3d6;
const felt=[0xe8bb68,0xd0a871,0xe1c9a8,0xb79662,0xa97348,0x384050,0x33312e,cream,0xeeb224,0xe38988,0xe8d0bb];
const print=[0x38668a,0x1f2e45,0xb54936,0x299390,0xad3949,0xe0c85d,0x849284,0x77485a];
function panama(plain,mg,own,tin,low=false){
  const n=low?10:18;
  const felt=rows=>tone(new LatheGeometry(rows.map(([r,y])=>new Vector2(r,y)),n),0xffffff);
  const shell=felt([[.172,.019],[.145,.004],[.10,0],[.088,.095],[.078,.106],[.054,.094],[.004,.107]]);
  const p=shell.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i), x=p.getX(i),y=p.getY(i);
    p.setXYZ(i,x*.965,y+(x*x-z*z)*.27,z*1.063);
  }
  shell.computeVertexNormals();
  const band=tone(new LatheGeometry([new Vector2(.1002,.013),new Vector2(.097,.039)],n),plain);
  band.scale(.965,1,1.063);
  return mg(tin([shell]),own([band]));
}

// Scatter the lower hem and let the folds vary down the drop. Woven
// stripe and narrow selvedges use the same material as the hats.
function drape(tin,own,mg,low){
  const position=[],colour=[],N=low?4:8;
  const at=(i,j)=>{
    const u=i/N-.5, v=[0,.057,.076,.099,.79,1][j];
    return [u*(.211-.048*v),v*.625+.016*Math.sin(9*u)*(1-v),
      .034*Math.cos(21*u+v*.65)+.026*(1-v)];
  };
  for(let i=0;i<N;i++)for(let j=0;j<5;j++){
    const a=at(i,j), b=at(i+1,j), c=at(i+1,j+1), d=at(i,j+1);
    const col=(.88+.14*Math.sin(i*2.4))*(j===1||j===3?.58:1);
    for(const q of [a,b,c,c,d,a]){
      position.push(...q);
      colour.push(col,col,col);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('color',new Float32BufferAttribute(colour,3));
  g.computeVertexNormals();
  return mg(tin([g]),own([ln([0,.62,0],[0,.693,0],.008,0x908876,4),
    bx(.16,.013,.035,0,.623,0,0x463426)]));
}

export function garmentModels(mg,own,tin,low){
  const hat=()=>panama(0x362828,mg,own,tin,low);
  return {
    panama:[()=>hat().rotateX(Math.PI*.45),low?48:112],
    straw:[()=>hat().rotateX(.1),low?80:176],
    drape:[()=>drape(tin,own,mg,low),low?66:160],
    cap:[()=>mg(tin([cy(.083,.112,.077,0,0,0,0xffffff,10),
      cy(.064,.083,.025,0,.077,0,0xe5e5e5,10),
      cy(.092,.093,.013,0,0,.092,0xc9c9c9,10)]),
      own([bx(.048,.017,.008,0,.032,.103,cream)])),low?44:82]
  };
}

export function displayHats(box,G,things,h,id,z,low){
  const pick=(i,s=19)=>felt[Math.floor(h(id,s+i)*felt.length)];
  const top=Math.min(2.46,z-.35);
  const n=6;
  // The outer face, wire display grid and upper two rows of hats.
  for(let k=0;k<=n*(low?1:2);k++){
    const x=(k/(n*(low?1:2))-.5)*2.19;
    box(G,x,-.246,1.46,top+.19,.013,.013,0x888883);
  }
  for(let j=0;j<=(low?4:10);j++){
    const v=1.47+(top-1.28)*j/(low?4:10);
    box(G,0,-.256,v,v+.012,2.235,.012,0xadaeaa);
  }
  for(let i=0;i<n;i++){
    const u=(i-2.5)*.375;
    for(let j=0;j<2;j++){
      things.push(['panama',u,-.311,top-j*.399+(h(id,i+11)-.5)*.033,
        h(id,i)*.29-.146,pick(i+j*n)]);
    }
    const stack=low?2:3+Math.floor(h(id,i+9)*4);
    for(let j=0;j<stack;j++)
      things.push(['straw',u+.02*h(id,i+j),-.286+j*.008,.78+j*.062,
        h(id,i+j)*.35-.13,pick(i+j,41)]);
    for(let j=0;j<(low?1:2);j++)
      things.push(['cap',u,.18,.76+.064*j,.86*h(id,i)-.43,print[(i*3+j)%8]]);
  }
}

export function rack(box,G,things,h,id,low){
  box(G,0,-.61,.775,.797,2.32,.022,0x7e7b78);
  for(const u of [-1.14,1.14])box(G,u,-.58,.17,.792,.024,.144,0x878883);
  const n=low?10:18;
  for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*2.27;
    const color=print[Math.floor(h(id,i+78)*print.length)];
    things.push(['drape',u,-.625,.102,.78+h(id,i)*.33,color]);
  }
}
