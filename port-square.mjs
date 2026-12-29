// The pedestrian court between port warehouses 45130, 39349 and Namal
// Yafo. Footprint and kiosk roof centres/colours read from the 2022
// orthophoto. OSM pedestrian ways 32526079 & 39461185 are paved.
// Bond, direction, counter heights and shutter details are inferred.
const court = [
  [-4218.25,-4031.75],[-4146.5,-4035.75],[-4141.3,-4035.9],
  [-4145,-4045],[-4148.5,-4065],[-4162.9,-4093.4],[-4170.6,-4110],
  [-4196.9,-4108],[-4193.75,-4053.25],[-4218.25,-4051.8]
];
export function inCourt(x,y){
  let inside=false;
  for(let i=0,j=court.length-1;i<court.length;j=i++){
    const [u,v]=court[i], [a,b]=court[j];
    if((v>y)!==(b>y) && x<(a-u)*(y-v)/(b-v)+u)inside=!inside;
  }
  return inside;
}
export function renewPort(classes,x0,top,n,metres) {
  if(x0>=-4141 || x0+metres<=-4219 || top<=-4110 || top-metres>=-4031) return;
  const px=metres/n;
  for(let j=Math.max(0,Math.floor((top+4031)/px));j<n&&j*px<top+4110;j++)
    for(let i=Math.max(0,Math.floor((-4219-x0)/px));i<n&&i*px<-4141-x0;i++){
      const idx=j*n+i;
      if(!classes[idx] && inCourt(x0+(i+.5)*px,top-(j+.5)*px)) classes[idx]=2;
    }
}
export const portPoint=([u,v])=>[-4205+u*.1125,-4000-v*.1125];
export const kiosks=[
  [175,590,'#c29e21',5.4,7.6], [307,675,'#782f48',5.4,7.6],
  [140,880,'#812f47',5.4,7.6], [265,850,'#b1692b',5.4,7.6],
  [345,440,'#d1cfc7',6.4,3], [352,470,'#dbd8ce',4.4,2.2],
  [370,525,'#dbd7cd',7.2,3.4]
];

// Rotate the whole building about its centre, including its two serving
// sides. The plinth goes below the paving to cover small grade changes.
export function portKiosk(K,entry,mobile){
  const [x,y]=portPoint(entry), [, ,roof,w,d]=entry;
  const angle=.02,c=Math.cos(angle),s=Math.sin(angle);
  const at=(i,j,z)=>[x+i*c-j*s,y+j*c+i*s,z];
  const box=(u,v,z,a,b,h,col,cap)=>K.box(...at(u,v,z),a,b,h,angle,col,cap);
  const big=d>5,h=big?3.2:2.7;
  const u=(w-1)*.5, v=(d-1.4)*.5;
  box(0,0,-.20,2*u+.06,2*v+.06,.38,'#776e60');
  box(0,0,.17,2*u,2*v,h-.39,big?'#dad2bf':'#cbc9c0','#b1a99a');
  box(0,0,h-.22,w,d,.22,roof);
  box(0,0,h-.244,w-.09,d-.09,.025,'#6a6256',false);
  const folds=mobile?3:Math.round(w/.74);
  for(let i=1;i<folds;i++){
    const x=w*(i/folds-.5);
    K.bar(at(x,-d*.5,h-.002),at(x,d*.5,h-.002),.027,.029,roof);
  }
  for(const side of [-1,1]) {
    // Long façades carry the counter. The narrow white cabins face north/south.
    function trim(out,along,z,depth,length,height,col) {
      if(big) box(side*(u+out),along,z,depth,length,height,col);
      else box(along,side*(v+out),z,length,depth,height,col);
    }
    const length=big?4.51:u*1.44, sill=big?.98:.9, lift=big?1.42:1.25;
    trim(.016,0,sill-.06,.042,length+.18,lift+.20,'#423f37');
    trim(.055,0,sill,.048,length,lift,'#727776');
    for(let dir of [-1,1]) trim(.084,dir*(length*.5+.041),sill-.076,.11,.082,lift+.22,'#aaa89e');
    trim(.093,0,sill+lift+.035,.155,length+.18,.139,'#94938a');
    trim(.15,0,sill-.085,.328,length+.30,.095,'#9f9884');
    if(big) trim(.102,0,sill,.093,.07,lift,'#8a8c87');
    const n=mobile?8:17;
    for(let i=1;i<n;i++){
      const z=sill+lift*i/n, r=length*.5;
      const p=(k,b)=>big?at(side*(u+b),k,z):at(k,side*(v+b),z);
      const a=p(-r,.081), b=p(r,.081);
      K.quad(a,b,[b[0],b[1],z+.022],[a[0],a[1],z+.022],'#4a5254');
    }
  }
  // One access door on the short side, away from the adjoining kiosk.
  const wall=big?-v:-u;
  const door=(a,b,z,w,h,col)=>big?box(a,wall-b,z,w,.045,h,col):box(wall-b,a,z,.045,w,h,col);
  door(0,.019,.04,1.02,2.23,'#5b5e58');
  door(0,.053,.065,.90,2.14,'#949589');
  door(.31,.085,.96,.15,.035,'#494943');
}
export function portShade(K,mobile){
  const [x,y]=portPoint([392,622]);
  for(const i of [-1,1]){
    for(const j of [-1,1]){
      K.box(x+i*3.5,y+j*4.6,-.14,.18,.18,3.32,0,'#898c86');
      K.box(x+i*3.5,y+j*4.6,-.08,.28,.28,.24,0,'#746f66');
    }
    K.box(x+i*3.5,y,3.05,.18,9.8,.21,0,'#726c5f');
    K.box(x,y+i*4.6,3.03,7.6,.17,.22,0,'#817969');
  }
  K.box(x,y,3.23,7.6,9.8,.089,0,'#6f665c');
  for(let i=-4;i<=4;i++){
    K.box(x,y+i*1.07,3.161,7.59,.053,.089,0,'#827b6d');
    if(!mobile)K.box(x,y+i*1.07,3.319,7.58,.026,.025,0,'#8f887b');
  }
}
