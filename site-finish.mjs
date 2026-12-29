// Survey colours come from the 2022 surface. Below-grade construction
// and exposed channel soil need their own compacted-earth finish.
export const riverSilt={id:'silt',body:`
  float siltShift=sN(p*.42)*.24+sN(p*vec2(.86,.086))*.28;
  float pale=smoothstep(.08,.46,siltShift);
  diffuseColor.rgb*=mix(vec3(.51,.58,.57),vec3(.97,1.01,.94),pale);
  float gravel=(sN(p*4.86)-.5)*sAA(p*4.86);
  diffuseColor.rgb*=1.+.44*gravel-.28*uWet;
  sNr.z=.89+.13*gravel-.25*uWet;
`};
export const laidStone={id:'ballast',body:`
  float bits=sH(floor(p*13.9));
  diffuseColor.rgb*=1.+(bits-.54)*.66*sAA(p*13.9);
  sNr.z=.86-.11*bits*sAA(p*13.9);
`};

export const movedEarth={id:'earth',body:`
  vec2 away=p-vec2(660.5,5.9);
  vec2 uvDig=vec2(dot(away,vec2(.290835,-.956773)),dot(away,vec2(.956773,.290835)));
  float loam=.51*sN(p*.31+2.4)+.31*sN(p*1.66)+.18*sN(p*4.94);
  float gravel=sH(floor(p*33.))-.43;
  float fine=sAA(p*33.);
  float grit=.51*(loam-.5)+.42*gravel*fine;
  diffuseColor.rgb*=mix(vec3(.59,.65,.76),vec3(.83,.97,1.154),smoothstep(.25,.75,loam));
  diffuseColor.rgb*=1.+grit;
  // Two pairs of tyre ruts leave the ramp and peel off towards loading
  // positions. Crossbars cut diagonally across each track at tread scale.
  float run=max(0.,uvDig.x-78.);
  float drift=.12*sin(uvDig.x*.19)+.046*sN(p*2.);
  float path1=uvDig.y-12.55-drift-.14*run-.002*run*run;
  float path2=uvDig.y-13.57+.71*sin(uvDig.x*.067)-.0139*run*run;
  float rut1=abs(abs(path1)-1.118);
  float rut2=abs(abs(path2)-1.01);
  float nearTrack=.5+.5*smoothstep(.29,.55,loam);
  float rutFade=(1.-smoothstep(113.,141.,uvDig.x))*nearTrack;
  float marks=(1.-smoothstep(.206,.498,min(rut1,rut2)))*rutFade;
  float tread=sin((uvDig.x-min(rut1,rut2)*.68)*29.2)*sAA(uvDig*4.64);
  float scrape=abs(uvDig.y-26.-.53*sin(.29*uvDig.x)-.083*(uvDig.x-78.));
  float marks2=(1.-smoothstep(.32,.59,abs(scrape-1.16)))*
      smoothstep(43.,59.,uvDig.x)*(1.-smoothstep(75.,99.,uvDig.x))*nearTrack;
  float pressure=max(marks,marks2);
  diffuseColor.rgb*=1.-pressure*(.396+.158*tread)-uWet*(.12+.24*pressure);
  sNr.xy+=pressure*.117*tread;
  sNr.z=clamp(.86-.11*grit-.18*pressure-.27*uWet,.31,.93);
`};
