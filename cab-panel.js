import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Printed legends on the tilted rockers and a lit contactless reader.
// One texture and one draw. These planes share the real controls' depth.
export function panelLabels(low){
  const size=low?256:512;
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
  const c=canvas.getContext('2d');c.scale(size/512,size/512);
  const faces=[];
  function map(g,x,y,w,h){
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(x+uv.getX(i)*w)/512,1-(y+(1-uv.getY(i))*h)/512);
    }
    faces.push(g);
  }
  const labels=[['R','△','N'],['I','II','D'],['1','2','3'],['−','A/C','+'],['↶','◎','↷']];
  c.lineWidth=4; c.lineCap='round'; c.textAlign='center';
  c.font='bold 32px sans-serif';
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    const x=j*122,y=i*64,drive=i===1&&j===2;
    c.fillStyle=drive?'#73ffae':i===0&&j===1?'#fff4d9':'#a3bdc1';
    c.fillText(labels[i][j],x+58,y+41);
    c.fillRect(x+41,y+48,34,3);
    const angle=.38,H=.014;
    map(new T.PlaneGeometry(.058,.029).rotateX(-Math.PI/2).rotateY(-Math.PI/2)
      .rotateZ(angle).translate(.359+i*.048-H*Math.sin(angle),1.36+i*.019+H*Math.cos(angle),-.27+j*.083),x,y,116,58);
  }
  const lamp=(x,y,w,h)=>{
    c.fillStyle='#0f222b';c.fillRect(x,y,w,h);
    c.fillStyle='#28d3bf';c.fillRect(x,y,w,11);
    c.fillStyle='#eefffd';c.font='bold 25px sans-serif';c.direction='rtl';
    c.fillText('נא להצמיד כרטיס',x+w/2,y+h-20);
    c.direction='ltr';c.lineWidth=6;c.strokeStyle='#a3ffea';
    c.beginPath();c.roundRect(x+67,y+43,75,52,7);c.stroke();
    c.fillStyle='#a3ffea';c.fillRect(x+67,y+55,72,9);
    for(let i=0;i<3;i++){
      c.beginPath();c.arc(x+138,y+69,24+i*14,-.79,.79);c.stroke();
    }
  };
  lamp(0,326,244,181);
  map(new T.PlaneGeometry(.165,.125).rotateY(-Math.PI/2).translate(.562,1.46,.36),1,327,242,179);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=low?1:4;
  const plate=new T.Mesh(mergeGeometries(faces),
    new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));
  plate.renderOrder=1;
  return plate;
}
