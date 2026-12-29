// The close drivers own junctions, traffic signals and pedestrian priority.
// At a distance use only through movements on the motorway, or the clear
// part of a link between consecutive intersections. Do not simulate a turn
// or a signal decision without all the other drivers.
const kindOf={motorway:0,trunk:1,primary:2,secondary:3,motorway_link:4,trunk_link:4};
const key=(L,j)=>L.id*32+j;

// Retain the measured bends including the cubic ramp connectors. Restrict
// both perpendicular error and chord length before packing for the client.
export function reduceLane(A){
  if(A.length<3)return A;
  const out=[A[0]];
  function split(l,r){
    if(l+1===r){out.push(A[r]);return;}
    const x=A[l][0],y=A[l][1],dx=A[r][0]-x,dy=A[r][1]-y;
    const d=dx*dx+dy*dy;
    let i=-1,m=.043*.043*d;
    if(d>96*96||d<.25||r-l>105)i=(l+r)>>>1;
    else for(let j=l+1;j<r;j++){
      const u=A[j][0]-x,v=A[j][1]-y,a=u*dy-v*dx,b=u*dx+v*dy;
      if(b<0||b>d){i=j;break;}
      if(a*a>m){m=a*a;i=j;}
    }
    if(i<0)out.push(A[r]);
    else{split(l,i);split(i,r);}
  }
  split(0,A.length-1);
  return out;
}
export function surveyArteries(net,lev){
  const lanes=new Map(),steps=[],routes=[];
  let broken=0,through=0;
  for(const L of net.links){
    const kind=kindOf[L.cls];
    if(kind==null||L.dead||L.single||L.w<4.2||kind!==0&&L.len<87)continue;
    for(let j=net.lo(L);j<L.n;j++){
      const lane=net.lane(L,j);
      if(lane.bad||lane.n<3)continue;
      const id=key(L,j);
      lanes.set(id,{kind,L,j,lane,id});
    }
  }
  for(const a of lanes.values())if(!a.kind){
    for(const m of net.moves(a.L,a.j)){
      const b=lanes.get(key(m.B,m.k));
      if(!b||b.kind||Math.abs(m.t)>.43||m.q.turn>.48||m.q.bend>.18)continue;
      const dl=Math.abs(a.L.off[a.j]-b.L.off[b.j]);
      steps.push({a,b,q:m.q,cost:Math.abs(m.t)*15+dl+Math.abs((a.L.n-a.j)-(b.L.n-b.j))*.3});
    }
  }
  // Only the best continuation takes the new lane at a merge.
  steps.sort((a,b)=>a.cost-b.cost);
  for(const {a,b,q} of steps)if(!a.next&&!b.prev){
    a.next=b;b.prev=a;a.q=q;through++;
  }
  const run=root=>{
    if(root.seen)return;
    let part=[],prior=0,z0=0,id=root.id;
    const kind=root.kind;
    const flush=()=>{
      if(part.length>=(kind===0?95:80)){
        const points=reduceLane(part);
        routes.push({id,kind,points});
      }
      part=[];
    };
    const add=(P,start,connector)=>{
      for(let i=start;i<P.length;i+=4){
        if(kind>0&&!(P[i+3]&1)){flush();continue;}
        const x=P[i],y=P[i+1],w=P[i+2],h=lev(x,y,w);
        if(part.length){
          const p=part[part.length-1],dx=x-p[0],dy=y-p[1];
          const d=Math.sqrt(dx*dx+dy*dy);
          if(d>2.03||d<.32||Math.abs(h-prior)>.22*d||
              dx*Math.cos(w)+dy*Math.sin(w)<d*(connector ? .8 : .9)){
            broken++;flush();
          }
        }
        part.push([x,y]);prior=h;
      }
    };
    for(let a=root;a&&!a.seen;a=a.next){
      a.seen=true;add(a.lane.P,z0,false);
      if(a.q&&!a.next.seen){add(a.q.P,0,true);z0=a.q.z0;}
    }
    flush();
  };
  for(const a of lanes.values())if(!a.prev)run(a);
  for(const a of lanes.values())run(a);
  return {routes,through,broken,lanes:lanes.size};
}

// Test the actual decoded path, including quantisation. Bound samples to
// 1 m. If even one wheel leaves the street, omit that stretch.
export function checkPath(route,net,X){
  const {P}=route;
  let h;
  for(let k=3;k<P.length;k+=3){
    const x=P[k-3],y=P[k-2],dx=P[k]-x,dy=P[k+1]-y;
    const w=Math.atan2(dy,dx),n=Math.ceil(P[k+2]-P[k-1]);
    if(k>3&&(P[k-3]-P[k-6])*dx+(P[k-2]-P[k-5])*dy<=0)return 'bend';
    for(let j=0;j<=n;j++){
      const u=x+dx*j/n,v=y+dy*j/n,z=X.lev(u,v,w);
      if(!Number.isFinite(z)||h!=null&&Math.abs(z-h)>.30)return 'level';
      h=z;
      if(net.wheels(u,v,w)<.012)return 'wheels';
      if(X.solid(u,v))return 'footprint';
    }
  }
  return '';
}
