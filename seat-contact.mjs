// Slat heights above the fixture base, measured on the installed kits.
export const BENCH=.455, SLAB=.020, CHAIR=.4657, STOP=.483;
export const TABLE_OFFSET=.841;
const GIVE=.003, DROP=.11;

// Add one row per seated pose to the existing position texture, leaving
// the original animation untouched for riders and raised terraces. Blend
// down the shin only. Shoes move rigidly and the pelvis stays on the slats.
export function seatRow(data,n,row,other) {
  const begin=4*n*row, end=begin+4*n, delta=4*n*(other-row);
  let hip=Infinity,sole=Infinity;
  const toes=[0,0];
  for(let i=begin;i<end;i+=4) {
    const x=data[i],y=data[i+1],z=data[i+2];
    if(Math.abs(x)<.22 && Math.abs(z)<.15)hip=Math.min(hip,y);
    if(y<-.4) {
      const side=x<0?0:1;
      toes[side]=Math.max(toes[side],z);
      sole=Math.min(sole,y);
    }
  }
  if(!Number.isFinite(hip+sole))return null;
  // Pull each extended foot back under its own knee. This clears the
  // table pedestal and 40 cm square umbrella weight, including the more
  // forward shoe in the asymmetric conversation pose.
  const reach=CHAIR-GIVE+sole-hip;
  const pull=toes.map(z=>Math.max(0,z-.607)*DROP/Math.max(.018,reach));
  const feet=[0,1].map(()=>({heel:Infinity,toe:-Infinity,min:Infinity,max:-Infinity}));
  data.copyWithin(begin+delta,begin,end);
  for(let i=begin;i<end;i+=4) {
    if(data[i+1]<sole+.04){
      const q=feet[data[i]<0?0:1];
      q.min=Math.min(q.min,data[i]);q.max=Math.max(q.max,data[i]);
      q.heel=Math.min(q.heel,data[i+2]);q.toe=Math.max(q.toe,data[i+2]);
    }
    if(data[i+2]<=.2)continue;
    const t=Math.min(1,Math.max(0,(-data[i+1]-.14)/.255));
    data[i+delta+1]-=DROP*t;
    data[i+delta+2]-=pull[data[i]<0?0:1]*t;
  }
  return {hip,sole,feet,pull};
}

export function seatContact(fit,height,floor=0) {
  const z=height-GIVE-fit.hip;
  const blend=(z+fit.sole-floor)/DROP;
  const feet=fit.feet.map((q,i)=>({
    side:(q.min+q.max)*.5,front:(q.heel+q.toe)*.5-fit.pull[i]*blend,
    length:Math.min(.415,Math.max(.265,(q.toe-q.heel)*1.55))
  }));
  return {z,blend,feet,floor};
}

// A pair across a table sits 2 * TABLE_OFFSET apart. Include the seats
// immediately behind them, which can be closer than a table partner.
// Work from already accepted seats, so empty chairs never take a turn.
export function varySeat(row,still,count) {
  const x=row[2],y=row[3],r=2*TABLE_OFFSET+.02;
  let used=0;
  for(const q of still){
    if(!q[8] || Math.abs(q[4]-row[4])>.08)continue;
    const dx=q[2]-x,dy=q[3]-y;
    if(dx*dx+dy*dy>r*r)continue;
    used|=1<<q[0];
    if(q[1]==='talk' && row[1]==='talk')row[1]='sit';
  }
  if(!(used&(1<<row[0])))return;
  const offset=Math.abs(Math.floor(x*13+y*7));
  for(let i=0;i<count;i++){
    const who=(offset+i)%count;
    if(!(used&(1<<who))){row[0]=who;return;}
  }
}

// Draw on the same grade as the slats. The existing wheel-contact plane
// renders small instances with a radial falloff, so each sole costs two
// triangles and needs no extra material, texture or draw call.
export function shoeContact(rows,x,y,batch,matrix,size) {
  for(const row of rows) {
    const px=row[2],py=row[3],a=row[5],seat=row[8],fit=seat.fit;
    if((px-x)**2+(py-y)**2>15*15)continue;
    if(batch.count+2>batch.instanceMatrix.count)break;
    const c=Math.cos(a),s=Math.sin(a);
    for(const sole of fit.feet){
      const f=sole.front,u=sole.side;
      matrix.makeRotationY(a).scale(size.set(sole.length,1,.178));
      matrix.setPosition(px+c*f-s*u,fit.floor+seat.lift+.003,-py-s*f-c*u);
      batch.setMatrixAt(batch.count++,matrix);
    }
  }
}

// The knees, shins and feet project well beyond the point under the hips.
// The two tests include the widest shoes and the staggered conversation pose.
export function feetClear(x,y,yaw,free) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return free(x+.38*c,y+.38*s,.28) && free(x+.57*c,y+.57*s,.32);
}

// A shelter's bench runs from x=-1.85 to +.45 along the back. Start
// beyond the seated shoes. When only a flag is present, leave its post
// at (0,.55) free. Do not move a standing passenger into the glass.
export function waitingSpot(p,k,seed,clear) {
  const c=Math.cos(p.rot),s=Math.sin(p.rot);
  const u=k===3&&p.poleOnly?-.58:-1.5+(k-2)*1.45;
  const options=p.poleOnly?[.34+.18*seed,-.14,-.62]:[.53+.16*seed,.46,...(k===4?[.06,-.36]:[])];
  for(const v of options) {
    const x=p.x+u*c+v*s,y=p.y+u*s-v*c;
    if(clear(x,y,.29))return [x,y];
  }
}

// Furniture can finish streaming after a seat is selected. Resolve the
// support at draw time, including a slab with a shorter reach than its bench.
export function seatHeight(s,seen,stopSeat) {
  if(s.stop)return stopSeat(s.stop)?STOP:0;
  if(!s.bench)return CHAIR;
  const b=s.bench;
  if(!seen(b.row))return 0;
  return b.pad&&seen(b.pad)?BENCH-SLAB:BENCH;
}

// Near chairs may fill first on phones. A distant copy is still a seat,
// and a failed reservation never creates a customer in mid-air.
export function placeChair(stk,d,x,y,f,color) {
  const yaw=f+Math.PI/2;
  return (d<24 && stk.chair.add(x,y,0,yaw,color)) || stk.chairF.add(x,y,0,yaw,color);
}
