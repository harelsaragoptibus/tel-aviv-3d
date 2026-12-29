// Store only the choice made by the map matcher every four metres.
// The schedule, observations, path following, acceleration, reservations
// and interpolation all remain live. A cache miss uses the regular matcher.
const FORMAT=0x544c5601;
export function matchInputs({gx,gy,ea,eb,ed}){
  // Catch reordered graph IDs and moved segments as well as changes to
  // the shape of an individual service. This is a cache checksum.
  let check=0;
  for(const data of [gx,gy,ea,eb,ed]){
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
    for(let i=0;i<bytes.length;i++)check=Math.imul(check,31)+bytes[i]|0;
  }
  return check>>>0;
}
function stamp(S){
  let code=S.pts.length;
  for(const [x,y] of S.pts){
    code=Math.imul(code,31)+Math.round(x*100)|0;
    code=Math.imul(code,31)+Math.round(y*100)|0;
  }
  return (code^Math.round(S.len*1e3))>>>0;
}
export function packRoute(S,choices){
  if(choices.length!==Math.ceil(S.len/4)+1)throw Error('Incomplete route');
  const out=[stamp(S)];
  for(let i=0,j;i<choices.length;i=j){
    j=i+1;
    while(j<choices.length && j-i<4096 && choices[j]===choices[i])j++;
    const value=choices[i]+1;
    if(!(value>=0 && value<0x100000))throw Error('Invalid road');
    out.push(((j-i-1)*0x100000+value)>>>0);
  }
  return out;
}
export function packMatches(graph,records){
  const start=4+records.length;
  const table=new Uint32Array(start+records.reduce((n,row)=>n+row.length,0));
  table.set([FORMAT,matchInputs(graph),records.length,start]);
  let at=start;
  records.forEach((row,i)=>{table.set(row,at);at+=row.length;table[4+i]=at;});
  return table;
}
export function matchReader(table,graph,point){
  const {gx,gy,ea,eb}=graph;
  if(table[0]!==FORMAT || table[1]!==matchInputs(graph) ||
     table[3]!==4+table[2] || table[3+table[2]]!==table.length)return null;
  return S=>{
    const id=S.index;
    if(!Number.isInteger(id)||id<0||id>=table[2])return null;
    const start=table[3+id],stop=table[4+id];
    if(start>=stop||table[start]!==stamp(S)||stop>table.length)return null;
    const pts=[],cum=[],count=Math.ceil(S.len/4)+1;
    for(let i=start+1;i<stop;i++){
      const e=(table[i]&0xfffff)-1, end=pts.length+(table[i]>>>20)+1;
      if(e>=ea.length||end>count)return null;
      const a=ea[e], b=eb[e], x=gx[a], y=gy[a], u=gx[b]-x, v=gy[b]-y;
      const ll=u*u+v*v||1e-6;
      while(pts.length<end){
        const s=Math.min(S.len,pts.length*4),p=point(S,s);
        cum.push(s);
        if(e<0){pts.push([p[0],p[1]]);continue;}
        const t=Math.max(0,Math.min(1,((p[0]-x)*u+(p[1]-y)*v)/ll));
        pts.push([x+t*u,y+t*v]);
      }
    }
    return pts.length===count ? {pts,cum,len:S.len} : null;
  };
}
export async function loadMatches(release,graph,point){
  try{
    const file=await fetch('route-links.bin?d='+release);
    if(!file.ok||!file.body)return null;
    const stream=file.body.pipeThrough(new DecompressionStream('gzip'));
    const table=new Uint32Array(await new Response(stream).arrayBuffer());
    return matchReader(table,graph,point);
  }catch{return null;}
}
