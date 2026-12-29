// The corridor is needed before the first 48 m furniture cell is cached.
// Use the same three-metre panels for placement and rendering, including
// the places where one side pulls in to clear a building or a carriageway.
export function panelSpace(ctx,x,y,a,len,wid,road=.15) {
  const c=Math.cos(a),s=Math.sin(a);
  for(const u of [-1,-.33,.33,1])for(const v of [-1,0,1]){
    const px=x+c*u*len/2-s*v*wid/2,py=y+s*u*len/2+c*v*wid/2;
    if(ctx.inside(px,py)||ctx.gap(px,py)<road)return false;
  }
  return true;
}

export function walkPanels(p,step,fn) {
  let left=step/2,run=0;
  for(let i=1;i<p.length;i++) {
    const dx=p[i][0]-p[i-1][0],dy=p[i][1]-p[i-1][1],L=Math.hypot(dx,dy);
    if(L<1e-3)continue;
    let s=left;
    for(;s<L;s+=step)fn(p[i-1][0]+dx*s/L,p[i-1][1]+dy*s/L,Math.atan2(dy,dx),run+s);
    left=s-L;
    run+=L;
  }
  return run;
}

export function workHash(a,b=0) {
  const s=Math.sin(a*127.1+b*311.7+1.7)*43758.5453;
  return s-Math.floor(s);
}

// The temporary through route is at pavement grade. Keep the tops of
// both the rail head and panel joint below the 10 mm crossing lip.
const flush={slab:.006,groove:.002,head:.009,joint:.008};
const raised={slab:.12,groove:.085,head:.124,joint:.122};

export function allenbySite(ctx) {
  const {R,rcls,names}=ctx,points=new Set(),meets=[],lines=[];
  for(const r of R.list)if(r.pts && names[r.name-1]==='אלנבי'){
    for(const p of r.pts)points.add(p[0]+'_'+p[1]);
    if(rcls(r)==='pedestrian' && !(r.flags&4))lines.push(r);
  }
  for(const r of R.list)if(r.pts?.length && r.name && names[r.name-1]!=='אלנבי')
    for(const p of [r.pts[0],r.pts[r.pts.length-1]])if(points.has(p[0]+'_'+p[1]))meets.push(p);

  const sections=[],grid=new Map(),cell=x=>Math.floor(x/16);
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for(const r of lines)walkPanels(r.pts,3,(x,y,a,s)=>{
    if(ctx.gap(x,y)<1.5||ctx.inside(x,y))return;
    const crossing=meets.some(p=>Math.hypot(p[0]-x,p[1]-y)<13),c=Math.cos(a),t=Math.sin(a);
    function side(sign) {
      for(let o=4.9;o>3.1;o-=.3)if(panelSpace(ctx,x-t*o*sign,y+c*o*sign,a,3,1.2,.5) &&
        ![1,1.7,2.4].some(q=>ctx.inside(x-t*(o+q)*sign,y+c*(o+q)*sign)))return o;
      return 0;
    }
    const left=side(1),right=side(-1);
    const barrier=crossing && s%6<3;
    const panel={x,y,a,s,c,t,crossing,left,right,
      leftBar:!!(barrier && left && workHash(x,1)<.8),
      rightBar:!!(barrier && right && workHash(x,-1)<.8)};
    sections.push(panel);
    xmin=Math.min(xmin,x-6);xmax=Math.max(xmax,x+6);
    ymin=Math.min(ymin,y-6);ymax=Math.max(ymax,y+6);
    // 5.3 m to the most distant post, plus up to 3 m for a fixture.
    for(let i=cell(x-9);i<=cell(x+9);i++)for(let j=cell(y-9);j<=cell(y+9);j++){
      const k=i*100003+j;
      let q=grid.get(k);
      if(!q)grid.set(k,q=[]);
      q.push(panel);
    }
  });

  // Join facing ends on consecutive panels, including reversed survey
  // lines. The bisector gives both sides of a bend the same rail and
  // concrete corners. Leave wider gaps and disconnected work fronts open.
  function edge(p,sign) {
    const x=p.x+sign*1.5*p.c,y=p.y+sign*1.5*p.t;
    const tip={x,y,nx:-p.t,ny:p.c,grade:p.crossing?flush:raised};
    let nearest=.35**2;
    for(const q of grid.get(cell(x)*100003+cell(y))){
      if(q===p)continue;
      const dot=p.c*q.c+p.t*q.t,dir=Math.sign(dot);
      if(Math.abs(dot)<.94)continue;
      const u=q.x-sign*dir*1.5*q.c,v=q.y-sign*dir*1.5*q.t;
      const d=(u-x)**2+(v-y)**2;
      if(d>=nearest)continue;
      nearest=d;
      tip.x=(x+u)*.5;
      tip.y=(y+v)*.5;
      tip.nx=-(p.t+dir*q.t)/(1+Math.abs(dot));
      tip.ny=(p.c+dir*q.c)/(1+Math.abs(dot));
      tip.grade=p.crossing||q.crossing?flush:raised;
    }
    return tip;
  }
  // The last closed panel grades down to the public crossing over 3 m.
  for(const p of sections){
    p.from=edge(p,-1);
    p.to=edge(p,1);
    p.start=p.from.grade;
    p.stop=p.to.grade;
  }

  function hit(x,y,r,walk) {
    if(x<xmin-r || x>xmax+r || y<ymin-r || y>ymax+r)return false;
    const list=r>3?sections:grid.get(cell(x)*100003+cell(y));
    if(!list)return false;
    for(const p of list){
      const dx=x-p.x,dy=y-p.y,u=Math.abs(dx*p.c+dy*p.t),v=dy*p.c-dx*p.t;
      if(u>1.56+r)continue;
      const w=v>0?p.left:p.right;
      if(p.crossing){
        // Keep the through route free at side streets. The temporary
        // orange barriers run across the shoulder at alternate panels.
        if((v>0?p.leftBar:p.rightBar) && u<=.33+r && Math.abs(Math.abs(v)-2.95)<=.96+r)return true;
        if(walk)continue;
      }
      const gap=Math.max(0,Math.abs(v)-(p.crossing||!w?2.81:w+.08));
      if(gap<=r && gap*gap+Math.max(0,u-1.56)**2<=r*r)return true;
    }
    return false;
  }
  return {sections,fixed:(x,y,r=0)=>hit(x,y,r,false),walking:(x,y,r=.2)=>hit(x,y,r,true)};
}

// The visible tree grid already includes the crown/kerb filters, moves
// and removals. Mark only the affected half of each poured field. Keeping
// the other track continuous matters when one trunk sits on a rail.
export function rootBreaks(panel,visible) {
  const {x,y,c,t}=panel;
  let mask=0;
  for(const tr of visible){
    if(!tr[7] || !tr[8])continue;
    const dx=tr[0]-x,dy=tr[1]-y;
    const u=Math.max(0,Math.abs(dx*c+dy*t)-1.54),v=dy*c-dx*t;
    const r=Math.min(.91,.48+.057*(tr[11]||2)*tr[7]);
    if(u>=r)continue;
    if(u*u+Math.max(0,Math.abs(v-1.4)-1.4)**2<r*r)mask|=1;
    if(u*u+Math.max(0,Math.abs(v+1.4)-1.4)**2<r*r)mask|=2;
  }
  return mask;
}
