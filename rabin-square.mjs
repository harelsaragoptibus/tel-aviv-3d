import * as T from 'three';
import {ParkKit} from './luna-kit.mjs?v=141';
import {publicGround,squareStone,greenLawn,roadBase} from './plaza-surface.mjs?v=141';
import {station,plaza,northLawn,southLawn,forecourt,publicShade} from './rabin-plan.mjs?v=141';
import {crawler,tipper} from './site-plant.mjs?v=141';

const v=(x,y,h=0)=>new T.Vector3(x,h,-y);
const blue=0x508087,mint=0x347261,rail=0xa9b3ac,light=0xd5d7cc,dark=0x494946,white=0xefebe2;
const rust=0x7f4934,red=0xae422e,ochre=0xc38532;

// An opaque hoarding around the temporary station keeps the surviving
// southern garden open. Work equipment is illustrative. Leave the trees
// and the inverted steel pyramid intact.
function panels(k,ctx){
  const P=station,N=P.length;
  let occupied=0;
  for(let i=0;i<N;i+=2){
    const x=P[i],y=P[i+1],dx=P[(i+2)%N]-x,dy=P[(i+3)%N]-y;
    const a=Math.atan2(dy,dx),d=Math.hypot(dx,dy),n=Math.ceil(d/(ctx.lowq?4.6:2.66)),w=d/n;
    const at=(t,z,o=0)=>v(x+dx*t/n+dy*o/d,y+dy*t/n-dx*o/d,z);
    for(let j=0;j<n;j++){
      const u=at(j+.5,0);
      if(ctx.roadGap(u.x,-u.z)<.36||ctx.treeNear(u.x,-u.z,.51)<.51||
         ctx.treeNear(at(j,0).x,-at(j,0).z,.34)<.34)continue;
      const board=(i+j)%17<4;
      k.slab(at(j+.5,-.048),w+.016,2.07,.087,a,board?0x427770:mint);
      k.slab(at(j,-.056),.094,2.161,.126,a,rail);
      k.slab(at(j+.5,2.016),w,.067,.118,a,light);
      occupied++;
      if(ctx.lowq)continue;
      k.slab(at(j+.5,.047),w,.181,.109,a,dark);
      for(const s of [-1,1])k.panel(at(j+.5,.247,s*.055),w,.11,a,0x73ad89);
      if(board){
        k.panel(at(j+.5,.919,.052),.762,.62,a,white);
        k.panel(at(j+.5,1.399,.069),.767,.135,a,red);
        for(let b=0;b<4;b++)k.panel(at(j+.54,1.292-b*.09,.066),b===3?.32:.48,.034,a,blue);
      }
    }
  }
  return occupied;
}
function shadeCanopies(k,low){
  // Groups of three white discs along the north plaza. Each has a post,
  // a shallow flared underside, and a rim at the measured canopy radius.
  for(const [x,y] of publicShade){
    const at=h=>v(x,y,h),n=low?8:14;
    k.tube(at(-.025),at(.12),.152,rail,n,.152,true);
    k.tube(at(.1),at(2.702),.064,rail,n);
    k.tube(at(2.67),at(2.981),.13,0xd7d8d2,n,1.312);
    k.tube(at(2.976),at(3.082),1.313,white,n,1.324,true);
    if(!low)for(let j=0;j<7;j++){
      const a=j*2*Math.PI/7;
      k.tube(at(2.653),v(x+1.29*Math.cos(a),y+1.29*Math.sin(a),2.931),.023,rail,4);
    }
  }
}
function fitOut(k,low) {
  const box=(x,y,z,l,w,h,c)=>k.slab(v(x,y,z),l,h,w,0,c);
  function hut(x,y,top){
    const z=top?2.72:0;
    box(x,y,z,9.12,2.85,.21,dark);
    box(x,y,z+.198,9.06,2.72,2.381,light);
    box(x,y,z+2.564,9.37,2.92,.166,white);
    for(const s of [-1,1]){
      for(const j of [-3.12,-.79,1.48]){
        k.panel(v(x+j,y+s*1.377,z+1.12),1.49,1.18,0,0x344e59);
        if(!low)k.panel(v(x+j,y+s*1.397,z+1.11),.056,1.183,0,white);
      }
      box(x+3.56,y+s*1.363,z+.203,.98,.066,2.07,blue);
    }
    for(let i=0;i<(low?2:9);i++)box(x-4.25+i*(low?8.5:1.07),y,z+2.71,.081,2.85,.062,0xb0b8b2);
  }
  hut(-1254,-781.1,false);hut(-1244.1,-781.1,false);
  hut(-1235.6,-788.2,false);hut(-1235.6,-788.2,true);
  hut(-1162.3,-726,false);
  for(const b of [-1,1]){
    // Access staircase to the upper site cabin.
    if(b===1)for(let j=0;j<14;j++)box(-1226.5-j*.31,-790.54,.19*j,.314,1.17,.197,rail);
    k.tube(v(-1226.42,-790.54+b*.546,1.032),v(-1230.73,-790.54+b*.546,3.65),.044,dark);
    for(let j=0;j<5;j++)k.tube(v(-1226.5-j*1.032,-790.54+b*.546,.62*j),v(-1226.5-j*1.032,-790.54+b*.546,.637*j+1.05),.038,dark);
  }
  box(-1231.82,-790.54,2.529,2.01,1.86,.203,rail);
  // Casting deck along Ibn Gabirol. The interchange and the public path
  // stay clear. The opening of the shaft is covered by steel deck panels.
  box(-1164.2,-782.7,.0,10.88,85.6,.284,0x8b8880);
  for(let i=0;i<33;i++){
    const y=-824.1+i*2.58;
    box(-1164.2,y,.273,9.72,2.539,.105,i%4?0x6b7576:0x767d80);
    box(-1164.2,y+1.174,.374,9.7,.068,.027,0xbfc1bc);
  }
  for(const x of [-1169.24,-1159.14]){
    box(x,-782.7,.295,.341,85.5,.346,0xa99d86);
    for(let j=0;j<28;j++)box(x,-824.8+j*3.105,.588,.063,.063,1.01,ochre);
    for(const h of [1.045,1.532])box(x,-782.7,h,.072,85.5,.061,ochre);
  }
  for(const y of [-816,-775,-752]){
    // Temporary steel portal frames standing on either side of the deck.
    for(const x of [-1169.82,-1158.55]){
      box(x,y,0,.89,1.72,.51,rail);
      box(x,y,.49,.44,.63,6.22,red);
      k.tube(v(x,y,4.417),v(x+(x<-1164?2.2:-2.2),y,6.453),.134,red,4);
    }
    box(-1164.2,y,6.38,12.68,.656,.824,red);
    box(-1164.2,y,6.04,2.15,.925,.41,dark);
    k.tube(v(-1164.2,y,4.1),v(-1164.2,y,6.09),.04,dark);
    box(-1164.2,y,3.81,.4,.31,.32,ochre);
  }
  // Bundled lengths of reinforcing bar and stacked shuttering panels.
  for(let y=-866;y<=-838;y+=4.36){
    for(const a of [-1238,-1229.6])box(a,y,.0,.31,2.74,.19,0x775137);
    for(let i=0;i<(low?3:8);i++){
      const u=y+(i/(low?2:7)-.5)*2.43;
      k.tube(v(-1240.11,u,.345),v(-1226.88,u,.345),.163,rust,low?4:7,.163,true);
    }
  }
  for(const [x,y] of [[-1179.5,-811.5],[-1183.3,-805.6],[-1223,-795.3],[-1243.6,-828.2],[-1236,-800]]){
    for(let n=0;n<(low?2:5);n++){
      const h=low ? .59 : .236;
      box(x,y,n*h,6.14,2.61,h,n%2?0x867a62:0xc1a471);
      box(x-2.06,y,n*h,.13,2.64,h,rail);
      box(x+2.06,y,n*h,.13,2.64,h,rail);
    }
  }
  // The former pond no longer crosses the compound. The monument is
  // retained at the survey point, with a perimeter clear of materials.
  box(-1208.5,-811.2,.0,6.1,6.08,.151,0x969284);
  for(const p of [-1,1]){
    for(let j=0;j<6;j++){
      const a=-1220.4+j*4.28,y=-811.2+p*12.43;
      if(!(p===-1&&a>-1219))box(a,y,0,4.09,.55,.68,j%2?white:0xbc4834);
    }
  }
  crawler(k,-1233.5,819.4,0,1.24,low);
  tipper(k,-1243.4,811.2,0,-1.56,low);
  tipper(k,-1186.9,817.7,0,.039,low);
}

export function rabinSquare(ctx){
  const {SURF}=ctx;
  publicGround(ctx,[plaza,forecourt],SURF.pavers,0x9d7763,squareStone,.102,'Rabin / paving');
  publicGround(ctx,[station],SURF.yard,0x928676,roadBase,.096,'Rabin / station works');
  publicGround(ctx,[northLawn,southLawn],SURF.grass,0x6d834f,greenLawn,.105,'Rabin / lawns');
  const kit=new ParkKit(),fence=panels(kit,ctx);
  shadeCanopies(kit,ctx.lowq);
  fitOut(kit,ctx.lowq);
  const g=kit.geometry();
  g.deleteAttribute('aLift');
  const mat=new ctx.Lit({vertexColors:true,roughness:.56,metalness:.19,side:T.DoubleSide});
  mat.defines={...mat.defines,SK_OFF:1};
  const m=new T.Mesh(g,mat);
  m.castShadow=!ctx.lowq;m.receiveShadow=true;m.raycast=()=>{};
  m.name='Rabin / station yard and shaded benches';m.userData.noPhoto=true;
  ctx.world.add(m);
  return {fence,triangles:g.index.count/3};
}
