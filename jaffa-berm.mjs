function bounds(ring,y) {
  let west=Infinity, east=-Infinity;
  for (let i=0,j=ring.length-2;i<ring.length;j=i,i+=2) {
    const a = ring[j+1], b = ring[i+1];
    if ((a>y)===(b>y)) continue;
    const x = ring[j]+(ring[i]-ring[j])*(y-a)/(b-a);
    west = Math.min(west,x);
    east = Math.max(east,x);
  }
  return [west,east];
}

// The long outer arm and the short spur have narrow holes in their
// 2 m grid, even several metres inside the mapped pier. Interpolate
// missing interior samples only, leaving sea and existing cells alone.
export function closeJaffaCells(cells,key,ring,spur) {
  const additions = [];
  for (const [poly,anchor,from,to] of [[ring,-4281.8,-3965,-3545],[spur,-4108.3,-3707,-3673]]) {
    if (!poly || Math.abs(poly[0]-anchor)>1) continue;
    for (let y=from;y<=to;y+=2) {
      const [west,east] = bounds(poly,y), j=(y-1+7700)/2;
      for (let x=2*Math.floor(west/2)+1;x<east;x+=2) {
        if (x<west || x> -4055 || x< -4290) continue;
        const i=(x-1+5800)/2;
        if (cells.has(key(i,j))) continue;
        let sum=0, n=0;
        for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) {
          const q = cells.get(key(a,b));
          if (q) { sum+=q[0]; n++; }
        }
        if (n>=3) additions.push([sum/n,0,i,j]);
      }
    }
  }
  for (const q of additions) cells.set(key(q[2],q[3]),q);
}

// The Jaffa mole is an island in the low layer. Its 2 m coast grid
// records the paved crest separately from the rock armour. The survey
// contains patchy large stones on the west slope, with an exposed backing
// underneath. Keep the paved cells and original stone plan positions.
export function jaffaBerm({cells,ring,spur,position,colour,indices,stones,random}) {
  const fill = [];
  if (!ring || ring.length<6 || Math.abs(ring[0]+4281.8)>1) return fill;
  const rows = new Map(), paved = new Set();
  const sideArm = spur && Math.abs(spur[0]+4108.3)<1;
  for (const q of cells.values()) {
    const road=q[1], x=q[2]*2-5800, y=q[3]*2-7700;
    if (y< -3966 || y> -3546 || x< -4290 || x> -4070) continue;
    let row = rows.get(y);
    if (!row) rows.set(y,row={west:bounds(ring,y+1)[0],crest:Infinity,land:[]});
    if (x<row.west-9 || x>row.west+18) continue;
    if (road) {
      row.crest = Math.min(row.crest,x);
      // coast.js keeps an unjittered vertex at each corner of a road cell.
      for (const a of [x,x+2]) for (const b of [y,y+2]) paved.add(a*10000+b);
    }
    row.land.push(x);
  }
  // Follow the contiguous toe, not a lone rock in the surf.
  for (const [y,row] of rows) {
    if (!Number.isFinite(row.crest)) { rows.delete(y); continue; }
    row.toe = row.crest;
    while (row.land.includes(row.toe-2)) row.toe -= 2;
  }
  const rowAt = y => rows.get(2*Math.floor(y/2));
  const clamp = v => Math.min(1,Math.max(0,v));
  for (let i=0;i<position.length;i+=3) {
    const x = position[i], h = position[i+1], y = -position[i+2];
    if (x> -4055 || x< -4290 || y< -3966 || y> -3544) continue;
    const row = rowAt(y);
    // Within the pier edge, the core meets dry ground. Submerging its
    // outer vertices here would uncover checkerboard patches of paving.
    if (h<0) {
      const [a,b] = bounds(sideArm && x> -4110 && y> -3708 && y< -3673 ? spur : ring,y);
      if (x>=a && x<=b) position[i+1] = .10+.15*clamp(Math.min(x-a,b-x));
    }
    if (!row || x<row.toe-1 || x>row.crest+12) continue;
    if (paved.has(x*10000+y) && h>.55) {
      // Slight variation between worn concrete panels on the level walk.
      const v = .96 + random(Math.floor(y/4)*.53)*.08;
      colour[i] = .305*v; colour[i+1] = .293*v; colour[i+2] = .265*v;
    } else if (x<row.crest) {
      const weight = clamp(h/.75)*clamp((row.crest-x)/1.6);
      position[i+1] -= weight*(.19+.13*random(x+y*3.1));
      for (let j=i;j<i+3;j++) colour[j] *= 1-.42*weight;
    }
  }

  const near = new Map(), cell = (x,y) => Math.floor(x/2)*100003+Math.floor(y/2);
  function remember(x,y,z,r) {
    const key = cell(x,y);
    if (!near.has(key)) near.set(key,[]);
    near.get(key).push({x,y,z,r});
  }
  // At a sharp lip a stone's elevation in the binary survey can be
  // more than a metre above its backing triangle. Test against the
  // jittered mesh at the stone centre and a small interior footprint.
  const bed = new Map(), triangles = [];
  let end = 0;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
    const x = position[a], y = -position[a+2];
    const local = x<=-4056 && x>=-4292 && y<=-3542 && y>=-3970;
    // Isolated cells entirely below sea level show through the foam
    // as flat squares. The stones above them have their own mesh.
    if (local && position[a+1]<0 && position[b+1]<0 && position[c+1]<0) continue;
    indices[end++] = a/3; indices[end++] = b/3; indices[end++] = c/3;
    if (!local) continue;
    const u = position[b], v = -position[b+2], X = position[c], Y = -position[c+2];
    const det = (x-X)*(v-Y)-(u-X)*(y-Y);
    if (Math.abs(det)<.001) continue;
    const face = {a,b,c,x:X,y:Y,ax:(x-X)/det,ay:(y-Y)/det,bx:(u-X)/det,by:(v-Y)/det};
    triangles.push(face);
    for (let j=Math.floor(Math.min(x,u,X)/2);j<=Math.floor(Math.max(x,u,X)/2);j++)
      for (let k=Math.floor(Math.min(y,v,Y)/2);k<=Math.floor(Math.max(y,v,Y)/2);k++) {
        const key = j*100003+k;
        if (!bed.has(key)) bed.set(key,[]);
        bed.get(key).push(face);
      }
  }
  indices.length = end;
  function support(x,y) {
    let h=0;
    const faces = bed.get(cell(x,y));
    if (!faces) return 0;
    for (const f of faces) {
      const dx=x-f.x, dy=y-f.y, t=dx*f.by-dy*f.bx, s=f.ax*dy-f.ay*dx;
      if (t>=0 && s>=0 && t+s<=1) h = Math.max(h,t*position[f.a+1]+s*position[f.b+1]+(1-t-s)*position[f.c+1]);
    }
    return h;
  }
  for (const stone of stones) {
    if (stone[0]> -4056 || stone[0]< -4290) continue;
    const x=stone[0], y=stone[1], z=stone[2], shape=stone[4];
    const row = rowAt(y);
    const spurStone = sideArm && x> -4110 && y> -3708 && y< -3673;
    if (!spurStone && (!row || x<row.west-13 || x>row.west+25)) continue;
    const r = Math.min(...shape), h = support(x,y);
    if (z>h+.55*r) {
      const d = .30*r;
      const edge = Math.max(support(x+d,y),support(x-d,y),support(x,y+d),support(x,y-d));
      stone[2] = Math.min(z,Math.max(h+.55*r,edge+.4*r));
    }
    remember(x,y,stone[2],(shape[0]+shape[2])*.5);
  }
  function add(x,y,h,r) {
    const row = rowAt(y);
    if (!row || x>row.crest-r || x<row.toe-1.2) return;
    const key = cell(x,y);
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const neighbours = near.get(key+i*100003+j);
      if (neighbours) for (const q of neighbours) {
        if ((q.x-x)**2+(q.y-y)**2+(.88*(q.z-h))**2 < (.63*(r+q.r))**2) return;
      }
    }
    remember(x,y,h,r);
    fill.push([x,y,h,r]);
  }
  // Interpolate the actual backing triangles, including their survey
  // jitter. A centre on a face leaves half of the stone embedded.
  for (const {a,b,c} of triangles) {
    const x = (position[a]+position[b]+position[c])/3;
    const y = -(position[a+2]+position[b+2]+position[c+2])/3;
    const h = (position[a+1]+position[b+1]+position[c+1])/3;
    if (h<.02) continue;
    const s = random(x*11.3+y*.83);
    add(x,y,h,(.63+.58*s)*(h<.55 ? 1.17 : 1));
  }
  // Stagger the outer course at the waterline to obscure the square grid
  // where the sloping core ends. Leave the isolated offshore rocks alone.
  for (const [y,{toe}] of rows) {
    for (const d of [.4,1.52]) {
      const u = random(y*1.31+d);
      add(toe-.6+.85*u,y+d,.03+.15*u,.82+random(y*.7+d)*.43);
    }
  }
  return fill;
}
