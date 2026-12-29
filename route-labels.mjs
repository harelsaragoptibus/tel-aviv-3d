import {Vector3} from 'three';

// putBody packs instances in increasing bus-slot order. Use the *drawn*
// matrix, including the axle heights on a ramp and the articulation offset.
// Looking up the current slot matters: a ride keeps its shell off screen,
// and the same instance row can belong to a different ride next frame.
export function vehicleAnchor(p, i, sl, tram, terrain, track, sink) {
  const {r,s}=sl;
  if (s.under) return 0;
  if (r.train) {
    p.set(s.x,5.4+track(s.x,s.y,s.yaw)+terrain(s.x,s.y),-s.y);
    return 1;
  }
  const mesh=r.rail ? tram : r.shell;
  if (!mesh?.visible || !mesh.count) return 0;
  const slots=mesh.userData.slots;
  let lo=0, hi=mesh.count;
  while (lo<hi) {
    const mid=(lo+hi)>>>1;
    if (slots[mid]<i) lo=mid+1;
    else hi=mid;
  }
  if (lo===mesh.count || slots[lo]!==i) return 0;
  const m=mesh.instanceMatrix.array, j=lo*16;
  if (!m[j+5]) return 0; // level.js collapses instances inside a tunnel
  const x=m[j+12], y=-m[j+14], deck=m[j+13]-(r.rail ? .1 : .12);
  p.set(x,deck+terrain(x,y)+(r.rail ? 5.4 : 4.4-sink),-y);
  return mesh.geometry.attributes.aFade?.array[lo] ?? 1;
}

// Clip the rising sight line to the height interval of the building part.
// Test the remaining segment against its footprint, even for a thin wall
// or a ray entering through the floor of an elevated storey.
function crosses(pts, bottom, top, x,y,h, dx,dy,dh) {
  const a=Math.max(0,(bottom-h)/dh), b=Math.min(1,(top-h)/dh);
  if (b<=a || !pts?.length) return false;
  const px=x+dx*a, py=y+dy*a;
  let inside=false;
  for (let i=0,j=pts.length-1; i<pts.length; j=i++) {
    const u=pts[j], v=pts[i], ex=v[0]-u[0], ey=v[1]-u[1];
    if ((u[1]>py)!==(v[1]>py) && px<u[0]+ex*(py-u[1])/ey) inside=!inside;
    const det=dx*ey-dy*ex;
    if (!det) continue;
    const t=((u[0]-x)*ey-(u[1]-y)*ex)/det;
    if (t<a || t>b) continue;
    const f=((u[0]-x)*dy-(u[1]-y)*dx)/det;
    if (f>=0 && f<=1) return true;
  }
  return inside;
}

// Visit only the grid cells crossed by the ray. Both ends are in the
// raised world used to render this frame. Map coordinates run north (-Z).
export function houseBefore(grid, cell, p, eye) {
  const x=p.x, y=-p.z, h=p.y, dx=eye.x-x, dy=-eye.z-y, dh=eye.y-h;
  if (dh<=0) return false; // only downward map views need an ambient check
  let i=Math.floor(x/cell), j=Math.floor(y/cell);
  const sx=Math.sign(dx), sy=Math.sign(dy), tx=cell/Math.abs(dx), ty=cell/Math.abs(dy);
  let nx=dx ? ((i+(dx>0))*cell-x)/dx : Infinity;
  let ny=dy ? ((j+(dy>0))*cell-y)/dy : Infinity;
  for (let t=0; t<1;) {
    const end=Math.min(1,nx,ny), list=grid.get(i*100003+j);
    if (list) {
      const x0=x+dx*t, x1=x+dx*end, y0=y+dy*t, y1=y+dy*end;
      for (const b of list) {
        const bb=b.bb;
        if (b.hidden || bb[0]>Math.max(x0,x1) || bb[2]<Math.min(x0,x1) ||
            bb[1]>Math.max(y0,y1) || bb[3]<Math.min(y0,y1)) continue;
        const base=b.hl||0;
        if (b.vols) {
          for (const v of b.vols) if (crosses(v.pts,base+(v.y0||0),base+(v.y1??b.h),x,y,h,dx,dy,dh)) return true;
        } else if (crosses(b.pts,base,base+b.h,x,y,h,dx,dy,dh)) return true;
      }
    }
    t=end;
    if (nx===t) { i+=sx; nx+=tx; }
    if (ny===t) { j+=sy; ny+=ty; }
  }
  return false;
}

function ramp(a,b,x) {
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
}
function overlaps(rects,x0,y0,x1,y1,pad) {
  for (const r of rects) if (x0<r.right+pad && x1>r.left-pad &&
    y0<r.bottom+pad*.7 && y1>r.top-pad*.7) return true;
  return false;
}

export function createLabelLayout({anchor, grid, cell, covered, tile, tileHeight, limit}) {
  const eye=new Vector3(), p=new Vector3(), queue=[], labels=[], recent=new WeakMap();
  let frame=0;
  return function layout({camera,width,height,small,rides,follow,filter,now,controls,selectedOnly=false}) {
    frame++;
    labels.length=queue.length=0;
    if (!rides?.length || !width || !height) return labels;
    // Tilt the map toward the ground to read nearby routes. Keep the
    // skyline clear, even on a wide lens. At high altitude a coach needs
    // at least about 12 screen pixels to be identifiable under its badge.
    const down=camera.matrixWorld.elements[9], focal=camera.projectionMatrix.elements[5];
    const reach=Math.min(1000,height*focal*.5);
    const tilt=Math.atan2(1,focal);
    const ambient=ramp(25,48,camera.position.y)*ramp(tilt+.14,tilt+.43,Math.asin(Math.min(1,down)));
    const map=!selectedOnly && ambient>.04 && camera.position.y<reach+100;
    if (!map && follow==null && !filter) return labels;
    eye.setFromMatrixPosition(camera.matrixWorld);
    const cap=Math.min(small?3:10,Math.max(1,Math.round(width*height/140000)));
    for (let i=0; i<rides.length; i++) {
      const sl=rides[i];
      if (!sl || !sl.r.line || sl.r.line==='?') continue;
      const {r,s}=sl, picked=follow!=null && r.id===follow;
      const priority=picked ? 2 : filter?.has(String(r.lineRef)) ? 1 : 0;
      if (!priority && (!map || (s.x-eye.x)**2+(s.y+eye.z)**2>(reach+3)**2)) continue;
      const visibility=anchor(p,i,sl);
      if (!(visibility>.05)) continue;
      const d=p.distanceTo(eye), k=d/reach;
      // A selected line is a navigation aid at any zoom. Its neighbours
      // keep the normal distance, skyline, occlusion and density limits.
      const alpha=visibility*(priority ? 1 : ambient*ramp(1,.6,k)*
        ramp(.38,.56,(eye.y-p.y)/d)*(filter ? .32 : 1));
      if (!(alpha>.09)) continue;
      const x=p.x, y=p.y, z=p.z;
      p.project(camera);
      if (!(Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<=1)) continue;
      const previous=recent.get(r);
      const held=previous?.frame===frame-1 && previous.id===r.id && previous.line===r.line &&
        previous.ref===r.lineRef && previous.priority===priority;
      // A little distance hysteresis stops two adjacent buses exchanging
      // their badge every time their distance ordering changes by a metre.
      queue.push({sl,x,y,z,sx:(p.x+1)*width/2,sy:(1-p.y)*height/2,priority,alpha,k,
        rank:d*(held ? .86 : 1),since:held ? previous.since : now});
    }
    queue.sort((a,b)=>b.priority-a.priority || a.rank-b.rank);
    let count=0;
    for (const q of queue) {
      if (labels.length>=limit || (!q.priority && count>=cap)) break;
      const {r}=q.sl;
      const h=q.priority===2 ? (small?38:34) : q.priority ? (small?34:27) : (small?35:26)-5*q.k;
      const scale=h/tileHeight, gap=q.priority ? 10 : (small ? 24 : 40);
      const top=q.sy-h, bottom=q.sy;
      if (top<4 || bottom>height-4 || overlaps(labels,q.sx,top,q.sx,bottom,gap)) continue;
      if (!q.priority) {
        p.set(q.x,q.y,q.z);
        if (covered(p) || houseBefore(grid,cell,p,eye)) continue;
      }
      const slot=tile(r);
      if (!slot) continue;
      const w=slot.w*scale, left=q.sx-w/2, right=q.sx+w/2;
      if (left<4 || right>width-4 || overlaps(labels,left,top,right,bottom,gap) ||
          overlaps(controls,left,top,right,bottom,6)) continue;
      recent.set(r,{frame,id:r.id,line:r.line,ref:r.lineRef,priority:q.priority,since:q.since});
      if (!q.priority) {
        count++;
        q.alpha*=.24+.76*ramp(0,140,now-q.since);
      }
      labels.push(Object.assign(q,{slot,left,top,right,bottom,w,h}));
    }
    return labels;
  };
}
