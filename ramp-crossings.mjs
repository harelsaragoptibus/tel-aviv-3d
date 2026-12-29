// A ramp is fitted between two grade controls, sometimes several hundred
// metres apart. The quarter-metre walking graph supplies additional controls
// at crossings. Only trust a *shared node*, never proximity to an overpass.
const key=(x,y)=>x*4*131072+y*4;
function arc(way){
  const lengths=[0];
  for(const q of way.d)lengths.push(lengths.at(-1)+q[2]);
  return lengths;
}
function approaches(ways){
  const ramps=new Map();
  for(const w of ways)if(!w.rail&&w.kind===1&&!w.br)ramps.set(w.id,w);
  // Rokach. Both arms descend the same loop. The 6.2 m grade control
  // belongs to the end of 241, 180 m before the fork. Let the approach
  // descend over its entire length, reaching grade before either crossing.
  const loop=ramps.get(6541),left=ramps.get(23642),right=ramps.get(3085);
  if(loop&&left&&right&&loop.pts.at(-1)[0]===1102&&left.pts[0][1]===1580){
    const main=arc(loop),length=main.at(-1);
    const grade=t=>loop.z[0]*(1-t*t*(3-2*t));
    for(let i=1;i<main.length;i++)loop.z[i]=grade(main[i]/(length+44));
    for(const w of [left,right]){
      const positions=arc(w),target=positions.at(-3);
      for(const [i,s] of positions.entries()){
        w.z[i]=grade((length+44*Math.min(1,s/target))/(length+44));
      }
    }
  }
  // Lehi. The connector leaves 20222 and joins the elevated section
  // of 11527. Its footway node is above ground on both sides. Preserve
  // both ends and the path's descent towards the adjoining structure.
  const link=ramps.get(11521);
  if(link&&link.pts[0][0]===3235.25&&link.pts.at(-1)[1]===1923){
    const s=arc(link),a=link.z[0],delta=link.z.at(-1)-a;
    for(let i=1;i+1<s.length;i++){
      const t=s[i]/s.at(-1);
      link.z[i]=a+delta*t*(.574+.426*t);
    }
  }
}
function settle(way,indices){
  const {d,z}=way,raw=z.slice(),last=z.length-1;
  const at=arc(way);
  const anchors=new Set(indices);
  for(const j of indices){
    z[j]=0;
    for(const sign of [-1,1]){
      const end=sign<0?0:last;
      if(end===j)continue;
      // Both ends are flush on a short inlet. Keep it on the street.
      const run=Math.abs(at[end]-at[j]);
      const street=(raw[end]===0||anchors.has(end))&&run<64&&
        raw.slice(Math.min(end,j),Math.max(end,j)+1).every(t=>Math.abs(t)<=.35);
      const flat=Math.min(Math.abs(at[j+sign]-at[j]),run*.45);
      const range=Math.min(run,flat+Math.max(15,Math.abs(raw[j])*72));
      for(let k=j+sign;k!==end;k+=sign){
        const distance=Math.abs(at[k]-at[j]);
        if(!street&&distance>=range)break;
        const t=street?0:Math.max(0,(distance-flat)/(range-flat));
        const gain=t*t*(3-2*t);
        const value=raw[k]*gain;
        if(Math.abs(value)<Math.abs(z[k]))z[k]=value;
      }
      // Limit both approaches as a slope in metres per metre. Some
      // controls are more than 7 m apart, others less than 2 m.
      for(let k=j+sign;k!==end;k+=sign){
        const max=Math.abs(z[k-sign])+.068*d[Math.min(k,k-sign)][2];
        if(Math.abs(z[k])>max)z[k]=Math.sign(z[k])*max;
        else if(Math.abs(at[k]-at[j])>=range)break;
      }
    }
  }
}
export function rampCrossings(ways,points){
  approaches(ways);
  const junctions=new Map(),tied=new Set(),raised=new Set();
  for(const p of points){
    if(p.k==='crossing'&&p.w>=3)junctions.set(key(p.x,p.y),p);
  }
  for(const way of ways){
    if(way.rail||way.kind!==1||way.own||way.over||way.tube)continue;
    const indices=[];
    for(let j=0;j<way.pts.length;j++){
      const [x,y]=way.pts[j],p=junctions.get(key(x,y));
      if(!p||p.x!==x||p.y!==y)continue;
      const [u,v]=way.d[Math.min(j,way.d.length-1)];
      if(Math.abs(u*Math.cos(p.a)+v*Math.sin(p.a))<.82)continue;
      const mark=p.rampPaint??={width:p.w,x:0,y:0};
      for(let i=Math.max(0,j-1);i<=Math.min(j,way.d.length-1);i++){
        const [dx,dy]=way.d[i],sign=dx*Math.cos(p.a)+dy*Math.sin(p.a)<0?-1:1;
        mark.width=Math.min(way.w,mark.width);
        mark.x+=dx*sign;
        mark.y+=dy*sign;
      }
      // A separated roadway stays elevated. The stripes must be projected
      // onto that deck, and the ground-level crowd must not walk under it.
      if(way.br||Math.abs(way.z[j])>.33){
        if(Math.abs(way.z[j])>.03){
          raised.add(p);
          if(p.rampRoad==null||way.w>p.rampWidth){
            p.rampRoad=way.id;
            p.rampWidth=way.w;
          }
        }
      }else{
        indices.push(j);
        tied.add(p);
      }
    }
    if(indices.length)settle(way,indices);
  }
  for(const p of tied){
    if(raised.delete(p)){delete p.rampRoad;delete p.rampWidth;}
  }
  return {tied:tied.size,raised:raised.size};
}
export function crossingBars({width,x,y}){
  const n=Math.max(2,Math.round(width-.05)),total=width-.31;
  const pitch=Math.min(1.05,(total-.47)/(n-1));
  const m=Math.hypot(x,y);
  return {dx:x/m,dy:y/m,offsets:Array.from({length:n},(_,j)=>pitch*(j-(n-1)/2))};
}

// Ease the 1.3 m structural shoulder in from the flush roadway to avoid
// a square patch of concrete cutting across a landing or a path.
export function shoulder(w,k){
  if(w.kind!==1||w.br||w.rail)return w.hw;
  const t=Math.max(0,Math.min(1,(Math.abs(w.z[k])-.024)/.224));
  return w.w*.5+(w.hw-w.w*.5)*t*t*(3-2*t);
}
