// The probe only records static surfaces. Nearby moving bodies come from the
// current simulation, in world metres, with no history or readback. A body
// uses three vec4s. Only the nearest few cost anything on the GPU.
export const CAPACITY=10;
export function vehicleField(){
  const buffer=new Float32Array(CAPACITY*12);
  const uniforms={mrVehicles:{value:buffer,needsUpdate:false},mrCount:{value:0},mrDriving:{value:0}};
  const by=[];
  function tick({eye,cars=[],specs=[],buses=[],base,paint,lights,limit=CAPACITY}){
    uniforms.mrDriving.value=lights;
    uniforms.mrCount.value=0;
    uniforms.mrVehicles.needsUpdate=false;
    if(!limit||eye.y>42)return;
    limit=Math.min(CAPACITY,limit);
    by.length=0;
    function gather(x,y,yaw,len,width,height,col,brake,ride,fade=1){
      const d=(x-eye.x)**2+(-y-eye.z)**2;
      if(!(d<58**2&&fade>.01&&Number.isFinite(yaw)))return;
      by.push({x,y,yaw,len,width,height,col,brake,ride,d,fade});
    }
    for(const a of cars){
      const m=specs[a.mi]; if(!m) continue; // bikes are below mirror resolution
      gather(a.x,a.y,a.yaw,m.len,m.w,m.h,a.col||[.78,.79,.76],a.brake,null);
    }
    for(const slot of buses) {
      if(!slot)continue;
      const {s,r}=slot;
      if(s.under||r.train||r.rail)continue;
      const j=r.joint;
      gather(j?j.frontX:s.x,j?j.frontY:s.y,s.yaw,j?10.4:12,2.54,3.1,null,false,r,s.alpha);
      if(j)gather(j.ax,j.ay,j.angle,6,2.54,3.1,null,false,r,s.alpha);
    }
    by.sort((a,b)=>a.d-b.d);
    const n=Math.min(by.length,limit);
    const edge=Math.sqrt(by[n]?.d??58**2);
    for(let i=0;i<n;i++){
      const a=by[i],j=12*i;
      const color=a.ride?paint(a.ride):a.col;
      const radius=Math.sqrt(a.d);
      // Fade before the capacity cutoff. Swapping equally distant cars
      // cannot reveal a new fully opaque reflection at the cutoff.
      const fade=Math.max(0,Math.min(1,(edge-radius)/Math.min(11,edge*.25+.1)));
      buffer[j]=a.x;buffer[j+1]=base(a.x,a.y,a.yaw,a.ride);buffer[j+2]=-a.y;
      buffer[j+3]=a.height;
      buffer[j+4]=Math.cos(a.yaw);buffer[j+5]=-Math.sin(a.yaw);
      buffer[j+6]=a.len*.5;buffer[j+7]=a.width*.5;
      buffer[j+8]=color[0];buffer[j+9]=color[1];buffer[j+10]=color[2];
      buffer[j+11]=(a.brake?-1:1)*fade*a.fade;
    }
    uniforms.mrCount.value=n;
    uniforms.mrVehicles.needsUpdate=n>0;
  }
  return {uniforms,tick};
}
// Intersect oriented bodies after tracing the static street. A car can
// occlude a wall, but never shine through it. Dimensions, colour, pose,
// brake lights and articulated rear sections follow the current frame.
export const TRAFFIC_GLSL=`
uniform vec4 mrVehicles[${CAPACITY*3}];
uniform int mrCount;
uniform float mrDriving;
float mrMovement=0.;
void mrBody(vec3 P, vec3 R, float wall, inout vec4 reflected) {
  float closest=min(44.,wall); int found=-1;
  vec3 pos=vec3(0.), N=vec3(0.);
  for(int i=0;i<mrCount;i++) {
    vec4 c=mrVehicles[i*3], b=mrVehicles[i*3+1];
    vec3 d=P-c.xyz;
    if(abs(d.y)>c.w+closest||dot(d.xz,d.xz)>(closest+b.z+1.)*(closest+b.z+1.))continue;
    mat2 basis=mat2(b.x,-b.y,b.y,b.x);
    vec3 o=vec3(basis*d.xz,d.y).xzy, v=vec3(basis*R.xz,R.y).xzy;
    vec3 h=vec3(b.z,(c.w-.13)*.5,b.w);
    o.y-=h.y+.13;
    if(all(lessThan(abs(o),h+.06)))continue;
    vec3 inv=mix(vec3(-1.),vec3(1.),step(vec3(0.),v))/max(abs(v),vec3(.00001));
    vec3 m=-o*inv, e=h*abs(inv), lo=m-e, hi=m+e;
    float a=max(lo.x,max(lo.y,lo.z)), last=min(hi.x,min(hi.y,hi.z));
    if(a<.08||a>last||a>=closest)continue;
    vec3 n=-sign(v)*step(vec3(a),lo);
    if(c.w<2.4){
      // A short bonnet, sloped windshield and rear screen on a car.
      for(int k=0;k<2;k++){
        vec3 face=normalize(vec3(k==0?1.:-1.,0.,0.)/h.x+vec3(0.,1.35/h.y,0.));
        vec3 axis=vec3(k==0?1.:-1.,1.35,0.)/h;
        float f=dot(axis,v), u=(k==0?1.39:1.72)-dot(axis,o);
        if(f<-.0001&&u/f>a){a=u/f;n=face;}
        else if(f>.0001) last=min(last,u/f);
        else if(abs(f)<=.0001&&u<0.) last=-1.;
      }
    }
    if(a>last||a>=closest)continue;
    closest=a; found=i; pos=(o+v*a)/h;
    N=vec3(n.x*b.xy+n.z*vec2(-b.y,b.x),n.y).xzy;
  }
  if(found<0)return;
  vec4 ink=mrVehicles[found*3+2];
  bool bus=mrVehicles[found*3].w>2.4;
  float daylight=max(0.,dot(mrD,N));
  vec3 light=mrSk*(.63+.34*N.y)+mrSu*daylight*.52;
  float side=smoothstep(.96,1.,abs(pos.z)), front=smoothstep(.96,1.,abs(pos.x));
  vec3 paint=ink.rgb*light+mrSk*.025;
  float glass=smoothstep(bus?-.36:.10,bus?-.31:.18,pos.y)*(1.-smoothstep(.68,.77,pos.y));
  if(side>.5){
    glass*=smoothstep(.05,.10,abs(fract(pos.x*(bus?3.5:1.65))-.5));
    float ty=length(vec2((abs(pos.x)-.6)*(bus?8.:3.),pos.y+.76));
    paint*=mix(.09,1.,smoothstep(.34,.46,ty));
  }
  paint=mix(paint,mrSk*vec3(.1,.15,.19)+mrS.z*vec3(.13,.10,.07),glass);
  vec2 lamp=vec2(abs(pos.z)-.74,pos.y+(bus?.57:.15));
  float spot=exp(-dot(lamp,lamp)*(bus?74.:44.))*front;
  paint+=spot*(pos.x>0.?vec3(6.,5.6,4.7)*mrDriving:vec3(1.,.023,.01)*(mrDriving+float(ink.a<0.)*3.));
  float f=abs(ink.a)*(1.-smoothstep(27.,44.,closest));
  reflected=mix(reflected,vec4(paint,1.),f);
  mrMovement=max(mrMovement,f);
}`;
