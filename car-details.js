// Opaque instanced car materials. The two lamp coordinates run across the
// entire enclosure (including its return around the fender) and down it.
export const carDetails = /* glsl */ `
vec3 opticalUnit(vec2 uv, vec3 view) {
  float x=uv.x, y=uv.y;
  float edge=min(min(x,1.-x),min(y,1.-y));
  vec3 optic=vec3(.032,.041,.052);
  // The LED brow sits ahead of the reflector. The polished flutes
  // move relative to it as the eye passes the car.
  float brow=1.-smoothstep(.04,.105,abs(y-.14));
  float lower=1.-smoothstep(.018,.085,abs(y-.865));
  float turn=smoothstep(.716,.82,x);
  float offset=view.z*sign(vCp.z);
  float u=x-.025*offset;
  float facets=abs(fract(u*21.)-.5)*2.;
  optic+=vec3(.19,.198,.21)*facets*facets*smoothstep(.42,.72,y);
  optic=mix(optic,vec3(.72,.32,.053),turn*smoothstep(.27,.39,y)*(1.-smoothstep(.57,.68,y)));
  #ifndef COMPACT_CAR
    vec2 p=vec2((u-.465)*8.4,(y-.53)*2.85);
    // One main projector, with two smaller high beam elements.
    float r=min(length(p),min(length(p+vec2(1.58,0.)) * 1.41,length(p-vec2(1.46,.025))*1.6));
    float cup=1.-smoothstep(.92,1.05,r);
    vec3 chrome=mix(vec3(.035,.043,.061),vec3(.36,.39,.42),smoothstep(.37,.76,y));
    vec3 lens=mix(vec3(.012,.023,.038),vec3(.095,.142,.19),smoothstep(.03,.64,r));
    lens+=vec3(.37,.4,.45)*(1.-smoothstep(.018,.125,abs(r-.57)))*smoothstep(.39,.67,y);
    lens+=vec3(.86,.9,.98)*(1.-smoothstep(.025,.175,length(p+vec2(.18+.33*offset,.22))));
    optic=mix(optic,mix(lens,chrome,smoothstep(.63,.76,r)),cup);
  #endif
  optic=mix(optic,vec3(.87,.93,1.),brow*(1.-turn*.68));
  optic=mix(optic,vec3(.27,.31,.36),lower);
  return mix(vec3(.011),optic,smoothstep(.005,.059,edge));
}

vec3 intakeSurface(vec2 p, float kind, float dist) {
  vec2 q=p*vec2(19.,32.);
  float coverage=1.-smoothstep(6.,16.,dist);
  #ifdef COMPACT_CAR
    coverage*=.55;
  #endif
  float rib;
  if (kind > -2.5) rib=fract(q.y*.76);
  else if (kind > -3.5) rib=fract(q.x*1.32);
  else {
    // Recessed diamond or staggered cellular grille, in body metres.
    if (kind < -4.5) q.x+=.5*mod(floor(q.y),2.);
    vec2 f=abs(fract(q)-.5);
    rib=kind < -4.5 ? max(f.y,.88*f.x+.5*f.y)*2. : f.x+f.y;
  }
  float glint=smoothstep(.68,.87,rib)*(1.-smoothstep(.87,.99,rib));
  float value=.004 + .012*smoothstep(.54,.78,rib)+.039*glint;
  return vec3(.95,1.,1.045)*mix(.016,value,coverage);
}

#ifndef COMPACT_CAR
// Project one row onto its seat backs and the nearest side bolster.
// The lower half of the palette holds the two padded upholstery views.
void seatRow(vec3 p, vec3 ray, float x, float shade, inout vec4 hit) {
  vec2 t=(vec2(x,-sign(ray.z)*.37)-p.xz) /
    (mix(vec2(-1.),vec2(1.),step(vec2(0.),ray.xz))*max(abs(ray.xz),vec2(.001)));
  vec3 face=p+t.x*ray;
  vec3 side=p+t.y*ray;
  vec2 uv=vec2((abs(face.z)-.37)*1.57, (1.017-face.y)*1.54)+.5;
  vec2 edge=vec2((side.x-x)*1.57,(1.017-side.y)*1.54)+.5;
  vec4 a=texture2DLodEXT(map,vec2(uv.x,1.+uv.y)*.5,0.);
  vec4 b=texture2DLodEXT(map,vec2(1.+edge.x,1.+edge.y)*.5,0.);
  if (t.x>0. && t.x<hit.w && max(abs(uv.x-.5),abs(uv.y-.5))<.497 && a.a>.5)
    hit=vec4(a.rgb*shade,t.x);
  if (t.y>0. && t.y<hit.w && max(abs(edge.x-.5),abs(edge.y-.5))<.497 && b.a>.5)
    hit=vec4(b.rgb*shade*.68,t.y);
}
#endif

vec3 cabinView(vec3 p, vec3 ray, float distanceToEye) {
  vec3 cabin=vec3(.015,.019,.023);
  // Use the first exit from a cabin box instead of switching between
  // front and side projection planes at a fixed viewing angle.
  vec2 dir=mix(vec2(-1.),vec2(1.),step(vec2(0.),ray.xz));
  vec2 exitT=(vec2(1.32,.78)-dir*(p.xz+vec2(.14,0.)))/max(vec2(.001),abs(ray.xz));
  float depth=max(.0,min(exitT.x,exitT.y));
  vec3 back=p+ray*depth;
  bool side=exitT.y<exitT.x;
  float window=cBx(vec2(side?back.x+.14:back.z,back.y),vec2(0.,1.143),
    vec2(side?1.23:.635,.202),.089);
  if (side) window*=smoothstep(.054,.086,abs(back.x+.15));
  cabin+=window*vec3(.123,.148,.166);
  #ifndef COMPACT_CAR
    if (distanceToEye<17.) {
      vec4 hit=vec4(cabin,depth);
      seatRow(p,ray,-.98,.48,hit);
      seatRow(p,ray,-.135,.88,hit);
      if (p.y>.86 && ray.y<-.001) {
        float t=(.86-p.y)/ray.y;
        vec3 at=p+ray*t;
        if (t<hit.w && at.x>.39) {
          float vent=1.-smoothstep(.009,.019,abs(at.x-.79));
          float hood=1.-smoothstep(.15,.25,length(at.xz-vec2(.64,-.37)));
          hit=vec4(vec3(.049,.049,.047)*(1.-vent*.77)*(1.-hood*.58)*(.62+.38*smoothstep(.47,.64,at.x)),t);
        }
      }
      // A tilted steering wheel, spokes and boss in front of the driver.
      float denom=ray.x+.4*ray.y;
      if (abs(denom)>.04) {
        float t=(.54-p.x+.4*(.949-p.y))/denom;
        if (t>0. && t<hit.w) {
          vec2 q=(p+ray*t).zy-vec2(-.37,.949);
          float r=length(q);
          float spoke=min(abs(q.y+.13*abs(q.x)),abs(q.x)+max(0.,q.y));
          float wheel=min(abs(r-.164)-.015,min(r-.056,max(spoke-.015,r-.164)));
          hit.rgb=mix(hit.rgb,vec3(.015,.016,.017),1.-smoothstep(-.004,.005,wheel));
        }
      }
      if (p.x>.18) {
        float mirror=cBx(p.zy,vec2(0.,1.305),vec2(.112,.032),.019);
        mirror=max(mirror,cBx(p.zy,vec2(0.,1.36),vec2(.016,.043),.008));
        hit.rgb=mix(hit.rgb,vec3(.011,.013,.014),mirror);
      }
      cabin=mix(hit.rgb,cabin,smoothstep(11.,17.,distanceToEye));
    }
  #endif
  // Dark frit along the upper windshield edge.
  return cabin*(1.-.58*smoothstep(1.31,1.43,p.y));
}
`;
