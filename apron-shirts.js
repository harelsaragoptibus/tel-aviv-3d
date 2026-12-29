// A shirt falls in narrow folds from a wire hanger. Duplicate only the
// perimeter, both faces take light. Colours of the trim are baked in.
import {BufferGeometry,Float32BufferAttribute} from 'three';
import {tb,ln} from './furniture-kits.js?v=141';

export function hangerShirt(tin,own,mg,printed,low) {
  const xys=[], rgb=[], zed=[], trims=[];
  const N=low?6:10;
  const rows=[
    [0,.18],[.026,.178],[.142,.173],[.188,.174],[.216,.175],[.242,.176],
    [.432,.177],[.508,.192],[.586,.21],[.637,.19],[.671,.081]
  ];
  const point=(x,y)=>{
    const a=y/.68;
    return [x,y+.009*Math.cos(x*31)*(1-a),
     (.022-.013*a)*Math.cos(43*x+1.91*y)+.014*Math.sin(13*y)+.074*a*x];
  };
  const quad=(a,b,c,d,v,white)=>{
    const P=white?zed:xys,C=white?trims:rgb;
    for(const q of [a,b,c,c,d,a]){P.push(...q);C.push(v,v,v);}
  };
  for(let j=0;j<rows.length-1;j++){
    const [y,w]=rows[j],[yt,wt]=rows[j+1];
    for(let i=0;i<N;i++){
      const a=i*2/N-1,b=(i+1)*2/N-1;
      const last=j===rows.length-2;
      const at=(s)=>point(s*wt,last?yt-.061*(1-s*s):yt);
      const value=(.9+.12*Math.sin(i*.5+1))*(j===0||j===9?.76:1);
      quad(point(w*a,y),point(w*b,y),at(b),at(a),value,printed&&(j===2||j===4||j===9));
    }
  }
  for(const s of [-1,1]){
    const a=point(.176*s,.435), b=point(.199*s,.631);
    const c=point(.312*s,.372),d=point(.369*s,.518);
    quad(a,c,d,b,.98,false);
    quad(c,point(.296*s,.38),point(.351*s,.524),d,.89,printed);
  }
  const make=(points,colors)=>{
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(points,3));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    return g;
  };
  const hanger=[tb([[0,.64,0],[.0,.70,0],[.025,.74,0],[0,.765,0],[-.02,.745,0]],.005,0x8d9296,9,4)];
  if(!low)for(const d of [-1,1])hanger.push(ln([0,.677,0],[d*.179,.609,0],.008,0x706e68));
  if(printed)hanger.push(make(zed,trims));
  return mg(tin([make(xys,rgb)]),own(hanger));
}
