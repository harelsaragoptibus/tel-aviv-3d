// The vector pier faces in areas.json (ring 0), indexed on the 1 m
// coastal height walk. The 1.3 m return separates the two long faces.
// Do not smooth it into either wall. Positive u follows the east quay.
export const faces=[
  [3231,-1915.5,1020.99],[3232,-1914.2,1020.7],[3275,-1881.2,1166.5],
  [3276,-1882.5,1166.8],[3299,-1866.6,1238.1],[3307,-1897.3,1244.2],
  [3308,-1897.9,1242.1],[3317,-1921.1,1245.8],[3326,-1952.4,1252.7],[3327,-1950.5,1255.6]
];

export function harbourLevels(P,T){
  if(!P[3327]||Math.abs(P[3232][0]+1914)>2||Math.abs(P[3299][1]-1238)>4||T[3232]!==0)return false;
  for(let j=1;j<faces.length;j++){
    const [start,x,y]=faces[j-1],[end,u,v]=faces[j];
    for(let i=start;i<=end;i++){
      const f=(i-start)/(end-start);
      P[i]=[x+(u-x)*f,y+(v-y)*f];
    }
  }
  return true;
}

// Bring the sea to the toe of the corrected faces. A little overlap
// underneath the coping covers float precision and the height mask.
export function berthWater(ring){
  const i=2*3840,j=2*3890;
  if(ring.length<=j || Math.abs(ring[i]+1914.2)>.2||Math.abs(ring[j]+1965.8)>.2)return false;
  ring.splice(i,j-i,
    -1913.6,1020.3,-1880.58,1166.87,-1881.9,1167.16,-1865.9,1238.55,
    -1897.7,1244.84,-1898.3,1242.78,-1921,1246.32,-1952.3,1253.28);
  // The west side of the basin follows the same survey, in reverse
  // order to the high ground. Overlap by half a metre under the wall.
  if(Math.abs(ring[3803*2]+1950.8)<.25){
    ring.splice(2*3803,2*(3840-3803),
      -1951.3,1186.82,-1939.72,1177.88,-1951.98,1119.74,-1956.86,1117.3,
      -1972.46,1048.42,-1975.83,1033.77,-1921.53,1021.69);
  }
  return true;
}

// The inner basin is dredged to the wall. Do not overlay the wet beach
// strip there or cast surf up the inside of a breakwater. Fall off on
// the sea side of the mole so the swell still breaks on its outer arm.
export const basinGLSL=`
  float shelterDistance(vec2 p){
    if(p.y>920. && p.y<1340.){
      vec2 d=p-vec2(-1944.6,1027.45);
      vec2 axis=vec2(.22035,.97542);
      vec2 q=vec2(dot(d,axis),dot(d,vec2(axis.y,-axis.x)));
      vec2 extra=max(vec2(abs(q.x-110.)-110.,abs(q.y)-30.5),0.);
      return min(120.,22.+2.15*length(extra));
    }
    if(p.y> -380. && p.y<135.)return alongTo(p,vec2(-2500.,-190.),vec2(-2470.,-10.));
    if(p.y> -4060. && p.y< -3500.)return alongTo(p,vec2(-4115.,-3650.),vec2(-4190.,-3890.));
    return 130.;
  }
`;


// The cell-based coast survey closes the mouth of the old breakwater
// under both footways. Follow the mapped arms instead (OSM 180350009
// and 180350007, also present in areas[0]). First section faces the
// swell. Type 4 = rubble, 0 = vertical quay. The short landward joins
// at either end of the outline are interpolated.
export const mole=[
  [-1988.75,1031.45,4],[-1970.57,1115.14,4],[-1964.15,1123.92,4],
  [-1954.08,1177.4,4],[-1954.85,1187.03,4],[-1951.55,1189.34,4],
  [-1950.91,1187.18,0],[-1939.1,1178.06,0],[-1951.4,1119.39,0],
  [-1956.28,1116.89,0],[-1971.91,1048.28,0],[-1975.11,1034.23,0],
  [-1921.4,1022.28,0]
];

export function breakwaterLevels(P,T){
  const a=3205,b=3231;
  if(!P[b]||Math.abs(P[a][0]+1985.5)>2||Math.abs(P[b][1]-1021)>1||T[b]!==0)return false;
  const route=[[...P[a],4],...mole,P[b]],v=[],types=[];
  for(let j=1;j<route.length;j++){
    const [x,y,t]=route[j-1],[u,w]=route[j];
    const n=Math.ceil(Math.hypot(u-x,w-y)/3.8);
    for(let i=0;i<n;i++){
      v.push([x+(u-x)*i/n,y+(w-y)*i/n]);
      types.push(t);
    }
  }
  P.splice(a,b-a,...v);
  T.splice(a,b-a,...types);
  return true;
}

// Salt, runoff below the concrete caps and a damp, algae-darkened band
// just above mean water. Metre axes are horizontal along each slab and
// vertical up the wall. Average the narrow joints before they alias.
export const quayFinish=`
  {
    float vertical=1.-smoothstep(.24,.85,abs(vGN.y));
    float h=vEw.y+2.4;
    vec2 wh=vec2(abs(vGN.x)>abs(vGN.z)?vEw.z:vEw.x,h);
    vec2 px=max(fwidth(wh),vec2(.0001));
    vec2 cell=vec2(3.45,.796);
    vec2 nearest=abs(fract(wh/cell)-.5)*cell;
    vec2 mortar=1.-smoothstep(vec2(.008),vec2(.008)+px*.8,nearest);
    mortar*=1.-smoothstep(vec2(.018),vec2(.19),px);
    float fuzz=mV(wh*vec2(6.7,4.58));
    float damp=1.-smoothstep(.198,.887,h+.371*(fuzz-.52)+.21*(mV(wh)-.5));
    float tide=1.-smoothstep(.031,.265,h+.18*(fuzz-.52));
    float slabHue=mH(floor(wh/cell+.5));
    float stain=smoothstep(.36,.948,mV(wh*vec2(3.46,.58)))*smoothstep(.34,.95,fuzz+.18);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.821+.152*slabHue-.271*stain-.338*mortar.x-.121*mortar.y)
        *mix(vec3(1.),vec3(.366,.399,.287),damp)
        *mix(vec3(1.),vec3(.419,.476,.432),tide),vertical);
  }
`;
