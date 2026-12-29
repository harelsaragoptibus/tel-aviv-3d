// Inferred garden walls use the land register and the *actual* path
// between a door and the pavement. These rules never clip mapped fences.
export function crossings(e,off,paths){
  const open=[];
  for(const [x,y,x1,y1,r,reached] of paths) {
    if(!reached)continue;
    const dx=x-x1,dy=y-y1,d=Math.hypot(dx,dy), normal=dx*e.ix+dy*e.iy;
    // Ignore grazing/parallel walks, paths to other edges and doors
    // which stop in the garden, even if their projection is on this edge.
    if(normal<=d*.55)continue;
    const t=((x-e.a[0])*e.ix+(y-e.a[1])*e.iy-off)/normal;
    if(t<0 || t>1)continue;
    const u=(x-e.a[0]-dx*t)*e.tx+(y-e.a[1]-dy*t)*e.ty, width=r*d/normal;
    if(u<width || u>e.l-width)continue;
    open.push({x,y,length:d,r,u,width,leaf:Math.min(1.24,r),dx:dx/d,dy:dy/d});
  }
  return open;
}

// Stop at the previous safe sample. A fixed half-metre subtraction
// used to put the end partway into a tree pit on non-integral edges.
export function gardenSpans(length,clear,open=[],solid=true) {
  const n=Math.ceil(length/.5),spans=[];
  let start;
  function end(stop) {
    if(start==null)return;
    const left=open.find(g=>Math.abs(start-g.u-g.width)<.73);
    const right=open.find(g=>Math.abs(stop-g.u+g.width)<.73);
    // A short solid fragment between clearances amounts to two isolated
    // posts. Preserve short gate returns and non-structural planting.
    if(stop-start>=(solid ? (left || right ? 1.13 : 2.06) : .61)){
      spans.push({start,stop,left,right});
    }
    start=undefined;
  }
  for(let i=0;i<=n;i++){
    const u=length*i/n;
    if(clear(u))start??=u;
    else end(length*(i-1)/n);
  }
  end(length);
  return spans;
}

// Only a door walk that actually met an open gate may overlay a soil
// patch. Samples are expressed in the door frame, so neither the tree
// well nor a crooked parcel edge can push paving outside the approach.
// undefined = pending survey tile. null = keep the existing surface.
export function gateApron(g,ctx) {
  if(!ctx.plotGround)return null;
  const {x,y,dx,dy,length,r}=g;
  const n=Math.ceil(length/.36),step=length/n;
  const point=(d,t)=>[x-dx*d+dy*t,y-dy*d-dx*t];
  const section=[],soft=[],half=Math.min(1.14,r-.04);
  let pending=false,soilGap=false;
  function clear(px,py) {
    const k=ctx.plotGround(px,py);
    if(k===0)pending=true;
    // Ground labels are metre cells. At an oblique joint the outside
    // corner can hit concrete a full slab before the opposite corner.
    // Permit a terminal overlap onto paving, never onto a live lane.
    // A whole-metre asphalt cell can overlap the back of a measured
    // kerb. Accept just this sliver, outside its 27 cm stone, only
    // when a second test locates a real kerb within the same metre.
    const edge=k===1 && ctx.pave && !ctx.pave(px,py,1);
    return (edge || k===11 || k===7 || k===9 || (k>=2 && k<=5)) &&
      ctx.gap(px,py)>.34 && !ctx.wet(px,py) &&
      !ctx.inside(px,py) && ctx.rail(px,py)>2.4 &&
      (!ctx.pave || ctx.pave(px,py,.27)) &&
      (!ctx.plotWalkFree || ctx.plotWalkFree(px,py,.18)) ? k : 0;
  }
  for(let j=0;j<=n;j++) {
    const d=j*step;
    const [px,py]=point(d,0);
    // Allow a strip of pavers to neck down beside an existing trunk.
    // A 1.38 m square soil well fits inside this 1 m exclusion.
    let a=-half,b=half;
    if(ctx.tree(px,py,2.2)<half+1.035) {
      const count=Math.ceil(half*2/.11);
      let from;
      a=b=0;
      for(let i=0;i<=count;i++){
        const t=half*(2*i/count-1);
        if(ctx.tree(...point(d,t),1.1)<1.035){from=undefined;continue;}
        from??=t;
        if(t-from>b-a){a=from;b=t;}
      }
    }
    const m=(a+b)*.5,w=Math.min((b-a)*.5,.76);
    const centre=w>=.40 && clear(...point(d,m));
    const left=centre && clear(...point(d,m-w)),right=left && clear(...point(d,m+w));
    // Only exposed soil within a complete, passable cross section
    // justifies paving. A dirt sample past the kerb cannot turn a lawn
    // in front of a gate into an approach.
    const dirt=!!right && (left===11 || centre===11 || right===11);
    if(dirt)soilGap=true;
    section.push(right ? [m-w,m+w] : null);
    soft.push(dirt || !!right && (left===7 || centre===7 || right===7));
  }
  if(pending)return;
  if(!soilGap)return null;
  // Taper towards an obstruction from both directions. Only narrow a
  // proven section, never widen one across the planting or gate post.
  for(const dir of [-1,1]){
    for(let i=dir===1?1:n-1;i>=0&&i<=n;i+=dir){
      const a=section[i],b=section[i-dir];
      if(!a||!b)continue;
      a[0]=Math.max(a[0],b[0]-.19);
      a[1]=Math.min(a[1],b[1]+.19);
      if(a[1]-a[0]<.80)section[i]=null;
    }
  }
  const out=[];
  for(let j=0;j<n;j++){
    const a=section[j],b=section[j+1];
    // Finish at the first all-hard section. The rest of the measured
    // driveway or sidewalk remains visible under its own material.
    if(!a||!b||(!soft[j]&&!soft[j+1]))continue;
    const m=(j+.5)*step, left=(a[0]+b[0])*.5,right=(a[1]+b[1])*.5;
    if(!clear(...point(m,(left+right)*.5)) || !clear(...point(m,left)) ||
       !clear(...point(m,right)) || ctx.tree(...point(m,(left+right)*.5),1.1)<1)continue;
    const w=point(j*step,a[0]),v=point(j*step,a[1]);
    const p=point((j+1)*step,b[1]),q=point((j+1)*step,b[0]);
    for(const [u,t]of [w,v,p,w,p,q])out.push(u,0,-t);
  }
  if(!pending)return out.length?out:null;
}

// Keep a compact footprint for each apron actually queued for drawing.
// Check the plant's spread against the pavers, including the tapered
// edges beside a trunk. A missing or full batch reserves no space.
function gateFloor(){
  const cache=new WeakMap(),visible=[],corners=[0,3,6,15];
  let n=0,dirty=false,revision=0;
  function show(points){
    let box=cache.get(points);
    if(!box){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let j=0;j<points.length;j+=3){
        const x=points[j],z=points[j+2];
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,z);bottom=Math.max(bottom,z);
      }
      box={points,left,right,top,bottom};
      cache.set(points,box);
    }
    if(visible[n]!==box)dirty=true;
    visible[n++]=box;
  }
  function has(x,y,r=0){
    const z=-y;
    for(const {points:p,left,right,top,bottom} of visible){
      if(x+r<left || x-r>right || z+r<top || z-r>bottom)continue;
      for(let j=0;j<p.length;j+=18){
        let a=j+15,inside=true;
        for(const offset of corners){
          const b=j+offset,dx=p[b]-p[a],dz=p[b+2]-p[a+2];
          const u=x-p[a],v=z-p[a+2];
          if(dx*v-dz*u<0)inside=false;
          const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
          if((u-dx*t)**2+(v-dz*t)**2<=r*r)return true;
          a=b;
        }
        if(inside)return true;
      }
    }
    return false;
  }
  return {has,show,get revision(){return revision;},begin(){n=0;},end(){
    if(dirty||n!==visible.length)revision++;
    visible.length=n;
    dirty=false;
  }};
}

// Cache once per gate, using the same tile counter as the planted beds.
// A new camera position discards the pending list, not the survey anchors.
export function gateAprons(ctx){
  const done=new WeakMap(),waiting=[],floor=gateFloor();
  let version;
  function apron(g){
    if(done.has(g))return done.get(g);
    const points=gateApron(g,ctx);
    if(points===undefined)waiting.push(g);
    else done.set(g,points);
    return points;
  }
  return {apron,floor,begin(){floor.begin();waiting.length=0;version=ctx.loadedTiles?.();},
    changed(){return !!waiting.length && version!==ctx.loadedTiles?.();}};
}
