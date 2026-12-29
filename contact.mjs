// Walk animations use independent bind poses. Align each frame's lowest sole
// to the surface before interpolation, without changing limb lengths or timing.
export function seatWalkCycle(data, vertices, frames=16) {
  for(let frame=0;frame<frames;frame++){
    const start=4*frame*vertices+1,end=start+4*vertices;
    let sole=Infinity;
    for(let i=start;i<end;i+=4) sole=Math.min(sole,data[i]);
    for(let i=start;i<end;i+=4) data[i]-=sole;
  }
  return data;
}
