// Stations along bridges.json's 'main' section run north to south.
// Widths are visual estimates in metres from 2022 orthophotos, not a
// flow gauge. The long dry reaches should show the exposed channel bed.
const wetTrace=[
  [69,4.2],[78,3.55],[98,2.75],[113,2.52],[126,2.17],[150,2.06],
  [162,1.42],[179,.56],[194,.34],[206,0],[220,0],[234,.93],
  [247,.28],[252,0],[275,0],[316,0],[328,1.03],[344,.82],[370,0],
  [411,0],[431,.58],[446,0],[520,0],[532,.61],[545,0],[677,0]
];
function trace(i){
  for(let j=1;j<wetTrace.length;j++){
    const [b,w]=wetTrace[j];
    if(i<=b){
      const [a,u]=wetTrace[j-1];
      return u+(w-u)*Math.max(0,(i-a)/(b-a));
    }
  }
  return 0;
}

export const channelDepth=1.5,sideRun=1.1;
const blend=(a,b,t)=>a+(b-a)*t;
export function bedOffset(f){
  if(f.band!==3||f.s.name!=='main')return 0;
  const a=f.s.b[f.i],b=f.s.b[f.i+1];
  const left=blend(a[4],b[4],f.t),right=blend(a[5],b[5],f.t);
  return -channelDepth*Math.max(0,Math.min(1,(left-f.o)/sideRun,(f.o-right)/sideRun));
}

export function waterEdge(q,i,e,rain) {
  const row=q.b[i],l=row[4]-sideRun,r=row[5]+sideRun,w=l-r;
  const width=Math.min(Math.max(0,w-.18),trace(i)*(.97+.065*Math.sin(i*1.31)));
  const d=Math.min(w-width,.28+(.45+.44*Math.cos(i*.29))**2);
  const coast=r+Math.max(.07,d)+width*(1-e);
  const high=e?r+.025:l-.025;
  const o=blend(coast,high,rain*.972);
  return [q.x[i]+q.nx[i]*o, q.f[i]-.06-channelDepth+.052+.19*rain, -(q.y[i]+q.ny[i]*o)];
}

export function channelStrip(floor) {
  const position=[],delta=[],index=[];
  for(const q of floor)if(q.name==='main'){
    let last=-1;
    for(let i=0;i<q.n;i++){
      if(!q.ch[i]&&!q.ch[i-1]){last=-1;continue;}
      const k=position.length/3;
      for(const e of [0,1]){
        const lo=waterEdge(q,i,e,0),hi=waterEdge(q,i,e,1);
        position.push(...lo);
        for(let j=0;j<3;j++)delta.push(hi[j]-lo[j]);
      }
      if(last>=0&&q.ch[i-1])index.push(last,k,k+1,last,k+1,last+1);
      last=k;
    }
  }
  return {position,delta,index};
}
