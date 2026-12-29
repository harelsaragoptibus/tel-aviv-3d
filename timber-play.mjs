// Keep the surveyed timber sets in the coastal and Sarona batches. The
// beach kit uses centred XYZ boxes, Sarona's kit works in east/north/up.
const WOOD=0x98734b, DECK=0xad8457, RAIL=0x805d3d, CHAIN=0x60666b, RUBBER=0x2c2c2c;

export function beachPlay(box,hip) {
  const parts=[
    box(2.1,.12,2.1,0,1.45,0,DECK),
    hip(2.7,2.7,3,.9,0x3f7f8c),
    box(3.57,.12,.12,0,2.3,4,WOOD)
  ];
  // Rails terminate at the roof posts. The two bearers under the hips
  // meet the roof overhang without post caps cutting through the ridge.
  for(const x of [-1,1]){
    for(const z of [-1,1])parts.push(box(.16,3.10,.16,x,1.55,z,WOOD));
    parts.push(box(.17,.14,2.30,x,3.064,0,RAIL));
    parts.push(box(1.95,.13,.07,0,2.13,x,RAIL));
  }
  // A sloped ladder with the same five rises up to the deck on each side.
  const rail=(x,y,u,v,h,d,z,col)=>box(Math.hypot(u-x,v-y),h,d,(x+u)/2,(y+v)/2,z,col,0,Math.atan2(v-y,u-x));
  for(const z of [-.36,.36])parts.push(rail(-1.62,0,-.97,1.5,.085,.085,z,WOOD));
  for(let i=1;i<=4;i++)parts.push(box(.13,.05,.78,-1.62+.13*i,.30*i,0,RAIL));
  parts.push(rail(.97,1.474,3.33,.22,.065,.6,0,0xc69b3f),box(.12,.32,.42,3.08,.16,0,WOOD));
  for(const z of [-.3,.3])parts.push(rail(.97,1.577,3.33,.323,.22,.055,z,0xac4e36));

  // Rotate the paired uprights inwards so both tips support the crossbar.
  for(const x of [-1.7,1.7])for(const s of [-1,1])
    parts.push(box(.1,Math.hypot(2.3,.48),.1,x,1.15,4+s*.24,WOOD,Math.PI/2,-s*Math.atan2(.48,2.3)));
  for(const x of [-.7,.7]){
    parts.push(box(.50,.05,.25,x,.5,4,RUBBER));
    for(const side of [-.22,.22])parts.push(box(.018,1.8,.018,x+side,1.4,4,CHAIN));
  }
  return parts;
}

export function saronaPlay(S,cloth,x,y,a) {
  const c=Math.cos(a),s=Math.sin(a);
  const P=(f,l,z)=>[x+f*c-l*s,y+f*s+l*c,z];
  const bar=(from,to,w,d,col)=>S.bar(P(...from),P(...to),w,d,col);
  for(const f of [-.8,.8]){
    for(const l of [-.8,.8])bar([f,l,0],[f,l,2.91],.12,.12,WOOD);
    bar([f,-.86,2.863],[f,.86,2.863],.14,.1,RAIL);
  }
  const floor=z=>[P(-.85,-.85,z),P(.85,-.85,z),P(.85,.85,z),P(-.85,.85,z)];
  S.hexa(floor(1.3),floor(1.4),DECK);
  cloth.quad(P(-1,-1,2.8),P(1,-1,2.8),P(1,0,3.6),P(-1,0,3.6),0xad4939);
  cloth.quad(P(-1,0,3.6),P(1,0,3.6),P(1,1,2.8),P(-1,1,2.8),0xc9993c);
  for(const l of [-.8,.8])bar([-.8,l,2.02],[.8,l,2.02],.065,.125,RAIL);

  const chute=h=>[P(.81,-.32,1.31+h),P(3.3,-.32,.28+h),P(3.3,.32,.28+h),P(.81,.32,1.31+h)];
  S.hexa(chute(0),chute(.08),0x3878a2);
  bar([3.05,0,0],[3.05,0,.392],.4,.1,WOOD);
  for(const l of [-.32,.32]){
    bar([.81,l,1.45],[3.3,l,.42],.055,.19,0x32658d);
    bar([-1.48,l,0],[-.83,l,1.4],.08,.08,WOOD);
  }
  for(let i=1;i<=4;i++){
    const f=-1.48+.13*i;
    bar([f,-.36,.28*i],[f,.36,.28*i],.12,.05,RAIL);
  }
  const paint=0x467254;
  for(const l of [3,6.2])for(const f of [-.9,.9])bar([f,l,0],[0,l,2.3],.08,.08,paint);
  bar([0,2.93,2.3],[0,6.27,2.3],.1,.1,paint);
  for(const l of [3.9,5.2]){
    for(const e of [-.2,.2])bar([0,l+e,2.3],[.1,l+e,.48],.018,.018,CHAIN);
    bar([.1,l-.24,.48],[.1,l+.24,.48],.2,.05,RUBBER);
  }
}

// The house extends from the foot of its ladder to the slide's exit.
// The second circle encloses the A-frames, including their splayed feet.
export function timberZones(x,y,a) {
  const c=Math.cos(a),s=Math.sin(a);
  return [[x+.90*c,y+.90*s,2.60],[x-4.60*s,y+4.60*c,2.01]];
}

// The surveyed panels stop short of the steelwork. Use a bridle from
// each corner to the actual mast, with a shared cable along the free
// lower edge of the three adjacent panels by the eastern playground.
export function saronaTies(S,panels,masts) {
  const edge=[],wire=(p,q)=>S.bar(p,q,.033,.033,0x777f80);
  for(const {p,z} of panels){
    for(let i=0;i<p.length;i++){
      const [x,y]=p[i],v=[x,y,z[i%z.length]];
      let head=null,best=Infinity;
      for(const [u,w,h] of masts){
        const d=Math.hypot(x-u,y-w);
        if(d<best){best=d;head=[u,w,h-.08];}
      }
      if(best<1)wire(v,head);
      else if(best<6)edge.push({v,head});
    }
  }
  if(edge.length>1){
    edge.sort((a,b)=>a.v[0]-b.v[0]);
    wire(edge[0].head,edge[0].v);
    for(let i=1;i<edge.length;i++)wire(edge[i-1].v,edge[i].v);
    wire(edge.at(-1).v,edge.at(-1).head);
  }
}
