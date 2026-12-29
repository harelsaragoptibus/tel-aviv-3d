// Positions in this file are east, north, height. Each shared mast has
// just one head, even if the neighbouring aerial outlines disagree.
const mean = (p,k) => p.reduce((s,v)=>s+v[k],0)/p.length;
function clearMast(x,y,cx,cy,clear) {
  if(clear(x,y)) return [x,y];
  const base=Math.atan2(y-cy,x-cx);
  // Prefer a tie pulling outwards. A path can pass directly beneath the
  // surveyed corner, so try its verges before giving up on that panel.
  for(const r of [.55,1.15,1.85,2.65,3.4]) {
    for(const i of [0,1,-1,2,-2,3,-3,4]) {
      const a=base+i*Math.PI/4, u=x+r*Math.cos(a), v=y+r*Math.sin(a);
      if(clear(u,v))return [u,v];
    }
  }
  return null;
}

export function shoreCloth(K,polygon,color,low,high,seen,clear,random) {
  const cx=mean(polygon,0),cy=mean(polygon,1),poles=[],fresh=[];
  for(const [x,y] of polygon) {
    let pole=null, best=1.3;
    for(const entry of seen.values()) {
      const gap=Math.hypot(entry.x-x,entry.y-y);
      if(gap<best && !poles.includes(entry.head)) { pole=entry.head; best=gap; }
    }
    if(!pole) {
      const pt=clearMast(x,y,cx,cy,clear);
      if(!pt)return false;
      pole=[...pt,random(x*1.3+y*.7)>.45?high:low];
      fresh.push({x,y,head:pole});
    }
    poles.push(pole);
  }
  for(const entry of fresh) {
    seen.set(entry.head,entry);
    const [x,y,z]=entry.head;
    K.cyl(x,y,-.025,z+.095,.071,.055,'#91999c',7,true);
  }

  // Keep the measured outline where a pole has to stand off to one side.
  // A narrow stainless attachment runs all the way from fabric to pole.
  const corners=poles.map(([x,y,z],i)=>{
    const [u,v]=polygon[i],frac=Math.min(.08,.26/(Math.hypot(u-cx,v-cy)||1));
    const a=u+(cx-u)*frac,b=v+(cy-v)*frac;
    const d=Math.hypot(x-a,y-b)||1, ex=(y-b)*.017/d, ey=(a-x)*.017/d;
    const q=[a,b,z-.035];
    K.quad([x-ex,y-ey,z],[x+ex,y+ey,z],[a+ex,b+ey,q[2]],[a-ex,b-ey,q[2]],'#858d92');
    K.quad([x,y,z-.015],[x,y,z+.015],[a,b,q[2]+.015],[a,b,q[2]-.015],'#596168');
    return q;
  });
  const mid=[mean(corners,0),mean(corners,1),mean(corners,2)-.31];
  const hem=K.rgb(color).map(t=>t*.72);
  const lower=([x,y,z])=>[x,y,z-.034];
  for(let i=0;i<corners.length;i++) {
    const a=corners[i], b=corners[(i+1)%corners.length];
    const e=[.445*(a[0]+b[0])+.11*mid[0],.445*(a[1]+b[1])+.11*mid[1],(a[2]+b[2])/2-.12];
    K.tri(a,e,mid,color); K.tri(e,b,mid,color);
    K.quad(a,e,lower(e),lower(a),hem); K.quad(e,b,lower(b),lower(e),hem);
  }
  return true;
}

// A tensioned sheet twists between opposite high and low corners. The
// same function gives post heights and cloth vertices in both park layers.
export const shadeHeight=(u,v,low,rise)=>low+rise*((1+u*v)*.5-.11*(1-u*u)*(1-v*v));
export function shadeSheet(quad,point,base,lift,n,face,hem) {
  const p=(i,j)=>{
    const u=i*2/n-1,v=j*2/n-1;
    return point(u*(1-.13*(1-v*v)), v*(1-.13*(1-u*u)),shadeHeight(u,v,base,lift));
  };
  const roll=([x,y,z])=>[x,y-.037,z];
  const edge=(a,b)=>quad(a,b,roll(b),roll(a),hem);
  const rows=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>p(i,j)));
  for(let i=0;i<n;i++) {
    const a=rows[i],b=rows[i+1];
    for(let j=0;j<n;j++)quad(a[j],b[j],b[j+1],a[j+1],face);
    edge(a[0],b[0]);edge(b[n],a[n]);
    edge(rows[0][i+1],rows[0][i]);edge(rows[n][i],rows[n][i+1]);
  }
}

export const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
// Move an obstructed edge inward on a schematic rectangle. Keep its
// orientation and measured centre whenever all four post sites are free.
export function fitShade(x,y,l,w,angle,clear) {
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(u,v)=>[x+c*u-s*v,y+s*u+c*v];
  for(const [dx,dy] of [[0,0],[.3,0],[-.3,0],[0,.3],[0,-.3]]) {
    const poles=corners.map(([u,v])=>{
      const [X,Y]=at(u*l/2,v*w/2);
      return [X+dx,Y+dy];
    });
    if(poles.every(([X,Y])=>clear(X,Y)))return {x:x+dx,y:y+dy,l,w,poles};
  }
  const moves=[0,.4,.9,1.45,2.1,2.9];
  // Each side can be drawn in independently. Test both ends of each
  // horizontal edge before choosing it so a post can never be orphaned.
  for(const left of moves) for(const right of moves) {
    if(left+right>l*.28)break;
    const a=left-l/2,b=l/2-right;
    const edge=sign=>moves.find(d=>d<=w*.24 && clear(...at(a,sign*(w/2-d))) && clear(...at(b,sign*(w/2-d))));
    const bottom=edge(-1);
    if(bottom===undefined)continue;
    const top=edge(1);
    if(top===undefined || bottom+top>w*.28)continue;
    const [X,Y]=at((a+b)/2,(bottom-top)/2);
    const poles=corners.map(([u,v])=>at(u<0?a:b,v<0?bottom-w/2:w/2-top));
    return {x:X,y:Y,l:b-a,w:w-top-bottom,poles};
  }
  return null;
}
