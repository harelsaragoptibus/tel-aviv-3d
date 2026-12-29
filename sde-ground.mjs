import {gradedStreets} from './sde-survey.mjs?v=142';
import {publicGround,roadBase} from './plaza-surface.mjs?v=142';

export const airportPlots=new Set([2936,4618,3382,4908]);
// Gnd tiles preserve the long-removed aeroplane stands as separate
// asphalt and paving codes. Clear the old classification under the
// current work plots, both for the texture and for the walk/park tests.
// Do not touch the orientation rows below the fine classification.
export function airfieldMask(areas){
  const shapes=[];
  for(const i of airportPlots){
    const a=areas[i];if(a?.k!=='construction')continue;
    const p=a.r[0];
    const x=[],y=[];
    for(let j=0;j<p.length;j+=2){x.push(p[j]);y.push(p[j+1]);}
    shapes.push([p,Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]);
  }
  return (classes,x0,top,n,metres)=>{
    const pixel=metres/n,cut=[];
    for(const [p,xm,ym,xM,yM] of shapes){
      if(xM<=x0||xm>=x0+metres||yM<=top-metres||ym>=top)continue;
      const start=Math.max(0,Math.floor((top-yM)/pixel));
      const stop=Math.min(n,Math.ceil((top-ym)/pixel));
      for(let v=start;v<stop;v++){
        const y=top-(v+.5)*pixel;
        cut.length=0;
        for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
          if((p[i+1]>y)===(p[j+1]>y))continue;
          const x=p[i]+(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1]);
          cut.push(Math.max(0,Math.min(n,Math.ceil((x-x0)/pixel-.5))));
        }
        cut.sort((a,b)=>a-b);
        for(let h=1;h<cut.length;h+=2)classes.fill(0,v*n+cut[h-1],v*n+cut[h]);
      }
    }
  };
}

export function roadbeds(){
  // Bed widths and working shoulders are estimates. The centrelines are
  // the mapped unfinished carriageways. Clip them to the part under work,
  // without extending either Ibn Gabirol lane over the Yarkon.
  const edge=[],gravel=[];
  for(const [id,kind,path] of gradedStreets){
    const r=kind==='secondary'?4.93:kind==='tertiary'?4.05:3.579;
    const width=kind==='secondary'?3.045:1.66;
    const south=id===1436869046||id===1436869050?1666:kind==='secondary'?1819:1830;
    const north=kind==='secondary'?3444:3415;
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[u,v]=path[i],dx=u-x,dy=v-y,h=Math.hypot(dx,dy);
      if(!h||Math.min(y,v)>=north||Math.max(y,v)<=south)continue;
      let a=0,b=1;
      if(dy){
        const f=(south-y)/dy,g=(north-y)/dy;
        a=Math.max(a,Math.min(f,g));b=Math.min(b,Math.max(f,g));
      }
      if(b<=a)continue;
      // The same material covers each join. A small overlap prevents
      // narrow wedges of fill showing through around bends.
      const rect=(d,l)=>[a-l/h,b+l/h].flatMap((t,j)=>{
        const w=j?-d:d;
        return [x+dx*t+w*dy/h,y+dy*t-w*dx/h,x+dx*t-w*dy/h,y+dy*t+w*dx/h];
      });
      edge.push(rect(r+width,1.97));gravel.push(rect(r,.98));
    }
  }
  return {edge,gravel};
}

// The airport pavement silhouettes in the aerial colour atlas predate
// the ongoing excavation. Keep the actual graded perimeter, no overlay
// of old aircraft stands. Working tracks have no routing semantics.
const fill={id:'airfield',body:`
  float macroscopic=smoothstep(.068,.412,length(fwidth(p)));
  diffuseColor.rgb/=mix(vec3(1.),clamp(det,vec3(.455),vec3(1.87)),macroscopic);
  vec2 yardUV=vec2(p.x+974.,-p.y-2680.);
  vec2 tileUV=mat2(.978,.207,-.207,.978)*yardUV;
  float faceSand=sN(yardUV*.027+10.)*.61+sN(yardUV*.064)*.39;
  float zone=sN(tileUV*.011);
  float patchWeight=smoothstep(.32,.65,zone);
  float bay=mix(sN(tileUV*vec2(.12,.022)),sN(tileUV*vec2(.037,.209)),patchWeight)-.43;
  float lay=sin(tileUV.x*2.19+sN(yardUV*.076)*2.3);
  float layer=1.-smoothstep(.18,.71,fwidth(tileUV.x));
  float arch=tileUV.x+.003*tileUV.y+1.27*sin(tileUV.y*.031)+6.*sN(tileUV*.0067);
  float pass=floor((arch+21.)/42.);
  float trampling=abs(abs((arch-42.*pass)-(.7+2.78*sH(vec2(pass,11.))))-1.14);
  float track=1.-smoothstep(.175,.475,trampling);
  float wheelFade=smoothstep(.27,.57,sN(yardUV*.039)+.066*sN(tileUV*.113));
  float crossLane=abs(abs(tileUV.y-62.*floor((tileUV.y+31.)/62.)+2.66*sin(tileUV.x*.044)-10.*zone)-1.24);
  float crossing=(1.-smoothstep(.184,.574,crossLane))*(1.-smoothstep(.28,.76,fwidth(tileUV.y)));
  float skids=mix(track*layer,crossing,patchWeight)*wheelFade*(.19+.25*sN(yardUV*.232));
  float topsoil=smoothstep(.28,.694,faceSand+.18*bay);
  float bare=smoothstep(.28,.712,sN(p*.0097)+.17*(faceSand-.5));
  float granules=(sH(floor(yardUV*21.))-.49)*sAA(yardUV*21.);
  diffuseColor.rgb*=mix(vec3(.775,.686,.622),vec3(1.08,1.034,.936),topsoil);
  diffuseColor.rgb*=mix(vec3(.843,.839,.808),vec3(1.05,1.036,1.004),bare);
  float verge=smoothstep(.68,.98,sN(p*.024)+.166*sN(p*.248)+.056*granules);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.108,.113,.044),verge*(1.-.75*bare));
  vec2 working=tileUV+4.37*zone+.38*sin(tileUV.yx*.14);
  float scrapes=sN(working*vec2(.163,1.021))-.5;
  float cut=sN(tileUV*.078)+.21*scrapes;
  float drySoil=smoothstep(.34,.53,cut);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.802,.892,.994),1.-drySoil);
  diffuseColor.rgb*=.906+.08*bay+.018*lay*layer-skids+.423*granules+.323*scrapes;
  sNr.z=.871-.121*topsoil-.24*uWet;
  sNr.xy+=vec2(.041*lay*layer,granules*.147);
`};

export function airfield(ctx){
  const {edge,gravel}=roadbeds(),plots=[];
  for(const i of airportPlots){
    const a=ctx.areas[i];
    if(a?.k==='construction')plots.push(a.r[0]);
  }
  publicGround(ctx,plots,ctx.SURF.gravel,0xab9076,fill,.086,'Sde Dov / cut and fill');
  publicGround(ctx,edge,ctx.SURF.yard,0x946e52,roadBase,.091,'Sde Dov / graded margins');
  publicGround(ctx,gravel,ctx.SURF.gravel,0xa4957d,roadBase,.093,'Sde Dov / street foundations');
}
