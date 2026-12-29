// The local axes follow the two streets at 2436/2438. Align the work
// zones with the district plan and the permit outlines, without treating
// a permit as evidence of a finished building. All temporary boundaries,
// ramp slopes and heights are estimates from the Nov 2026 photographs.
export const heading=Math.atan2(-38.0,199);
const c=Math.cos(heading),s=Math.sin(heading);
export const fieldXY=(u,v)=>[-790.5+c*u+s*v,1814.5+s*u-c*v];
export const fieldUV=(x,y)=>[c*(x+790.5)+s*(y-1814.5),s*(x+790.5)-c*(y-1814.5)];
export const sites=[
  {lot:109,fence:[[15,12],[93,12],[93,67],[16,67],[12,61],[12,19]]},
  {lot:111,fence:[[-82,12],[-20,12],[-14,21],[-14,131],[-31,146],[-78,135]],
    pit:[[-75,18],[-28,18],[-21,25],[-21,125],[-33,136],[-72,129]],
    bottom:-5.45},
  {lot:107,fence:[[-121.3,-91],[-19,-91],[-18,-22],[-27,-16],[-121.3,-16]],
    pit:[[-110,-84],[-26,-84],[-26,-33],[-30,-26],[-40,-22],[-110,-22]],
    bottom:-9.38,ramp:[-26,-34,-107,-43]},
  {lot:103,fence:[[-122,-269],[-48,-269],[-48,-197],[-122,-197]],
    pit:[[-117,-265],[-56,-265],[-56,-203],[-117,-203]],bottom:-4.1},
  {lot:101,fence:[[155,-255],[225,-255],[248,-197],[175,-197]],
    pit:[[163,-249],[222,-249],[237,-202],[179,-202]],bottom:-3.7}
];
export const fieldFences=sites.map(z=>z.fence.flatMap(p=>fieldXY(...p)));
export function inZone(r,u,v){
  let ok=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [x,y]=r[i],[a,b]=r[j];
    if((y>v)!==(b>v)&&u<x+(v-y)*(a-x)/(b-y))ok=!ok;
  }
  return ok;
}
export function siteAt(x,y){
  if(x< -967||x> -475||y<1650||y>2160)return;
  const [u,v]=fieldUV(x,y);
  return sites.find(k=>inZone(k.fence,u,v));
}
export function fieldLevel(x,y){
  const zone=siteAt(x,y);
  if(!zone?.pit)return 0;
  const [u,v]=fieldUV(x,y);
  if(!inZone(zone.pit,u,v))return 0;
  if(zone.ramp){
    const [x0,v0,x1,v1]=zone.ramp;
    if(u>=x1&&u<=x0&&v>=v1&&v<=v0)return zone.bottom*(u-x0)/(x1-x0);
  }
  return zone.bottom;
}
export function excavations(tri){
  for(const {pit} of sites){
    if(!pit)continue;
    const p=pit.map(q=>fieldXY(...q));
    // Convex rings. v points south, reverse the winding for map space.
    for(let j=2;j<p.length;j++)tri(p[0],p[j],p[j-1]);
  }
}
// The older generic models on these exact permits are replaced by
// grouped site geometry. Keep all source records and original indices.
export const coveredPermit=points=>points.every(p=>siteAt(...p));
