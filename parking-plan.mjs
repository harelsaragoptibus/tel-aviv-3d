// One plan for the paint and the occupied bays. The lot boundaries and
// circulation aisles come from the map. Bay sizes and occupancy are inferred.
const layouts=new WeakMap();
export const width=2.6,depth=4.8;
function inRing(r,x,y) {
  let hit=false;
  for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
    if((r[i+1]>y)!==(r[j+1]>y)&&x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])hit=!hit;
  }
  return hit;
}
export function insideLot(area,x,y){
  if(!inRing(area.r[0],x,y))return false;
  for(let j=1;j<area.r.length;j++)if(inRing(area.r[j],x,y))return false;
  return true;
}

function axes(a) {
  const p=a.r[0];
  let len=0,ux=1,uy=0,bx=p[0],by=p[1];
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length,x=p[j]-p[i],y=p[j+1]-p[i+1],d=x*x+y*y;
    if(d>len){len=d;const r=1/Math.sqrt(d);ux=x*r;uy=y*r;bx=p[i];by=p[i+1];}
  }
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for(let i=0;i<p.length;i+=2){
    const x=p[i]-bx,y=p[i+1]-by,u=x*ux+y*uy,v=y*ux-x*uy;
    u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
  }
  return {ux,uy,bx,by,u0,u1,v0,v1,large:(u1-u0)*(v1-v0)>60000};
}
function aisleRows(area,roads,cls){
  const segments=[],paths=[],rows=[];
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  const ring=area.r[0];
  for(let i=0;i<ring.length;i+=2){
    xmin=Math.min(xmin,ring[i]);xmax=Math.max(xmax,ring[i]);
    ymin=Math.min(ymin,ring[i+1]);ymax=Math.max(ymax,ring[i+1]);
  }
  for(const r of roads){
    if(!r.pts?.length || r.flags&6)continue;
    const [x,y]=r.pts[0];
    if(x<xmin-400||x>xmax+400||y<ymin-400||y>ymax+400)continue;
    const service=cls(r)==='service';
    for(let j=1;j<r.pts.length;j++){
      const [a,b]=r.pts[j-1],[c,d]=r.pts[j];
      if(Math.max(a,c)<xmin-2||Math.min(a,c)>xmax+2||Math.max(b,d)<ymin-2||Math.min(b,d)>ymax+2)continue;
      const len=Math.hypot(c-a,d-b);
      if(len<.05)continue;
      const s={a,b,dx:(c-a)/len,dy:(d-b)/len,len,half:r.w*.5};
      paths.push(s);
      if(service&&len>21&&insideLot(area,(a+c)*.5,(b+d)*.5))segments.push(s);
    }
  }
  function passable(x,y){
    for(const p of paths){
      const a=x-p.a,b=y-p.b;
      if(Math.abs(a*p.dy-b*p.dx)>p.half+.15)continue;
      const d=a*p.dx+b*p.dy;
      if(d>-p.half-.15&&d<p.len+p.half+.15)return false;
    }
    return insideLot(area,x,y);
  }
  // Match aisles to a parallel neighbour. Cross-aisles, perimeter roads
  // and access ramps do not sprout a row of cars.
  for(const e of segments){
    const {a,b,dx,dy,len}=e;
    const nx=-dy,ny=dx;
    const neighbours=segments.filter(f=>{
      if(e===f||Math.abs(f.dx*dx+f.dy*dy)<.984)return false;
      const d=Math.abs((f.a-a)*nx+(f.b-b)*ny);
      return d>13.2&&d<20.3;
    });
    if(!neighbours.length)continue;
    for(const side of [-1,1]){
      const mid=(len-Math.floor((len-6)/width)*width)/2;
      let open=false;
      for(let u=mid;u<len-2.7;u+=width){
        const x=a+u*dx+nx*5.29*side,y=b+u*dy+ny*5.29*side;
        const free=passable(x,y)&&passable(x-nx*2.42,y-ny*2.42)&&passable(x+nx*2.42,y+ny*2.42);
        if(free&&open){
          const start=rows.at(-1);
          if(!start||start.axis!==e||Math.abs(start.u+width-u)>.001||start.sign!==side){
            rows.push({x:x-dx*width,y:y-dy*width,n:1,u,axis:e,sign:side});
          }else{start.u=u;start.n++;}
        }
        open=free;
      }
    }
  }
  return rows.filter(row=>row.n>=2);
}
export function planLot(a,roads,cls){
  let plan=layouts.get(a);
  if(!plan){
    plan=axes(a);
    if(plan.large&&roads)plan.rows=aisleRows(a,roads,cls);
    if(!plan.large||roads)layouts.set(a,plan);
  }
  return plan;
}
export function* parkingLines(a,mark=false,roads,cls) {
  const {ux,uy,bx,by,u0,u1,v0,v1,large,rows}=planLot(a,roads,cls);
  if(large&&rows){
    for(const {x,y,axis,n} of rows){
      for(let i=0;i<n+(mark?1:0);i++){
        const d=(i+(mark?0:.5))*width;
        yield [x+d*axis.dx,y+d*axis.dy,-axis.dy,axis.dx];
      }
    }
    return;
  }
  if(large)return;
  // In a two-row court the drive belongs between the occupied rows.
  // Using the large-lot pitch here blocked the entrance with two rows
  // of nose-to-nose cars and left an entire side of the court vacant.
  const span=v1-v0, centres=[];
  if(span>=15.9 && span<21.1) centres.push(v0+2.74,v1-2.74);
  else for(let v=v0+2.9,k=0;v<v1-2;v+=k%2?11:5.2,k++) centres.push(v);
  for(const v of centres){
    for(let u=u0+(mark?.3:1.6);u<u1-(mark?0:1.2);u+=width){
      const x=bx+ux*u-uy*v,y=by+uy*u+ux*v;
      if(mark&&(!insideLot(a,x-uy*2.4,y+ux*2.4)||!insideLot(a,x+uy*2.4,y-ux*2.4)))continue;
      yield [x,y,-uy,ux];
    }
  }
}

// A job may be shared by the detailed and distant views. Commit the array
// only when it is complete, so a fly-by never leaves a partial lot cached.
export function lotJobs(fill){
  let jobs=new WeakMap();
  function step(a){
    if(a._cars)return true;
    let iter=jobs.get(a);
    if(!iter){iter=fill(a);jobs.set(a,iter);}
    const next=iter.next();
    if(!next.done)return false;
    a._cars=next.value;jobs.delete(a);return true;
  }
  return {step,get(a){while(!step(a)){}return a._cars;},reset(){jobs=new WeakMap();}};
}
