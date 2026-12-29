// The paved path in a boulevard is a separate strip above the median.
// Use the same edge positions as the renderer, including the taper where
// the median narrows and the two end caps of each section.
const cell=24, pad=2.5;
const bin=v=>Math.floor(v/cell), key=(x,y)=>x*100003+y;
export function walkwayClearance(){
  const cells=new Map();
  let xmin=Infinity, xmax=-Infinity, ymin=Infinity, ymax=-Infinity;
  function add(a,b,h0,h1=h0,redrawn=false){
    const dx=b.x-a.x,dy=b.y-a.y, l=Math.hypot(dx,dy);
    if(!(l>0) || !(Math.max(h0,h1)>0))return;
    h0=Math.max(0,h0);h1=Math.max(0,h1);
    const u=dx/l,v=dy/l,s=(h1-h0)/l,r=Math.max(h0,h1)+pad;
    const a0=Math.min(a.x,b.x)-r,a1=Math.max(a.x,b.x)+r;
    const b0=Math.min(a.y,b.y)-r,b1=Math.max(a.y,b.y)+r;
    xmin=Math.min(xmin,a0);xmax=Math.max(xmax,a1);
    ymin=Math.min(ymin,b0);ymax=Math.max(ymax,b1);
    const line={x:a.x,y:a.y,u,v,l,h0,h1,s,stretch:Math.hypot(1,s)};
    if(redrawn)line.redrawn=true;
    for(let i=bin(a0);i<=bin(a1);i++)for(let j=bin(b0);j<=bin(b1);j++){
      const k=key(i,j);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(line);
    }
  }
  function hit(lines,x,y,m,skipRedrawn){
    if(!lines)return false;
    for(const l of lines){
      if(skipRedrawn&&l.redrawn)continue;
      const a=x-l.x,b=y-l.y,t=a*l.u+b*l.v,d=Math.abs(b*l.u-a*l.v);
      if(t<0||t>l.l){
        const u=t<0?t:t-l.l,w=Math.max(0,d-(t<0?l.h0:l.h1));
        if(u*u+w*w<=m*m)return true;
      }else if(d<=l.h0+l.s*t+m*l.stretch)return true;
    }
    return false;
  }
  function has(x,y,m=.15,skipRedrawn=false){
    if(x<xmin-m||x>xmax+m||y<ymin-m||y>ymax+m)return false;
    if(m<=pad)return hit(cells.get(key(bin(x),bin(y))),x,y,m,skipRedrawn);
    const r=m-pad;
    for(let i=bin(x-r);i<=bin(x+r);i++)for(let j=bin(y-r);j<=bin(y+r);j++)
      if(hit(cells.get(key(i,j)),x,y,m,skipRedrawn))return true;
    return false;
  }
  return {add,has};
}
