// Crossings and moving vehicles begin on the first frame. On a jump
// only, share the cold furniture lookup across frames. Preserve the
// original cell order, bench yaw and open-disc boundary, independent
// of frame rate. Replacing the returned job cancels the old view.
export function seatSurvey(furniture,x,y,r) {
  const c=furniture.cell, benches=[];
  const minY=Math.floor((y-r)/c), maxY=Math.floor((y+r)/c);
  const maxX=Math.floor((x+r)/c);
  let i=Math.floor((x-r)/c),j=minY,passes=0;
  return function advance(ms,clock=()=>performance.now()) {
    const stop=ms===Infinity?Infinity:clock()+ms;
    passes++;
    while(i<=maxX) {
      let pad;
      for(const it of furniture.build(i,j).placements) {
        if(it[0]==='benchPad'){pad=it;continue;}
        if(it[0]!=='bench'||Math.hypot(it[1]-x,it[2]-y)>=r)continue;
        // Keep the source placement. The nearby furniture pass can finish
        // later, omit a slab, or cull a whole bench from an elevated view.
        benches.push({x:it[1],y:it[2],rot:furniture.yaw(it),row:it,
          pad:pad?.[1]===it[1]&&pad[2]===it[2]?pad:null});
      }
      if(++j>maxY){ j=minY;i++; }
      // Cached cells normally finish in the first pass. A moving
      // camera must never leave a queue of empty chairs behind it.
      if(i<=maxX&&passes<4&&stop!==Infinity&&clock()>=stop)return null;
    }
    return benches;
  };
}
