// Reflections in the two sheltered basins only. Reuse the final positions
// after the boat-to-pier clearance pass. A 2 m cell names its closest
// object, not its colour. The fragment tests the actual oriented hull and
// wheelhouse in metres against today's view, waves and sun.
import * as THREE from 'three';
const cols=112,rows=176,pitch=2;
export const basinOrigins=[[-2568,-332],[-4270,-4014]];
const shapes={sail:[1,10,3.15],power:[2,8,2.85],fish:[3,9,3.1],scout:[4,6.4,2.0]};

export function berthIndex(boats,spans=[]) {
  const n=cols*basinOrigins.length*rows;
  const data=new Float32Array(n*4);
  const best=new Float32Array(n).fill(9);
  function add(x,y,yaw,length,width,tag) {
    const a=Math.cos(yaw),b=Math.sin(yaw),u=length*.5,v=width*.5;
    const basin=y<-2000 ? 1 : 0;
    const [ox,oy]=basinOrigins[basin];
    const r=Math.abs(a)*u+Math.abs(b)*v+9;
    const s=Math.abs(b)*u+Math.abs(a)*v+9;
    const i0=Math.max(0,Math.floor((x-r-ox)/pitch)),i1=Math.min(cols-1,Math.floor((x+r-ox)/pitch));
    const j0=Math.max(0,Math.floor((y-s-oy)/pitch)),j1=Math.min(rows-1,Math.floor((y+s-oy)/pitch));
    const code=tag*65536+Math.min(127,Math.round(v*32))*512+Math.min(511,Math.round(u*48));
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) {
      const dx=ox+(i+.5)*pitch-x, dy=oy+(j+.5)*pitch-y;
      const along=dx*a+dy*b,across=dy*a-dx*b;
      const beam=tag<5 ? v*(1-.55*Math.max(0,along/u)**2) : v;
      const du=Math.abs(along)-u, dv=Math.abs(across)-beam;
      const d=du>0 && dv>0 ? Math.sqrt(du*du+dv*dv) : Math.max(du,dv);
      const k=j*cols*2+basin*cols+i;
      if(d>=best[k])continue;
      best[k]=d;
      const q=k*4;
      data[q]=x; data[q+1]=y; data[q+2]=yaw; data[q+3]=code;
    }
  }
  for(const [kind,[tag,L,W]] of Object.entries(shapes)) {
    for(const [x,y,,yaw,scale] of boats[kind]||[])add(x,y,yaw,L*scale,W*scale,tag);
  }
  for(const p of spans) {
    const a=Math.atan2(p.uy,p.ux);
    for(let j=1;j<p.breaks.length;j++) {
      const from=p.breaks[j-1],L=p.breaks[j]-from;
      if(!(L>.01))continue;
      // Follow the actual ramp grade. Divide long walkways so neighbouring
      // hulls still get candidates on both sides of a jetty.
      const n=Math.ceil(L/(Math.abs(p.height(from)-p.height(from+L))>.08 ? 3 : 16));
      for(let i=0;i<n;i++) {
        const t=from+L*(i+.5)/n;
        const z=Math.max(0,Math.round((p.height(t)+2.4-.55)*8));
        add(p.x+t*p.ux,p.y+t*p.uy,a,L/n+.08,p.half*2,5+z);
      }
    }
  }
  return data;
}

export function berthTexture(boats,spans) {
  const data=berthIndex(boats,spans);
  const t=new THREE.DataTexture(data,cols*2,rows,THREE.RGBAFormat,THREE.FloatType);
  t.magFilter=t.minFilter=THREE.NearestFilter;
  t.generateMipmaps=false;
  t.name='Harbour silhouettes';
  t.needsUpdate=true;
  return t;
}

// The glass probe is most accurate when both the hull and the water
// are visible. Fill its blind side with a view-dependent intersection.
// Neither the sea nor a hull inherits the land height texture.
export function levelMaterial(material){
  material.defines={...material.defines,LOCAL_SPACE:1,SK_OFF:1};
  return material;
}

export const basinMaterial = phone => `
  #define BERTH_LIGHT
  uniform highp sampler2D uBerths;
  vec4 jettyAt(vec2 p) {
    bool j=p.y<-2000.;
    vec2 c=floor((p-(j ? vec2(-4270.,-4014.) : vec2(-2568.,-332.)))*.5);
    if(c.x<0. || c.y<0. || c.x>=112. || c.y>=176.)return vec4(0.);
    return texelFetch(uBerths,ivec2(c)+ivec2(j?112:0,0),0);
  }
  // Slab intersection in local coordinates, with the plane at z=0.
  vec2 berthBox(vec3 p, vec3 inv, vec3 center,vec3 halfSize){
    vec3 t=(center-p)*inv;
    vec3 span=halfSize*abs(inv);
    vec3 a=t-span,b=t+span;
    return vec2(max(max(a.x,a.y),a.z),min(min(b.x,b.y),b.z));
  }
  void basinLight(vec2 p, vec3 eye, vec3 nrm, vec3 sunDir, float night, float cloud,
                  float distanceToEye, float resolution, float measured, inout vec3 field,
                  inout vec3 diffuse,inout float fresnel) {
    if(distanceToEye>${phone?'114.':'174.'})return;
    if(p.y<-2000.) {
      if(abs(p.x+4158.)>112.||abs(p.y+3838.)>176.)return;
    } else if(abs(p.x+2456.)>112.||abs(p.y+156.)>176.)return;
    float fade=1.-smoothstep(${phone?'73.,114.':'103.,174.'},distanceToEye);
    vec3 ref=reflect(-eye,nrm);
    vec3 ray=normalize(vec3(ref.x,-ref.z,max(.003,abs(ref.y))));
    vec3 sun=vec3(sunDir.x,-sunDir.z,sunDir.y);
    vec4 prev=vec4(0.);
    vec3 colour=field;
    float entry=45., occ=0.,shade=0.,opacity=0.;
    float along=0.;
    for(int i=0;i<${phone?5:7};i++){
      if(along>entry+8.||along*ray.z>12.)break;
      vec4 obj=jettyAt(p+ray.xy*along);
      along=along*1.42+2.45;
      if(obj.w<1. || all(equal(obj,prev))) continue;
      prev=obj;
      float type=floor(obj.w/65536.);
      float hx=mod(obj.w,512.)/48.;
      float hy=mod(floor(obj.w/512.),128.)/32.;
      bool pier=type>=5.;
      vec2 t=vec2(cos(obj.z),sin(obj.z));
      mat2 basis=mat2(t.x,-t.y,t.y,t.x);
      vec2 a=basis*(p-obj.xy);
      vec3 u=vec3(a,0.);
      vec3 v=vec3(basis*ray.xy,ray.z);
      vec3 inv=sign(v+vec3(1.e-7))/max(abs(v),vec3(.0001));
      float scale=hx/(type==1. ? 5. : type==2. ? 4. : type==3. ? 4.5 : 3.2);
      float h=pier ? .55+(type-5.)*.125 : scale*(type==1. ? 1.02 : type==2. ? 1.05 : type==3. ? 1.22 : .75);
      vec2 halfSize=vec2(hx,hy);
      // A hull is pinched at the bow and narrows towards the keel.
      float prow=clamp(a.x/hx,0.,1.);
      float beam=pier ? hy : hy*(.72-.59*prow*prow);
      vec2 sep=abs(a)-vec2(hx,beam);
      float gap=length(max(sep,vec2(0.)));
      float ao=(pier ? .51 : .59)*(1.-smoothstep(0.,pier?1.1:1.52,gap));
      occ=max(occ,ao);
      if(sun.z>.025 && gap<6.) {

        // Project the tapered waterline and the flared deck separately.
        // Keep the scattered penumbra round, even seen almost vertically.
        vec2 deck=basis*sun.xy*(h/max(.155,sun.z));
        float pen=.22+.37*h+min(.8,resolution);
        float dark=0.;
        for(int j=0;j<4;j++) {
          float z=float(j)*.33333;
          vec2 here=a+deck*z;
          float k=here.x/hx;
          float bow=clamp(k,0.,1.);
          float fair=1.-.67*bow*bow-.20*max(0.,-k)*max(0.,-k);
          float w=pier ? hy : hy*mix(.56,.98,z)*max(.04,fair);
          float side=abs(here.y)-w;
          float endFace=abs(here.x)-hx*mix(.945,1.,z);
          float edge=max(side,endFace);
          dark=max(dark,1.-smoothstep(-pen,pen,edge));
        }
        shade=max(shade,dark*(1.-smoothstep(2.6,5.9,gap)));
      }

      vec2 hit=berthBox(u,inv,vec3(0.,0.,h*.5),vec3(halfSize,h*.5));
      float d=max(0.,hit.x);
      vec3 hull=vec3(.80,.785,.72);
      if(pier)hull=vec3(.156,.165,.16);
      else if(type==3.)hull=vec3(.049,.192,.40);
      else if(type==4.)hull=vec3(.68,.222,.038);
      if(!pier && d<hit.y){
        vec3 approx=u+d*v;
        float bow=clamp(approx.x/hx,0.,1.);
        float w=hy*(.73+.26*clamp(approx.z/h,0.,1.))*(1.-pow(bow,2.2)*.85);
        hit=berthBox(u,inv,vec3(-.036*hx,0.,h*.5),vec3(.963*hx,w,h*.5));
        d=max(0.,hit.x);
        hull*=mix(.14,1.,smoothstep(.03,.32,(u+d*v).z/h));
      }
      float q=d<hit.y ? d : 100.;
      if(!pier && type<4.) {
        // Width, rake and livery of the three local distance models.
        vec3 cabin=scale*(type==1. ? vec3(2.2,.94,.27) :
                           type==2. ? vec3(1.72,1.05,.58) : vec3(1.,.9,.80));
        vec3 core=vec3((type==1.?1.:.52)*scale,0.,h+cabin.z-.05);
        vec2 wheel=berthBox(u,inv,core,cabin);
        if(wheel.y>wheel.x && wheel.x>0. && wheel.x<q) {
          q=wheel.x;
          float z=(v.z*q-core.z)/cabin.z;
          hull=mix(vec3(.61,.63,.59),vec3(.018,.031,.052),
            smoothstep(-.66,-.52,z)*(1.-smoothstep(.59,.74,z)));
        }
        if(type==1. && distanceToEye<73.) {
          vec2 mast=berthBox(u,inv,scale*vec3(.7,0.,7.2),vec3(.062,.062,6.2*scale));
          if(mast.x>0. && mast.y>mast.x && mast.x<q){
            q=mast.x;
            hull=vec3(.23,.245,.26);
          }
        }
      }
      if(q<entry) {
        vec3 at=u+v*q;
        vec2 ratio=abs(at.xy)/halfSize;
        vec2 face=ratio.x>ratio.y ? vec2(sign(at.x),0.) : vec2(0.,sign(at.y));
        float direct=max(0.,dot(face,basis*sun.xy))*(1.-.83*cloud);
        vec3 sky=vec3(.395,.435,.488)*(.7+.3*max(0.,sun.z));
        colour=hull*(sky+vec3(1.1,.965,.812)*direct)*(1.-.926*night);
        entry=q;
        opacity=(1.-smoothstep(12.,32.,q))*(.70+.22*(1.-measured));
      }
    }
    // Contact darkening acts on transmitted water, not on reflected sky.
    float shadow=shade*max(0.,sun.z)*.51*(1.-.92*cloud)*(1.-night);
    diffuse*=1.-fade*min(.79,occ+shadow*(1.-occ));
    field=mix(field,colour,opacity*fade*(1.-measured*.64));
    fresnel=mix(fresnel,max(fresnel,.065),fade*opacity);
  }
`;
