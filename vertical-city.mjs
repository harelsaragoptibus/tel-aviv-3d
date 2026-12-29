import * as T from 'three';
import {movedEarth} from './site-finish.mjs?v=143';
import {ParkKit} from './luna-kit.mjs?v=143';
import {crawler,tipper} from './site-plant.mjs?v=143';
import {position,fence,trench,siteHeading,base} from './site-plan.mjs?v=143';

const v=(a,z,b)=>new T.Vector3(a,z,b);
const ochre=0xbd915f,reinforced=0xb2a998,iron=0x674536,orange=0xd76229;
const white=0xe9e5d9,shade=0x3e4746,steel=0x718083;
const unit=i=>{const q=Math.sin(i*73.5406)*12920.132;return q-Math.floor(q);};
function corners(ring,fn){
  for(let j=0;j<ring.length;j++){
    const [a,b]=ring[j],[x,y]=ring[(j+1)%ring.length];
    const d=Math.hypot(x-a,y-b),angle=Math.atan2(b-y,x-a);
    const pt=(s,h,w=0)=>v(a+((x-a)*s+(b-y)*w)/d,h,b+((y-b)*s+(x-a)*w)/d);
    fn(j,pt,d,angle);
  }
}
function shore(conc,metal,low){
  // Pile heads, perimeter beams, struts and walers sit inside the slab.
  corners(trench,(i,P,d,angle)=>{
    const last=i===trench.length-1,n=Math.round(d/(low?3.4:1.26));
    for(let j=0;j<n;j++){
      const a=j*d/n,b=(j+1)*d/n;
      const t=[0x9e998d,0xaa9d8a,0xb5aa97,0xb4aa97,0xaaa290][Math.floor(5*unit(i*125+j))];
      conc.face(P(a,base-.07),P(b,base-.07),P(b,0),P(a,0),t);
      if(!low)conc.face(P(a,base,.027),P(a,-.2,.027),P(a+.078,-.2,.027),P(a+.078,base,.027),0x776759);
    }
    const stop=last?d-8:d;
    conc.slab(P(stop/2,-.12),stop,.39,.83,angle,reinforced);
    metal.slab(P(stop/2,-2.58,.185),stop,.42,.39,angle,iron);
    metal.slab(P(stop/2,-4.68,.133),stop,.32,.32,angle,0x755541);
    // The long ramp obscures several tie plates.
    if(!low)for(let t=1;t<=stop-.7;t+=3.14){
      metal.slab(P(t,-2.648,.385),.39,.55,.092,angle,shade);
      metal.slab(P(t,-2.48,.43),.21,.19,.164,angle,steel);
      metal.slab(P(t,.243),.061,.934,.073,angle,orange);
    }
    metal.slab(P(stop/2,1.096),stop,.081,.08,angle,orange);
    if(!low)metal.slab(P(stop/2,.63),stop,.064,.08,angle,orange);
  });
  if(low)for(const [a,b] of trench)metal.slab(v(a,.18,b),.093,1,.093,0,orange);
  // Bracing either side of the northern return and across the far corner.
  for(let i=0;i<4;i++)metal.tube(v(144+4*i,-2.30,8.14),v(161.57+i*.46,-2.30,22.81-i*4.48),.347,0x905235,8);
  for(let j=0;j<2;j++)metal.tube(v(15,-2.37,23+j*4),v(26.5-j*3,-2.37,38.94-j*.82),.33,iron,8);
}
function dirt(stone,metal,low){
  const bank=p=>v(p[0],base,p[1]);
  for(let i=2;i<trench.length;i++)
    stone.face(bank(trench[0]),bank(trench[i-1]),bank(trench[i]),null,ochre);
  const top=.026;
  stone.face(v(15,top,9),v(79,base+.012,9),v(79,base+.012,16),v(15,top,16),0xb39e7b);
  for(const s of [9,16])
    stone.face(v(15,top,s),v(79,base+.013,s),v(79,base,s),v(15,base,s),0x92714e);
  for(const [a,b,r,h] of [[142,26,8.3,3.5],[144,19,5.3,2.31],[132,34,5.9,2.09],
    [117,45,8.7,4.3],[106,44,5.6,3.5],[37,35,4.41,2.12],[91,39,5.2,2.78]]){
    const steps=low?11:19;
    let before;
    for(let k=0;k<4;k++){
      const row=[],t=k*.264;
      for(let j=0;j<steps;j++){
        const w=j*2*Math.PI/steps+.09*k;
        const d=r*(.88+.17*unit(a+j*5+k))*(1-t);
        const lift=h*(t+(.134*unit(j+k*3)-.057)*(k===0?0:1));
        row.push(v(a+d*Math.cos(w)+.21*r*t,base-.071+lift,b+d*Math.sin(w)*.77-.18*r*t));
      }
      const p=v(a+.23*r,base+h,b-.142*r);
      for(let j=0;j<steps;j++){
        const c=[0xc89c60,0xb6854b,0xc18d4e,0xa37c53][(a+j+k)%4],n=(j+1)%steps;
        if(k)stone.face(before[j],row[j],row[n],before[n],c);
        if(k===3)stone.face(row[j],p,row[n],null,c);
      }
      before=row;
    }
  }
  // A soft patch of compressed earth at every machine and wheelbase.
  // Vary the vertex colour from the dark contact to the adjacent soil.
  for(const [a,b,rx,rz] of [[82,32,3.5,1.93],[51,33,3.56,1.98],[102,24,3.6,2.3],[90,13.73,4.63,1.67],[67,26.61,4.66,1.79]]){
    const p=stone.point(v(a,base+.022,b),0x493528);
    for(let j=0;j<12;j++){
      const t=j/12*Math.PI*2,dx=rx*Math.cos(t),dz=rz*Math.sin(t);
      stone.point(v(a+dx*.79,base+.019,b+dz*.78),0x664831);
      stone.point(v(a+dx*1.27,base+.012,b+dz*1.24),ochre);
      const i=p+1+2*j,k=p+1+2*((j+1)%12);
      stone.indices.push(p,i,k,i,i+1,k,k,i+1,k+1);
    }
  }
  for(let i=0;i<3;i++){
    const a=33+i*14;
    metal.slab(v(a,base,20.74),11,.24,1.64,0,iron);
    if(!low)for(let j=0;j<8;j++)metal.tube(v(a-5.47,base+.25,20+j*.20),v(a+5.47,base+.25,20+j*.20),.092,0x815b47,5);
  }
  for(let j=0;j<10;j++){
    const z=base*(j*5.2+2.34)/64;
    metal.tube(v(17.34+j*5.2,z,15.77),v(17.34+j*5.2,z+.69,15.77),.16,orange,6,.042,true);
  }
}
function enclosure(kit,low){
  corners(fence,(i,P,d,angle)=>{
    const gate=i===fence.length-1,n=Math.ceil(d/(low?6.6:3.36)),end=gate?d-13:d;
    kit.slab(P(end/2,-.032),end,.41,.39,angle,0x98988e);
    for(let j=0;j<n;j++){
      const a=end/n*j,w=end/n,c=j%8<2?0x537b88:0xd2d6ce;
      kit.slab(P(a+w/2,.354),w,2.28,.092,angle,c);
      kit.slab(P(a,.23),.126,2.53,.127,angle,steel);
      if(!low)kit.panel(P(a+w/2,.425,-.063),w,.281,angle,0x659098);
    }
    kit.slab(P(end*.5,2.629),end,.081,.138,angle,shade);
    if(gate){
      kit.slab(P(end,.14),.44,2.68,.52,angle,steel);
      kit.slab(P(d-2.15,0),4.3,2.58,.15,angle,steel);
    }
  });
  // Two-storey containers and a ground-level gatehouse. Corrugated
  // canopies and blue doors open on the yard, away from the slip road.
  function cabin(a,b,h,c){
    kit.slab(v(a,h,b),10.72,.19,2.83,0,shade);
    kit.slab(v(a,h+.19,b),10.52,2.37,2.79,0,c);
    kit.slab(v(a,h+2.54,b),10.89,.17,2.94,0,white);
    for(const s of [-1,1]){
      for(const d of [-2.96,.16,2.86]){
        kit.panel(v(a+d,h+1.12,b+s*1.413),1.46,1.11,0,0x28404b);
        if(!low)kit.panel(v(a+d,h+1.08,b+s*1.431),.05,1.21,0,white);
      }
      kit.slab(v(a+4.37,h+.182,b+s*1.396),.98,2.07,.06,0,0x477184);
    }
    if(!low)for(let d=-5;d<5.1;d+=.56)kit.slab(v(a+d,h+2.7,b),.077,.06,2.9,0,0xc7c2b8);
  }
  cabin(9,29,0,0xe4e0d5);
  cabin(119.5,62.10,0,0xd2d8cd);
  cabin(119.5,62.10,2.71,0xd1d2c8);
  cabin(171,12.66,0,0xc0c9c5);
  if(!low){
    kit.slab(v(123.91,2.47,59.97),2.01,.24,1.62,0,steel);
    for(let i=0;i<14;i++)kit.slab(v(128.27-i*.25,i*2.65/14,59.97),.277,.232,1.33,0,steel);
    kit.tube(v(124.96,3.69,60.58),v(128.27,1.13,60.58),.047,steel);
  }
}
export function siteWorks(B){
  const low=B.lowq;
  const metal=new ParkKit(),concrete=new ParkKit(),earth=new ParkKit();
  shore(concrete,metal,low);dirt(earth,metal,low);enclosure(metal,low);
  crawler(metal,82,32,base,.19,low,true);
  crawler(metal,51,33,base,2.943,low);
  crawler(metal,102,24,base,-.414,low);
  tipper(metal,90,13.73,base,Math.PI,low);
  tipper(metal,67,26.61,base,.13,low);
  const root=new T.Group();
  root.name='Halakha / Vertical City works';
  root.userData.noPhoto=true;
  const options={vertexColors:true,side:T.DoubleSide};
  const [x,y]=position(0,0);
  function add(kit,mat,shade){
    const g=kit.geometry();
    g.deleteAttribute('aLift');
    g.rotateY(siteHeading);g.translate(x,0,-y);
    const m=new T.Mesh(g,mat);
    mat.defines={...mat.defines,SK_OFF:1};
    m.raycast=()=>{};m.receiveShadow=true;m.castShadow=shade&&!low;
    root.add(m);
  }
  add(earth,B.surface(new B.Lit(options),B.SURF.yard,movedEarth),!low);
  add(concrete,B.grain(new B.Lit(options),B.LAYER.concrete,2.66,.74),true);
  add(metal,new B.Lit({...options,metalness:.24,roughness:.53}),true);
  B.world.add(root);
  return root.children.reduce((n,m)=>n+m.geometry.index.count/3,0);
}
