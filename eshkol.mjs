import * as T from 'three';
import {ParkKit} from './luna-kit.mjs?v=143';
import {mark,frame,jib,stock} from './site-frame.mjs?v=143';
import {sites,heading,fieldXY} from './eshkol-plan.mjs?v=143';
import {crawler,tipper} from './site-plant.mjs?v=143';

const tan=0xa1825c,concrete=0xaba497,dust=0x8b755c,sheet=0xd5d3c8;
const blue=0x567987,rust=0x734b3a,iron=0x615d54,yellow=0xd59831;

function perimeter(path,fn){
  for(let j=0;j<path.length;j++){
    const [u,v]=path[j],[a,b]=path[(j+1)%path.length];
    const l=Math.hypot(a-u,b-v),ang=heading+Math.atan2(v-b,a-u);
    const at=(t,h,o=0)=>mark(u+(a-u)*t/l-(b-v)*o/l,v+(b-v)*t/l+(a-u)*o/l,h);
    fn(at,l,ang,j);
  }
}
function enclose(k,zone,low) {
  // The gates face a real road. An extra rail covers the gate aperture.
  const gate=zone.lot===107?1:0;
  k.lift=0;
  perimeter(zone.fence,(at,l,a,j)=>{
    const n=Math.max(1,Math.ceil(l/(low?10.2:4.86))),w=l/n;
    for(let m=0;m<n;m++){
      const entry=j===gate&&Math.abs((m+.5)*w-l*(zone.lot===107?.76:.36))<4.26;
      const x=(m+.5)*w;
      const c=entry?iron:m%11<3?blue:sheet;
      k.panel(at(x,-.057),w+.02,2.43,a,c);
      if(!low){
        k.slab(at(m*w,-.101),.103,2.568,.146,a,iron);
        k.panel(at(x,.402,-.026),w,.3,a,m%7?blue:yellow);
        if(m%7===0){
          k.panel(at(x,1.18,-.028),1.017,.739,a,sheet);
          k.panel(at(x,1.74,-.044),.952,.146,a,rust);
        }
      }
    }
    k.slab(at(l/2,2.31),l+.04,.102,.15,a,concrete);
    k.slab(at(l/2,-.13),l,.453,.38,a,iron);
  });
}

function foundations(k,floor,zone,h0,hillAt,low){
  if(!zone.pit)return;
  const {pit,bottom:h}=zone;
  k.lift=h0;floor.lift=h0;
  const at=(i,y)=>mark(...pit[i],y);
  for(let j=2;j<pit.length;j++)floor.face(at(0,h),at(j-1,h),at(j,h),null,zone.lot===107?tan:concrete);
  // Walls have a level foot and follow the local grade at their heads.
  // Split long runs so the narrow coping cannot separate from the soil.
  perimeter(pit,(pt,l,a,j)=>{
    const gap=zone.ramp&&j===1;
    const a0=gap?zone.ramp[3]-pit[1][1]:l,b0=gap?zone.ramp[1]-pit[1][1]:l;
    const n=Math.ceil(l/(low?9.98:2.85));
    const top=t=>{
      const p=pt(t,0);
      return hillAt(p.x,-p.z)-h0+.07;
    };
    const part=(x,y)=>{
      if(y<=x)return;
      k.face(pt(x,h),pt(y,h),pt(y,top(y)),pt(x,top(x)),dust);
      k.lift=0;
      k.slab(pt((x+y)/2,-.181),y-x+.038,.553,.593,a,concrete);
      if(!low){
        k.slab(pt(x,.251),.069,1.143,.069,a,yellow);
        k.slab(pt((x+y)/2,1.311),y-x+.042,.081,.082,a,yellow);
      }
      k.lift=h0;
      if(!low){
        k.slab(pt(x,h,.064),.176,top(x)-h+.025,.172,a,concrete);
        for(let z=h+1.51;z<-.611;z+=2.86){
          k.slab(pt((x+y)/2,z,.161),y-x+.041,.267,.166,a,rust);
          k.slab(pt(x+.3,z-.047,.257),.368,.367,.096,a,iron);
        }
      }
    };
    for(let i=0;i<n;i++){
      let x=i*l/n,y=(i+1)*l/n;
      part(x,Math.min(a0,y));
      if(gap)part(Math.max(b0,x),y);
    }
  });
  if(zone.ramp){
    const [x0,y0,x1,y1]=zone.ramp;
    const top=hillAt(...fieldXY(x0,(y0+y1)*.5))-h0+.014;
    floor.face(mark(x0,y0,top),mark(x0,y1,top),mark(x1,y1,h),mark(x1,y0,h),0x927956);
    for(const v of [y0,y1]){
      k.face(mark(x0,v,top),mark(x1,v,h),mark(x0,v,h),null,dust);
      k.tube(mark(x0,v,top+.064),mark(x1,v,h+.064),.123,concrete,4);
    }
    const [ex,ey]=fieldXY(-84,-57);
    crawler(k,ex,-ey,h,heading,low);
    const [tx,ty]=fieldXY(-48,-66);
    tipper(k,tx,-ty,h,heading+.087,low);
    for(let j=0;j<8;j++)k.tube(mark(-97,-61-j*.65,h+.313),mark(-104,-61-j*.65,h+.313),.309,rust,low?4:7,.309,true);
  }
}
function office(k,x,y,low,h=0){
  const box=stock(k);
  box(x,y,h-.076,9.85,3.17,2.739,sheet);
  box(x,y,h+2.633,10.124,3.45,.177,blue);
  for(const s of [-1,1]){
    for(const r of [-3.49,-.98,1.499]){
      k.panel(mark(x+r,y+s*1.598,h+1.211),1.61,1.131,heading,0x324857);
      if(!low)k.panel(mark(x+r,y+s*1.619,h+1.205),.048,1.143,heading,sheet);
    }
    k.panel(mark(x+3.929,y+s*1.603,h+.093),1,2.13,heading,blue);
  }
}
function assembly(k,zone,low){
  const box=stock(k);
  if(zone.lot===109){
    // The permit holds the core and initial slab. A perimeter project
    // screen caps the exposed storeys seen in the November photograph.
    frame(k,31.92,27.21,0,22.18,20.45,26,low,true);
    frame(k,31.733,51.01,0,24.24,23.641,4,low);
    frame(k,61.59,29.863,0,32.62,22.447,5,low);
    frame(k,77.17,53.15,0,20.66,21.224,3,low);
    jib(k,18.342,33.29,0,94.4,-2.846,20.3,11.86,low,0x477565);
    jib(k,40.2,14.51,0,91.33,-.12,23.3,14.6,low);
    jib(k,56.61,43.552,0,31.8,-1.19,22.88,15.4,low);
    for(let i=0;i<3;i++)office(k,50.08+i*5.1,54.18+(i%2)*5.2,low);
  }else if(zone.lot===111){
    const base=zone.bottom;
    frame(k,-43.43,39.71,base,27.54,26.29,5,low,true);
    frame(k,-66.484,60.616,base,10.52,65.93,2,low);
    frame(k,-36.674,88.13,base,22.773,52.517,2,low);
    frame(k,-51.342,121.338,base,31.44,12.564,2,low);
    jib(k,-26.504,33.578,base,33.092,.194,18.1,17.02,low);
    jib(k,-55.242,72.158,base,39.3,1.71,26.19,12.77,low);
    jib(k,-53.916,108.204,base,26.65,-1.24,21.18,12.12,low);
    for(let j=0;j<5;j++)office(k,-63.62,99.51+j*3.51,low,base);
  }else if(zone.lot===101){
    const base=zone.bottom;
    frame(k,213.117,-216.08,base,23.017,23.582,6,low,true);
    frame(k,189.702,-220.842,base,17.11,28.24,3,low);
    frame(k,200.256,-241.75,base,38.1,10.671,2,low);
    jib(k,199.91,-232.791,base,35.7,2.08,23.21,17.89,low);
    jib(k,219.03,-233.269,base,30.34,.18,23.65,14.91,low);
  }else if(zone.lot===103){
    const base=zone.bottom;
    frame(k,-98.42,-218.468,base,25.69,23.15,2,low);
    frame(k,-85.52,-254.426,base,53.28,15.247,1,low);
    jib(k,-81.45,-235.026,base,26.32,-1.967,17.842,21.34,low);
    const [x,y]=fieldXY(-69.92,-218.57);
    crawler(k,x,-y,base,heading+.6,low,true);
    for(let i=0;i<8;i++)box(-78+i*2.7,-208,base,.68,.58,2.6,concrete);
  }
}
export function buildEshkol(options){
  const {world,lowq,hillAt,Lit,grain,LAYER}=options;
  const mat=grain(new Lit({vertexColors:true,side:T.DoubleSide,roughness:.66,metalness:.085}),LAYER.concrete,3.14,.471);
  mat.defines={...mat.defines,SK_OFF:1};
  const counts=[];
  const grading=new ParkKit();
  // Separate site meshes let the ordinary camera frustum and shadow
  // budget reject the tall southern frame independently from the pits.
  for(const zone of sites){
    const k=new ParkKit();
    const centre=zone.fence.reduce((p,q)=>p.map((v,j)=>v+q[j]/zone.fence.length),[0,0]);
    const lift=hillAt(...fieldXY(...centre))||.0001;
    enclose(k,zone,lowq);
    foundations(k,zone.lot===107?grading:k,zone,lift,hillAt,lowq);
    k.lift=lift;
    const start=k.lifts.length;
    assembly(k,zone,lowq);
    if(!zone.pit){
      // Close the skirting against the downhill side of this platform.
      for(let i=start;i<k.lifts.length;i++){
        if(k.vertices[3*i+1]<.052)k.vertices[3*i+1]=Math.min(k.vertices[3*i+1],hillAt(k.vertices[3*i],-k.vertices[3*i+2])-lift-.093);
      }
    }
    const g=k.geometry(),m=new T.Mesh(g,mat);
    m.name='Eshkol / works '+zone.lot;
    m.userData.noPhoto=true;m.raycast=()=>{};
    m.castShadow=!lowq;m.receiveShadow=true;
    world.add(m);counts.push(g.index.count/3);
  }
  const floor=groundLayer(grading,options);
  world.add(floor);counts[sites.findIndex(s=>s.lot===107)]+=floor.geometry.index.count/3;
  return counts;
}

// The sloped haul road and excavated floor share the same compacted
// earth. Ruts follow the lane down the ramp in the measured street axes.
const working={id:'haul',body:`
  vec2 local=vec2(p.x+790.5,p.y+1814.5);
  vec2 q=mat2(.982252,-.18756,.18756,.982252)*local;
  float groove=abs(abs(q.y+38.42+.222*sin(q.x*.33))-1.154);
  float lane=abs(abs(q.y+65.69+.417*sin(q.x*.26))-1.134);
  float mark=1.-smoothstep(.135,.541,min(groove,lane));
  float dirt=.51*sN(q*.177)+.29*sN(q*1.74)+.2*sN(q*.767);
  float tread=sin((q.x+min(groove,lane))*27.7)*sAA(q*4.45);
  diffuseColor.rgb*=.601+.32*dirt+.23*sN(q*vec2(.25,1.6))-mark*(.206+.077*tread);
  sNr.z=.89-.23*uWet-.164*mark;
  sNr.xy+=vec2(.126*tread*mark,.045*mark);
`};
function groundLayer(k,o){
  const mat=o.surface(new o.Lit({vertexColors:true,side:T.DoubleSide}),o.SURF.gravel,working);
  mat.defines={...mat.defines,SK_OFF:1};
  const floor=new T.Mesh(k.geometry(),mat);
  floor.name='Eshkol / haul road and pit';floor.receiveShadow=true;floor.userData.noPhoto=true;
  floor.raycast=()=>{};
  return floor;
}
