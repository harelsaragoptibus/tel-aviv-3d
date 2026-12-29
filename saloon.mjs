// One coherent floor plan, in metres, for both orientations of the
// articulated body. The origin is 4.87 m ahead of the vehicle centre.
export const station=4.87;
export const hingeX=-5.2-station;
export const shortBack=-6-station;
export const rearSlip=.8;
export const frontEnd=hingeX+.58;
export function saloonPose(bend){
  return {x:hingeX-rearSlip*Math.cos(bend),z:rearSlip*Math.sin(bend),yaw:bend};
}
export function seatPlan(front,rear,rows,doors){
  const pitch=(front-rear)/rows, plan=[];
  for(const side of [-1,1])for(let i=0;i<rows;i++){
    const door=side>0 && doors.includes(i);
    const x=front-pitch*(i+.5);
    plan.push({side,x,i,pitch,door,open:door || (side<0 && rows>=7 && (i===2||i===3))});
  }
  return plan;
}
