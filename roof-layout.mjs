export const fr = (x) => x - Math.floor(x), hs = (i, k = 0) => fr(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = (L, r) => L[Math.min(L.length - 1, Math.floor(r * L.length))];
export const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
export const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
export const edgeD = (x, y, p) => { let m = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], dx = c[0] - a[0], dy = c[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1e-9), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return m; };
export function boxOf(p) { // the rectangle along the longest walls: centre, half sizes, direction of the long side, how much of it is filled
  let sx = 0, sy = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy), t = Math.atan2(dy, dx) * 4; sx += Math.cos(t) * l; sy += Math.sin(t) * l; }
  let t = Math.atan2(sy, sx) / 4, ux = Math.cos(t), uy = Math.sin(t), a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, y] of p) { const a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2, o = { x: cx * ux - cy * uy, y: cx * uy + cy * ux, hu: (a1 - a0) / 2, hv: (b1 - b0) / 2, ux, uy }; if (o.hv > o.hu) { [o.hu, o.hv] = [o.hv, o.hu]; [o.ux, o.uy] = [-uy, ux]; } o.fill = Math.abs(area(p)) / (4 * o.hu * o.hv || 1); return o; }

// The dimensions here are also used by the final instance matrices.
// A check on the centre alone will miss both balcony notches and the
// elongated landings of the enclosed staircases.
export function stairSpan(i,s) {
  return [s*(hs(i,541)<.35?1.5:1),s*(hs(i,542)<.25?.85:1.12)];
}
export function roofRect(x,y,a,u,v) {
  return {x,y,u,v,c:Math.cos(a),s:Math.sin(a)};
}
export function roofSeparation(r,q) {
  const dx=q.x-r.x,dy=q.y-r.y;
  const co=Math.abs(r.c*q.c+r.s*q.s),si=Math.abs(r.c*q.s-r.s*q.c);
  return Math.max(
    Math.abs(dx*r.c+dy*r.s)-r.u-co*q.u-si*q.v,
    Math.abs(dx*r.s-dy*r.c)-r.v-co*q.v-si*q.u,
    Math.abs(dx*q.c+dy*q.s)-q.u-co*r.u-si*r.v,
    Math.abs(dx*q.s-dy*q.c)-q.v-co*r.v-si*r.u);
}
// Reject a boundary segment crossing the oriented rectangle, including
// narrow concavities that fall entirely between two corners.
export function roofFits(p,r) {
  if(!inPoly(r.x,r.y,p))return false;
  const {x,y,c,s,u,v}=r;
  let a=p[p.length-1],ax=(a[0]-x)*c+(a[1]-y)*s,ay=(a[1]-y)*c-(a[0]-x)*s;
  for(const b of p){
    const bx=(b[0]-x)*c+(b[1]-y)*s,by=(b[1]-y)*c-(b[0]-x)*s;
    if(Math.min(ax,bx)<=u&&Math.max(ax,bx)>=-u&&Math.min(ay,by)<=v&&Math.max(ay,by)>=-v&&
      Math.abs(ax*by-ay*bx)<=u*Math.abs(ay-by)+v*Math.abs(ax-bx))return false;
    ax=bx;ay=by;
  }
  return true;
}

// Solar collectors and stair rooms on ordinary flat roofs. Place the
// image-supported units first. On roofs without evidence, try a short
// service row, a cluster around the stairs, or individual units.
export function homeRoofs(spots) {
  const heaters=[],rooms=[];
  for(const {b,h,A} of spots){
    if(b.nohome||b.top||b.hidden)continue;
    const field=b.split?.ring||b.pts;
    if(!field||field.length<3)continue;
    b.box ||= boxOf(b.pts);
    const o=b.split?boxOf(field):b.box,F=Math.max(1,b.floors);
    const r=k=>hs(b.i,k+300),q=Math.atan2(o.uy,o.ux);
    const at=(u,v)=>[o.x+u*o.ux-v*o.uy,o.y+u*o.uy+v*o.ux];
    const busy=[];
    const claim=r=>{
      if(busy.some(item=>roofSeparation(item,r)<0)||!roofFits(field,r))return false;
      busy.push(r);
      return true;
    };
    let placed=0;
    function solar(x,y,a,confidence=0){
      // Covers the panel, cradle and tank, including scale variation.
      if(!claim(roofRect(x,y,a,.803,1.283)))return false;
      heaters.push([x,h,y,a,confidence,b.i]);
      (b.hot ||= []).push([x,y,a,confidence]);
      placed++;
      return true;
    }
    if(b.collectors)for(const p of b.collectors)solar(...p);
    const sz=2.3+r(3)*1.5,ru=(r(1)-.5)*o.hu*.9,rv=(r(2)-.5)*o.hv*.7;
    let R;
    if(F>=3&&A>110){
      // A smaller stair house can often fit between a pair of real rows.
      for(const k of [1,.773]){
        const size=sz*k,[width,depth]=stairSpan(b.i,size);
        for(const [u,v] of [[ru,rv],[ru*.5,0],[0,0],[o.hu*.4,0],[-o.hu*.4,0],[0,-o.hv*.35],[0,o.hv*.35]]){
          const [x,y]=at(u,v);
          if(!claim(roofRect(x,y,q,width*.5+.184,depth*.5+.184)))continue;
          rooms.push([x,h,y,size,q,2.1+r(4)*.7,b.i]);
          R=[u,v];break;
        }
        if(R)break;
      }
    }
    if(placed)continue;
    const ratio=b.style===5?420:b.style===0?263:170;
    const n=Math.min(9,Math.max(1,Math.round(F*A/ratio*(.6+.7*r(5)))));
    const mode=r(6),yaw=(r(7)-.5)*.34;
    const colCount=Math.ceil(n/(n>4?2:1));
    for(let j=0;placed<n&&j<4*n;j++){
      let u,v;
      if(mode<.45&&j<n*1.6){
        u=(j%colCount-(colCount-1)/2)*2.34+(r(8)-.5)*o.hu*.8;
        v=(Math.floor(j/colCount)-.3)*2.79+(r(9)-.5)*o.hv*.8;
      }else if(mode<.75&&R&&j<n*1.75){
        const a=j*1.9+r(10)*6;
        u=R[0]+Math.cos(a)*(sz+1+.5*j);v=R[1]+Math.sin(a)*(sz+1+.3*j);
      }else{
        u=(hs(b.i,j*3+311)-.5)*2*(o.hu-1);
        v=(hs(b.i,j*3+312)-.5)*2*(o.hv-1);
      }
      const [x,y]=at(u,v);
      solar(x,y,yaw);
    }
  }
  return {heaters,rooms};
}
