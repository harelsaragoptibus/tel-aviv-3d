// Illustrative stock for the pedestrian section of HaCarmel. No claim is
// made about the inventory, identity or pricing of any individual trader.
import * as THREE from 'three';

const CROP={round:90,small:60,pepper:50,long:60,banana:30,grape:30,leafy:50,melon:24,bread:24};
const AFFINITY={pepper:'round',banana:'long',grape:'small',bread:'long'};
const hash=(i,k=0)=>{
  const u=Math.sin(43.71*i+17.12*k+.6)*5011.13;
  return u-Math.floor(u);
};
export const produceKind=(kind,low)=>low && AFFINITY[kind] || kind;

export function produceModels(low) {
  const models={};
  for(const [key,capacity] of Object.entries(CROP)){
    if(produceKind(key,low)!==key)continue;
    models[key]=[()=>crateGeometry(key,low),low?48:capacity];
  }
  return models;
}

// A tray is generated only on the first close visit. The dark bulk of
// the stock is part of the distant stall mesh. Model the pieces that rise
// above it, with shared vertices around each crown and along the sides.
export function crateGeometry(kind,low=false) {
  const points=[],colors=[],tint=[],indices=[];
  function vertex(x,y,z,c,k=1,dye=1) {
    points.push(x,y,z);
    colors.push(c.r*k,c.g*k,c.b*k);
    return tint.push(dye)-1;
  }
  const green=new THREE.Color(0x578235);
  function board(x,y,z,w,h,d,c) {
    const f=tint.length;
    for(const Y of [y,y+h])for(const [u,v] of [[-1,1],[1,1],[1,-1],[-1,-1]])
      vertex(x+u*w*.5,Y,z+v*d*.5,c,Y===y?.76:1,0);
    for(let i=0;i<4;i++){
      const a=f+i,b=f+(i+1)%4;
      indices.push(a,b,b+4,a,b+4,a+4);
    }
    indices.push(f+4,f+5,f+6,f+4,f+6,f+7);
  }
  const wood=new THREE.Color(/pepper|leafy|grape|small/.test(kind)?0x486354:0x9b7248);
  const trim=wood.clone().multiplyScalar(.69);
  for(const sign of [-1,1]){
    board(0,0,sign*.187,.554,.107,.014,wood);
    board(.270*sign,0,0,.014,.114,.36,wood);
    if(!low) {
      for(const y of [.035,.101])board(0,y,sign*.196,.55,.014,.009,trim);
      for(const side of [-1,1])board(.255*side,0,sign*.173,.022,.121,.021,trim);
    }
  }
  function fruit(x,z,rx,ry,rz,i,lift=0) {
    const melon=kind==='melon',long=kind==='long'||kind==='bread'||kind==='banana';
    const phase=hash(i,8)*Math.PI*2, yaw=(hash(i,3)-.5)*(long?.53:1.8);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const y=.087+lift+ry*(.33+.14*hash(i,4));
    const tone=new THREE.Color(.87+.23*hash(i),.82+.23*hash(i,1),.84+.13*hash(i,2));
    const sides=melon?(low?7:10):low?5:kind==='small'||kind==='grape'?6:8;
    const rings=low?[-.61,.53]:[-.72,-.04,.59];
    function point(a,h) {
      const r=Math.sqrt(1-h*h),u=rx*r*Math.cos(a),v=rz*r*Math.sin(a);
      const curve=kind==='banana'?.019*(u/rx)**2:.005*u/rx;
      const stripe=melon?1+.21*Math.cos(a*5+phase):1;
      return vertex(x+u*c-v*s,y+ry*h+curve,z+v*c+u*s,tone,(.81+h*.23)*stripe);
    }
    const floor=tint.length;
    let prev=-1;
    for(const h of rings){
      const first=tint.length;
      for(let j=0;j<sides;j++){
        point(2*Math.PI*j/sides+(melon?0:phase),h);
        if(prev<0)continue;
        const t=(j+1)%sides;
        indices.push(prev+j,first+j,first+t,prev+j,first+t,prev+t);
      }
      prev=first;
    }
    const top=point(0,1);
    for(let j=0;j<sides;j++)indices.push(prev+j,top,prev+(j+1)%sides);
    if(lift>0 || kind==='banana'){
      const bottom=point(0,-1);
      for(let j=0;j<sides;j++)indices.push(floor+j,floor+(j+1)%sides,bottom);
    }
    if(!low && (kind==='pepper'||kind==='round' && hash(i,4)<.23)){
      const a=vertex(x-.007,y+ry*.81,z-.004,green,.8,0);
      vertex(x+.006,y+ry*.88,z-.004,green,.9,0);
      vertex(x,y+ry*.89,z+.007,green,1,0);
      vertex(x+.009,y+ry+.017,z+.003,green,1.2,0);
      indices.push(a,a+1,a+3,a+1,a+2,a+3,a+2,a,a+3);
    }
  }
  const grid={
    round:[6,4],small:low?[8,5]:[9,6],pepper:[5,4],long:[4,7],
    banana:[3,7],melon:[3,2],bread:[3,4],grape:[4,3],leafy:[5,3]
  };
  const [nx,nz]=grid[kind],dx=.515/nx,dz=.35/nz;
  for(let row=0;row<nz;row++)for(let col=0;col<nx;col++){
    const i=row*nx+col;
    const x=(col+.5-nx*.5+(hash(i,9)-.5)*.13)*dx;
    const z=(row+.5-nz*.5+(hash(i,6)-.5)*.13)*dz;
    const k=.43+.064*hash(i,7);
    const rx=dx*k,rz=dz*(k+.01),r=Math.min(rx,rz);
    if(kind==='leafy'){
      for(let j=0;j<(low?4:7);j++){
        const a=(j+hash(i,7))*2.4, spread=.023+.032*hash(i,j+3);
        const h=.154+.071*hash(i,j)-.035*(spread/.055);
        const u=Math.cos(a),v=Math.sin(a),w=.018+.012*hash(i,j+11);
        const tone=.82+.4*hash(i,j+16);
        const leaf=(r,b,y,k)=>vertex(x+r*u+b*v,y,z+r*v-b*u,green,k*tone,0);
        const f=leaf(0,0,.065,.35);
        for(const side of [1,-1])leaf(spread*.56,w*side,h-.036,.69);
        for(const side of [1,-1])leaf(spread,w*side*.53,h-.008,1.04);
        leaf(spread*.92,0,h,1.31);
        indices.push(f,f+1,f+2,f+1,f+3,f+2,f+2,f+3,f+4,f+3,f+5,f+4);
      }
    }else if(kind==='grape'){
      for(let j=0;j<7;j++){
        const a=j*2.4+i,b=j<5?.037:.014;
        fruit(x+b*Math.cos(a),z+b*Math.sin(a),.017,.019,.017,i*7+j,j<5?0:.019);
      }
    }else{
      const height=kind==='pepper'?1.32:kind==='bread'?.73:1;
      fruit(x,z,rx,r*height,rz,i);
      // The second layer rests in the hollows. Leave the smaller
      // pieces and parts of the first row exposed along the sides.
      if(row && col && !/melon|banana|bread/.test(kind) && hash(i,5)>.32)
        fruit(x-dx*.5,z-dz*.5,rx*.95,r*height,rz*.94,i+100,r*1.22);
    }
  }
  return indexed(points,colors,tint,indices);
}

function indexed(points,colors,tint,indices) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('aT',new THREE.Float32BufferAttribute(tint,1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Only the crown of an olive rises above the brine. Share a few rings
// for each pail, rolled lip and scoop instead of building a sphere per fruit.
export function olivePail(low) {
  const points=[],colors=[],tint=[],indices=[];
  function ring(n,x,y,z,r,c,dye,tone) {
    const first=tint.length;
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n;
      points.push(x+r*Math.cos(a),y,z+r*Math.sin(a));
      colors.push(c.r*tone,c.g*tone,c.b*tone);
      tint.push(dye);
    }
    return first;
  }
  function join(a,b,n) {
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      if(b===a+n && tint.length===b+1)indices.push(a+i,b,a+j);
      else indices.push(a+i,b+i,b+j,a+i,b+j,a+j);
    }
  }
  const n=low?12:16, white=new THREE.Color(0xffffff), shell=new THREE.Color(0xd2cec2);
  let a=ring(n,0,0,0,.11,shell,0,.56);
  for(const [y,r,k] of [[.151,.13,.89],[.153,.139,.78],[.166,.138,1],[.166,.125,1],[.154,.125,.68]]){
    const b=ring(n,0,y,0,r,shell,0,k);
    join(a,b,n);
    a=b;
  }
  a=ring(n,0,.155,0,.126,white,1,.52);
  join(a,ring(1,0,.155,0,0,white,1,.72),n);
  const count=low?32:52, sides=low?4:5;
  for(let i=0;i<count;i++){
    const s=i*2.4,r=.109*Math.sqrt((i+.25)/count),x=r*Math.cos(s),z=r*Math.sin(s);
    const h=.167+hash(i)*.013, k=.76+.34*hash(i,3), width=low?.016:.014;
    a=ring(sides,x,.154,z,width,white,1,k*.6);
    const b=ring(sides,x,h-.005,z,width*.79,white,1,k);
    join(a,b,sides);
    join(b,ring(1,x+.002,h,z,0,white,1,k*1.28),sides);
  }
  const steel=new THREE.Color(0xb3b8b4);
  a=ring(5,.07,.15,.02,.004,steel,0,.7);
  const b=ring(5,.088,.30,.02,.006,steel,0,1);
  join(a,b,5);
  join(b,ring(1,.088,.304,.02,0,steel,0,1),5);
  return indexed(points,colors,tint,indices);
}

// Keep a counter and a dark fill under the detailed tray. The fill also
// supplies the colour seen beyond the range of individual pieces.
// Local v increases toward the vendor. Leave one rear slot for a scale.
export function stockTable(kind,box,G,things,h,id,low,food,spice,olive,C) {
  let scale;
  if(kind==='food') {
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const u=(i-1.5)*.60,v=-.30+j*.44;
      if(i===3 && j===1){scale=[u,.19];continue;}
      const [crop,tint]=food[Math.floor(h(id,i*7+(h(id,j+40)<.4?0:j))*food.length)];
      const base=.756+j*.09;
      box(G,u,v,.74,base,.54,.375,0x5b412d);
      box(G,u,v,base,base+.085,.518,.35,C(crop==='leafy'?0x4d7030:tint).multiplyScalar(.64));
      things.push([produceKind(crop,low),u,v,base,0,tint]);
      if(h(id,i+j*5+60)<.8)things.push(['card',u+.073,v-.187,base+.242,0,Math.floor(h(id,i+j*3+70)*16)]);
    }
  }else{
    const sacks=kind==='spice',colors=sacks?spice:olive;
    const rows=sacks?2:3,n=sacks?5:7,step=sacks?.43:.31;
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*step,v=sacks?-.22+j*.45:-.34+j*.34;
      if(i===n-1 && j===rows-1){scale=[u+.04,sacks?.25:.36];continue;}
      const tint=colors[Math.floor(h(id,i*5+j*11)*colors.length)];
      const z=.74+j*.056;
      // A riser sits inside the sack or tub, clear of its round opening.
      box(G,u,v,.74,z+(sacks?.309:.142),sacks?.205:.151,sacks?.205:.151,tint);
      things.push([sacks?'sack':'tub',u,v,z,0,tint]);
      if(h(id,i+j*7+30)<.55)things.push(['card',u,v-.08,z+(sacks?.43:.22),0,Math.floor(h(id,i+j*3+70)*16)]);
    }
  }
  things.push(['scale',...scale,.74,0,0xffffff]);
}

// The bottom edge of each handwritten price card clips to a short
// vertical peg, reaching the crate slat or the contents of a tub.
// Retail signs hung from the clothing rails already have their own clips.
export function cardGeometry() {
  const g=new THREE.BufferGeometry(),tan=Math.tan(.25);
  const p=[-.085,.0425,0,-.085,-.0425,0,.085,-.0425,0,.085,.0425,0];
  for(const [x,y] of [[-.006,-.0425],[-.006,-.163],[.006,-.163],[.006,-.0425]])
    p.push(x,y,y<-.06?tan*y:0);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,0,0,1,0,1,1,.007,.5,.007,.5,.007,.5,.007,.5],2));
  g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  g.computeVertexNormals();
  return g;
}
