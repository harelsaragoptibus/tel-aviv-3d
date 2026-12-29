// Share the actual vehicle footprints, not a distance to the screen centre.
// Dynamic bodies always have priority over background traffic. Buckets own
// no state between frames, including after a replay or teleport.
import {obb} from './traffic.js?v=141';
const side=32,hash=(x,y)=>(Math.imul(x,73856093)^Math.imul(y,19349663))&8191;
export function clearanceGrid(level,capacity=4096){
  const head=new Int32Array(8192),next=new Int32Array(capacity),data=new Float32Array(capacity*5);
  let n=0;
  function clear(){head.fill(0);n=0;}
  function reserve(x,y,w,l,b){
    if(n>=capacity)throw Error('Traffic clearance budget exceeded');
    const a=hash(Math.floor(x/side),Math.floor(y/side)),i=n*5;
    data[i]=x;data[i+1]=y;data[i+2]=w;data[i+3]=l;data[i+4]=b;
    next[n]=head[a];head[a]=++n;
  }
  function free(x,y,w,l,b){
    // The largest reserved body is half a tram, 16.5 metres long
    // from centre to end. An approaching car sees it with margin.
    const a=Math.floor(x/side),c=Math.floor(y/side);
    for(let i=a-1;i<=a+1;i++)for(let j=c-1;j<=c+1;j++){
      for(let k=head[hash(i,j)]-1;k>=0;k=next[k]-1){
        const p=k*5,m=data[p+3],r=m+l+4,u=data[p],v=data[p+1];
        if(Math.abs(x-u)>r||Math.abs(y-v)>r)continue;
        if(obb(x,y,w,l,b,u,v,data[p+2],m,data[p+4])&&
           Math.abs(level(x,y,w)-level(u,v,data[p+2]))<3)return false;
      }
    }
    return true;
  }
  return {clear,reserve,free,get full(){return n>=capacity;}};
}
