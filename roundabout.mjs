import * as THREE from 'three';
import {bx,cy,ext,ln,mg,sp,tone,tor} from './furniture-kits.js?v=143';

// Red and cream canopy on the north boardwalk, centred on the survey
// outline of building 37254. The ride models, gearing and trim are estimates.
export const rideCentre=[-1905.4,1287.6];
export const rideRadius=4.46;
export const byRide=(x,y,pad=0)=>Math.abs(x-rideCentre[0])<rideRadius+pad &&
  Math.hypot(x-rideCentre[0],y-rideCentre[1])<rideRadius+pad;

const gold=0xd2a45b,ruby=0xa62925,ivory=0xf6edd9,teal=0x326261,wood=0x744333;
function pony(coat,mane,n){
  const pieces=[
    sp(.268,-.05,0,0,coat,2.07,1,.88,n),
    ln([.19,.031,0],[.466,.54,0],.148,coat,n),
    sp(.195,.526,.521,0,coat,1.23,.79,.71,n),
    sp(.128,.714,.445,0,coat,1.07,.86,.75,n),
    ln([.17,.126,0],[.376,.636,0],.097,mane,6),
    ln([-.549,.12,0],[-.728,-.214,0],.095,mane,6),
    ln([-.723,-.16,0],[-.663,-.522,0],.067,mane,5),
    sp(.245,-.134,.115,0,teal,1.2,.65,1.042,n),
    sp(.183,-.15,.256,0,wood,1.36,.37,.822,n),
    ln([.631,.493,-.129],[.631,.493,.129],.036,gold,5)
  ];
  for(const sign of [-1,1]){
    const s=.107*sign;
    pieces.push(
      ln([.438,.616,s*.65],[.42,.797,s],.043,coat,5),
      sp(.026,.581,.566,1.14*s,0x372a21,1,1,1,5),
      ln([.671,.432,s],[.513,.59,s*1.26],.019,wood,5),
      ln([.663,.421,s],[.078,.263,s*1.82],.014,wood,4),
      ln([.006,.233,2.2*s],[-.08,-.16,s*2.52],.025,gold,4)
    );
    for(const arm of [true,false]){
      const start=arm?.283:-.371;
      const knee=arm?[.46+sign*.11,-.275+sign*.072,s]:[-.523,-.315,s];
      const foot=arm?[.392+sign*.233,-.62+sign*.137,s]:[-.439+sign*.152,-.741+sign*.086,s];
      pieces.push(ln([start,-.025,s],knee,.088,coat,6),
        ln(knee,foot,.056,coat,6),sp(.083,...foot,0x453632,1.15,.89,.92,6));
    }
  }
  return mg(pieces);
}

// On the First Hebrew Carousel, local vehicles from the 1950s and
// 1960s share the platform with the ponies. All face along the tangent.
const ink=0x2c3033,nickel=0xb2bbb6,azure=0x247f8c;
function miniature(kind,lowq){
  const boat=kind==='boat',bike=kind==='scooter',milk=kind==='milk';
  const pieces=[],n=lowq?8:12;
  const rim=(x,z,r,w)=>{
    const disk=(d,b,c)=>cy(d,d,b,0,-b/2,0,c,n).rotateX(Math.PI/2).translate(x,r,z);
    pieces.push(disk(r,w,ink),disk(r*.78,w+.009,ivory),disk(r*.61,w+.018,nickel));
    if(!lowq)pieces.push(disk(r*.31,w+.029,teal));
  };
  const mirror=(x,y,z,c)=>sp(.049,x,y,z,c,1,1,1,6);
  if(bike){
    rim(-.437,0,.182,.133);rim(.476,0,.182,.133);
    pieces.push(
      sp(.3,-.354,.341,0,azure,1.19,.64,.745,8),
      sp(.211,.479,.281,0,azure,1,.377,.482,7),
      bx(.851,.077,.316,.041,.175,0,azure),
      bx(.356,.017,.292,.119,.248,0,ink),
      bx(.109,.645,.398,.314,.548,0,azure,0,0,.19),
      bx(.032,.48,.414,.336,.52,0,nickel,0,0,.19),
      sp(.26,-.297,.548,0,wood,1.09,.226,.62,8),
      ln([.474,.177,0],[.239,.941,0],.042,nickel,6),
      ln([.249,.908,-.286],[.249,.908,.286],.031,ink,6),
      sp(.119,.251,.942,0,azure,1,1,1,7),
      sp(.095,.332,.959,0,ivory,.4,1,1,7),
      mirror(-.708,.412,0,ruby));
    for(const s of [-1,1]){
      pieces.push(ln([.245,.911,s*.175],[.289,1.083,s*.204],.013,nickel,5),
        mirror(.289,1.087,s*.204,nickel));
    }
  }else if(boat){
    const hull=[[-.824,.131],[.49,.131],[.754,.35],[.93,.65],[.688,.589],[-.856,.534]];
    pieces.push(ext(hull,.702,ivory),bx(1.26,.127,.442,-.092,.005,0,teal),
      bx(.745,.037,.615,.032,.589,0,wood),bx(.076,.281,.602,-.301,.592,0,wood),
      bx(.103,.358,.371,-.887,.288,0,ink),bx(.257,.184,.371,-.897,.656,0,azure));
    for(const s of [-1,1]){
      const z=s*.359;
      pieces.push(ln([-.844,.493,z],[.727,.561,z],.053,ruby,6),
        ln([-.811,.224,z],[.541,.224,z],.03,azure,5),
        ln([.727,.561,z],[.925,.649,.715*z],.051,ruby,5),
        ln([-.664,.537,z],[-.54,.876,z],.019,nickel,5),
        ln([-.54,.876,z],[.36,.876,z],.019,nickel,5),
        ln([.36,.876,z],[.469,.533,z],.019,nickel,5));
    }
  }else{
    const paint=milk?0x67a999:0xc53929;
    for(const s of [-1,1])for(const x of [-.519,.523])rim(x,.334*s,.179,.126);
    pieces.push(bx(1.579,.243,.622,0,.171,0,paint),bx(1.627,.067,.698,0,.215,0,nickel),
      bx(.122,.146,.374,.742,.315,0,ink),
      bx(.44,.169,.589,.531,.402,0,paint),bx(.282,.14,.644,-.638,.39,0,paint),
      bx(.146,.398,.612,-.391,.406,0,wood),bx(.576,.081,.602,-.118,.403,0,wood),
      bx(.07,.239,.571,.356,.652,0,0x82a9b4,0,0,.183),
      bx(.075,.036,.606,.331,.765,0,ivory),
      ln([.325,.452,0],[.103,.641,0],.02,ink,5),
      tor(.096,.014,.103,.641,0,ink,'x',9));
    for(const s of [-1,1]){
      const z=s*.322;
      pieces.push(sp(.185,.514,.352,z,paint,1.28,.647,.419,8),
        sp(.185,-.526,.352,z,paint,1.28,.647,.419,8),
        mirror(.757,.451,.756*z,ivory),mirror(-.786,.388,.761*z,ruby),
        bx(.711,.186,.058,-.024,.416,z,paint),
        bx(.811,.034,.073,-.083,.581,z,ivory),
        bx(.113,.019,.075,-.209,.498,z,nickel));
      if(milk){
        pieces.push(bx(.047,.604,.041,.354,.548,z,ivory),
          bx(.047,.604,.041,-.4,.548,z,ivory),
          bx(.363,.121,.033,-.61,.542,z,wood));
        for(const xx of [-.719,-.543]){
          const zz=.595*z;
          pieces.push(cy(.067,.078,.257,xx,.509,zz,ivory,7),
            cy(.037,.067,.061,xx,.766,zz,ivory,7),cy(.039,.039,.047,xx,.827,zz,azure,7));
        }
      }
    }
    if(milk)pieces.push(bx(.923,.088,.726,-.037,1.121,0,ivory),
      bx(.073,.168,.611,-.396,.77,0,paint));
  }
  return mg(pieces);
}


export function makeRoundabout({Lit,lowq}){
  const [x,y]=rideCentre;
  const group=new THREE.Group();
  group.name='Namal / carousel';
  group.position.set(x,0,-y);
  const turn=new THREE.Group();
  group.add(turn);
  const n=lowq?24:48;
  const paint=(opts={})=>new Lit({vertexColors:true,roughness:.473,metalness:.095,...opts});
  const frame=paint(),bulbs=paint({emissive:0xffbe67,emissiveIntensity:0});
  function add(parent,g,m=frame,casts=true){
    const o=new THREE.Mesh(g,m);
    o.castShadow=casts;o.receiveShadow=true;
    o.raycast=()=>{};
    parent.add(o);
    return o;
  }
  const base=[
    cy(4.07,4.16,.189,0,0,0,wood,n),
    cy(3.612,3.612,.22,0,3.19,0,ruby,n),
    cy(4.194,4.195,.316,0,3.295,0,ivory,n),
    cy(4.238,4.212,.053,0,3.603,0,gold,n),
    cy(4.222,4.228,.069,0,3.234,0,teal,n),
    cy(.137,.185,.24,0,5.92,0,gold,9),
    sp(.138,0,6.197,0,gold,1,1,1,8)
  ];
  const wheel=[
    cy(4.024,4.021,.167,0,.191,0,0xcda477,n),
    cy(.952,1.042,2.871,0,.36,0,ruby,16),
    cy(1.064,1.062,.17,0,.414,0,gold,16),
    cy(1.063,1.029,.112,0,2.95,0,gold,16)
  ];
  const lamps=[];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,tint=i%2?ivory:0xc63129;
    const panel=new THREE.ConeGeometry(4.275,2.46,lowq?2:4,1,true,a,Math.PI/6);
    panel.translate(0,4.87,0);
    base.push(tone(panel,tint));
    // Alternating canvas valance below the white fascia.
    const flap=new THREE.CylinderGeometry(4.187,4.152,.267,lowq?2:5,1,true,a,Math.PI/6);
    flap.translate(0,3.111,0);
    base.push(tone(flap,tint));
    const sine=Math.sin(a),cosine=Math.cos(a);
    wheel.push(cy(.044,.045,2.44,1.012*sine,.55,1.012*cosine,ivory,6));
    if(!lowq){
      const trim=bx(.417,1.76,.057,0,.879,1.011,0x82908b);
      wheel.push(trim.rotateY(a+.258));
      base.push(ln([sine*4.213,3.665,cosine*4.213],[0,6.097,0],.024,gold,4));
      base.push(sp(.088,sine*4.192,3.45,cosine*4.192,gold,1,1,1,6));
    }
    for(let j=0;j<(lowq?2:5);j++){
      const b=a+(j+.5)*Math.PI/(lowq?12:30);
      lamps.push(sp(.047,4.19*Math.sin(b),3.419,4.19*Math.cos(b),0xffdf96,1,1,1,5));
    }
  }
  // Fixed iron fence, broken at each gate.
  const rails=lowq?32:48,R=4.421;
  function foot(i,h){const a=i*Math.PI*2/rails;return [R*Math.sin(a),h,R*Math.cos(a)];}
  for(let i=0;i<rails;i++){
    const inside=i%(rails/2);
    if(inside<2||inside===rails/2-1)continue;
    const start=foot(i,0);
    base.push(cy(.027,.031,.937,start[0],.03,start[2],ivory,6));
    if(inside===rails/2-2)continue;
    for(const h of [.185,.943])base.push(ln(foot(i,h),foot(i+1,h),.024,ivory,5));
    const divisions=lowq?4:5;
    for(let j=1;j<divisions;j++){
      const p=foot(i+j/divisions,0);
      base.push(cy(.009,.009,.75,p[0],.187,p[2],ivory,5));
    }
  }

  const pairs=[],rings=[],layout=new Map();
  const tracks=[
    ['pony','milk','scooter','car','pony','boat','scooter','car'],
    ['scooter','pony','scooter','pony','scooter']
  ];
  for(let j=0;j<(lowq?1:tracks.length);j++){
    const track=tracks[j],r=j?1.816:3.054;
    for(let k=0;k<track.length;k++){
      const a=k*Math.PI*2/track.length+j*.366,kind=track[k];
      if(!layout.has(kind))layout.set(kind,[]);
      layout.get(kind).push({a,r,j});
      const s=Math.sin(a)*r,c=Math.cos(a)*r;
      wheel.push(cy(.03,.03,2.907,s,.344,c,gold,6));
      if(kind!=='pony')wheel.push(cy(.163,.187,.068,s,.349,c,wood,7));
    }
  }
  for(const [kind,locations] of layout){
    const horse=kind==='pony';
    const g=horse?pony(ivory,0x644832,lowq?6:8):miniature(kind,lowq);
    const mesh=new THREE.InstancedMesh(g,frame,locations.length);
    mesh.name=kind;
    locations.forEach((o,i)=>pairs.push({...o,mesh,i,horse}));
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.5,0),4.069);
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.raycast=()=>{};
    rings.push(mesh);turn.add(mesh);
  }
  add(group,mg(base));
  add(group,mg(lamps),bulbs,false);
  // One motion vector per seat, in map axes, including the vertical
  // stroke. Keep the rotating drum in the same coordinate system. The
  // temporal filter samples the previous frame at the previous pose.
  const m=new THREE.Matrix4();
  const drum=new THREE.InstancedMesh(mg(wheel),frame,1);
  drum.castShadow=drum.receiveShadow=true;
  drum.raycast=()=>{};
  turn.add(drum);
  for(const mesh of [...rings,drum]){
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const motion=new THREE.InstancedBufferAttribute(new Float32Array(mesh.count*4),4);
    motion.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute('gfM',motion);
  }
  let previous;
  function sample(mesh,i,a,step,r,h,dh){
    const x=r*Math.sin(a),y=r*Math.cos(a);
    m.makeRotationY(a).setPosition(x,h,y);
    mesh.setMatrixAt(i,m);
    const motion=mesh.geometry.attributes.gfM;
    motion.setXYZW(i,x-r*Math.sin(a-step),dh,y-r*Math.cos(a-step),1+step);
    if(i===mesh.count-1)mesh.instanceMatrix.needsUpdate=motion.needsUpdate=true;
  }
  function tick(t,camera,dark){
    const d=Math.hypot(camera.x-x,camera.z+y,camera.y);
    group.visible=d<(lowq?610:1250);
    if(!group.visible)return;
    bulbs.emissiveIntensity=.116+2.31*dark;
    const close=d<(lowq?134:309);
    for(const ring of rings)ring.visible=close;
    if(!close)return;
    const before=previous==null||t-previous>.25?t:previous;
    const angle=t*.352,step=(t-before)*.352;
    previous=t;
    sample(drum,0,angle,step,0,0,0);
    for(const {mesh,i,a,r,j,horse} of pairs){
      const phase=a*3+j,w=1.724;
      const rest=horse?1.5:.425,stroke=horse?.153:.026;
      const h=rest+stroke*Math.cos(t*w+phase);
      sample(mesh,i,a+angle,step,r,h,h-rest-stroke*Math.cos(before*w+phase));
    }
  }
  tick(0,group.position,0);
  return {group,tick};
}
