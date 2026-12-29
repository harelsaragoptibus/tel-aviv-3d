// Southwest approach to Dizengoff Circle. The old 6.5 m shoulder in three
// samples extended the asphalt to the far side of the avenue of trees.
// Estimates from the local 12.5 cm aerial, measured from the one-way axis.
// kerbs.bin expresses *additional* width in units of 5 cm.
export function pinskerApproach(records) {
  const k=records.get(11728);
  if(k?.m!==37 || k.l[1]!==130 || k.l[2]!==130 || k.l[3]!==130)return false;
  const l=k.l.slice();
  l.set([54,54,51],1);
  records.set(11728,{...k,l});
  return true;
}

// A left-hand and right-hand ramp have opposite winding. Keep both faces
// towards the sky so a double-sided material never flips the normal here.
export function upFacing(p) {
  for(let i=0;i+8<p.length;i+=9){
    const y=(p[i+5]-p[i+2])*(p[i+6]-p[i])-(p[i+3]-p[i])*(p[i+8]-p[i+2]);
    if(y>=0) continue;
    for(let j=i+3;j<i+6;j++){
      const v=p[j];p[j]=p[j+3];p[j+3]=v;
    }
  }
  return p;
}


// Cut the physical stone at a cycle crossing. The dropped ramp remains
// underneath the green paint and contributes to the road-height texture.
// Call only on sections up to 2 m long whose centre is near a cycleway.
export function rideSections(start, end, onPath) {
  const n=Math.max(1,Math.ceil((end-start)/.4));
  let from=start, inside=onPath(start), prev=start;
  const pieces=[];
  for(let i=1;i<=n;i++){
    const at=i===n?end:start+(end-start)*i/n;
    const next=onPath(at);
    if(inside!==next){
      let lo=prev, hi=at;
      for(let k=0;k<6;k++){
        const mid=(lo+hi)/2;
        if(onPath(mid)===inside)lo=mid;else hi=mid;
      }
      const cut=(lo+hi)/2;
      if(cut-from>.002)pieces.push([from,cut,inside]);
      from=cut;inside=next;
    }
    prev=at;
  }
  if(end-from>.002)pieces.push([from,end,inside]);
  return pieces;
}
