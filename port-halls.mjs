import {surfaceWeather} from './daylight.mjs?v=142';
import * as THREE from 'three';
import {boxOf,area,edgeD,inPoly,hs} from './roof-layout.mjs?v=142';

// Tel Aviv Port, not Jaffa Port. Indexed by the original building table.
// [id, reported peak m, rise m, ridge bearing from east CCW, clerestory].
// Heights from municipal Simplex. A zero uses the existing survey height.
// The eaves and roof divisions are estimates from the orthophoto. Aerial
// service areas are much easier to identify than the individual machines.
export const halls=[
  [19894,9.39,2.89,-17],[16732,5.78,0],
  [20035,8.46,2.72,-13],[40372,5.07,1.24,-12],[16733,10.14,0],
  [16753,8.25,0],[16751,11.90,3.12,78,true],[14049,6.52,0],
  [14765,5.7,0],[41532,12.84,3.64,78,true],[33631,11.55,2.86,24],
  [14766,7.49,1.47,23],[19391,7.88,0],[14677,11.46,3.28,71],
  [15318,6.97,0],[20034,0,0],[41533,8.97,2.33,62],[19436,8.59,2.01,132],
  [14048,6.31,0],[17015,7.14,1.43,64],[15232,7.1,1.32,22],
  [42045,7.22,2.02,80],[17016,8.13,2.5,80],[14679,7.1,0],
  [33629,7.87,2.28,80],[15577,9.23,2.77,80],[17017,7.53,0],
  [20822,5.95,1.66,71],[20255,5.51,1.42,71],[17012,8,2.47,66],
  [42013,4.03,0],[20253,5.09,0],[17020,10.44,0],[33611,10.25,0],
];
export function portBlocks(list,solid){
  let count=0;
  for(const [id,peak,rise,direction,strip] of halls){
    const b=list[id];
    if(!b?.pts || b.lm || b.hidden || b.onRoad)continue;
    const height=peak||b.h;
    // Flat service decks sit below their vents and stair covers.
    const eave=height-(rise||Math.min(1.86,height*.206));
    b.portRoof={eave,rise,direction,strip:!!strip,peak:height};
    b.h=height;
    b.lm='Port hangar';
    b.vols=[{pts:b.pts,y0:0,y1:eave,variant:solid,tint:[233,231,225],wrap:true}];
    count++;
  }
  return count;
}
function axes(P,direction){
  if(direction==null)return boxOf(P);
  const a=direction*Math.PI/180,ux=Math.cos(a),uy=Math.sin(a);
  const u=P.map(([x,y])=>x*ux+y*uy),v=P.map(([x,y])=>y*ux-x*uy);
  const m=(Math.max(...u)+Math.min(...u))/2,n=(Math.max(...v)+Math.min(...v))/2;
  return {x:ux*m-uy*n,y:uy*m+ux*n,ux,uy,hu:Math.max(...u)-m,hv:Math.max(...v)-n};
}
function side(P,sign){
  const out=[];
  for(let i=0;i<P.length;i++){
    const a=P[i],b=P[(i+1)%P.length];
    if(a[1]*sign>=0)out.push(a);
    if(a[1]*b[1]<0){
      const t=a[1]/(a[1]-b[1]);
      out.push([a[0]+t*(b[0]-a[0]),0]);
    }
  }
  return out;
}

// A roof follows even the notches in the eaves. Split the surveyed
// triangles on the ridge so none can interpolate directly between the
// two low edges or cover an adjoining shed. This also handles courtyards.
export function hallProfile(b){
  const P=area(b.pts)<0?b.pts.slice().reverse():b.pts,roof=b.portRoof;
  const {x,y,ux,uy,hu,hv}=axes(P,roof.direction);
  const xy=(u,v)=>[x+ux*u-uy*v,y+uy*u+ux*v];
  const local=([a,d])=>[(a-x)*ux+(d-y)*uy,(d-y)*ux-(a-x)*uy];
  const pts=P.map(local),base=roof.eave+.104;
  const pitch=Math.max(0,roof.rise-.104);
  const z=v=>base+pitch*Math.max(0,1-Math.abs(v)/hv);
  const triangles=[],edges=[];
  const T=THREE.ShapeUtils.triangulateShape(pts.map(p=>new THREE.Vector2(...p)),[]);
  function fan(pts){
    for(let j=1;j+1<pts.length;j++)triangles.push([pts[0],pts[j],pts[j+1]]);
  }
  for(const t of T){
    const p=t.map(i=>pts[i]);
    if(!pitch)fan(p);
    else for(const sign of [-1,1])fan(side(p,sign));
  }
  for(let i=0;i<pts.length;i++){
    const a=pts[i],c=pts[(i+1)%pts.length];
    if(pitch && a[1]*c[1]<0){
      const h=[a[0]+(c[0]-a[0])*a[1]/(a[1]-c[1]),0];
      edges.push([a,h],[h,c]);
    }else edges.push([a,c]);
  }
  // Intersection intervals along the ridge. Some footprints have open
  // service courts or smaller wings whose ridge ends at an inside wall.
  const runs=[];
  if(pitch){
    const cross=[];
    for(let i=0;i<pts.length;i++){
      const a=pts[i],c=pts[(i+1)%pts.length];
      if((a[1]>0)!==(c[1]>0))cross.push(a[0]+(c[0]-a[0])*a[1]/(a[1]-c[1]));
    }
    cross.sort((a,b)=>a-b);
    for(let i=0;i+1<cross.length;i+=2)if(cross[i+1]-cross[i]>.2)runs.push([cross[i],cross[i+1]]);
  }
  return {xy,z,hu,hv,pts,triangles,edges,runs,yaw:Math.atan2(uy,ux)*180/Math.PI};
}

// The old market halls have a narrow strip of clerestory glazing at the
// top. Side rails and mullions stand on both slopes over the wall line.
function lantern(f,run,kit,glass,low){
  const [l,r]=run;
  const a=l+1.36,b=r-1.36,w=Math.min(1.6,f.hv*.11);
  if(b-a<5)return;
  const h=f.z(0)+.42,bottom=f.z(w)-.04;
  const p=(u,v,z)=>[...f.xy(u,v),z];
  const colour=glass.col('#70828a');
  for(const sign of [-1,1]){
    const v=w*sign;
    glass.quad(p(a,v,bottom),p(b,v,bottom),p(b,v,h),p(a,v,h),colour);
    kit.bar(p(a,v,h-.042),p(b,v,h-.042),.12,.087,'#667173');
    kit.bar(p(a,v,bottom),p(b,v,bottom),.18,.104,'#848f90');
    if(!low){
      const n=Math.ceil((b-a)/1.9);
      for(let k=0;k<=n;k++)kit.box(...f.xy(a+(b-a)*k/n,v),bottom,.054,.13,h-bottom,f.yaw,'#616f74');
    }
  }
  for(const u of [a,b])kit.bar(p(u,-w,bottom),p(u,w,bottom),.16,h-bottom,'#a6a89e');
  kit.box(...f.xy((a+b)/2,0),h,b-a+.28,2*w+.42,.135,f.yaw,'#d1d1c8',{under:true});
}

// A continuous opening for the plant down the long axis of the two
// service courts on the north quay. Match units to the clear spans of
// each slab, never bridge the notch at the back of 33611.
function services(f,id,peak,kit,low){
  const {xy,z,hu,hv,pts,yaw}=f;
  const base=z(0),room=peak-base;
  const big=id===17020||id===33611;
  const clear=(u,v,d)=>inPoly(u,v,pts)&&edgeD(u,v,pts)>d;
  const box=(u,v,b,w,d,h,c)=>kit.box(...xy(u,v),base+b,w,d,h,yaw,c);
  const tone=['#b8b7aa','#b3b8b5','#cbc7bc','#939894'][id%4];
  const hasLift=hu>9 && hv>5;
  let housing=false;
  const shift=((hs(id,10)-.5)*.68)*hv;
  for(let u=-hu+3.7;u<hu-2.8;u+=5.8){
    const span=big?2:0;
    for(let k=-span;k<=span;k++){
      const v=big?k*4.4:shift;
      if(!clear(u,v,3.1))continue;
      if(hasLift&&!housing){
        box(u,v,.008,4.65,3.44,room-.17,tone);
        box(u,v,room-.18,4.94,3.74,.18,'#c0bfb7');
        if(!low){
          box(u,v-1.744,.01,1.04,.1,room-.32,'#74746d');
          box(u,v+1.748,room*.36,3.61,.11,.55,'#4b5350');
        }
        housing=true;
        continue;
      }
      if(hs(id+u,v)<(big?.31:.25))continue;
      const h=.58+.23*hs(u+id,40),d=big?2.46:1.38,n=big?3:2,w=d*.89;
      box(u,v,.013,w*n*.61+.24,d+.13,.2,'#585c58');
      box(u,v,.205,w*n*.61,d,h,tone);
      if(!low){
        const len=w*n*.61;
        for(const s of [-1,1]){
          box(u,v+s*(d*.5+.023),.3,len-.19,.09,h-.19,'#606866');
          box(u,v+s*(d*.5+.048),.3+h*.32,len-.19,.081,.053,'#9ea299');
        }
        for(let j=0;j<n;j++){
          const [x,y]=xy(u+(j-(n-1)*.5)*w*.57,v);
          const r=w*.244;
          kit.cyl(x,y,base+h+.2,base+h+.276,r,r,'#525e5e',9);
          kit.cyl(x,y,base+h+.26,base+h+.31,r*.25,r*.19,'#9ca79e',6);
        }
      }
    }
  }
}

// Three batches for the whole port. The roofing UV unit is one metre.
export function portDetails({list,Kit,roofC,lowq}){
  const sheet=new Kit(),frame=new Kit(),glass=new Kit(),uv=[];
  for(const [id] of halls){
    const b=list[id],r=b?.portRoof;
    if(!r || b.lm!=='Port hangar' || !b.vols?.length)continue;
    const f=hallProfile(b),{xy,z,triangles,edges,runs}=f;
    const base=r.eave-.035,off=4*id;
    const zinc=new THREE.Color('#afafa7');
    const tone=roofC[off+3]!==255?
      new THREE.Color().setRGB(roofC[off]/255,roofC[off+1]/255,roofC[off+2]/255,THREE.SRGBColorSpace).lerp(zinc,.16):zinc;
    const phase=hs(id,1)*16;
    const scale=Math.hypot(1,(r.rise-.104)/f.hv);
    for(const tri of triangles){
      const pts=tri.map(([u,v])=>[...xy(u,v),z(v)]);
      sheet.tri(...pts,tone.toArray());
      for(const [u,v] of tri)uv.push(u+phase,v*scale);
    }
    const colour=frame.col(['#c9cbc6','#cac7bc','#adb5b2','#b7bebc'][id%4]);
    for(const [a,c] of edges){
      const p=xy(...a),q=xy(...c),h=z(a[1]),k=z(c[1]);
      frame.quad([...p,base],[...q,base],[...q,k],[...p,h],colour);
      if(!lowq||!r.rise){
        const profile=r.rise?[.12,.19]:[.21,.37];
        frame.bar([...p,h-.09],[...q,k-.09],...profile,'#889090');
      }
    }
    for(const [a,c] of runs){
      if(r.strip)lantern(f,[a,c],frame,glass,lowq);
      else frame.bar([...xy(a,0),z(0)-.05],[...xy(c,0),z(0)-.05],.38,.156,'#b2b6b2');
    }
    if(id===15318)fairRow(b,frame,glass,lowq);
    if(!r.rise)services(f,id,r.peak,frame,lowq);
  }
  const g=sheet.geometry();
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return [g,frame.geometry(),glass.geometry()];
}



// Raised ribs drain across the pitch. Filter both the crown and the
// seams by screen footprint so distant roof sheets don't shimmer.
export function portFinish(mat,low){
  const key=mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey=()=>key()+'|port-sheets'+(low?'L':'H');
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uPortWet=surfaceWeather.uWet;
    sh.vertexShader='varying vec2 vSheet;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSheet=uv;');
    sh.fragmentShader='varying vec2 vSheet;\nuniform float uPortWet;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 cover=max(fwidth(vSheet),vec2(.001));
        float rib=(1.-smoothstep(.042,.147,cover.x))*cos(vSheet.x*26.737);
        vec2 seam=vec2(.94,3.56);
        vec2 delta=abs(fract(vSheet/seam+.5)-.5)*seam;
        vec2 lap=1.-smoothstep(vec2(0.),cover+.033,delta);
        lap*=.036/(.036+cover)*(1.-smoothstep(.15*seam,.6*seam,cover));
        vec2 panel=floor(vSheet/seam);
        float sheetVar=fract(52.982*fract(dot(panel,vec2(.06711,.005837))))-.5;
        float broad=sin(vSheet.y*.43+sin(vSheet.x*.21))*sin(vSheet.x*.49);
        float fade=1.-smoothstep(.42,1.52,max(cover.x,cover.y));
        diffuseColor.rgb*=1.+.049*rib-.34*(lap.x+lap.y)+.091*sheetVar*fade+.038*broad;
        diffuseColor.rgb*=1.-.095*uPortWet;
      `);
    if(low)return;
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor+.054*broad,.24,uPortWet);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float emboss=.008*rib+.017*lap.x+.012*lap.y;
        vec3 dp=-dFdx(vViewPosition),dq=-dFdy(vViewPosition);
        vec3 ts=cross(dq,normal),bs=cross(normal,dp);
        float detSheet=dot(dp,ts);
        normal=normalize(normal-(ts*dFdx(emboss)+bs*dFdy(emboss))*sign(detSheet)/max(abs(detSheet),1.e-9));
      `);
  };
  return mat;
}

// The old fair's shop row beside The Hebrew Worker. Keep the door face
// clear below each retractable awning. The wall line is the surveyed one.
function fairRow(b,k,glass,low){
  const a=b.pts.find(p=>p[0]===-1707.25),c=b.pts.find(p=>p[0]===-1679);
  if(!a||!c)return;
  const dx=c[0]-a[0],dy=c[1]-a[1],length=Math.hypot(dx,dy),n=6,s=length/n;
  const xy=(u,v,h)=>[a[0]+(dx*u+dy*v)/length,a[1]+(dy*u-dx*v)/length,h];
  const deg=Math.atan2(dy,dx)*180/Math.PI;
  const element=(u,v,z,w,d,h,c)=>k.box(...xy(u,v,z),w,d,h,deg,c,{under:true});
  const plaster='#eae7db',cap='#c7c7bf',soot='#393734';
  const top=b.portRoof.eave+.05;
  element(length/2,.068,3.05,length,.18,top-3.05,plaster);
  element(length/2,.138,top-.16,length+.15,.27,.22,cap);
  for(let i=0;i<=n;i++){
    const l=i*s,m=l+s*.5;
    element(l,.102,.012,.318,.34,top-.16,plaster);
    if(!low && (i===0||i===n||i===2||i===4)){
      element(l,.273,.04,.112,.125,top-.108,'#949b9c');
      for(const z of [.68,2.47,4.695])element(l,.28,z,.16,.16,.036,'#626567');
    }
    if(i===n)break;
    const w=s-.55;
    // Shallow slope, return at the outer hem and triangular stays.
    k.quad(xy(m-w/2,.14,3.86),xy(m+w/2,.14,3.86),xy(m+w/2,1.43,3.36),xy(m-w/2,1.43,3.36),k.col(soot));
    element(m,1.443,3.139,w,.055,.23,'#2a2826');
    if(!low)for(const u of [m-w/2+.04,m+w/2-.04]){
      k.bar(xy(u,.158,2.86),xy(u,1.42,3.28),.045,.053,soot);
      k.bar(xy(u,.164,3.79),xy(u,1.42,3.31),.061,.069,'#514b42');
    }
    element(m,.063,0,s-.32,.138,.25,cap);
    const pane=glass.col(i%2?'#394449':'#3e494f');
    glass.quad(xy(l+.16,.103,.24),xy(l+s-.16,.103,.24),xy(l+s-.16,.103,3.13),xy(l+.16,.103,3.13),pane);
    for(const u of [m-.666,m+.666])element(u,.126,.1,.086,.098,2.99,soot);
    element(m,.121,2.49,s-.23,.105,.094,soot);
    if(!low){
      element(m,.122,.245,.039,.124,2.25,'#646869');
      element(m-.14,.192,1.03,.038,.085,.46,'#a8a7a0');
      element(m+.14,.192,1.03,.038,.085,.46,'#a8a7a0');
      element(m,.212,.005,1.46,.44,.08,'#aeaa9a');
    }
  }
}
