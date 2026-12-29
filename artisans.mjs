import {half,depth,rand,placeCraft,craftIndex} from './fair-layout.mjs?v=142';

// Small stalls in the artists' market. Positive v is the public side.
// Geometry is in metres and batches with the existing street materials.
const canvas=[0xf2ead8,0xf2f0e7,0xe7ddc9,0xeee8d8,0x914241,0x316f79,0xd6dfda,0x425a7b];
const linen=[0x293750,0x77404a,0xdfd4bf,0x456762,0xb57e5b,0x303333,0x827c66,0x643c2c];
const dye=[0x8b3544,0xc46438,0x347880,0xeec583,0x47456a,0x98aca0,0xc28a58,0x506a4b];
const clay=[0xd6caba,0xa96648,0x1a555c,0x448896,0x52464d,0xe2d7c5,0x87a590,0x764633];
const timber=0x81583c, alloy=0xb2b6b4;
const counter=.823;
const choose=(array,u)=>array[Math.floor(u*array.length)];

export function stall(A,D,p,C){
  const {id,x,y,c,s,a}=p;
  const h=k=>rand(id,k);
  const P=(u,v,z)=>[x+c*u-s*v,z,-(y+s*u+c*v)];
  const box=(bin,u,v,z,t,L,W,col,angle=a)=>
    bin.box(x+c*u-s*v,y+s*u+c*v,z,t,L,W,angle,col);
  const fabric=C(choose(canvas,h(1))), cloth=C(choose(linen,h(3)));
  const tint=(col,f)=>col.clone().multiplyScalar(f);
  const eave=2.265+h(4)*.115, peak=eave+.48+.24*h(5);
  const corners=[[-half,-depth],[half,-depth],[half,depth],[-half,depth]];
  // Telescoping legs and iron feet. Weathered canvas dips between the
  // ribs. A thin contrasting hem is visible above each stall.
  for(const [i,[u,v]] of corners.entries()){
    const du=.917*u,dv=.91*v;
    box(A,du,dv,0,eave+.015,.047,.047,alloy);
    if(D){
      box(D,du,dv,0,.052,.134,.133,0x5e6463);
      box(D,du,dv,1.32,1.367,.061,.061,0x444c51);
    }
    const [U,V]=corners[(i+1)%4],n=i===2&&D?8:D?4:2;
    const rim=(j,z)=>P(u+(U-u)*j/n,v+(V-v)*j/n,z);
    const drape=j=>eave-.147-.036*Math.sin(Math.PI*j/n)-.011*(j%2);
    for(let j=0;j<n;j++){
      const L=rim(j,eave),R=rim(j+1,eave),z=drape(j),Z=drape(j+1);
      const f=tint(fabric,.9+.11*h(70+i*n+j));
      A.tri(L,R,P(0,0,peak),f);
      A.quad(rim(j,z),rim(j+1,Z),R,L,tint(f,.89));
      if(D)D.quad(rim(j,z-.018),rim(j+1,Z-.018),rim(j+1,Z),rim(j,z),tint(f,.64));
    }
    if(D){
      const left=P(du,dv,eave-.097),right=P(.917*U,.91*V,eave-.097);
      D.quad(left,right,P(.917*U,.91*V,eave-.054),P(du,dv,eave-.054),C(alloy));
      D.quad(P(du,dv,eave-.032),P(0,0,peak-.04),P(0,0,peak-.011),P(du,dv,eave-.001),C(alloy));
    }
  }
  // A folded textile covers the public side of the trestle table.
  box(A,0,.305,.748,counter-.015,2.12,.748,timber);
  box(A,0,.305,counter-.015,counter,2.153,.765,cloth);
  for(const u of [-.948,.948]){
    box(A,u,.023,0,.75,.057,.059,timber);
    box(A,u,.598,0,.75,.057,.059,timber);
    const sign=Math.sign(u);
    A.quad(P(1.067*sign,.678,.092),P(1.067*sign,-.068,.155),
      P(1.067*sign,-.068,counter),P(1.067*sign,.678,counter),tint(cloth,.82));
  }
  const folds=D?14:4;
  for(let i=0;i<folds;i++){
    const point=(j,top)=>P(2.133*(j/folds-.5),top?.683:.685+.022*(j%2),top?counter:.059+.065*h(26+j));
    A.quad(point(i,false),point(i+1,false),point(i+1,true),point(i,true),tint(cloth,.86+.16*h(43+i)));
  }

  const piece=Math.floor(h(22)*4);
  if(piece===0){
    // Thrown stoneware. The dark interior stops below the contrasting rim.
    const pot=(u,v,r,H,i)=>{
      const seg=D?9:6, glu=C(choose(clay,h(121+i)));
      const ring=(j,y,f)=>P(u+Math.cos(j*2*Math.PI/seg)*r*f,v+Math.sin(j*2*Math.PI/seg)*r*f,counter+H*y);
      for(let j=0;j<seg;j++){
        const band=(z,m,Z,M,col,bin=A)=>bin.quad(ring(j,z,m),ring(j+1,z,m),ring(j+1,Z,M),ring(j,Z,M),col);
        const neck=i%3===0?.93:.61;
        band(0,.64,.52,1,tint(glu,.86));
        band(.52,1,.91,neck,glu);
        band(.91,neck,1,neck+.067,tint(glu,1.24));
        A.tri(ring(j,1,neck+.067),ring(j+1,1,neck+.067),P(u,v,counter+.94*H),tint(glu,.29));
      }
    };
    for(let j=0;j<6;j++)pot(-.855+.342*j,.156,.124+.021*h(5+j),.168+.164*h(83+j),j);
    if(D)for(let j=0;j<7;j++)pot(-.866+j*.28,.493,.083+.034*h(8+j),.096+.066*h(73+j),10+j);
  }else if(piece===1){
    // Framed prints and postcard trays. Each image is made of original
    // coloured panels; no downloaded imagery or brand marks.
    for(let i=0;i<4;i++){
      const u=-.774+i*.513,H=.313+.235*h(61+i);
      box(A,u,.064,counter,counter+.044,.475,.207,timber);
      box(A,u,.064,counter+.043,counter+H,.448,.031,i%2?0x744937:0x413d3a);
      const at=(x,y,f=0)=>P(u+.385*x,.081+f*.002,counter+.067+(H-.1)*y);
      const sky=C(choose(dye,h(34+i))), sea=C(choose(clay,h(65+i)));
      A.quad(at(-.5,0),at(.5,0),at(.5,1),at(-.5,1),C(0xf7efd9));
      if(D){
        D.quad(at(-.431,.091,1),at(.431,.091,1),at(.431,.912,1),at(-.431,.912,1),sky);
        D.quad(at(-.431,.091,2),at(.431,.091,2),at(.431,.33,2),at(-.431,.54,2),sea);
        D.tri(at(-.425,.091,3),at(.321,.092,3),at(-.22,.615,3),C(0xc59552));
      }
      box(A,u,.46,counter,counter+.048,.447,.343,choose(linen,h(244+i)),a+.069*(i%2?1:-1));
      if(D)box(D,u,.46,counter+.047,counter+.051,.393,.294,choose(dye,h(232+i)),a+.069*(i%2?1:-1));
    }
  }else if(piece===2){
    // Folded woven scarves, strips of colour along the selvedges.
    for(let i=0;i<5;i++){
      const u=-.82+.41*i,n=3+Math.floor(4*h(8+i)),H=.044;
      for(let j=0;j<n;j++){
        const angle=a+.084*(h(89+i*5+j)-.5),z=counter+j*H;
        box(A,u,.324,z,z+H,.373,.561,choose(dye,h(50+i*5+j)),angle);
        if(D&&j===n-1)for(let k=0;k<3;k++)
          box(D,u,.49+.026*k,z+H,z+H+.003,.34,.016,0xeace9f);
      }
    }
  }else{
    // Inset felt trays and a row of metal pendants on display cards.
    for(let i=0;i<4;i++){
      const u=-.765+i*.512;
      box(A,u,.357,counter,counter+.055,.475,.531,0x985d3c);
      box(A,u,.357,counter+.054,counter+.059,.432,.484,i%2?0xf1debe:0x292832);
      box(A,u,.016,counter,counter+.062,.213,.117,timber);
      box(A,u,.016,counter+.057,counter+.29,.188,.031,0xe2d8c6);
      if(!D)continue;
      const gold=0xcb9746;
      D.tri(P(u-.061,.033,counter+.262),P(u,.033,counter+.116),P(u+.062,.033,counter+.262),C(gold));
      D.tri(P(u-.053,.035,counter+.262),P(u,.035,counter+.134),P(u+.052,.035,counter+.262),C(0xe2d8c6));
      for(let j=0;j<12;j++){
        const X=u+.139*((j%3)-1),Y=.173+.127*Math.floor(j/3),z=counter+.059;
        const col=C(j%2?gold:choose(dye,h(j+i)));
        const points=[P(X-.036,Y,z),P(X,Y+.046,z),P(X+.036,Y,z),P(X,Y-.046,z)];
        for(let k=0;k<4;k++)D.tri(points[k],points[(k+1)%4],P(X,Y,z+.031),col);
      }
    }
  }
  return piece;
}

export async function craftFair({Bin,C,ctx,free,fair,log}){
  const pitches=placeCraft({trees:ctx.trees,free,clear:ctx.clear,taken:ctx.occupied});
  // Street streaming culls by the whole batch. Keep the fragile details
  // near the viewer even on long views down the market.
  const batches=new Map(),artists=[];
  const pieces=[0,0,0,0];
  let n=0,main=0,fine=0;
  function make(reach){
    const b=new Bin(reach);
    b.when=fair;
    b.temporary=true;
    return b;
  }
  for(const p of pitches){
    const k=Math.floor(p.at/74);
    let batch=batches.get(k);
    if(!batch)batches.set(k,batch=[make(ctx.lowq?130:335),ctx.lowq?null:make(68)]);
    pieces[stall(batch[0],batch[1],p,C)]++;
    if(rand(p.id,63)<.83){
      const u=rand(p.id,64)-.5,v=-.56;
      artists.push({x:p.x+p.c*u-p.s*v,y:p.y+p.s*u+p.c*v,a:p.a+Math.PI/2-u*.46,
        i:Math.floor(8*rand(p.id,65)),t:rand(p.id,66),seed:p.id});
    }
    if(++n%14===0)await ctx.yieldBatch();
  }
  for(const [A,D] of batches.values()){
    main+=A.triangles;A.done();
    if(D){fine+=D.triangles;D.done(false);}
    await ctx.yieldBatch();
  }
  log.craft=n;
  log.artisans={pieces,main,fine,artists:artists.length};
  const reach=ctx.lowq?26:48;
  return {pitches,covers:craftIndex(pitches),
    draw(x,y,t,person,seen){
      if(x< -2300||x> -2080||y< -2370||y> -1900||!fair())return;
      for(const q of artists){
        if((x-q.x)**2+(y-q.y)**2>reach**2 || !seen(q.x,q.y))continue;
        // Match the existing wait/phone poses' rooted feet.
        person(q.i,q.t<.17?'phone':'wait',q.x,q.y,0,q.a+.084*Math.sin(q.seed+.5*t),null,0,q.t);
      }
    }};
}
