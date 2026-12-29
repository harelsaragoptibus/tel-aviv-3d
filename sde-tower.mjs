import * as T from 'three';
import {ParkKit} from './luna-kit.mjs?v=142';
import {tower,wings} from './sde-survey.mjs?v=142';

// Building 28699 has two very different roof levels in one municipal
// footprint. Simplex peak and DSM mean constrain the roof and low wings.
// The OSM survey splits them exactly along the two party walls. The
// platform, inclined glass and antenna sizes are estimated from photos.
export const controlId=28699;
export const heights={wings:5.05,deck:22.38,peak:27.6};
const q=tower[2],origin=[(q[0][0]+q[3][0])*.5,(q[0][1]+q[3][1])*.5];
const yaw=Math.atan2(q[5][1]-q[0][1],q[5][0]-q[0][0]);
const c=Math.cos(yaw),s=Math.sin(yaw);
const P=(a,b,h)=>new T.Vector3(origin[0]+c*a-s*b,h,-origin[1]-s*a-c*b);
const V=([x,y],h)=>new T.Vector3(x,h,-y);
const white=0xd3cbb7,shadow=0x746853,frame=0x47443d,trim=0xb0ada2;
const rust=0x73392a,metal=0x756d61,tar=0x52555b,windows=0x273940;

export function controlBlocks(list,solid){
  const b=list[controlId];
  if(!b?.pts||b.hidden||Math.hypot(b.cx-origin[0],b.cy-origin[1])>16)return;
  b.h=heights.peak;
  b.lm='Sde Dov control tower';
  b.vols=[{pts:wings[2],y0:0,y1:heights.wings-.49,variant:solid,tint:[184,172,153],wrap:true},
    {pts:tower[2],y0:0,y1:heights.deck,variant:solid,tint:[201,190,166],wrap:true}];
  return b;
}

function wingDetail(k,pane,low){
  const ring=wings[2],roof=heights.wings;
  const triangles=T.ShapeUtils.triangulateShape(ring.map(([x,y])=>new T.Vector2(x,y)),[]);
  for(const [a,b,c] of triangles)k.face(V(ring[a],roof-.462),V(ring[b],roof-.462),V(ring[c],roof-.462),null,tar);
  for(let i=0;i<ring.length;i++){
    if(i>4&&i<9)continue; // internal edge against the control shaft
    const a=ring[i],b=ring[(i+1)%ring.length];
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
    const at=(d,h,o=0)=>V([a[0]+(dx*d-dy*o)/l,a[1]+(dy*d+dx*o)/l],h);
    k.slab(at(l*.5,roof-.52),l+.121,.52,.184,angle,white);
    k.slab(at(l*.5,roof-1.558,.114),l,.321,.35,angle,white);
    k.slab(at(l*.5,.011,.022),l,.61,.061,angle,shadow);
    if(l<5)continue;
    const n=Math.round(l/2.92);
    for(let j=0;j<n;j++){
      const d=(j+.5)*l/n;
      const entry=(i===10&&j===0)||(i===2&&j===2);
      const h=entry?.04:2.024;
      k.panel(at(d,h-.025,.032),entry?1.63:1.8,3.215-h,angle,shadow);
      pane.panel(at(d,h,.052),entry?1.491:1.578,3.124-h,angle,entry?metal:(j%3?0x293333:0x484748));
      if(low)continue;
      k.slab(at(d,h-.072,.11),1.78,.075,.211,angle,trim);
      k.panel(at(d,h,.079),.047,3.14-h,angle,trim);
      if(entry){
        k.slab(at(d,3.178,.637),2.13,.102,1.29,angle,trim);
        k.slab(at(d,0,.403),1.92,.113,.81,angle,shadow);
      }
      if(j%3===1)k.slab(at(d+l/(2*n),0,.103),.106,3.536,.141,angle,metal);
    }
  }
}
function stem(k,pane,low){
  const y=heights.deck;
  const idx=[0,1,3,5];
  for(let i=0;i<4;i++){
    const a=q[idx[i]],b=q[idx[(i+1)%4]],dx=b[0]-a[0],dy=b[1]-a[1];
    const d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
    const at=(u,h,o=0)=>V([a[0]+(dx*u+dy*o)/d,a[1]+(dy*u-dx*o)/d],h);
    const base=i===1||i===2?0:heights.wings-.37;
    for(let j=1;j<4;j++)k.panel(at(j*d/4,heights.wings,.017),.031,y-heights.wings,angle,0x9a8d78);
    for(let j=0;j<7;j++)k.panel(at(d/2,heights.wings+j*2.776,.022),d,.038,angle,0x96886f);
    // Vertical service glazing and small punched openings above the door.
    if(i===1||i===3){
      const t=i===1?3.412:6.31;
      k.panel(at(t,4.58,.045),.876,y-4.58,angle,frame);
      pane.panel(at(t,4.6,.069),.69,y-4.6,angle,windows);
      for(let j=0;j<5;j++)k.slab(at(t,5.76+j*3.265,.101),.88,.18,.18,angle,metal);
    }
    if(i===1||i===2){
      const t=i===1?7.984:1.162;
      for(const z of [5.839,14.26]){
        k.panel(at(t,z-.04,.046),.72,.68,angle,shadow);
        pane.panel(at(t,z,.071),.62,.555,angle,0x272c2c);
      }
      if(i===1){
        k.slab(at(t,base,.048),1.363,2.532,.14,angle,shadow);
        k.panel(at(t,.053,.131),1.234,2.34,angle,0xbfc0b4);
        k.panel(at(t,1.28,.148),.592,.423,angle,trim);
      }
    }
    if(!low){
      for(let j=0;j<4;j++)k.panel(at((j+.5)*d/4,20.177,.041),1.936,1.197,angle,0x807664);
      for(let j=0;j<7;j++)k.panel(at(d*.5,20.221+j*.16,.048),d-.63,.062,angle,0xa09478);
    }
  }
}
function watch(k,pane,low){
  const ring=(r,h)=>[[-1,-.764],[-.764,-1],[.764,-1],[1,-.764],[1,.764],[.764,1],[-.764,1],[-1,.764]].map(([a,b])=>P(a*r,b*r,h));
  function band(a,b,h,t,col,kit=k,capped=false){
    const lo=ring(a,h),hi=ring(b,t);
    for(let i=0;i<8;i++){
      const j=(i+1)&7;
      kit.face(lo[i],lo[j],hi[j],hi[i],col);
      if(capped){
        kit.face(lo[j],lo[i],P(0,0,h),null,shadow);
        kit.face(hi[i],hi[j],P(0,0,t),null,tar);
      }
    }
  }
  const deck=heights.deck;
  band(5.14,6.352,deck-.547,deck+.019,shadow);
  band(6.352,6.352,deck,deck+.264,metal,k,true);
  band(5.116,5.327,deck+.25,deck+.892,frame);
  band(5.319,6.278,deck+.887,heights.peak-.835,0x182c36,pane);
  band(6.262,6.511,heights.peak-.855,heights.peak-.171,0x402c23);
  band(6.51,6.519,heights.peak-.188,heights.peak,rust,k,true);
  const bot=ring(5.365,deck+.8),top=ring(6.364,heights.peak-.784);
  const foot=ring(6.245,deck+.232),rail=ring(6.245,deck+1.36);
  for(let i=0;i<8;i++){
    const j=(i+1)&7,at=(r,f)=>r[i].clone().lerp(r[j],f);
    for(let m=0;m<(i%2?4:1);m++){
      const f=m/4;
      k.tube(at(bot,f),at(top,f),m?.047:.098,i===2?rust:frame,4);
      k.tube(at(foot,f),at(rail,f),.044,metal,4);
      if(!low&&i%2===1)k.tube(at(foot,f+.125),at(rail,f+.125),.029,metal,4);
    }
    const n=low?1:3;
    for(let m=1;m<=n;m++){
      const a=foot[i].clone().lerp(rail[i],m/n),b=foot[j].clone().lerp(rail[j],m/n);
      k.tube(a,b,.038,metal,4);
    }
    if(!low)k.tube(bot[i].clone().lerp(top[i],.69),bot[j].clone().lerp(top[j],.69),.047,frame,4);
  }
  const z=heights.peak;
  k.slab(P(-1.217,.917,z),4.701,1.112,3.279,yaw,metal);
  k.slab(P(-1.217,.917,z+1.091),4.804,.116,3.372,yaw,trim);
  for(const [x,y,h] of [[-4,.8,2.82],[4,1.16,3.77],[-.94,-3.27,2.97],[1.72,3.26,1.98],[3.473,-2.603,2.85]]){
    k.slab(P(x,y,z),.78,.279,.78,yaw,metal);
    k.tube(P(x,y,z+.221),P(x,y,z+h),.067,metal,6);
    k.slab(P(x+.071,y,z+h-.898),.21,1.17,.404,yaw,0xcecfc6);
    if(!low)k.tube(P(x,y,z+.22),P(x*.66,y*.51,z+.065),.027,frame,4);
  }
}
export function controlDetail({world,Lit,seat,grain,lowq},b){
  if(!b)return;
  const stone=new ParkKit(),glass=new ParkKit();
  wingDetail(stone,glass,lowq);stem(stone,glass,lowq);watch(stone,glass,lowq);
  const common={side:T.DoubleSide,vertexColors:true};
  const concrete=grain(new Lit({...common,roughness:.663}));
  const glazing=new Lit({...common,roughness:.127,metalness:.123,envMapIntensity:1.12});
  glazing.userData.mirror=!lowq;
  let n=0;
  for(const [kit,mat] of [[stone,concrete],[glass,glazing]]){
    const g=seat(kit.geometry(),kit.lifts.fill(b.hl||.0001));
    const m=new T.Mesh(g,mat);
    m.name='Sde Dov / control tower';
    m.userData.noPhoto=true;
    m.raycast=()=>{};m.castShadow=!lowq;m.receiveShadow=true;
    mat.defines={...mat.defines,SK_OFF:1};
    world.add(m);n+=g.index.count/3;
  }
  return n;
}
