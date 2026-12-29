// Deterministic clusters on the inferred bed and dry ground layers.
// Seed in world cells. Moving the camera only changes the visible subset.
const cell=.847;
function noise(i,j,k){
  let a=Math.imul(i,22695477)^Math.imul(j,1013904223)^Math.imul(k,1664525);
  a=Math.imul(a^(a>>>16),0x7feb352d);
  a=Math.imul(a^(a>>>15),0x846ca68b);
  return ((a^(a>>>16))>>>0)/4294967296;
}
export function understory({cls,cover,inside,treeNear,gap,clear,pathFree,wallNear,reserved},cx,cy,radius=26,limit=360){
  const rows=[];
  const x0=Math.floor((cx-radius)/cell),x1=Math.floor((cx+radius)/cell);
  const y0=Math.floor((cy-radius)/cell),y1=Math.floor((cy+radius)/cell);
  for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++){
    const chance=noise(i,j,11);
    if(chance>.68)continue;
    const x=(i+.18+.64*noise(i,j,1))*cell;
    const y=(j+.18+.64*noise(i,j,2))*cell;
    const dist=(cx-x)*(cx-x)+(cy-y)*(cy-y);
    if(dist>radius*radius)continue;
    const k=cls(x,y);
    if(k!==7&&k!==11)continue;
    const dry=k===11;
    if(dry&&chance>.13)continue;
    const a=Math.floor((x+.36*y)/3.186),b=Math.floor((y-.36*x)/2.639);
    const bed=noise(a,b,7),shade=cover(x,y);
    // Dense ficus groves stay mostly bare. A wall can support a narrow
    // strip of aromatic shrubs, but never let branches pass through it.
    if(shade>.982||chance>(dry?.13:.68)*(1-shade*.82))continue;
    const site=noise(a,b,9);
    if(dry&&site<.32)continue;
    if(inside(x,y))continue;
    const wall=dry?null:wallNear(x,y,1.57);
    if(!dry&&!wall&&chance>(.044+.219*site)*(1-shade*.91))continue;
    const size=noise(i,j,21),h=noise(i,j,22);
    const variant=dry?(bed<.57?1:2):bed<.032?2:wall||bed>.628?0:1;
    const width=(dry?.365:variant===2?.411:wall?.939:.753)*(.8+.397*size);
    const height=(dry?(variant===1?.159:.11):variant===0?(wall?.643:.425):variant===1?.263:.405)*(.69+.517*h);
    const r=(variant===2?.83:.535)*width+.064;
    if(wall&&(x-wall.x)**2+(y-wall.y)**2<r*r)continue;
    if(gap(x,y)<r+.19||!clear(x,y,r)||!pathFree(x,y,r)||treeNear(x,y,1.5)<r+.41||reserved(x,y,r))continue;
    if(cls(x+r*.63,y)!==k||cls(x,y-r*.63)!==k||cls(x-r*.63,y)!==k||cls(x,y+r*.63)!==k)continue;
    rows.push({x,y,dist,angle:noise(i,j,26)*6.283185,width,height,r,variant,dry,
      hue:noise(a,b,3),value:.71+.164*noise(i,j,27)+.207*site});
  }
  if(rows.length>limit){
    rows.sort((a,b)=>a.dist-b.dist);
    rows.length=limit;
  }
  return rows;
}

// Keep procedural plants out of existing hedges and public flower beds.
export function reservedBeds(hedges,flowers,cell){
  return (x,y,r)=>{
    for(let a=Math.floor((x-3)/cell);a<=Math.floor((x+3)/cell);a++)
      for(let b=Math.floor((y-3)/cell);b<=Math.floor((y+3)/cell);b++){
        const key=a*100003+b;
        for(const e of hedges.get(key)||[]){
          if(Math.abs(e[0]-x)>3||Math.abs(e[1]-y)>3)continue;
          const c=Math.cos(e[2]),s=Math.sin(e[2]),u=x-e[0],v=y-e[1];
          if(Math.abs(u*c+v*s)<e[3]/2+r&&Math.abs(v*c-u*s)<(e[5]||e[3])/2+r)return true;
        }
        for(const q of flowers.get(key)||[]){
          if((x-q[0])**2+(y-q[1])**2<(r+q[2]*.55)**2)return true;
        }
      }
    return false;
  };
}
