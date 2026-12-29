// The edge in areas.json shared by areas 0 and 297 is not a riverbank.
// Work in map metres on both meshes. The pale submerged spit, its exposed
// crest and the offshore shoals follow the municipal aerial. A wind driven
// mixing zone and the wet width of the shore are necessarily estimates.
const seam=[[-1669.3,1654.7],[-1665.9,1663.4],[-1664.3,1666],[-1661.9,1688.1],
  [-1652.3,1784.2],[-1646,1882.3]];
export function outletEdge(a,b){
  return seam.some(([x,y],i)=>{
    const q=seam[i+1];
    if(!q)return false;
    return (a[0]===x&&a[1]===y&&b[0]===q[0]&&b[1]===q[1])||
      (b[0]===x&&b[1]===y&&a[0]===q[0]&&a[1]===q[1]);
  });
}

export const estuaryGLSL=low=>`
  float inletMix=0.,inletDry=0.,inletSurf=0.;
  void outflow(vec2 p,float px, float night,inout vec3 col,inout vec3 N,inout float rough){
    if(p.x< -1790. || p.x> -1500. || p.y<1480. || p.y>1920.)return;
    float d=p.x+1664.3-.091*(p.y-1666.);
    float across=1.-smoothstep(8.,d>0.?79.:98.,abs(d));
    float along=smoothstep(1649.,1660.,p.y)*(1.-smoothstep(1873.,1888.,p.y));
    float mixZone=across*along;
    if(mixZone>.001){
      // A low, choppy surface spans the join. Open-water swell decays
      // inland. All phases are world-locked, including at the tile edge.
      vec4 w=texture2D(uWaves,p*.023+vec2(-.009,.001)*uT);
      vec4 q=texture2D(uWaves,p.yx*.096+vec2(.0143,-.013)*uT);
      float current=texture2D(uWaves,p*.0065+vec2(.0012,.0003)*uT).b;
      float fresh=smoothstep(-55.,66.,d+51.*(current-.5)+17.*(w.b-.5)+12.*sin(p.y*.043));
      vec3 s=mix(vec3(.016,.107,.106),vec3(.067,.078,.038),fresh);
      s*=.79+.31*current+.16*w.b;
      vec2 slope=(w.rg+q.gr-1.)*mix(.154,.046,fresh);
      float shoal=(d+4.2*sin(p.y*.091+uT*.19)+9.*(current-.5))*.046-uT*.085;
      float crest=smoothstep(.74,.94,cos(6.2831853*shoal));
      float froth=crest*smoothstep(.34,.69,w.b*.47+q.b*.53)*
        (1.-smoothstep(-31.,44.,d))*(1.-smoothstep(1.55,6.,px));
      inletSurf=clamp(.55*froth,0.,.55);
      N=normalize(mix(N,vec3(-slope.x,1.,slope.y),mixZone));
      rough=mix(rough,.004+.006*smoothstep(.1,2.,px),mixZone);
      col=mix(col,mix(s*(1.-.48*night)*${low?'1.56':'1.'},vec3(.65,.73,.69),inletSurf),mixZone);
      inletMix=mixZone;
    }

    // The bar curls east of the quay. Its tail runs up the west bank,
    // not straight across the navigable channel at the footbridge.
    if(p.y>1696. || p.x< -1672.)return;
    vec2 z=p-vec2(-1626.,1647.);
    vec2 e=vec2(.97*z.x+.243*z.y,-.243*z.x+.97*z.y);
    float bank=23.*(length(e/vec2(37.,23.))-1.);
    vec2 a=p-vec2(-1642.,1641.),b=vec2(80.,-103.);
    float t=clamp(dot(a,b)/dot(b,b),0.,1.);
    bank=min(bank,length(a-t*b)-mix(16.,2.,t));
    if(bank<15.){
      float coarse=texture2D(uWaves,p*.031).b;
      float fine=texture2D(uWaves,p*.46).b;
      float wash=texture2D(uWaves,p*.075-uT*vec2(.019,.008)).b;
      float sand=bank+(coarse-.5)*6.+(fine-.5)*.81+(wash-.5)*2.9;
      float bar=1.-smoothstep(-1.4,12.,sand);
      float dry=1.-smoothstep(-8.,-.9,sand);
      inletDry=1.-smoothstep(-2.,2.2,sand);
      vec3 beach=mix(vec3(.106,.101,.056),vec3(.38,.304,.207),dry);
      beach*=(.80+.18*coarse+.22*fine)*${low?'1.35':'1.'};
      col=mix(col,beach,bar);
      rough=mix(rough,.55,inletDry);
      N=normalize(mix(N,vec3(.12*(coarse-.5),1.,.08*(fine-.5)),inletDry));
      inletMix*=1.-inletDry;
    }
  }
  vec3 inletLight(vec3 base,vec3 result,vec3 v,vec3 n,float rough,
      vec3 hor,vec3 sky,vec3 sun,vec3 light,float night){
    if(inletMix>.001){
      vec3 r=reflect(-v,n);r.y=abs(r.y)+1.2*sqrt(rough);
      float fresnel=.76*schlick(n,v,rough);
      vec3 reflection=mirroredSky(normalize(r),hor,sky);
      vec3 glint=light*sunOn(v,normalize(sun),vec2(-n.x,n.z)/n.y,rough)*.36*(1.-night);
      vec3 surface=mix(base,reflection,fresnel)+glint;
      result=mix(result,mix(surface,base,inletSurf),inletMix);
    }
    return mix(result,base,inletDry);
  }`;

// The low-side mask follows the bridge centre to close the sea polygon.
// It separates the two water levels for the terrain, but its 120 m across
// the river must have no bank or retaining wall. At the east landing, use
// the surveyed corners of the hard quays. Preserve existing point indices.
export function outletLevels(P,T){
  if(!P[3583] || Math.abs(P[3504][0]+1615.5)>2 || Math.abs(P[3583][1]-1725)>3)return false;
  for(let i=3505;i<3540;i++)T[i]=8;
  const quay=[
    [3543,-1524.3,1666],[3546,-1528.4,1670],[3547,-1530.3,1671.8],
    [3552,-1539.4,1686.3],[3553,-1536,1689.3],[3558,-1522.2,1701.6],
    [3559,-1524.7,1705],[3560,-1527.2,1708.4],[3565,-1545.6,1696.6],
    [3566,-1547.5,1700.6],[3567,-1547.5,1704.3],[3568,-1546.3,1707.6],
    [3569,-1545.2,1709.6],[3571,-1539.6,1715.2],[3573,-1535.3,1718],
    [3575,-1528,1720.8],[3577,-1531.2,1729.8],[3581,-1545.9,1725.6],[3583,-1552.2,1725.1]
  ];
  for(let j=1;j<quay.length;j++){
    const [k,x,y]=quay[j-1],[e,u,v]=quay[j];
    for(let i=k;i<e;i++){
      const f=(i-k)/(e-k);
      P[i]=[x+f*(u-x),y+f*(v-y)];
      T[i]=1;
    }
  }
  return true;
}
