// Routes beyond the interactive traffic simulation. Integer horizontal
// offsets at 1/32 m, native road levels evaluated at display time. Never
// reuse the baked geometry on a different road or clearance survey.
const VERSION=0x54414601, SCALE=32;

export function packArteries(routes,source) {
  const out=[VERSION,source,routes.length];
  for(const {id,kind,points} of routes) {
    if(id<0||id>=0x1000000||kind<0||kind>4||points.length<2)throw Error('Invalid route');
    let x=Math.round(points[0][0]*SCALE),y=Math.round(points[0][1]*SCALE);
    out.push(id|(kind<<24),points.length,x,y);
    for(let i=1;i<points.length;i++){
      const u=Math.round(points[i][0]*SCALE),v=Math.round(points[i][1]*SCALE),dx=u-x,dy=v-y;
      if(!dx&&!dy||Math.abs(dx)>32767||Math.abs(dy)>32767)throw Error('Invalid route delta');
      out.push((dx&65535)|(dy<<16));
      x=u;y=v;
    }
  }
  return new Uint32Array(out);
}

export function readArteries(a,source) {
  if(!a||a.length<3||a[0]!==VERSION||a[1]!==source>>>0||source==null||a[2]>50000)return null;
  const routes=[];
  let p=3;
  for(let j=0;j<a[2];j++){
    if(p+4>a.length)return null;
    const tag=a[p++],kind=tag>>>24,id=tag&0xffffff,n=a[p++];
    if(n<2||n>50000||p+n+1>a.length||kind>4)return null;
    const P=new Float32Array(n*3);
    let x=a[p++]|0,y=a[p++]|0,s=0;
    P[0]=x/SCALE;P[1]=y/SCALE;
    for(let k=3;k<n*3;k+=3){
      const q=a[p++],dx=q<<16>>16,dy=q>>16,h=Math.sqrt(dx*dx+dy*dy)/SCALE;
      if(h<.1||h>128)return null;
      x+=dx;y+=dy;s+=h;
      P[k]=x/SCALE;P[k+1]=y/SCALE;P[k+2]=s;
    }
    if(Math.abs(x)>20000*SCALE||Math.abs(y)>20000*SCALE)return null;
    routes.push({id,kind,P,length:P[P.length-1]});
  }
  return p===a.length?routes:null;
}

export async function loadArteries(release){
  try{
    const r=await fetch('arteries.bin?d='+release,{signal:AbortSignal.timeout(12000)});
    if(!r.ok||!r.body)return null;
    return new Uint32Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }catch{return null;}
}
