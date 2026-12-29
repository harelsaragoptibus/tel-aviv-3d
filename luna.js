import * as T from 'three';
import {ParkKit,Y,mix} from './luna-kit.mjs?v=143';
import {parkRoutes,parkPaths,parkSupports,sleepers} from './park-rails.mjs?v=143';
import {rides} from './luna-plan.mjs?v=143';
const white=0xe5e9e8,steel=0x858c91,light=0xffcd78,coal=0x394045;
const palette=[0xb23c3f,0xeca836,0x278877,0x375d9a,0xdf7535,0x8e588d];
const P=(x,y,h)=>new T.Vector3(x,h,-y);
const lift=(p,h)=>p.clone().addScaledVector(Y,h);
const tau=Math.PI*2;

function observationWheel(k,lamps,base) {
  // The axis of the boarding platform is the 26 m side of building 22027.
  // Wheel diameter, cradle count and steel members are inferred.
  k.lift=lamps.lift=base;
  const yaw=Math.atan2(18,19.25),c=Math.cos(yaw),s=Math.sin(yaw);
  const frame=(u,y,v)=>P(1789.25+c*u-s*v,2050.5+s*u+c*v,y);
  const R=18.74,H=25.12,N=28;
  const at=(i,r,side)=>frame(r*Math.cos(i*tau/N),H+r*Math.sin(i*tau/N),side);
  for(const side of [-1,1]){
    const head=frame(0,H,side*2.55);
    for(const dir of [-1,1]){
      const p=frame(9.4*dir,-.35,side*3.53),toe=lift(p,.85);
      k.slab(p,2,.85,1.32,yaw,0xa3a4a0);
      k.tube(toe,head,.46,white,8,.30);
      k.tube(mix(toe,head,.05),mix(toe,head,.12),.49,0x596b82,8,.48);
    }
    const a=frame(-9.4,.5,side*3.53),b=frame(9.4,.5,side*3.53);
    for(const t of [.24,.5,.72])k.tube(mix(a,head,t),mix(b,head,t),.127,white);
    k.tube(frame(0,H,side*2.3),frame(0,H,side*3.02),1.39,0x4d6279,16,1.31,true);
    for(let j=0;j<N;j++){
      const z=side*1.14;
      for(const r of [R,R-1.36])k.tube(at(j,r,z),at(j+1,r,z),.129,white);
      k.tube(at(j,R,z),at(j+1,R-1.36,z),.056,white,4);
      k.tube(at(j,R-1.36,z),at(j,R,z),.071,white,4);
      k.tube(at(j,R-1.36,z),at(j-2,1.1,side*1.95),.043,0xc5ccd1,4);
      if(j%2===0)k.tube(at(j,R-1.36,z),at(j+2,1.1,side*1.95),.051,white,4);
      lamps.tube(at(j,R+.036,z+side*.12),at(j+1,R+.036,z+side*.12),.091,j%3?light:0x63ceff,3);
    }
  }
  k.tube(frame(0,H,-3.22),frame(0,H,3.22),.68,steel,12,.68,true);
  for(let j=0;j<N;j++){
    const top=at(j,R,0),tint=palette[j%palette.length];
    k.tube(at(j,R,-1.25),at(j,R,1.25),.107,coal);
    for(const s of [-1,1])k.tube(at(j,R,s*.75),lift(top,-.32),.055,steel,4);
    k.tube(lift(top,-1.94),lift(top,-1.30),.7,tint,8,.97,true);
    k.tube(lift(top,-1.31),lift(top,-.53),.94,0x3b5264,8,.92);
    k.tube(lift(top,-.53),lift(top,-.23),1,tint,8,.57,true);
    for(let a=0;a<6;a++){
      const b=a*tau/6,v=new T.Vector3(.94*Math.cos(b),0,.94*Math.sin(b));
      k.tube(lift(top,-1.35).add(v),lift(top,-.49).add(v),.034,white,3);
    }
    lamps.tube(lift(top,-1.36),lift(top,-1.31),.98,0xffd792,8);
  }
  // Narrow deck on top of the measured service building.
  k.slab(frame(0,4.18,0),26.34,.10,5.52,yaw,0x8a9298);
  for(const side of [-1,1]){
    for(const h of [4.73,5.26])k.tube(frame(-13,h,side*2.72),frame(13,h,side*2.72),.039,steel,4);
    for(let i=-13;i<=13;i+=2)k.tube(frame(i,4.2,side*2.72),frame(i,5.28,side*2.72),.037,steel,4);
  }
}


function track(k,route,piers,index,low){
  k.lift=route.base || 1e-6;
  const rails=[0xbe4432,0xe1ddce,0x4387aa][index],beam=[0xbe3a26,0x3970a0,0xe4c349][index];
  const posts=[0x738291,0x719aaa,0xacaea6][index];
  const frames=sleepers(route.curve,Math.ceil(route.length/(low?1.92:1.04)));
  for(const side of [-1,1])k.rail(frames,.091,rails,.57*side,0,low?4:5);
  k.rail(frames,.153,beam,0,-.29,4);
  for(let j=0;j<frames.length;j+=low?2:1){
    const {p,up,side}=frames[j],base=p.clone().addScaledVector(up,-.26);
    for(const flank of [-1,1])k.tube(base,p.clone().addScaledVector(side,flank*.59),.067,beam,3);
  }
  for(const {head,foot,crossbar} of piers){
    if(crossbar){
      k.tube(crossbar,head,.146,posts,5);
      k.tube(mix(head,foot,.12),mix(head,crossbar,.58),.099,posts,4);
    }
    k.slab(lift(foot,-.32),.74,.59,.75,.56,0xacaeae);
    k.tube(foot,head,head.y>12?.215:.144,posts,low?4:6,.126);
    k.tube(mix(foot,head,.91),head,.152,beam,5,.19);
    if(head.y>10)k.tube(mix(foot,head,.25),mix(foot,head,.26),.23,white,5);
  }
}

function dropTower(k,lamps,ctx) {
  const [x,y]=rides.drop;
  const at=(i,r,h)=>P(x+r*Math.cos(i*tau/4+.74),y+r*Math.sin(i*tau/4+.74),h);
  const warm=0xe1b22b,frame=0x323739;
  k.lift=lamps.lift=ctx.hillAt(x,y)||1e-6;
  k.tube(P(x,y,-.6),P(x,y,.42),3.68,0x8e9599,16,3.55,true);
  k.tube(P(x,y,.42),P(x,y,64.42),.54,frame,8);
  for(let i=0;i<4;i++){
    k.tube(at(i,1.11,.36),at(i,1.11,64.5),.193,frame,6);
    for(let j=0;j<20;j++){
      const h=.4+3.2*j;
      k.tube(at(i,1.11,h),at(i+1,1.11,h),.08,steel,4);
      k.tube(at(i,1.11,h),at(i+1,1.11,h+3.2),.083,j>=18?warm:frame,4);
    }
    k.tube(at(i,1.32,1),at(i,1.32,64),.054,steel,4);
    lamps.tube(at(i,1.35,1),at(i,1.35,64),.086,i%2?0xf3bc64:0xd57334,3);
  }
  k.tube(P(x,y,63.95),P(x,y,65),1.92,warm,12,1.88,true);
  lamps.tube(P(x,y,64.77),P(x,y,64.88),1.93,light,12);
  const h=2.1;
  k.tube(P(x,y,h-.32),P(x,y,h+.17),2.06,warm,12,2.01,true);
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    k.slab(at(i/4,2.1,h-.32),.81,.22,.68,a+.74,frame);
    k.slab(at(i/4,1.8,h-.12),.26,1.32,.62,a+.74,0xb74127);
    k.tube(at(i/4,1.92,h+.98),at(i/4,2.18,h+.34),.067,warm,4);
  }
}

const tents=[['planes',4.44,0x4e92ac],['boats',3.84,0x257e83],['swans',2.35,0xc16351],
  ['elephants',6.03,0xd69246],['horses',5.23,0xb4382f]];
export function replacesTent(x,y) {
  if(x<1650||x>1830||y<2020||y>2180)return false;
  return Math.hypot(x-rides.drop[0],y-rides.drop[1])<5 ||
    tents.some(([name,r])=>Math.hypot(x-rides[name][0],y-rides[name][1])<r);
}
export const lunaOutline=b=>b.i===21387||b.i===78276||b.i===78311||b.i===78324||b.i===42683||b.i===78275||b.i===78277||b.i===78278;
function pavilion(k,lights,ctx,name,r,tint) {
  const [x,y]=rides[name],N=r>4?16:12,H=2.67+.17*r,tip=P(x,y,H+.29*r);
  const at=(i,s,h)=>P(x+s*r*Math.cos(i*tau/N),y+s*r*Math.sin(i*tau/N),h);
  k.lift=lights.lift=ctx.hillAt(x,y)||1e-6;
  const p=P(x,y,.32);
  k.tube(P(x,y,-.4),p,.96*r,0xb9ab92,N,.96*r,true);
  k.tube(p,tip,.24*r,0xc5a875,12,.2*r);
  k.tube(tip,lift(tip,.72),.087,0xc8ac68,5,.042,true);
  for(let i=0;i<N;i++){
    const c=i%2?tint:0xeee1bf;
    const e=at(i,1,H),f=at(i+1,1,H);
    k.face(e,f,tip,null,c);
    k.face(f,e,lift(e,-.35),lift(f,-.35),c);
    k.tube(at(i,.85,.32),at(i,.85,H+.192),.062,0xdcb25a,5);
    lights.tube(lift(e,-.3),lift(f,-.3),.054,light,3);
    if(i%2===0){
      const a=i*tau/N;
      k.tube(at(i,.64,.32),at(i,.64,H+.45),.046,white,4);
      k.slab(at(i,.64,.64),.62,.42,.91,a,palette[(i/2)%6]);
      k.slab(at(i,.63,1.06),.5,.26,.4,a,0xe9e2c5);
    }
  }
}


// Keep the plan and support constraints testable without a WebGL renderer.
export async function parkGeometry(ctx){
  const {hillAt,roads,inside,treeGap,yieldBatch}=ctx;
  const k=new ParkKit(),lamps=new ParkKit();
  const routes=ctx.routes||parkRoutes(hillAt);
  const path=parkPaths(roads);
  const blocked=(x,y)=>path(x,y)||inside(x,y)||treeGap(x,y)<1.45;
  const supports=[];
  for(let i=0;i<routes.length;i++){
    const route=routes[i],piers=parkSupports(route,routes,hillAt,blocked);
    supports.push(piers);
    track(k,route,piers,i,ctx.low);
    boarding(k,lamps,route,i,hillAt);
    await yieldBatch();
  }
  const foundation=ctx.buildings[22027]?.hl ?? hillAt(1789.25,2050.5);
  observationWheel(k,lamps,foundation||1e-6);
  dropTower(k,lamps,ctx);
  queueShelter(k,ctx);
  for(const tent of tents)pavilion(k,lamps,ctx,...tent);
  await yieldBatch();
  const model=k.geometry(),lights=lamps.geometry();
  return {model,lights,supports,routes};
}

export async function buildPark(ctx) {
  const {world,Lit,low}=ctx,{model,lights,supports}=await parkGeometry(ctx);
  const install=(g,m,cast)=>{
    const o=new T.Mesh(g,m);
    o.receiveShadow=cast;o.castShadow=cast&&!low;
    o.name=cast?'Luna Park':'Luna Park rim lights';
    o.raycast=()=>{};o.userData.hill=false;
    // The bounding sphere is in unlifted space.
    let excess=0;for(const h of g.attributes.aLift.array)excess=Math.max(excess,Math.abs(h));
    g.boundingSphere.radius+=excess;
    world.add(o);return o;
  };
  const steelwork=install(model,new Lit({vertexColors:true,roughness:.51,metalness:.29}),true);
  const rim=install(lights,new T.MeshBasicMaterial({vertexColors:true}),false);
  rim.visible=false;
  return {supports:supports.map(arr=>arr.length),tick(x,y,darkness){
    const near=(x-1771)**2+(y-2100)**2<(low?1550:4300)**2;
    steelwork.visible=near;rim.visible=near&&darkness>.025;
    if(rim.visible)rim.material.color.setScalar(.56+4.85*darkness);
  }};
}


// The projected station walls are solid in the building register. Keep
// their position, but open the boarding side and let the train go through.
// The platform edge follows the measured rail instead of an oriented box.
function boarding(k,lamps,route,id,hillAt) {
  const [a,b,s,width]=[[.201,.256,-1,6.4],[.815,.851,-1,5.2],[.395,.49,1,4.52]][id];
  const pt=t=>route.curve.getPointAt(t);
  const p=pt(a),q=pt(b),r=pt((a+b)*.5);
  const tangent=q.clone().sub(p);tangent.y=0;
  const length=tangent.length(),yaw=Math.atan2(-tangent.z,tangent.x);
  tangent.normalize();
  const side=tangent.clone().cross(Y).multiplyScalar(s);
  const at=(u,x,h)=>p.clone().addScaledVector(tangent,u).addScaledVector(side,x).setY(h);
  const deck=Math.max(p.y,q.y,r.y)+.15,top=deck+3.35;
  k.lift=lamps.lift=route.base||1e-6;
  const half=(width+1.55)/2,c=width-half;
  const accent=[0x923931,0x34688a,0x726342][id];
  k.slab(at(length*.5,c,top),length+.84,.25,half*2+.35,yaw,0xa4b1b7);
  k.slab(at(length*.5,(width+1.32)*.5,deck-.19),length,.19,width-1.32,yaw,0xaea598);
  k.slab(at(length*.5,1.48,deck),length,.02,.25,yaw,0xe4b543);
  const n=Math.ceil(length/3.6);
  for(const offset of [width-.26,-1.58]){
    k.slab(at(length*.5,offset,top-.23),length+.75,.24,.148,yaw,accent);
    lamps.tube(at(0,offset,top-.19),at(length,offset,top-.19),.086,light,4);
    for(let i=0;i<=n;i++){
      const d=length*i/n;
      const base=at(d,offset,0);base.y=hillAt(base.x,-base.z)-route.base-.21;
      k.tube(base,at(d,offset,top),.115,steel,6);
      if(offset>0) {
        k.tube(at(d,1.55,deck-.26),at(d,offset,deck-.26),.083,steel,4);
        const foot=route.curve.getPointAt(a+(b-a)*i/n),bearing=foot.y-.42;
        k.tube(at(d,-1.58,bearing),at(d,1.81,bearing),.11,steel,6);
        const leg=at(d,1.81,0);leg.y=hillAt(leg.x,-leg.z)-route.base-.2;
        k.tube(leg,at(d,1.81,deck-.24),.116,steel,5);
      }
    }
  }
  // Stairs up to the outer end of the deck with a handrail on both sides.
  const bottom=at(-3.4,width-1.5,0),rise=deck-hillAt(bottom.x,-bottom.z)+k.lift;
  const nSteps=Math.max(1,Math.ceil(rise/.177)),run=.265*nSteps;
  for(let i=0;i<nSteps;i++){
    const u=-run+.265*(i+.5),h=deck-rise*(1-i/nSteps);
    k.slab(at(u,width-1.47,h-.135),.27,rise/nSteps+.135,1.31,yaw,0x999fa0);
  }
  for(const v of [width-2.07,width-.87]){
    const low=at(-run,v,deck-rise),high=at(0,v,deck);
    k.tube(lift(low,-.12),lift(high,-.12),.109,steel,5);
    for(let i=0;i<=4;i++){const p=mix(low,high,i/4);k.tube(lift(p,-.115),lift(p,.91),.044,steel,4);}
    k.tube(lift(low,.91),lift(high,.91),.051,accent,4);
  }
  for(const h of [.61,1.14])k.tube(at(1.6,width-.15,deck+h),at(length,width-.15,deck+h),.046,accent,5);
  for(let i=0;i<8;i++)k.slab(at(length/2,-1.41+half*2*i/7,top+.25),length+.7,.067,.096,yaw,white);
  // Small enclosed controls booth, away from the end of the train.
  k.slab(at(length-1.35,width-1.32,deck),2.25,1,1.84,yaw,accent);
  k.slab(at(length-1.35,width-1.32,deck+1),2.23,1.17,1.82,yaw,0x3c5966);
  k.slab(at(length-1.35,width-1.32,deck+2.17),2.34,.13,1.93,yaw,white);
}

export {parkRoutes};
export function trackTreeScale(routes,hillAt,x,y,r,h) {
  const ground=hillAt(x,y);
  let fit=1;
  for(const {samples,base} of routes)for(const {p} of samples){
    if(Math.abs(p.x-x)>r+1.84||Math.abs(p.z+y)>r+1.84)continue;
    const horizontal=(Math.hypot(p.x-x,p.z+y)-1.78)/r;
    const vertical=(p.y+base-ground-2.04)/h;
    fit=Math.min(fit,Math.max(horizontal,vertical));
    if(fit<.48)return 0;
  }
  return fit;
}


// OSM 1168596925 is a curved queue shelter. The arc of wall in the
// general building layer would touch the return curve of the family ride.
function queueShelter(k,ctx) {
  const p=ctx.buildings[78324]?.pts;
  if(!p?.length)return;
  const [x,y]=p[0],H=4.11;
  k.lift=ctx.hillAt(x,y)||1e-6;
  const at=(i,h)=>P(p[i][0],p[i][1],h),surface=0x979f9b;
  const ring=p.map(([x,y])=>new T.Vector2(x,y));
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring,[])){
    k.face(at(a,H),at(b,H),at(c,H),null,surface);
    k.face(at(c,H-.15),at(b,H-.15),at(a,H-.15),null,steel);
  }
  for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length;
    k.tube(at(i,H-.08),at(j,H-.08),.127,white,5);
    if(i>=6)k.tube(at(i,ctx.hillAt(...p[i])-k.lift-.21),at(i,H),.089,steel,5);
  }
}
