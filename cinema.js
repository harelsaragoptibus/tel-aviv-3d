// Cinematheque, HaArba'a. The chamfer and both adjoining walls use vertices
// of building 27503. Entrance details and forecourt inferred from the 2022
// orthophoto and the August 2023 view by Yossi pik on Wikimedia Commons.
import * as THREE from 'three';

// One atlas and one draw for all lettering. The programme graphics are original.
function lettering(ctx,M){
  const atlas=document.createElement('canvas'), size=ctx.lowq?512:1024;
  atlas.width=atlas.height=size;
  const pen=atlas.getContext('2d');pen.scale(size/1024,size/1024);
  const pos=[],uv=[];
  function graphic(points,x,y,w,h){
    const a=[[x,y+h],[x+w,y+h],[x+w,y],[x,y]];
    for(const i of [0,1,2,0,2,3]){
      const [u,v,z]=points[i];pos.push(u,z,-v);
      uv.push(a[i][0]/1024,1-a[i][1]/1024);
    }
  }
  function label(s,x,y,sz,c,w=460){
    pen.fillStyle=c;pen.font='bold '+sz+'px Arial,sans-serif';pen.fillText(s,x,y,w);
  }
  const dark='#2a2321',pale='#fbe4cd',red='#c45032';
  for(const [i,s] of ['סינמטק','תל אביב','מרכז הקולנוע','film centre','tel aviv cinematheque'].entries()){
    label(s,24,80+i*65,48,'#dc7454');label(s,20,76+i*65,48,dark);
  }
  pen.save();pen.translate(505,375);pen.rotate(Math.PI*.5);label('סינמטק תל אביב    TEL AVIV CINEMATHEQUE',0,44,44,dark,610);pen.restore();
  for(let j=0;j<2;j++){
    pen.save();pen.translate(514+255*j,2);
    pen.fillStyle=j?'#7a2428':'#0d2338';pen.fillRect(0,0,252,510);
    pen.fillStyle=j?'#efb85a':'#f27041';pen.beginPath();pen.arc(126,186,90,0,2*Math.PI);pen.fill();
    for(let i=0;i<12;i++){
      const h=66+Math.sin(i*2.3+j)*33;
      pen.fillStyle=i%2?'#152432':'#294453';pen.fillRect(21*i,283-h,21,h);
      pen.fillStyle=pale;pen.fillRect(21*i+4,290-h,4,7);
    }
    label('סינמטק תל אביב',16,41,22,pale,219);
    label(j?'סרטי לילה':'קולנוע מקומי',13,346,43,pale,226);
    label(j?'AFTER HOURS':'ON SCREEN',16,388,30,'#ffcd93',219);
    for(let i=0;i<5;i++) {pen.fillStyle=pale;pen.fillRect(17,413+i*12,216-(i%3)*30,3)}
    pen.restore();
  }
  pen.fillStyle='#17212d';pen.fillRect(526,526,492,490);
  for(let i=0;i<24;i++){
    pen.strokeStyle=i%3===1?red:'#60798a';pen.lineWidth=5;
    pen.beginPath();pen.arc(954,708,24+i*12,1.25,5.2);pen.stroke();
  }
  label('סינמטק',548,906,84,pale,390);
  label('TEL AVIV',552,960,44,'#ff915e');
  return {graphic,finish(){
    const tx=new THREE.CanvasTexture(atlas);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;
    const mt=new ctx.Lit({map:tx,side:THREE.DoubleSide,alphaTest:.38,emissive:0xffd9b5,emissiveMap:tx,emissiveIntensity:.06});
    (M.signs??=[]).push(mt);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
    const m=new THREE.Mesh(geo,mt);m.raycast=()=>{};m.receiveShadow=true;ctx.world.add(m);
  }};
}
function edge(a,b){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/len,v=(b[1]-a[1])/len;
  const p=(s,d,z)=>[a[0]+u*s+v*d,a[1]+v*s-u*d,z];
  return Object.assign(p,{len,u,v,n:[v,-u,0],yaw:Math.atan2(v,u)});
}
export function cinema({ctx,M,p,S,F,con,warm,dk,st,solid,flat,lampsAt}){
  // Geometric anchors survive the winding change used by the wall mesher.
  const corner=(x,y)=>p.reduce((a,b)=>Math.hypot(a[0]-x,a[1]-y)<Math.hypot(b[0]-x,b[1]-y)?a:b);
  const A=corner(-981.5,-1868), B=corner(-979,-1873.25);
  const C=corner(-960.5,-1879.5), D=corner(-975.25,-1849.5);
  const front=edge(A,B),south=edge(B,C),west=edge(D,A),W=front.len;
  const red=0xd45133,lip=0x9f321e,vermilion=0xd96340,chrome=0x979694;
  const glyph=lettering(ctx,M);
  const rect=(P,a,b,d,h,k)=>[P(a,d,h),P(b,d,h),P(b,d,k),P(a,d,k)];
  const box=(P,a,b,d,t,z,h,c)=>S.hexa(rect(P,a,b,d,z,h),rect(P,a,b,d+t,z,h),c);
  // The pair of stone roof vents, the slim red return at the far corner.
  for(const [s,d] of [[4.5,-8.5],[15.5,-5]]){
    const q=south(s,d,0);
    st.box(q[0],q[1],12.8,4.6,4.6,4.2,0xe5d9bb,south.yaw);
    box(south,s-.72,s+.72,d+2.32,.09,14.4,15.9,red);
    dk.quad(...rect(south,s-.54,s+.54,d+2.43,14.56,15.74),0);
    for(let j=0;j<6;j++)F.bar(south(s-.53,d+2.46,14.7+j*.17),south(s+.53,d+2.46,14.7+j*.17),.05,.045,0x53585a);
  }
  // The triangular folded sheet over a deep reveal.
  S.quad(...rect(front,-.14,W+.16,2.5,4.65,10.6),red);
  S.tri(front(-.14,2.53,4.65),front(W+.16,2.53,4.65),front(-.14,2.53,10.6),0xc7462a);
  S.quad(...rect(front,-.14,W+.16,.06,4.55,4.68).map((q,i)=>i>1?front(i===2?W+.16:-.14,2.54,4.68):q),lip);
  for(const s of [-.14,W+.16])S.quad(front(s,0,4.56),front(s,2.53,4.66),front(s,2.53,10.6),front(s,0,10.6),lip);
  S.quad(front(-.14,0,10.6),front(-.14,2.54,10.6),front(W+.16,2.54,10.6),front(W+.16,0,10.6),red);
  for(let j=0;j<24;j++){
    const u=(j+.4)/24;
    F.bar(front(-.11+W*u,2.55,4.69),front(-.11+W*u,2.55,10.5-u*5.8),.015,.018,lip);
    F.bar(front(-.08+W*u,2.55,10.57-u*5.83),front(W+.11,2.55,10.57-u*5.83),.016,.013,lip);
  }
  glyph.graphic(rect(front,.08,W-.88,2.59,4.92,8.15),1,2,493,362);
  const pylon=W+.23;
  box(front,pylon-.23,pylon+.23,-.4,3.41,.75,15.7,vermilion);
  box(front,pylon-.26,pylon+.26,2.97,.06,.75,15.65,red);
  glyph.graphic(rect(front,pylon-.205,pylon+.205,3.05,2,12.5),448,376,57,617);
  box(south,17.8,18.18,0,1.35,3.5,14.2,red);
  const entry=(P,a,b,n,main=false)=>{
    const z=.75,h=3.9;
    if(!main){
      st.quad(P(a-.21,.1,.76),P(a-.21,.1,4.3),P(b+.21,.1,4.3),P(b+.21,.1,.76),0x9a8b7d);
      box(P,a-.27,b+.27,.12,.46,4.08,4.32,0xdcd0b9);
    }
    warm.quad(...rect(P,a,b,.14,z,h),main?0x152027:0x23323b);
    for(let j=0;j<=n;j++){
      const x=a+(b-a)*j/n;
      F.bar(P(x,.21,z),P(x,.21,h),.085,.14,0x99342b,P.n);
      if(j>0&&j<n)F.bar(P(x-.09,.34,1.48),P(x-.09,.34,1.96),.028,.035,chrome);
    }
    for(const k of [z+.07,1,3.1,h])F.bar(P(a,.21,k),P(b,.21,k),.115,.14,0x99342b,P.n);
    if(!ctx.lowq)for(let i=0;i<n;i++){
      const x=a+(b-a)*i/n;
      dk.quad(...rect(P,x+.1,x+.19,.16,1.16,2.98),0);
    }
  };
  entry(front,.05,W-.15,5,true);
  for(const P of [west,south]){
    const m=P===south?4.38:P.len-4.8;
    entry(P,m-1.78,m+1.78,3);
    box(P,m-2.45,m+2.45,.04,.24,5.24,10.7,0x13161a);
    glyph.graphic(rect(P,m-2.22,m+2.22,.31,5.44,10.5),530,530,485,481);
    for(let j=0;j<10;j++){
      const s=(j*1.85+.5)%P.len;
      for(let z=.9;z<13.5;z+=1.8)F.bar(P(s,.021,z),P(s,.021,z+.9),.018,.012,0xb6aa96);
    }
  }
  // Broad mitred steps turning round the chamfer. All treads sit on the preceding one.
  const turn=(P,Q,d)=>d*(P.u*Q.v-P.v*Q.u)/(1+P.u*Q.u+P.v*Q.v);
  for(let k=0;k<5;k++){
    const d=6.2-.39*k,j0=turn(west,front,d),j1=turn(front,south,d);
    const corner=[west(7,0),A,B,south(15,0),south(15,d),south(-j1,d),front(-j0,d),west(7,d)].map(q=>q.slice(0,2));
    con.prism(corner,k*.15,(k+1)*.15,0xc1b6a4,0xded5c6);
    if(k===0)solid.push(corner);
    for(const [P,a,b] of [[front,-j0,W+j1],[south,-j1,15],[west,7,west.len+j0]])
      F.bar(P(a,d+.005,k*.15+.124),P(b,d+.005,k*.15+.124),.025,.023,0x9a9286);
  }
  for(const [P,s] of [[front,.18],[front,5.45],[south,4],[south,12],[west,12]]){
    for(const [d,z] of [[3.95,.75],[6.45,0]]){
      F.cyl(...P(s,d).slice(0,2),z,z+.92,.025,.025,chrome,6);
      F.cyl(...P(s,d).slice(0,2),z,z+.05,.065,.065,chrome,8);
    }
    F.bar(P(s,3.95,1.67),P(s,4.52,1.67),.055,.055,chrome);
    F.bar(P(s,4.52,1.67),P(s,6.39,.92),.055,.055,chrome);
    F.bar(P(s,6.39,.92),P(s,6.46,.92),.055,.055,chrome);
  }
  for(const [P,s] of [[front,2.25],[south,5.65]]){
    const [x,y]=P(s,3.1);
    F.cyl(x,y,.75,.83,.43,.43,0x716d65);
    F.cyl(x,y,.82,3.56,.043,.043,0xe0dbce);
    for(let i=0;i<8;i++){
      const q=j=>[x+Math.cos(j*Math.PI/4)*1.81,y+Math.sin(j*Math.PI/4)*1.81,3.4];
      F.tri([x,y,3.74],q(i),q(i+1),i%2?0xe4d9c6:0xf3efdf);
      F.bar([x,y,3.7],q(i),.022,.025,0xc1bcb0);
    }
    for(const t of [-.77,.77]){
      const [a,b]=P(s+t,3.1);
      F.box(a,b,1.17,.43,1.75,.08,0x986b42,P.yaw);
      for(const m of [-.65,.65]) F.box(...P(s+t,3.1+m).slice(0,2),.75,.35,.06,.42,chrome,P.yaw);
    }
    lampsAt.push([x,y,3.21]);
  }
  // Lit poster columns beside the broad path, with an unobstructed through route.
  for(const [j,[x,y]] of [[-983,-1886.7],[-972,-1886.6],[-956,-1886.1]].entries()){
    if(ctx.roadGap(x,y)<1.35||ctx.inside(x,y))continue;
    F.cyl(x,y,0,.3,.58,.53,0x343639,12);
    F.cyl(x,y,.3,2.42,.47,.47,0x282e39,12);
    F.cyl(x,y,2.42,2.57,.58,.54,0x33363a,12);
    solid.push([[x-.6,y-.6],[x+.6,y-.6],[x+.6,y+.6],[x-.6,y+.6]]);
    for(let i=0;i<16;i++){
      const q=(k,h)=>[x+.49*Math.cos(k*Math.PI/8),y+.49*Math.sin(k*Math.PI/8),h];
      glyph.graphic([q(i,.34),q(i+1,.34),q(i+1,2.39),q(i,2.39)],516+((j+Math.floor(i/4))%2)*255+i%4*62,4,62,505);
    }
  }
  flat('film',.119,[[-1002,-1871],[-984,-1861],[-974,-1874],[-951,-1880],[-951,-1889],[-986,-1890],[-1002,-1892]]);
  glyph.finish();
}
