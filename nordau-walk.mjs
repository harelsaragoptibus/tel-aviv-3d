// The western riding alignment follows cycleway 19346. The two
// concrete strips continue between four rows of palms. At the two
// kiosks and the north-south streets there are plain stone aprons.
const north=x=>580-(x+1896)*13.75/109;
export const palmWalks=[
  [-1890,-1778.5,0,2.27],
  [-1885,-1778.5,-6.51,2.31]
];
export function walkwayAxis(x,row=0){return north(x)+palmWalks[row][2];}
function point(x,off){
  const m=13.75/109,f=1/Math.hypot(1,m);
  return {x,y:north(x)+off,nx:m*f,ny:f};
}
function parallel(a,b,w,S,strip4,shared,v=w){
  const h=w*.5,k=v*.5;
  strip4(S.boulWalk,a,b,[-h,-k],[h,k],1);
  shared.add(a,b,h,k);
  for(const side of [-1,1]){
    const x=side*(h-.132),y=side*(k-.132);
    strip4(S.boulEdge,a,b,[x-.038,y-.038],[x+.038,y+.038],1);
  }
}
// Give the registered ram sculpture (-1645.3,546.2) room at the
// south edge. Taper the two slab edges past its plinth without
// displacing the surveyed artwork or the ficus to its north.
export function ramWalk(p){
  const a=Math.min(1,Math.abs(p.x+1646.5)/16.1);
  const w=1-a*a*(3-2*a);
  return [{...p,y:p.y+.67*w},(p.x> -1630&&p.x< -1593?3.25:3.49)-w*.58];
}
export function nordauWalk(S,L,strip4,shared){
  for(const [x,u,off,w] of palmWalks){
    parallel(point(x,off),point(u,off),w,S,strip4,shared);
  }
  for(let i=1;i<L.s.length;i++){
    const a=L.at(L.s[i-1]),b=L.at(L.s[i]);
    const x=(a.x+b.x)/2;
    if(x< -1760)continue;
    // Thin bands delineate the concrete. The pre-existing painted
    // division belongs only to the eastern, asphalt section.
    if(x< -1446){
      const [A,w]=ramWalk(a),[B,v]=ramWalk(b);
      parallel(A,B,w,S,strip4,shared,v);
    }else{
      strip4(S.blvA,a,b,[-2.28,-2.28],[2.28,2.28],1);
      shared.add(a,b,2.28);
    }
  }
}

// Exposed limestone aggregate and transverse movement joints.
export const nordauFinish={id:'nordau',body:`
  vec2 route=vec2(dot(p,vec2(.992,.126)),dot(p,vec2(-.126,.992)));
  float slab=route.x*.31;
  float span=max(fwidth(slab),.0001);
  float cut=abs(fract(slab+.5)-.5);
  float seam=1.-smoothstep(max(.001,.002-span*.5),.002+span*.65,cut);
  float grain=sAA(route*11.)*(sH(floor(route*11.))-.5);
  float warm=.85+.17*sN(route*.35)+.036*sH(vec2(floor(slab),23.));
  diffuseColor.rgb*=warm+.21*grain-.34*seam*min(1.,.0035/span);
  sNr.xy+=vec2(.092*grain,.065*grain);
  sNr.z=.794-.269*uWet;
`};
