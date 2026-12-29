// Project in map metres on the original double-precision plane, before
// positions are rounded for the GPU. The same axes must cover the whole
// slope, including separate triangles on the two sides of a light well.
export function clayCourse(axis,slope) {
  const {x,y}=axis,z=slope([x,y]);
  let dx=z-slope([x+1,y]),dy=z-slope([x,y+1]);
  const grade=Math.hypot(dx,dy),length=Math.hypot(1,grade);
  dx/=grade||1;dy/=grade||1;
  return ([a,b])=>[(a-x)*dy-(b-y)*dx,((a-x)*dx+(b-y)*dy)*length,1];
}

// Tile caps follow each shared edge once. The axes below are along the
// hip, across it and up from it. Cutting the slope polygons first lets
// a ridge end at the correct wall of a courtyard or L-shaped house.
export function ridgeCaps(poly,planes,own,at,colour,out){
  const surface=planes[own];
  const radius=.132;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const x=b[0]-a[0],y=b[1]-a[1],h=Math.hypot(x,y);
    if(h<.068)continue;
    let shared=false;
    for(let j=own+1;j<planes.length;j++){
      const other=planes[j];
      if(Math.abs(surface(a)-other(a))<1e-6&&Math.abs(surface(b)-other(b))<1e-6){
        shared=true;break;
      }
    }
    if(!shared)continue;
    const z=at(a),dz=at(b)-z,len=Math.hypot(h,dz),u=x/h,v=y/h;
    const emit=p=>out(p.slice(0,3),colour,p.slice(3));
    const point=(side,t)=>{
      const r=radius*Math.sin(t),w=radius*Math.cos(t)-.024;
      const s=side===0?-.009:len+.009,move=(s*h-dz*w)/len;
      return [a[0]+move*u-r*v,a[1]+move*v+r*u,z+(s*dz+h*w)/len,s,t,2];
    };
    let l=point(0,-Math.PI/2),r=point(1,-Math.PI/2);
    for(let j=1;j<=4;j++){
      const t=(j/4-.5)*Math.PI;
      const p=point(0,t),q=point(1,t);
      emit(l);emit(r);emit(q);
      emit(l);emit(q);emit(p);
      l=p;r=q;
    }
  }
}
