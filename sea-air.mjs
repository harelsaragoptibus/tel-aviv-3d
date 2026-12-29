// Compute air mass per fragment. The sea is made of very large triangles.
// Interpolated eye-space depth produced a visible kink at the map boundary
// and a straight band that changed apparent width when the camera yawed.
// Match the below-horizon part of the sky dome in the final few kilometres.
const distanceGLSL=`
  vec3 seaDelta=vec3(vSeaP.x,vSeaH,-vSeaP.y)-cameraPosition;
  float seaRange=length(seaDelta);
  float seaAir=seaRange*.335;
  #define vFogDepth seaAir
  #include <fog_fragment>
  #undef vFogDepth
  if(seaRange>5100.){
    float farFade=smoothstep(11400.,25900.,seaRange);
    // The outer sheet meets the end of the surveyed land along these
    // two lines. Hide the silhouette of the finite model in coastal haze.
    float north=(1.-smoothstep(20.,4200.,410.-vSeaP.x))*smoothstep(7080.,11200.,vSeaP.y);
    float west= -5467.+.421665*(vSeaP.y+8548.);
    float south=(1.-smoothstep(20.,3600.,west-vSeaP.x))*smoothstep(6870.,10600.,-vSeaP.y);
    farFade=max(farFade,max(north,south)*smoothstep(5100.,9400.,seaRange));
    float bearing=max(dot(seaDelta/seaRange,normalize(waterSun)),0.);
    vec3 hor=uHor*(1.+.18*(1.-waterNight));
    hor+=waterLight*(6.*pow(bearing,900.)+.35*pow(bearing,40.)+.12*pow(bearing,5.))*(1.-waterNight*.6);
    #ifdef TONE_MAPPING
      hor=toneMapping(hor);
    #endif
    gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(hor,1.)).rgb,farFade);
  }`;

export function seaAir(mat,open=false){
  const f=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{
    f.call(mat,sh,r);
    if(open)sh.vertexShader=sh.vertexShader.replace('#include <fog_vertex>',
      '#include <fog_vertex>\n gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);');
    sh.fragmentShader=sh.fragmentShader.replace('#include <fog_fragment>',distanceGLSL);
  };
  return mat;
}
