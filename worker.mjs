import {bx,cy,ext,ln,tor} from './furniture-kits.js?v=142';

// Arieh Elhanani, The Hebrew Worker. The axis of the memorial and of the
// street behind it differ from the rounded register bearing. Scaled to
// the recorded eight metres. Elevation, sections and details estimated
// from Shlomo Roded's PikiWiki photograph of the Eastern Fair, July 2024.
export function worker(){
  const lime=0xf2efe6,stucco=0xebe7dd,granite=0xbca689,steel=0x797b7e;
  const parts=[];
  const cut=(pts,d,colour=lime,z=0)=>parts.push(ext(pts,d,colour).translate(0,0,z));
  const pad=(w,h,d,x,y,z,col)=>parts.push(bx(w,h,d,x,y,z,col));
  const pin=(x,y,z,r,d,c)=>parts.push(cy(r,r,d,0,0,0,c,12).rotateX(Math.PI*.5).translate(x,y,z));
  cut([[-2.38,0],[2.91,0],[2.63,1.33],[-2.35,.74]],1.22,stucco);
  cut([[-2.15,0],[2.43,0],[2.22,.94],[-2.08,.52]],.45,0xe4ded2,.704);
  pad(5,.176,.53,.01,0,1.065,0xdcd5c6);
  pad(4.35,.212,.38,-.02,.18,1.041,granite);
  pad(3.14,.21,.28,-.6,.4,1.011,0xc1ae96);
  // One unbroken, tapering cutout. The interior of the stride is open.
  cut([[-2.35,.715],[-1.06,3.38],[-.53,5.35],[.42,5.93],[.69,5.71],
    [.47,4.34],[.32,4.26],[.22,3.74],[.97,2.74],[1.38,1.15],
    [.67,1.024],[.29,2.35],[-.258,3.12],[-1.37,1.17],[-.858,.879]],.54);
  cut([[.05,4.74],[1.28,5.03],[1.45,6.02],[1.76,6.096],
    [1.76,6.57],[.38,5.94]],.38);
  pin(.37,5.419,-.377,.358,.754,stucco);
  for(const sign of [-1,1]){
    cut([[-.66,4.51],[.11,4.67],[.41,5.732],[-.47,5.361]],.29,stucco,sign*.387);
    for(const x of [-.457,.016])pin(x,4.955+x*.28,sign*.542-.025,.027,.05,0x514e45);
  }
  const theta=.404,cs=Math.cos(theta),sn=Math.sin(theta),x0=.28,y0=5.89;
  function girder(u,v,w,h,d,z,c){
    parts.push(bx(w,h,d,x0+u*cs-v*sn,y0+u*sn+v*cs,z,c,0,0,theta));
  }
  girder(0,0,5.93,.32,.59,0,steel);
  for(const t of [-1,1])girder(0,t*.176,5.96,.085,.795,0,0x9b9da1);
  girder(.965,.302,4.02,.174,.29,0,0xad523a);
  // The small red winged camel above the I-beam.
  const red=0xd92129;
  const motif=(p,d,c)=>cut(p.map(([u,v])=>[x0+u*cs-v*sn,y0+u*sn+v*cs]),d,c);
  motif([[1.89,.372],[2.15,.401],[2.32,.776],[2.13,.696],[1.75,.815],[1.985,.531]],.115,red);
  motif([[2.03,.404],[2.49,.404],[2.84,.755],[2.22,.67]],.086,0xb21720);
  motif([[2.15,.414],[2.51,1.174],[1.847,1.066],[2.115,.713],[1.45,.698]],.065,0xe32b30);
  const glyphs={
    H:'0006 0363 6066',A:'003660 1353',P:'00065665635303',O:'105061655616050110',
    E:'66060060 0353',L:'060060',I:'1060 3036 1666',V:'063066',R:'00065665635303 3360',
    1:'143630 1050',9:'6065551605031363',3:'065665543362615000 3354',4:'5650 460262',
    ה:'066660 0300',ע:'2611316166 00002031',ב:'066660 0070',ר:'065660',י:'063633',
    ל:'08066630',ו:'163630',פ:'06666000 060333'
  };
  // Small raised letters on both sides. Draw strokes in the beam plane.
  const text='HAPOEL HAIVRI 1934 ירבעה לעופה';
  for(const side of [-1,1]){
    const step=5.68/text.length,unit=.0215;
    for(let k=0;k<text.length;k++){
      const mid=(k-(text.length-1)/2)*step;
      for(const stroke of glyphs[text[k]]?.split(' ')||[]){
        for(let i=2;i<stroke.length;i+=2){
          const p=j=>{
            const u=side*(mid+(+stroke[j]-3)*unit),v=(+stroke[j+1]-3.28)*unit;
            return [x0+u*cs-v*sn,y0+u*sn+v*cs,side*.312];
          };
          parts.push(ln(p(i-2),p(i),.017,0xe5e2de,4));
        }
      }
    }
  }
  // Black steel bicycle rack in front of the low steps.
  const iron=0x302f2f,z=1.64;
  for(const x of [-2.51,-.27]){
    parts.push(tor(.328,.018,x,.336,z,iron,'z',23));
    parts.push(ln([x,.336,z],[x+.16,.88,z],.021,iron,6));
    pad(.24,.033,.04,x+.145,.857,z,iron);
  }
  const p=(x,y)=>[x,y,z];
  let last=p(-2.39,.717);
  for(let n=0;n<8;n++){
    const sign=n%2?1:-1,cx=-2.265+n*.249;
    for(let j=0;j<=7;j++){
      const a=Math.PI*j/7;
      const here=p(cx-.1245*Math.cos(a),(sign<0?.302:.717)+.1245*sign*Math.sin(a));
      parts.push(ln(last,here,.019,iron));
      last=here;
    }
  }
  for(const x of [-1.89,-.895])pad(.042,.41,.04,x,.005,z,iron);
  return parts.map(g=>g.rotateY(-11.8*Math.PI/180));
}
