// node scripts/build_spiegel.mjs path/to/b513.json [--check]
// Layer 513 records a building minimum, not a terrain measurement.
// Use a constrained robust fit. The lower promenade and structures
// on the sand retain their own level. All beach edges are fixed.
import {readFileSync,writeFileSync} from 'node:fs';
import {X,Y,W,H,C,STEP,rise} from '../spiegel-profile.mjs';
import {broadAt} from '../city-field.mjs';
import {setLevel,level} from '../level.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {k:[kx,ky],origin:[lon,lat]}=read('meta.json');
setLevel(read('coast.json').low);
const base=6.3,source=[];
for(const {geometry,attributes:a} of read(process.argv[2])){
  const ring=geometry?.rings?.[0],z=a.min_height;
  if(!ring||!z||z<1||z>23)continue;
  let x=0,y=0;
  for(const q of ring){x+=(q[0]-lon)*kx;y+=(q[1]-lat)*ky;}
  x/=ring.length;y/=ring.length;
  if(x<X-75||x>X+W*C+75||y<Y-75||y>Y+H*C+75||level(x,y)<-.01)continue;
  source.push({x,y,z:z-base,id:a.oid_mivne});
}
// Boundary read from coast.low and the park path in the local municipal
// orthophoto. South of the park the promenade turns around the marina,
// so use the upper roadside rather than the western rim of the harbour.
const foot=[
  [-416,-2303],[-292,-2289],[-198,-2255],[-119,-2224],[-67,-2239],
  [-17,-2267],[0,-2268],[40,-2262],[80,-2256],[120,-2252],[160,-2242],
  [200,-2230],[240,-2218],[280,-2208],[320,-2202],[360,-2196],
  [400,-2188],[440,-2164],[480,-2144],[520,-2120],[560,-2112],
  [600,-2102],[640,-2104],[680,-2086],[720,-2074],[760,-2050]
];
function shore(y){
  const i=foot.findIndex(([v])=>v>y);
  if(i===0)return foot[0][1];
  if(i<0)return foot.at(-1)[1];
  const [a,b]=foot[i-1],[c,d]=foot[i];
  return b+(d-b)*(y-a)/(c-a);
}
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t);
function fit(holdout){
  const sites=source.filter(s=>!holdout||s.id%7);
  const raw=new Float64Array(W*H);
  for(let i=2;i<W-2;i++)for(let j=2;j<H-2;j++){
    const x=X+C*i,y=Y+C*j;
    let west=-3000;
    for(let d=-24;d<=24;d+=3)west=Math.max(west,shore(y+d));
    if(x<west+24||level(x,y)<-.01)continue;
    const samples=[];
    for(const s of sites){
      const d=(x-s.x)**2+(y-s.y)**2;
      if(d<255**2&&s.x>shore(s.y)+18)samples.push({d,z:s.z});
    }
    if(!samples.length)continue;
    samples.sort((a,b)=>a.d-b.d);
    const centre=samples.slice(0,17).map(s=>s.z).sort((a,b)=>a-b);
    const med=centre[centre.length>>1];
    let n=0,w=0;
    for(const s of samples.slice(0,50)){
      const r=(s.z-med)/3.3;
      if(Math.abs(r)>2.1)continue;
      const k=Math.exp(-s.d/(85*85))/(1+r*r);
      n+=k*s.z;w+=k;
    }
    const h=n/w;
    const taper=smooth((x-west-17)/45)*smooth((y-Y-25)/164)*smooth((Y+(H-1)*C-y-26)/146)*
      smooth((X+(W-1)*C-x-32)/228);
    raw[i+j*W]=taper*Math.max(0,h-broadAt(x,y));
  }
  // Refuse a knot with an unsupported grade. Spread the transition over
  // several rows so a turning path does not introduce a cross-slope seam.
  for(let t=0;t<5;t++){
    const prev=raw.slice();
    for(let k=W;k<raw.length-W;k++){
      if(!prev[k])continue;
      const side=[prev[k+1],prev[k-1],prev[k+W],prev[k-W]];
      raw[k]=Math.min(.71*prev[k]+.0725*side.reduce((v,p)=>p+v,0),Math.min(...side)+4.75);
    }
  }
  return Uint8Array.from(raw,x=>Math.min(255,Math.round(x/STEP)));
}
function validation(){
  const q=fit(true),before=[],after=[];
  for(const {x,y,z,id} of source){
    if(id%7||x> -1840||x<shore(y)+46||y< -244||y>542)continue;
    const h=broadAt(x,y);
    before.push(Math.abs(h-z));after.push(Math.abs(h+rise(q,x,y)-z));
  }
  const errors=a=>{
    a.sort((x,y)=>x-y);
    return [.5,.9].map(p=>a[Math.floor(p*a.length)].toFixed(2));
  };
  console.log('Independent check of',before.length,'building foundations (median, P90 m):',errors(before),errors(after));
}
validation();
const q=fit(false);
const content='// GIS 513 residual relief, 16 m knots. See scripts/build_spiegel.mjs.\n'+
  'export const values="'+Buffer.from(q).toString('base64')+'";\n';
const file=new URL('../spiegel-grid.mjs',import.meta.url);
console.log(source.length,'observations,',q.filter(n=>n>0).length,'positive corrections, max',Math.max(...q)*STEP);
if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==content)throw Error('Rebuild spiegel-grid.mjs');
}else writeFileSync(file,content);
