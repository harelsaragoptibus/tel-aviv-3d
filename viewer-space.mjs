// Local metres over the pavement. Keep depth resolution in the distance,
// but allow a face at arm's length to pass the near plane intact.
export function streetNear(h) {
  if (h <= 2.85) return .12;
  if (h < 4) return .12 + (h - 2.85) * (.28 / 1.15);
  return Math.min(1.5, .4 + (h - 4) * .1);
}

// A user can also drag directly through a person. Reject the entire
// instance (including hats, luggage, etc.) if the eye enters its body.
// This affects drawing only, never simulation or crossing priority.
export function inViewer(eye, x, y, z, height=2, width=.39) {
  if (!eye || eye.y > z + height + .18 || eye.y < z - .2) return false;
  return (eye.x - x)**2 + (eye.z + y)**2 < width*width;
}

// Give a pavement observer space. Work inside the two surveyed free
// margins of the *current* path. Keep the walking clock and turn radii.
// At a narrow passage or beside a companion there may be no spare width.
export function passViewer(w, eye, group, fixed, dt) {
  const rx = eye.x - w.x, ry = -eye.z - w.y;
  if (rx*rx + ry*ry > 10 || !w.p) { w.aside=0; return; }
  const p=w.p, i=w.i, x=p[i][0], y=p[i][1];
  const dx=p[i+1][0]-x, dy=p[i+1][1]-y, len=Math.hypot(dx,dy);
  if (len < .02) return;
  const nx=dy/len, ny=-dx/len;
  const f=Math.max(0,Math.min(1,((w.x-x)*dx+(w.y-y)*dy)/(len*len)));
  const d=(w.x-x)*nx + (w.y-y)*ny;
  const a=rx*w.dx+ry*w.dy, b=nx*rx+ny*ry;
  // Keep to the original side for a nearly head-on approach.
  const sign=Math.abs(b)<.12 ? (w.aside ? Math.sign(w.aside) :
     (d<0 ? -1 : 1)) : (b<0 ? 1 : -1);
  const wide=w.has==='pram' || w.has==='dog';
  const desired=Math.max(0,(wide?.87:.75)+sign*b);
  const t=Math.max(0, Math.min(1, (2.62-Math.abs(a-(wide?.35:.04)))/1.85));
  const goal=sign*desired*t*t*(3-2*t);
  const prev=w.aside ?? goal, step=dt>0 ? dt*.96 : 1;
  const v=prev+Math.max(-step,Math.min(step,goal-prev));
  if (!v) { w.aside=0; return; }
  const edge=v>0?p.hi:p.lo;
  const limit=edge[i]*(1-f)+edge[i+1]*f - Math.sign(v)*d - .04;
  let m=Math.min(Math.abs(v),limit);
  const u=nx*Math.sign(v), r=ny*Math.sign(v);
  for (const other of [group,fixed]) for (const o of other) {
    if (o===w || m<=0) continue;
    const x=o.x-w.x, y=o.y-w.y, lat=x*u+y*r;
    if (lat<=0 || lat>=m+.6) continue;
    const sep2=.6*.6-(x*r-y*u)**2;
    if (sep2>0) m=Math.min(m,lat-Math.sqrt(sep2));
  }
  m=Math.max(0,m);
  w.x+=u*m; w.y+=r*m;
  w.aside=m*Math.sign(v);
}
