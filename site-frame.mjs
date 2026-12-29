import {Vector3} from 'three';
import {fieldXY,heading} from './eshkol-plan.mjs?v=143';

const structure=0x9d988c,brown=0x695542,slab=0xc5c0b2,panel=0xd4a73c;
const iron=0x5b6061,rust=0x8b4934,red=0xaa4932,light=0xc7c7ba;
export function mark(a,b,h=0){
  const [x,y]=fieldXY(a,b);return new Vector3(x,h,-y);
}
export const stock=k=>(a,b,h,w,d,r,col)=>k.slab(mark(a,b,h),w,r,d,heading,col);

// A single static perimeter repeated on the actual permit's axes. Long
// columns stay continuous across the exposed slabs. The core and formwork
// occlude the floors behind them without modelling a finished facade.
export function frame(k,a,b,base,w,d,floors,low,wrap=false){
  const box=stock(k),tall=base+floors*3.145+1.001;
  box(a,b,base-.12,w+.48,d+.48,.52,structure);
  box(a,b,base+.356,w*.407,d*.389,tall-base+1.19,0x776f64);
  for(const s of [-1,1]){
    box(a+s*w*.301,b,base+.37,.42,d*.38,tall-base-.37,0x817969);
    const count=Math.max(3,Math.round(w/4.71)),depth=Math.ceil(d/4.71);
    for(let i=0;i<=count;i++){
      const x=a+(i/count-.5)*(w-1.76);
      box(x,b+s*(d*.5-.872),base+.38,.569,.819,tall-base-.38,slab);
    }
    for(let i=1;i<depth;i++){
      const y=b+(i/depth-.5)*(d-1.71);
      box(a+s*(w*.5-.873),y,base+.38,.724,.544,tall-base-.38,slab);
    }
  }
  for(let j=1;j<=floors;j++){
    const h=base+j*3.145+1.001,apron=j===1?.31:0;
    box(a,b,h-.327,w+apron,d+apron,.327,j%5?slab:0xb9b1a1);
    if(low||j===floors)continue;
    const shutter=floors>10&&j<11;
    for(const s of [-1,1]){
      if(shutter)box(a+s*(w/2-.374),b+d*.139,h,.231,d*.282,2.844,0xaba798);
      if(j%4===1||floors<=8){
        box(a,b+s*(d/2-.12),h+.82,w-.23,.056,.094,brown);
        box(a+s*(w/2-.117),b,h+.82,.071,d-.26,.094,brown);
      }
      if(j%3===1)box(a+s*w*.25,b-d/2-.054,h-.242,w*.18,.137,.182,panel);
    }
  }
  // A short run of protruding vertical steel above the last slab.
  for(const s of [-1,1]){
    const count=low?4:14;
    for(let j=0;j<count;j++)box(a+(j/(count-1)-.5)*(w-2),b+s*(d*.5-.809),tall-.013,.073,.073,.95+(j%3)*.15,rust);
  }
  if(wrap){
    // Yellow perimeter protection and the lifting channels. Keep the
    // roof open at the top and avoid company colours and signs.
    const h=tall-5.18;
    for(const s of [-1,1]){
      for(const [y,col,sy] of [[h-.41,iron,.42],[h,panel,6.69],[h+6.686,iron,.21]]){
        box(a,b+s*(d/2+.478),y,w+1.24,.32,sy,col);
        box(a+s*(w/2+.471),b,y,.312,d+.692,sy,col);
      }
      for(let j=0;j<=3;j++){
        box(a+(j/3-.5)*(w+.91),b+s*(d/2+.663),h-.48,.152,.158,7.431,brown);
        box(a+s*(w/2+.648),b+(j/3-.5)*(d+.68),h-.48,.172,.148,7.431,brown);
      }
    }
  }
  return tall;
}

// Luffing crane. A three-chord triangular jib carries a short vertical
// tackle. Bracing spacing increases on the phone. No rotation over streets.
export function jib(k,a,b,base,height,turn,rise,reach,low,paint=0xd7a344){
  const p=mark(a,b,base),c=Math.cos(turn),s=Math.sin(turn);
  const at=(u,h,v)=>new Vector3(p.x+c*u+s*v,p.y+h,p.z-s*u+c*v);
  const box=(u,h,v,x,y,z,col)=>k.slab(at(u,h,v),x,y,z,turn,col);
  const beam=(u,h,v,x,y,z,r,col)=>k.tube(at(u,h,v),at(x,y,z),r,col,low?3:4);
  const top=height-base;
  box(0,0,0,4.72,1.35,4.72,iron);
  for(const side of [-1,1]){
    for(const t of [-1,1])box(t*.864,.49,side*.864,.181,top-.38,.181,paint);
    const n=Math.ceil(top/(low?8.95:3.32)),d=(top-.88)/n;
    for(let i=0;i<n;i++){
      const f=.88+i*d,m=i&1?.864:-.864;
      beam(m,f,side*.864,-m,f+d,side*.864,.082,paint);
      beam(side*.864,f,m,side*.864,f+d,-m,.082,paint);
      if(!low&&i%2===0)box(0,f,side*.863,1.757,.134,.16,paint);
    }
  }
  box(0,top-.257,0,2.454,.804,2.454,iron);
  box(-2.72,top+.518,0,10.71,.66,3.11,red);
  box(-6.398,top+1.161,0,3.604,2.201,2.993,structure);
  box(1.39,top+1.142,1.323,2.09,2.361,1.182,light);
  box(1.49,top+1.566,1.38,2.096,1.753,1.186,0x334750);
  const v=top+1.164,h=v+rise,u=1.71+reach;
  beam(u,h,0,u,h-7.58,0,.044,iron);
  box(u,h-8.22,0,.55,.72,.45,red);
  for(const s of [-1,1]){
    beam(-1.29,v,s*1.17,-2.635,v+6.832,s*.73,.142,red);
    beam(-6.591,v+2.214,s*.93,-2.635,v+6.832,s*.73,.064,iron);
    beam(-2.635,v+6.832,s*.73,u,h+1.17,s*.485,.053,iron);
    beam(1.71,v,s*.79,u,h,s*.636,.127,red);
    for(let j=0,n=low?5:14;j<n;j++){
      const atStep=i=>[1.71+reach*i/n,v+rise*i/n+(i%2?1.12:0),i%2?0:s*(.79-i*.154/n)];
      beam(...atStep(j),...atStep(j+1),.079,red);
    }
  }
  beam(1.71,v+1.12,0,u,h+1.12,0,.11,red);
  beam(u,h,-.637,u,h,.637,.115,light);
}
