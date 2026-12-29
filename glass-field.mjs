// World-aligned height field for a phone. Only complete neighbourhoods
// are uploaded. No additional scene render, cube cameras or depth pass.
// Columns hold top, ground floor, reflectance and a material/seed byte.
import * as THREE from 'three';
import {vehicleField,TRAFFIC_GLSL} from './reflected-traffic.mjs?v=143';
import {tileClass} from './tile-memory.mjs?v=143';
import {reflectedCity} from './reflected-city.mjs?v=143';
const N=320, pitch=2, half=N*pitch/2;
const bytes=N*N*4;

export const heightByte=h=>Math.max(1,Math.min(255,
  Math.round(h<=180 ? h+12 : 192+(h-180)*.25)));

export function stampBuilding(pixels,ring,ox,oy,height,base,tone,tag) {
  const H=heightByte(height), ground=heightByte(base);
  let ymin=Infinity,ymax=-Infinity;
  for(const p of ring) { ymin=Math.min(ymin,p[1]); ymax=Math.max(ymax,p[1]); }
  const j0=Math.max(0,Math.ceil((ymin-oy)/pitch-.5));
  const j1=Math.min(N,Math.ceil((ymax-oy)/pitch-.5));
  const cuts=[];
  for(let j=j0;j<j1;j++) {
    const y=oy+(j+.5)*pitch;
    cuts.length=0;
    for(let i=0,k=ring.length-1;i<ring.length;k=i++){
      const a=ring[k],b=ring[i];
      if((a[1]>y)===(b[1]>y))continue;
      const x=a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]);
      cuts.push(Math.ceil((x-ox)/pitch-.5));
    }
    if(cuts.length>2)cuts.sort((a,b)=>a-b);
    else if(cuts[0]>cuts[1])cuts.reverse();
    for(let k=0;k+1<cuts.length;k+=2) {
      const end=Math.min(N,cuts[k+1]);
      for(let i=Math.max(0,cuts[k]);i<end;i++) {
        const o=4*(j*N+i);
        // Stacked parts form a single column. Preserve an open
        // undercroft when only the elevated outline covers this cell.
        if(pixels[o+3]>=64) {
          pixels[o+1]=Math.min(pixels[o+1],ground);
          if(H<=pixels[o])continue;
        } else pixels[o+1]=ground;
        pixels[o]=H;
        pixels[o+2]=tone;
        pixels[o+3]=tag;
      }
    }
  }
}
// Each candidate cell stores the offset to the actual tree centre
// rather than a dark green square. The shader traces its ellipsoid.
export function stampCrown(pixels,x,y,r,h,ground,skirt=.32) {
  const u=x/pitch-.5,v=y/pitch-.5;
  r=Math.min(4.5,r);
  const a=(r+1.3)/pitch,top=heightByte(ground+h);
  for(let j=Math.max(0,Math.ceil(v-a));j<=Math.min(N-1,v+a);j++) {
    for(let i=Math.max(0,Math.ceil(u-a));i<=Math.min(N-1,u+a);i++) {
      const d=(i-u)**2+(j-v)**2;
      if(d>a*a)continue;
      const k=(j*N+i)*4;
      if(pixels[k+3]>=64)continue;
      if(pixels[k]) {
        const b=pixels[k+2];
        const prior=((b%16-8)**2+((b>>4)-8)**2)*.75**2;
        if(prior*10**2*r*r < d*pitch*pitch*pixels[k+3]**2)continue;
      }
      const dx=Math.max(0,Math.min(15,8+Math.round((u-i)*pitch/.75)));
      const dy=Math.max(0,Math.min(15,8+Math.round((v-j)*pitch/.75)));
      pixels[k]=top;
      pixels[k+1]=heightByte(ground+h*skirt);
      pixels[k+2]=dx+16*dy;
      pixels[k+3]=Math.round(r*10);
    }
  }
}

// At re-entry, draw from the same compact ground class labels as the
// street. Ground only fills the still-open texels below downward rays.
function* groundBand(data,tiles,ox,oy) {
  if(!tiles)return;
  for(let j=48;j<N-48;j++){
    const y=oy+j*pitch+1, ty=Math.floor(y/1024),row=(1023-(y-ty*1024))*1024;
    let prev=-Infinity, tile;
    for(let i=48;i<N-48;i++){
      const k=(j*N+i)*4;
      if(data[k])continue;
      const x=ox+i*pitch+1,tx=Math.floor(x/1024);
      if(tx!==prev){tile=tiles.get(tx+'_'+ty);prev=tx;}
      if(tile)data[k+1]=tileClass(tile,row+x-tx*1024);
    }
    if(j%10===0)yield;
  }
}

function* survey(data,cx,cy,ctx,trees,generated) {
  data.fill(0);
  let work=0;
  const ox=cx-half,oy=cy-half;
  const {tiles,width,palette,grid,cell,kinds,terrain,floorHeight}=ctx;
  for(const [ring,height,light,b,v,base] of reflectedCity(tiles,width,cx,cy,half,true)) {
    const skin=v?.variant===11 && v.tint ? palette[v.tint[0]+v.tint[1]*256] : null;
    const glass=skin?.curtain ?? (v?.variant ? v.variant===1||v.variant===2||v.variant===5 : b.style===6);
    const rgb=skin?.tint || (v?.variant!==11 && v?.tint);
    const tone=rgb && rgb[0]+rgb[1]+rgb[2]>2 ? (rgb[0]+rgb[1]*2+rgb[2])*.25 : light*255;
    const code=(glass?128:64)+(b.i&63);
    const opening=!v && b.openG ? floorHeight(b) : 0;
    stampBuilding(data,ring,ox,oy,height,base+opening,Math.round(tone),code);
    if(!v && b.arc?.ring && b.arc.y) {
      // Arcade columns do not fill the space under the street facade.
      // The shop behind them still blocks the mirrored ray.
      stampBuilding(data,b.arc.ring,ox,oy,base,base-b.arc.y,Math.round(tone),code);
    }
    if((++work&15)===0)yield;
  }
  yield* groundBand(data,ctx.ground,ox,oy);
  if(!trees)return;
  // Only the nearby tree band can be resolved through a pane. Walk
  // its occupied grid cells rather than iterating the city tree list.
  const radius=228,west=Math.floor((cx-radius)/cell),east=Math.floor((cx+radius)/cell);
  const south=Math.floor((cy-radius)/cell),north=Math.floor((cy+radius)/cell);
  for(let j=south;j<=north;j++){
    for(let i=west;i<=east;i++) {
      const block=grid?.get(i*100003+j);
      if(!block)continue;
      for(const t of block) {
        if(!t[7] || (!generated&&t[3]===0))continue;
        const kind=kinds[t[2]] || kinds[0];
        const x=t[0],y=t[1],r=Math.max(.62,(t[11]||kind.R)*t[7]);
        const h=t[12]||kind.H;
        const skirt=kind.U>0 ? Math.min(.8,kind.U/h) :
          kind.far==='fan' ? .82 : kind.far==='date' ? .56 : .36;
        stampCrown(data,x-ox,y-oy,r,h*t[8],terrain(x,y),skirt);
      }
    }
    if((j-south)%2===0)yield;
  }
}

let compact=null;
export function phoneField() {
  return compact??=glassField();
}

export function glassField() {
  let front=new Uint8Array(bytes), back=new Uint8Array(bytes);
  const tex=new THREE.DataTexture(front,N,N);
  tex.magFilter=tex.minFilter=THREE.NearestFilter;
  tex.generateMipmaps=false;
  tex.needsUpdate=true;
  const origin=new THREE.Vector4(0,0,1/(N*pitch),0);
  const vehicles=vehicleField();
  const light=new THREE.Vector4(0,1,0,0);
  const uniforms={uBlockMap:{value:tex},uBlockArea:{value:origin},uBlockSun:{value:light}};
  function attach(sh,traffic=false) {
    Object.assign(sh.uniforms,uniforms);
    if(traffic)Object.assign(sh.uniforms,vehicles.uniforms);
    sh.fragmentShader=FIELD_SHADER+(traffic ? CAR_SHADER : '')+sh.fragmentShader;
  }
  function illuminate(sun,night,options) {
    light.set(sun.x,sun.y,sun.z,night);
    vehicles.tick(options);
  }
  let x0=1e8,y0=1e8,x1=1e8,y1=1e8,mode=-1,prior=-1,rev=-1,job=null,ctx,builds=0;
  function setup(inputs) {ctx=inputs;}
  function step(x,y,rise,trees,generated,budget=.46,clock=()=>performance.now()) {
    if(!ctx || rise>360) {origin.w=0; job=null; return;}
    const wanted=(trees?1:0)+(generated?2:0);
    if(mode!==wanted) {mode=wanted; job=null; x0=1e8;}
    const shift=Math.max(Math.abs(x-x0),Math.abs(y-y0));
    if(shift>192)origin.w=0;
    if(job && Math.max(Math.abs(x-x1),Math.abs(y-y1))>154)job=null;
    if(!job && (shift>76 || prior!==(ctx.version?.()??0))){
      rev=ctx.version?.()??0;
      x1=Math.round(x/32)*32;y1=Math.round(y/32)*32;
      job=survey(back,x1,y1,ctx,trees,generated);
    }
    if(job){
      const stop=clock()+budget;
      do {
        if(job.next().done){
          job=null; builds++;
          [front,back]=[back,front];
          tex.image.data=front;
          tex.needsUpdate=true;
          x0=x1;y0=y1;prior=rev;
          origin.x=x0-half;origin.y=y0-half;
          break;
        }
      }while(clock()<stop);
    }
    if(Math.max(Math.abs(x-x0),Math.abs(y-y0))<192) {
      origin.w=Math.min(1,origin.w+.14,(360-rise)/90);
    }
  }
  return {setup,step,uniforms,attach,illuminate,stats:()=>({builds,active:origin.w,pending:!!job,bytes,cars:vehicles.uniforms.mrCount.value})};
}

export const FIELD_SHADER=`
  #define PHONE_BLOCKS
  uniform highp sampler2D uBlockMap;
  uniform vec4 uBlockArea,uBlockSun;
  float blockDepth=1000.;
  float blockHeight(float b) {
    float q=b*255.;
    return q-12.+max(0.,q-192.)*3.;
  }
  // The view vector and normals change every frame. A reflected ray
  // samples world heights, including the clear area below a tree crown.
  // With no hit it sees the caller's sky, water or ground material.
  vec4 blockRay(vec3 p,vec3 ray,vec3 sunDir,float night,float foot) {
    blockDepth=1000.;
    vec2 start=(vec2(p.x,-p.z)-uBlockArea.xy)*uBlockArea.z;
    vec2 margin=abs(start-.5);
    float visible=uBlockArea.w*(1.-smoothstep(.29,.43,max(margin.x,margin.y)));
    if(visible<.01)return vec4(0.);
    vec2 direction=vec2(ray.x,-ray.z)*uBlockArea.z;
    float dy=ray.y;
    float k=5.2,prev=1.5;
    vec4 rec=vec4(0.);
    for(int i=0;i<10;i++) {
      vec2 uv=start+k*direction;
      if(max(abs(uv.x-.5),abs(uv.y-.5))>=.5)break;
      vec4 s=textureLod(uBlockMap,uv,0.);
      float h=p.y+dy*k;
      if(h<foot-4.)break;
      if(s.a>0. && s.a<.248) {
        float bits=floor(s.b*255.+.5);
        vec2 shift=(vec2(mod(bits,16.),floor(bits/16.))-8.)*.75;
        vec2 centre=(floor(uv*320.)+.5)*2.+uBlockArea.xy+shift;
        float r=s.a*25.5, high=blockHeight(s.r), low=blockHeight(s.g);
        vec3 scale=1./vec3(r,max(.64,(high-low)*.5),r);
        vec3 o=(p-vec3(centre.x,(high+low)*.5,-centre.y))*scale;
        vec3 v=ray*scale;
        float t=-dot(o,v)/dot(v,v);
        vec3 q=o+t*v;
        float rho=dot(q,q);
        if(t>1. && t<102. && rho<.98){
          vec3 face=q-normalize(v)*sqrt(max(0.,1.-rho));
          float light=.42+.58*max(0.,dot(face,sunDir));
          float grain=fract(dot(centre,vec2(2.621,.721))+.38*dot(floor(face*10.),vec3(.73,2.97,8.45)));
          vec3 leaf=vec3(.046,.097,.022)*light*(.68+.5*grain)*(1.-.92*night);
          float fade=(1.-smoothstep(.64,.98,rho))*(1.-smoothstep(43.,102.,t));
          blockDepth=t;
          return vec4(leaf,visible*fade);
        }
        #ifdef RIVER_STEMS
        // A crown over the water has a clear trunk beneath it. The
        // crown map carries its plan centre, base height and radius.
        if(h<low+1.5){
          vec2 a=vec2(centre.x,-centre.y)-p.xz;
          float at=dot(a,ray.xz)/max(.06,dot(ray.xz,ray.xz));
          float rise=p.y+at*ray.y;
          float radius=clamp(r*.061,.105,.32);
          float edge=length(a-at*ray.xz);
          if(at>1. && at<58. && rise>foot-.12 && rise<low+.62 && edge<radius+.12){
            float trunk=(1.-smoothstep(radius*.62,radius+.12,edge))*(1.-smoothstep(24.,58.,at));
            blockDepth=at;
            return vec4(vec3(.14,.109,.077)*(.87-.73*night),visible*trunk);
          }
        }
        #endif
      }
      if(s.a>=.248 && h<blockHeight(s.r) && h>blockHeight(s.g)-.3) {
        rec=s;
        break;
      }
      prev=k;
      k=k*1.39+1.35;
    }
    if(rec.a<.001){
      if(ray.y>=-.015)return vec4(0.);
      float t=max(0.,(foot-p.y)/ray.y);
      if(t>140.)return vec4(0.);
      blockDepth=t;
      vec4 g=textureLod(uBlockMap,start+direction*t,0.);
      if(g.a>0.)return vec4(0.);
      float code=floor(g.g*255.+.5);
      if(code<.5)return vec4(0.);
      vec3 tint=vec3(.255,.24,.21);
      if(code==1.||code==10.)tint=vec3(.068,.075,.086);
      if(code==6.||code==7.||code==11.)tint=vec3(.077,.106,.044);
      if(code==8.)tint=vec3(.321,.251,.161);
      return vec4(tint*(1.-night*.93),.74*visible*(1.-smoothstep(64.,124.,t)));
    }
    float top=blockHeight(rec.r),bottom=blockHeight(rec.g);
    float tag=floor(rec.a*255.+.5),id=mod(tag,64.)/64.;
    float sun=max(0.,-dot(normalize(vec3(ray.x+.0001,0.,ray.z)),sunDir));
    float direct=(.34+.57*sun)*(1.-night*.96);
    float energy=visible*(1.-smoothstep(84.,161.,k));
    // Refine the entrance to the block. Adjacent rays should reach a
    // shared plane so that the opposite floor bands move coherently.
    for(int i=0;i<3;i++) {
      float c=.5*(prev+k);
      vec4 mid=textureLod(uBlockMap,start+c*direction,0.);
      if(abs(mid.a-rec.a)<.001 && blockHeight(mid.r)>p.y+dy*c)k=c;
      else prev=c;
    }
    blockDepth=k;
    vec3 hit=p+k*ray;
    float depth=top-hit.y;
    float glass=step(128.,tag);
    vec3 wall=mix(vec3(.48,.44,.386),vec3(.245,.31,.36),glass);
    float u=(hit.x*.86+hit.z*.63)/mix(3.5,1.75,glass)+id;
    float v=(hit.y-bottom)/mix(3.12,3.61,glass);
    float pane=(1.-smoothstep(.225+.18*glass,.33+.15*glass,abs(fract(u)-.5)))
      *(1.-smoothstep(.21+.10*glass,.34+.10*glass,abs(fract(v)-.56)));
    pane=mix(pane,.30+.38*glass,smoothstep(47.,139.,k));
    vec3 c=wall*direct*(.38+rec.b*.78)*mix(1.,.32+.21*glass,pane);
    c=mix(c,vec3(.47,.465,.42)*direct,1.-smoothstep(0.,.52,depth));
    float lamp=step(.74,fract(id*31.+floor(v)*.37+floor(u)*.191));
    c+=vec3(1.,.68,.38)*pane*lamp*.48*night;
    return vec4(c,energy);
  }
`;

// The up-to-date nearest bodies use the same intersection, lamps,
// fading and glass as on desktop. Paint cannot mirror its own vehicle.
const CAR_SHADER=`
  #define mrD uBlockSun.xyz
  #define mrSk (vec3(.33,.39,.46)*(1.-.923*uBlockSun.w))
  #define mrSu (vec3(.98,.93,.84)*(1.-uBlockSun.w))
  #define mrS vec4(0.,0.,uBlockSun.w,1.)
  ${TRAFFIC_GLSL}
  #undef mrD
  #undef mrSk
  #undef mrSu
  #undef mrS
  void movingMirror(vec3 p,vec3 ray,inout vec4 value) {
    if(mrCount>0) {
      float d=distance(cameraPosition,p);
      if(d<46.) {
        vec4 before=value;
        mrBody(p,ray,blockDepth,value);
        value=mix(value,before,smoothstep(36.,46.,d));
      }
    }
  }
`;

export const WINDOW_FIELD=`
    if(fcGlass>.045 && uAge<.5 && uEst<.5) {
      vec3 toEye=vViewPosition*mat3(viewMatrix);
      float range=length(toEye);
      if(range<265.) {
        vec3 pos=cameraPosition-toEye;
        vec3 n=normalize(fcN);
        vec3 v=toEye/max(.001,range);
        vec3 ray=reflect(-v,n);
        float f=pow(clamp(1.-abs(dot(n,v)),0.,1.),5.);
        vec3 sky=uSky*(.67+.14*max(0.,ray.y))*(1.-uNight*.7);
        vec3 low=vec3(.10,.097,.09)*(1.-uNight*.93);
        vec3 image=mix(low,sky,smoothstep(-.07,.20,ray.y));
        vec4 view=blockRay(pos+n*.32,ray,uSn.xyz,uNight,pos.y-vPosW.y);
        movingMirror(pos+n*.32,ray,view);
        image=mix(image,view.rgb,view.a);
        // Mirrors brighten towards grazing angles. Preserve the lamps
        // and interior colour already visible through the glass at night.
        float strength=fcGlass*(1.-smoothstep(150.,265.,range));
        float weight=mix(.51,.91,f)*(1.-.61*uNight);
        outgoingLight=mix(outgoingLight,image,strength*weight);
      }
    }
`;
