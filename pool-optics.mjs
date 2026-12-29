// The pool is just under 18 m long. Resolve capillary ripples only while
// they still cover several pixels. A projected ray samples the same
// world position as the direct view, including the plateau's elevation.
export const poolDetail = `
  uniform vec3 uPoolWX;
  uniform vec2 uPoolState;
  uniform sampler2D uPoolImage;
  uniform mat4 uPoolMatrix;
  float ppRand(vec2 q){
    vec3 p=fract(vec3(q.xyx)*vec3(.1031,.1137,.0973));
    p+=dot(p,p.yzx+31.83);
    return fract((p.x+p.y)*p.z);
  }
  float ppNoise(vec2 q){
    vec2 i=floor(q),f=fract(q);
    f=f*f*(3.-2.*f);
    return mix(mix(ppRand(i),ppRand(i+vec2(1,0)),f.x),
      mix(ppRand(i+vec2(0,1)),ppRand(i+1.),f.x),f.y);
  }
  vec3 surfaceNormal(vec3 P){
    vec2 p=P.xz-vec2(-1300.,1625.);
    vec2 size=fwidth(p);
    float px=max(size.x,size.y);
    vec2 wind=normalize(uPoolWX.xy+vec2(.015,.012));
    vec2 crossWind=vec2(-wind.y,wind.x);
    vec2 q=vec2(dot(p,wind),dot(p,crossWind));
    float speed=min(3.6,length(uPoolWX.xy));
    float t=uHT*(.82+.21*speed),rain=uPoolWX.z;
    float a=dot(q,vec2(21.,4.))-t*5.8+sin(q.y*5.+q.x*2.+t*.9)*2.;
    float b=dot(q,vec2(41.,-13.))-t*9.7+sin(q.y*7.-t*1.7)*1.4;
    vec2 slope = vec2(.0025,-.0012)*sin(q.x*6.-q.y*4.-t*3.2);
    slope+=vec2(.0041,.0016)*sin(a)*(1.-smoothstep(.07,.31,px));
    slope+=vec2(.0051,-.0017)*sin(b)*(1.-smoothstep(.043,.195,px));
    slope+=vec2(.0019,.0015)*sin(q.y*22.+q.x*26.+t*4.+sin(b*.31))*(1.-smoothstep(.065,.2,px));
    if(px<.12){
      vec2 grain=vec2(ppNoise(q*vec2(18.,11.)-t*vec2(4.,1.)),ppNoise(15.*q+t));
      slope+=(grain-.5)*.011*(1.-smoothstep(.02,.12,px));
    }
    slope*=.84+.16*speed+.48*rain;
    if(rain>.005 && px<.11){
      for(int i=0;i<2;i++){
        vec2 g=q*3.5+float(i)*4.83;
        float cycle=ppRand(floor(g))+uHT*1.65;
        vec2 f=fract(g)-.5;
        float age=fract(cycle),r=length(f);
        float ring=(r-age*.46);
        slope+=rain*.049*f/max(.05,r)*sin(ring*115.)*(1.-smoothstep(.02,.13,abs(ring)))*
          (1.-age)*(1.-smoothstep(.018,.087,px));
      }
    }
    vec2 grad=wind*slope.x+crossWind*slope.y;
    return normalize(vec3(grad.x,1.,grad.y));
  }
`;

export const poolImage = `
  if(uPoolState.y>0.){
    vec4 a=uPoolMatrix*vec4(vHW.x,uPoolState.x,vHW.z,1.);
    vec4 b=a+uPoolMatrix*vec4(r*min(34.,8./max(.1,r.y)),0.);
    vec2 tc=b.xy/b.w*.5+.5;
    vec2 margin=min(tc,1.-tc);
    float weight=smoothstep(.0,.034,min(margin.x,margin.y))*uPoolState.y;
    vec3 actual=texture2D(uPoolImage,clamp(tc,.002,.998)).rgb;
    hit=mix(hit,actual*vec3(.938,.978,1.),weight);
  }
`;

export const poolBed = `
  // A shallow, dark stone basin under clear water. Anchor the mineral
  // mottling to the bottom using refraction, independent of eye height.
  vec3 ray=refract(e,wN,.7519);
  vec2 bed=vHW.xz+ray.xz*(.18/max(.1,-ray.y));
  float mineral=.51*ppNoise(bed*1.6)+.33*ppNoise(bed*6.85)+.16*ppNoise(bed*31.);
  float stain=smoothstep(.624,.92,mineral);
  vec3 own=mix(vec3(.005,.017,.032),vec3(.065,.083,.073),stain);
  own*=.68+.58*mineral+.28*(ppNoise(bed*83.)-.5);
  own*=sun*.31+amb*.8;
  float rim=min(min(p.x+7.9,8.2-p.x),min(p.y-40.7,58.6-p.y));
  own=mix(vec3(.093,.102,.1)*(sun*.25+amb),own,smoothstep(.0,.112,rim));
  float grazing=1.-clamp(dot(-e,wN),0.,1.);
  f=.033+.965*pow(grazing,4.45);
  vec3 colour=mix(own,hit,f);
  #if NUM_DIR_LIGHTS > 0
    colour+=sun*.7*pow(max(0.,dot(r,sw)),1350.);
  #endif
  gl_FragColor.rgb=colour;
`;
