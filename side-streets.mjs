// Only geometry is added. Do not change any measured kerb distances,
// parking colours, road widths, lane matching or intersection locations.
import {edgeRuns} from './edge-runs.mjs?v=143';
import {WIDE} from './kerb-profile.mjs?v=143';

export function sideStreets(list,line,rows=edgeRuns){
  const extra=new Map(), cells=new Map(), cell=40;
  let key=0;
  for(const row of rows){
    const id=row[0]>>1, sign=(row[0]&1)?-1:1;
    const r=list[id];
    if(!r || r.i!==id || !r.pts?.length)continue;
    const path=line(r), radius=r.w/2;
    const add=(a,b,ends)=>{
      if(b-a<.02)return;
      const A=path.at(a),B=path.at(b);
      const point=(o,s,d)=>[o.x+o.nx*sign*(radius+d),o.y+o.ny*sign*(radius+d),s,d];
      const p=[point(A,a,0),point(A,a,WIDE),point(B,b,WIDE),point(B,b,0)];
      const strip={key:--key,p,sign,ends};
      if(!extra.has(id))extra.set(id,[]);
      extra.get(id).push(strip);
      for(let i=0,n=Math.ceil((b-a)/12);i<=n;i++){
        const t=i/n, x=A.x+(B.x-A.x)*t, y=A.y+(B.y-A.y)*t;
        const hash=Math.floor(x/cell)*100003+Math.floor(y/cell);
        if(!cells.has(hash))cells.set(hash,new Set());
        cells.get(hash).add(r);
      }
    };
    // Reuse the road's mitred joins. A chord through a bend can sit
    // on the road on one side and leave a triangular gap on the other.
    for(let n=1;n<row.length;n+=2){
      let a=row[n]*.5;
      const b=Math.min(row[n+1]*.5,path.L),ends=[[a,a],[b,b]];
      for(const s of path.s)if(s>a+.02 && s<b-.02){add(a,s,ends);a=s;}
      add(a,b,ends);
    }
  }
  return {
    has:id=>extra.has(id),
    visit(id,fn){
      const strips=extra.get(id);
      if(!strips)return;
      for(const s of strips)fn(s.key,s.p,0,s.sign,s.ends);
    },
    nearby(x,y,radius,roads){
      const reach=radius+12;
      for(let i=Math.floor((x-reach)/cell);i<=Math.floor((x+reach)/cell);i++)
        for(let j=Math.floor((y-reach)/cell);j<=Math.floor((y+reach)/cell);j++){
          const group=cells.get(i*100003+j);
          if(group)for(const r of group)roads.add(r);
        }
    }
  };
}
