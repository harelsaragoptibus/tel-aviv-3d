import * as T from 'three';
import * as K from './beachkit.js?v=141';
import {riverWake} from './river-wake.mjs?v=141';
import {Kit} from './towers.js?v=141';

// River reaches in map metres taken from cross-sections of the two
// water polygons. Individual craft and launch times are illustrative.
// Each hull and both blades stay inside its reach around the turns.
const west=[[-1400,961],[-1350,950],[-1300,948],[-1250,950],[-1200,955],
  [-1150,961],[-1100,969],[-1050,973],[-1004,975]];
const park=[[-884,981],[-850,984],[-800,986],[-750,987],[-700,989],
  [-650,993],[-600,1002],[-550,1011],[-500,1022],[-450,1030],
  [-400,1038],[-350,1045],[-300,1052],[-250,1061],[-200,1073],[-155,1086]];
const north=[[66,1153],[100,1164],
  [150,1179],[200,1196],[250,1213],[300,1233],[350,1256],[400,1282]];
const east=[[950,1373],[1000,1371],[1045,1371]];

// Offset a fair centre line on each side. Round both ends tangentially.
// Use arc length so that a tight bend never speeds up a boat or flips it.
function circuit(guide,r) {
  const curve=new T.CatmullRomCurve3(guide.map(([x,y])=>new T.Vector3(x,y,0)));
  const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/3.4)), n=points.length-1;
  const right=[],left=[];
  for(let i=0;i<=n;i++){
    const p=points[i], a=points[Math.max(0,i-1)], b=points[Math.min(n,i+1)];
    const f=r/Math.hypot(b.x-a.x,b.y-a.y), x=(b.y-a.y)*f, y=(a.x-b.x)*f;
    right.push([p.x+x,p.y+y]);
    left.push([p.x-x,p.y-y]);
  }
  function turn(p,[x,y]){
    const a=x-p.x, b=y-p.y, arc=[];
    for(let i=1;i<24;i++){
      const c=Math.cos(Math.PI*i/24), s=Math.sin(Math.PI*i/24);
      arc.push([p.x+c*a-s*b,p.y+s*a+c*b]);
    }
    return arc;
  }
  const path=right.concat(turn(points[n],right[n]),left.reverse(),turn(points[0],left.at(-1)));
  let length=0;
  for(let i=0;i<path.length;i++){
    const p=path[i], a=path[(i+path.length-1)%path.length], b=path[(i+1)%path.length];
    const prev=Math.atan2(p[1]-a[1],p[0]-a[0]), next=Math.atan2(b[1]-p[1],b[0]-p[0]);
    p.push(length,prev+.5*Math.atan2(Math.sin(next-prev),Math.cos(next-prev)));
    length+=Math.hypot(b[0]-p[0],b[1]-p[1]);
  }
  const p=path[0];
  path.push([p[0],p[1],length,p[3]]);
  return {path,length};
}

export function fleet(lowq=false) {
  const club=circuit(west,11), fast=circuit(park,10.65), slow=circuit(park,4.1);
  const boats=[];
  function start(route,x,y,kind,speed){
    let min=Infinity,offset=0;
    for(const [a,b,s] of route.path){
      const d=(a-x)**2+(b-y)**2;
      if(d<min){min=d;offset=s;}
    }
    boats.push({kind,speed,route,offset,id:boats.length});
  }
  // Boats sharing a loop keep their spacing for the entire session.
  start(club,-1310,960,'scull',3.25);
  start(fast,-632,987,'scull',3.16);
  start(fast,-397,1049,'scull',3.16);
  start(slow,-445,1028,'row',1.02);
  if(!lowq){
    start(slow,-761,991,'pedal',1.02);
    start(circuit(north,6.5),135,1172,'pedal',.94);
    start(circuit(east,4.55),982,1377,'row',1.06);
  }
  return boats;
}

export function afloat(boat,t,out={}) {
  const {route:{length,path},offset,speed}=boat;
  let d=(offset+speed*t)%length;
  if(d<0)d+=length; // the first wake samples can precede t=0
  let i=0, j=path.length-1;
  while(j-i>1){
    const m=(i+j)>>1;
    if(path[m][2]<=d)i=m;else j=m;
  }
  const a=path[i], b=path[j], u=(d-a[2])/(b[2]-a[2]);
  out.x=a[0]+(b[0]-a[0])*u;
  out.y=a[1]+(b[1]-a[1])*u;
  out.yaw=a[3]+Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]))*u;
  return out;
}

// The existing row poses face +x with feet forward. Centre the hips
// on the seats, keeping the second rower’s knees clear of the first.
export function seats(kind) {
  if(kind==='pedal')return [[-.28,.408,-.36,0],[-.28,.408,.36,0]];
  if(kind==='row')return [[.02,.264,0,Math.PI],[1.10,.264,0,Math.PI]];
  return [[.45,-.015,0,Math.PI]];
}

// In both row meshes the heels vary slightly with the pose and LOD.
// Ease that small residual out along the calves once when the crew load.
function setFeet(geometry,sole) {
  const p=geometry.attributes.position;
  let heel=Infinity;
  for(let i=0;i<p.count;i++)if(p.getX(i)>.45)heel=Math.min(heel,p.getY(i));
  if(!Number.isFinite(heel))return;
  const dy=sole-heel;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    if(x>.30 && y<.34)p.setY(i,y+dy*T.MathUtils.smoothstep(x,.30,.5)*(1-T.MathUtils.smoothstep(y,.20,.34)));
  }
}

// Rig the existing two seated models at load time. The lower body stays
// seated. Rotate the upper body around the hip and follow each handle
// with the forearm on its own side of the boat.
function rower(geometry) {
  const p=geometry.attributes.position, rest=p.array.slice();
  const weights=new Float32Array(p.count*2);
  const ramp=x=>Math.max(0,Math.min(1,x));
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i);
    const grip=ramp((x-.15)/.385)*ramp((y-.36)/.145);
    weights[i*2]=ramp((y-.305)/.25)*(1-grip);
    weights[i*2+1]=grip;
  }
  p.setUsage(T.DynamicDrawUsage);
  return (dx,dy,dz)=>{
    const c=Math.cos(dx),s=Math.sin(dx);
    for(let i=0,k=0;i<p.count;i++,k+=3){
      const x=rest[k], y=rest[k+1]-.31, z=rest[k+2];
      const f=weights[i*2], g=weights[i*2+1];
      p.array[k]=x+f*((c-1)*x-s*y)-g*dx;
      p.array[k+1]=rest[k+1]+f*((c-1)*y+s*x)+g*dy;
      p.array[k+2]=z+g*dz*(z<0?-1:1);
    }
    p.needsUpdate=true;
  };
}

// Local shaft bases at the two fixed oarlocks. Sweep sternwards on the
// drive, then lift and feather the blades for the return stroke.
const axis=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3();
const pin=new T.Matrix4(),rotation=new T.Matrix4(),worldOar=new T.Matrix4();
export function stroke(boat,phase,animate=true){
  const single=boat.kind==='scull',oars=boat.oars;
  const x=single ? -.15 : -.58, y=single ? .417 : .654, z=single ? .825 : .72;
  const grip=single ? .76 : .67, tip=single ? 1.91 : 1.80;
  const lift=T.MathUtils.smoothstep(-Math.cos(phase),-.48,.45);
  const dx=-.238*Math.sin(phase), dy=(-.053+lift*.266-y)/tip;
  const dz=Math.sqrt(1-dx*dx-dy*dy);
  for(let i=0;i<2;i++){
    const sign=i===0 ? -1 : 1;
    axis.set(dx,dy,sign*dz);
    side.set(-axis.z,0,axis.x).normalize();
    up.crossVectors(side,axis);
    pin.makeBasis(axis,up,side).multiply(rotation.makeRotationX(sign*lift*1.41));
    for(let j=0;j<oars.count;j+=2){
      pin.setPosition(j===0 ? x : .50,y,sign*z);
      worldOar.multiplyMatrices(boat.matrix,pin);
      oars.setMatrixAt(i+j,worldOar);
    }
  }
  oars.instanceMatrix.needsUpdate=true;
  if(animate && boat.poses) {
    const hy=single ? .576 : .855;
    for(const pose of boat.poses)pose(-grip*dx,y-grip*dy-hy,z-grip*dz-.079);
  }
}

const white=[1,1,1];
function craft(world,geo,material,count,lowq,tint=white) {
  const m=new T.InstancedMesh(geo,material,count);
  for(let i=0;i<count;i++)m.setColorAt(i,new T.Color().setRGB(...tint,T.LinearSRGBColorSpace));
  m.userData.flatBase=m.userData.noPhoto=true;
  m.userData.ride='x';
  m.castShadow=!lowq;
  m.receiveShadow=true;
  m.visible=m.frustumCulled=false;
  m.raycast=()=>{};
  world.add(m);
  return m;
}

export function launch(world,material,lowq,waterline){
  const boats=fleet(lowq), O=new T.Object3D(), at=new T.Matrix4(), where={};
  const hulls={scull:K.scull(lowq),row:K.rowBoat(lowq)};

  const shafts={scull:K.oar(true),row:K.oar(false)};
  for(const boat of boats){
    const {id,kind}=boat;
    const tint=kind==='pedal' ? (id%2 ? [.40,.68,.83] : [.92,.61,.115]) : white;
    boat.m=craft(world,hulls[kind] ?? K.pedalBoat(tint),material,1,lowq);
    if(kind!=='pedal')boat.oars=craft(world,shafts[kind],material,kind==='row' ? 4 : 2,lowq);
    boat.men=[];
    boat.matrix=new T.Matrix4();
  }
  function fill(b,beach){
    b.loading=true;
    beach.crew('row',b.id+3,seats(b.kind)).then(list=>{
      for(const m of list){
        m.visible=false;
        m.userData.ride='x';
        m.userData.noPhoto=true;
        const seat=new T.Matrix4();
        m.getMatrixAt(0,seat);
        const rest=b.kind==='scull' ? .122 : b.kind==='row' ? .400 : .531;
        setFeet(m.geometry,rest-seat.elements[13]);
        world.add(m);
        b.men.push({m,seat});
      }
      if(b.oars)b.poses=list.map(m=>rower(m.geometry));
    },err=>console.warn('boats',err));
  }
  const wake=riverWake(world,boats,lowq,waterline,afloat);
  let active=false;
  function tick(t,x,y,on,beach,night=0,drops=0,dist=0){
    if(!on){
      if(active)for(const b of boats){
        b.m.visible=false;
        if(b.oars)b.oars.visible=false;
        for(const q of b.men)q.m.visible=false;
      }
      active=false;
      wake.mesh.visible=false;
      return;
    }
    active=true;
    wake.begin();
    for(const b of boats){
      const {x:px,y:py,yaw}=afloat(b,t,where), d=Math.hypot(px-x,py-y);
      const near=d<(lowq ? 126 : 265);
      if(near && !b.loading)fill(b,beach);
      // A pose request may finish after the camera has moved away.
      const visible=near && b.men.length>0;
      b.m.visible=visible;
      for(const q of b.men)q.m.visible=visible;
      if(b.oars)b.oars.visible=visible;
      if(!visible)continue;
      const p=t*(b.kind==='scull' ? 2.65 : 2.24)+b.id*1.67;
      O.position.set(px,waterline+(lowq ? 0 : .008*Math.sin(p)), -py);
      O.rotation.set(.009*Math.sin(t*.83+b.id),yaw,.004*Math.sin(p),'YXZ');
      O.updateMatrix();
      b.matrix.copy(O.matrix);
      b.m.setMatrixAt(0,b.matrix);
      b.m.instanceMatrix.needsUpdate=true;
      for(const q of b.men){
        q.m.setMatrixAt(0,at.multiplyMatrices(b.matrix,q.seat));
        q.m.instanceMatrix.needsUpdate=true;
      }
      if(b.oars)stroke(b,p,d<(lowq ? 65 : 125));
      wake.draw(b,t,p,Math.hypot(d,dist));
    }
    wake.end(night,drops);
  }
  return {boats,tick,wake:wake.mesh};
}

// The three surveyed fingers at the west side of Daniel Rowing Centre
// (area records 496–498). The existing flat layer is the top of each.
// Give their open ends a fascia, and secure one training shell alongside.
export const berths=[
  [-1389.4,-1371.5,1038.9,1042],
  [-1389.85,-1377.55,1050.85,1054.35],
  [-1390,-1377.8,1062.8,1066.9]
];
function pontoons(chunks,material,lowq,waterline){
  const dock=new Kit();
  const shells=new T.InstancedMesh(K.scull(lowq,true),material,berths.length);
  const colors=[0xefd5a0,0xe79f47,0xe5e8e8];
  for(const [id,[a,b,y0,y1]] of berths.entries()){
    const centre=(a+b)/2, x=a+5.23+id*.57, y=y1+.46;
    shells.setMatrixAt(id,new T.Matrix4().makeTranslation(x,waterline,-y));
    shells.setColorAt(id,new T.Color(colors[id]));
    dock.box(centre,(y0+y1)/2,waterline-.06,b-a,y1-y0,.078-waterline,0,0x9e9787);
    dock.box(a+.04,(y0+y1)/2,.012,.11,y1-y0,.055,0,0xd3cab4);
    for(const side of [-1,1]){
      const endY=side<0 ? y0 : y1;
      dock.box(centre,endY,.012,b-a,.095,.055,0,0xd6cdb9);
      if(!lowq)dock.box(centre,endY,-.25,b-a,.11,.12,0,0x3a4040);
      const u=x+side*3.28, v=y1-.1, line=0x586062;
      dock.box(u,v,.01,.16,.10,.09,0,0x404749);
      dock.box(u,v,.091,.32,.055,.044,0,0x93a1a5);
      const P=[x+side*2.55,y,waterline+.201], Q=[u,v,.105];
      const mid=[(P[0]+u)/2,(y+v)/2,(P[2]+Q[2])/2-.052];
      dock.bar(P,mid,.021,.021,line);
      dock.bar(mid,Q,.021,.021,line);
    }
    if(!lowq){
      for(let u=a+.49;u<b;u+=.52) dock.box(u,(y0+y1)/2,.015,.011,y1-y0,.006,0,0x615b53);
    }
  }
  for(const m of [shells,new T.Mesh(dock.geometry(),material)]){
    m.userData.flatBase=m.userData.noPhoto=true;
    m.userData.coast='rowing centre';
    m.castShadow=!lowq;
    m.receiveShadow=true;
    m.raycast=()=>{};
    chunks.push({m,x:-1382,y:1053,reach:lowq ? 125 : 250});
  }
}

export function riverFleet({world,Lit,chunks,lowq},fall) {
  const waterline=lowq ? 0 : -fall;
  const material=new Lit({vertexColors:true,side:T.DoubleSide,...(lowq ? {} : {roughness:.54})});
  pontoons(chunks,material,lowq,waterline);
  return launch(world,material,lowq,waterline);
}
