import {faces,mole} from './harbour.mjs?v=143';
import * as THREE from 'three';
import {bx,cy,ln,mg,sp,tor} from './furniture-kits.js?v=143';

// Old port crane, 1938. Pivot at OSM node 8264333595. The jib points
// ESE in the orthophoto. Sizes, component colours and lighting inferred
// from the port's photograph. The boat is an open light sculpture.
export const craneAt=[-1961,1109.11];
const black=0x27292b,iron=0x41444a,red=0x674537,wire=0x52545a;
export function oldCrane({Lit,lowq}){
  const model=new THREE.Group();
  model.position.set(craneAt[0],0,-craneAt[1]);
  model.rotation.y=-.19;
  model.name='Namal / cargo crane';
  const frame=[],lamp=[],glass=[];
  const box=(...a)=>frame.push(bx(...a));
  const beam=(a,b,r=.085,c=iron,n=4)=>frame.push(ln(a,b,r,c,n));
  const rope=(a,b)=>beam(a,b,.023,wire,5);
  const strip=(a,b)=>lamp.push(ln(a,b,.027,0xc5c9c5,5));
  const drum=(r,h,y,c)=>frame.push(cy(r,r,h,0,y,0,c,lowq?12:20));
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
  // Four riveted corner posts, crossed diagonal bracing and three
  // landings. Fixed glass enclosure round the bottom of the tower.
  for(let i=0;i<4;i++){
    const [x,z]=corners[i],[u,v]=corners[(i+1)%4];
    box(.432,.195,.432,x,.016,z,black);
    box(.166,6.132,.166,x,.159,z,iron);
    for(let j=0;j<3;j++){
      const h=.256+j*1.966;
      beam([x,h,z],[u,h+1.966,v],.117,iron);
      beam([u,h,v],[x,h+1.966,z],.097,black);
      beam([x,h,z],[u,h,v],.107,black);
    }
    if(!lowq){
      for(const y of [.269,2.212,4.211,6.09])
        box(.225,.257,.225,x,y-.097,z,black);
      const side=x===u,g=side?1:0;
      glass.push(bx(side?.018:3.017,2.093,side?3.017:.018,
        g*1.51*x,.087,(1-g)*1.51*z,0xbacbd0));
      box(.066,2.222,.066,x*1.51,.044,z*1.51,black);
      for(const h of [.079,2.241])
        beam([x*1.51,h,z*1.51],[u*1.51,h,v*1.51],.054,iron);
    }
  }
  for(let i=1;i<=3;i++)box(2.15,.134,2.15,0,.182+1.966*i,0,black);
  if(!lowq){
    for(const z of [-.329,.273])
      beam([.658,.3,z],[.658,6.09,z],.043,red);
    for(let j=0;j<18;j++)
      beam([.658,.408+j*.326,-.329],[.658,.408+j*.326,.273],.029,red);
    box(.512,.391,.043,0,1.37,1.574,0xc1954a);
    for(let i=0;i<3;i++)box(.377-.07*i,.018,.016,0,1.653-i*.061,1.597,black);
  }
  drum(1.202,.205,6.232,iron);
  drum(.824,.344,6.42,black);
  drum(.659,.128,6.749,red);
  // Lattice boom. Two parallel trusses taper towards the sheave.
  const top=8.643;
  const stations=[-5.229,-3.68,-2.09,-.71,.54,1.889,3.224,4.5,5.68,6.634,7.549];
  const heel=x=>6.889+Math.max(0,x-2.087)*.112;
  for(const side of [-1,1]){
    const z=side*.68;
    beam([0,6.43,z],[-1.67,6.982,z],.116);
    beam([0,6.43,z],[1.4,6.982,z],.116);
    for(let i=0;i<stations.length;i++){
      const x=stations[i],b=heel(x);
      beam([x,b,z],[x,top,z],.109,iron);
      if(side===1){
        beam([x,b,z],[x,b,-z],.105,black);
        beam([x,top,z],[x,top,-z],.107,iron);
      }
      if(i===0)continue;
      const a=stations[i-1],h=heel(a);
      beam([a,h,z],[x,b,z],.156,black);
      beam([a,top,z],[x,top,z],.141,black);
      beam([a,x<0?top:h,z],[x,x<0?b:top,z],.109,iron);
      if(!lowq){
        beam([a,h-.118,z],[x,b-.118,z],.042,red,5);
        beam([a,h-.185,z],[x,b-.185,z],.032,iron,5);
        beam([a,h,-z],[x,b,z],.053,iron);
      }
    }
    rope([-3.772,9.236,.521*side],[6.617,8.987,.521*side]);
    rope([6.589,8.76,.296*side],[6.481,5.997,.136*side]);
    rope([6.865,8.786,.296*side],[6.481,5.997,.136*side]);
    box(1.347,.74,.536,-.19,6.81,z*1.43,0x223148);
    frame.push(cy(.256,.363,.518,-.421,7.536,z*1.413,black,9),
      sp(.273,-.417,8.053,z*1.413,iron,1,.73,1,8));
  }
  box(2.159,.166,1.726,-3.61,8.713,0,iron);
  const pulley=(x,y,r,d)=>{
    for(const side of [-1,1]){
      const z=side*d;
      frame.push(tor(r,.058,x,y,z,black,'z',lowq?9:14));
      for(let i=0;i<(lowq?3:6);i++){
        const a=i*Math.PI/(lowq?3:6),dx=r*Math.cos(a),dy=r*Math.sin(a);
        beam([x-dx,y-dy,z],[x+dx,y+dy,z],.046,red,4);
      }
    }
    beam([x,y,-d-.082],[x,y,d+.082],r*.361,red,8);
  };
  pulley(-3.98,8.917,.366,.499);pulley(-2.942,8.971,.309,.499);
  pulley(6.623,8.693,.314,.338);pulley(6.481,6.026,.199,.156);
  box(.387,.281,.344,6.476,5.752,0,iron);
  frame.push(tor(.183,.056,6.48,5.609,0,black,'z',10));
  for(const s of [-1,1]){
    beam([6.48,5.446,0],[6.48+.149*s,5.249,0],.061,black,6);
    beam([6.48+.149*s,5.249,0],[6.48+.288*s,5.331,0],.061,iron,6);
  }

  // The boat hangs from four slings. Thin rigid tubes tie its keel
  // back to the tower, so there is no swinging animation.
  for(const s of [-1,1]){
    const z=s*.832;
    for(const dx of [-1.546,1.546])rope([6.481,5.373,0],[6.481+dx,4.203,z*.939]);
    beam([.967,3.743,z],[4.949,3.743,z],.046,iron,5);
    beam([.967,3.521,z],[5.047,3.521,z],.046,iron,5);
    let last;
    const steps=lowq?6:10;
    for(let i=0;i<=steps;i++){
      const u=i*2/steps-1, k=1-u*u, x=6.46+u*1.973, y=4.059+.251*u*u;
      const p=[x,y,z*(.62+.429*k)],q=[x-.088*u,3.491+.153*u*u,z*(.581+.362*k)];
      const b=[x-.403*u,3.139+.211*u*u,0];
      if(last){
        strip(last.p,p);strip(last.q,q);
        if(s===1)strip(last.b,b);
      }
      if(!lowq||i%2===0){strip(p,q);strip(q,b);}
      if(i===0||i===steps){
        strip(p,[p[0],p[1],0]);strip(q,[q[0],q[1],0]);
      }
      last={p,q,b};
    }
  }
  const light=new Lit({vertexColors:true,roughness:.38,metalness:.4,
    emissive:0xffc571,emissiveIntensity:.014});
  function add(g,m,name){
    const o=new THREE.Mesh(mg(g),m);
    o.name=name;
    o.castShadow=o.receiveShadow=!m.transparent;
    o.raycast=()=>{};
    model.add(o);
    return o;
  }
  add(frame,new Lit({vertexColors:true,roughness:.538,metalness:.464}),'1938 / jib');
  add(lamp,light,'1938 / boat');
  const shield=glass.length&&add(glass,new Lit({vertexColors:true,roughness:.081,
    transparent:true,opacity:.157,depthWrite:false}),'1938 / casing');
  function tick(camera,dark){
    const d=Math.hypot(camera.x-model.position.x,camera.z-model.position.z,camera.y);
    model.visible=d<(lowq?742:1540);
    if(!model.visible)return;
    if(shield)shield.visible=d<171;
    light.emissiveIntensity=.012+4.136*dark;
  }
  return {model,tick};
}


// The harbour side has straight steel handrails, low cross-head
// bollards, fenders and ladders. Only the quay faces are surveyed.
// The fittings are representative, with spacing set in physical metres.
export function quayHardware({Lit,lowq}){
  const x0=-1920,y0=1120,steel=0x757979,enamel=0xccc9b9,tyre=0x353635;
  const pieces=[];
  const line=(a,b,r,c,n=4)=>pieces.push(ln(a,b,r,c,n));
  function face(start,end,rail){
    const [x,y]=start,dx=end[0]-x,dy=end[1]-y;
    const length=Math.hypot(dx,dy),u=dx/length,v=dy/length;
    // Positive t points out into the water.
    const at=(s,t,h)=>[x+u*s-v*t-x0,h,y0-y-v*s-u*t];
    const post=(s,t,h,r,c,n)=>pieces.push(cy(r,r,h,...at(s,t,.054),c,n));
    const spans=Math.ceil(length/2.315),bay=length/spans;
    for(let j=0;j<spans;j++){
      const s=j*bay,ladder=j%21===8;
      if(rail){
        post(s,-.197,1.042,.041,steel,5);
        if(j===spans-1)post(length,-.197,1.042,.041,steel,5);
        if(!ladder)for(const h of (lowq?[.556,1.092]:[.39,.723,1.092]))
          line(at(s,-.197,h),at(s+bay,-.197,h),h>1?.046:.025,h>1?enamel:steel,5);
      }
      if(ladder){
        const c=s+bay*.5;
        for(const dir of [-1,1]){
          const d=c+dir*.293;
          line(at(d,.237,-2.499),at(d,.237,.608),.051,steel,6);
          line(at(d,.237,.608),at(d,-.218,.608),.051,steel,6);
          post(d,-.218,.554,.051,steel,6);
        }
        for(let k=0;k<7;k++)
          line(at(c-.293,.232,-.159-k*.317),at(c+.293,.232,-.159-k*.317),.032,steel,5);
      }else if(j%4===1){
        const d=s+bay*.5;
        post(d,-.076,.078,.196,black,7);
        post(d,-.076,.291,.102,iron,7);
        line(at(d-.246,-.076,.341),at(d+.246,-.076,.341),.093,black,6);
        for(const dir of [-1,1]){
          const e=d+dir*.387;
          line(at(e,.048,-.191),at(e,.048,-1.873),.144,tyre);
          if(!lowq)for(const h of [-.437,-1.567])
            line(at(e,.02,h),at(e,.163,h),.054,steel,6);
        }
      }
    }
  }
  for(const j of [1,3,4,6,7])face(faces[j].slice(1),faces[j+1].slice(1),true);
  // Access from the outer pier is open beside the crane.
  for(const j of [6,7,9,10,11])face(mole[j],mole[j+1],false);
  const g=mg(pieces),m=new THREE.Mesh(g,new Lit({vertexColors:true,metalness:.32,roughness:.59}));
  m.position.set(x0,0,-y0);
  m.name='Namal / berths';
  m.castShadow=!lowq;m.receiveShadow=true;
  m.raycast=()=>{};
  return m;
}
