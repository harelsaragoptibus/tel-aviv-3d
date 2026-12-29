// Point reservations miss a handlebar or rear wheel hanging over the
// kerb. Check a capsule along the actual parked model, then require room
// to walk past on the building side. A narrow divider fails the latter
// even when a parallel bicycle happens to fit along its length.
const half = { kick:[.56,.225], moped:[.98,.36], bike:[.94,.31], rack:[.45,.12] };
export function fitsWheels(kind,x,y,yaw,road,free) {
  const size = half[kind];
  if (!size) return true;
  const [length,width] = size;
  const dx = Math.cos(yaw), dy = Math.sin(yaw);
  const span = length-width*.42;
  for (const s of [0,-span,span,-span*.5,span*.5]) {
    if (!free(x+dx*s,y+dy*s,width+.08)) return false;
  }
  if (!road || road.gap > 5) return true;
  const depth = Math.abs(road.dx*dx+road.dy*dy)*span+width;
  return free(x-road.dx*(depth+.61), y-road.dy*(depth+.61),.57);
}


// The centre of a surveyed motorcycle bay can be anywhere on the block.
// A perpendicular parking row must end before the kerb turns out into
// another street. Also test the entrance along the row, so a bike can't
// get wedged between the crossing and the traffic lane.
export function fitsBay(x,y,yaw,nx,ny,paving) {
  const dx=Math.cos(yaw), dy=Math.sin(yaw);
  for (const u of [-.65,0,.66]) {
    if (!paving(x+dx*u,y+dy*u,.39)) return false;
  }
  for (const u of [-3.6,3.6]) {
    if (!paving(x-ny*u,y+nx*u,.23)) return false;
  }
  // Clearance behind the rear wheel for a pedestrian or pushchair.
  return paving(x+nx*1.69,y+ny*1.69,.65);
}
