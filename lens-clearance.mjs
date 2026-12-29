// An orbit or a pedestrian inspection can put the lens inside a moving body.
// Use vehicle axes (east/north in map metres), never the camera's view angle.
// Pose, lane reservations, labels and selection stay live while it passes.
export function shellDistance(x,y,yaw,hl,hw,eye) {
  const dx=eye.x-x, dy=-eye.z-y, c=Math.cos(yaw), s=Math.sin(yaw);
  const a=Math.abs(c*dx+s*dy)-hl;
  const b=Math.abs(c*dy-s*dx)-hw;
  return Math.max(a,b);
}

export function coachAlpha(x,y,yaw,joint,eye,floor) {
  const dz=eye.y-floor;
  if (dz < -.25 || dz > 4) return 1;
  const d=joint ? Math.min(
    shellDistance(joint.frontX,joint.frontY,yaw,5.25,1.31,eye),
    shellDistance(joint.ax,joint.ay,joint.angle,3.84,1.31,eye)
  ) : shellDistance(x,y,yaw,6,1.31,eye);
  const u=Math.max(0,Math.min(1,(Math.max(d,dz-3.36,-dz)-.09)/.65));
  return u*u*(3-2*u);
}
