// Vertical City • current construction footprint, OSM landuse 1394 in
// areas.json. The work stage is documented. The pit dimensions and site
// arrangement are illustrative, measured in the long axis of the parcel.
export const lot=1394;
export const siteHeading=Math.atan2(190.8,58);
const c=Math.cos(siteHeading),s=Math.sin(siteHeading);
export const position=(a,b)=>[660.5+a*c+b*s,-5.9+a*s-b*c];
export const fence=[[3,4],[181,4],[181,16],[146,49],[120,68],[97,58],[40,48],[3,40]];
export const trench=[[15,8],[163,8],[161,26],[143,43],[114,58],[96,51],[42,43],[15,36]];
export const base=-6.75;
export const apron=[[15,9],[79,9],[79,16],[15,16]];
export function inTrench(a,b){
  let inside=false;
  for(let i=0,j=trench.length-1;i<trench.length;j=i++){
    const [x,y]=trench[i],[p,q]=trench[j];
    if((y>b)!==(q>b)&&a<x+(p-x)*(b-y)/(q-y))inside=!inside;
  }
  return inside;
}
export function digLevel(x,y){
  if(x<660||x>770||y< -23||y>186)return 0;
  const a=(x-660.5)*c+(y+5.9)*s,b=(x-660.5)*s-(y+5.9)*c;
  if(!inTrench(a,b))return 0;
  return a<=79&&b>=9&&b<=16?Math.max(base,base*(a-15)/64):base;
}
// Fan from the first corner. Use the same corners for the cutout and the walls.
export function siteCut(tri){
  const P=trench.map(p=>position(...p));
  for(let i=2;i<P.length;i++)tri(P[0],P[i-1],P[i]);
}
