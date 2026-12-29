import * as T from 'three';
import {inZone} from './eshkol-plan.mjs?v=142';
import {roadbeds} from './sde-ground.mjs?v=142';

// Long, fluted piles waiting for sampling and short conical heaps beside
// the access tracks. Regions interpreted from the northern aerial of
// Nov 2026. Individual pile positions and all dimensions are estimates.
// [centre x,y, row angle (degrees), length, bed width, height, rows, gap]
const heaps=[
  [-1315,2208,-16,89,17,4.2,2,5],[-1401,2302,74,96,15,3.1,1,0],
  [-1293,2381,-13,68,22,5.6,2,6],[-1126,2397,76,69,13,2.9,1,0],
  [-1333,2502,68,88,19,5.2,3,7],[-1189,2570,-14,94,17,4.6,4,7],
  [-1086,2593,77,112,12,3.26,1,0],[-916,2455,78,98,14,3.42,2,5],
  [-958,2526,-17,76,18,4.75,2,9],[-880,2640,73,59,15,3.46,2,7],
  [-1233,2692,69,125,24,6.31,3,5],[-1128,2744,-14,78,19,5.63,3,6],
  [-1041,2747,72,91,18,4.43,2,8],[-1181,2842,-19,126,24,5.34,2,7],
  [-1046,2876,69,114,21,5.83,4,4],[-1164,2965,69,97,22,6.17,2,8],
  [-1068,3006,68,125,24,6.7,3,8],[-1012,3058,65,79,16,4.65,2,7],
  [-1147,3076,62,65,19,4.89,2,5],[-1062,3140,69,86,27,7.4,2,5],
  [-962,3142,-19,57,22,5.59,2,5],[-994,3282,-23,91,17,4.81,3,3],
  [-915,3340,60,94,22,5.65,3,7],[-882,3453,-29,85,22,6.34,3,6],
  [-824,3550,62,112,18,5.7,3,7],[-749,3643,-25,58,19,5.2,3,4],
  [-704,3727,54,51,14,3.7,2,6],
  // Smaller loads near individual sampling runs, and the cuts south of
  // the preserved control buildings. Vary their coverage independently.
  [-1452,2250,73,37,18,4.05,3,1.3],[-1383,2207,22,21,18,4.55,2,2.2],
  [-1329,2281,36,29,21,5.13,3,1.4],[-1172,2192,67,28,15,3.56,4,2.2],
  [-1357,2437,-28,26,18,4.82,3,1.6],[-1277,2496,59,33,19,5.16,2,1],
  [-1103,2492,85,26,14,4.06,2,1.55],[-1288,2594,-29,32,22,4.22,2,1.64],
  [-1181,2632,46,29,23,5.1,3,1.43],[-999,2668,76,42,24,6.06,3,2.21],
  [-1144,2804,-32,22,15,3.82,2,2.75],[-946,2840,-24,24,20,5.18,2,1.4],
  [-953,2961,96,39,26,5.98,4,2.54],[-1084,2937,66,24,16,3.75,2,1.96],
  [-1053,3207,69,25,23,4.51,3,2.91],[-828,3376,132,19,13,3.56,3,1.65],
  [-780,3484,75,23,17,4.26,2,1.9],[-698,3591,33,32,24,6.38,2,2.3]
];
const random=(i,j=0)=>{
  const f=Math.sin(49.109*i+7.687*j+1.211)*17653.53;
  return f-Math.floor(f);
};
const ring=r=>Array.from({length:r.length/2},(_,i)=>[r[i*2],r[i*2+1]]);

export function pilePlan(ctx){
  const {areas,treeNear,pathFree,inside,roadGap}=ctx;
  const accept=[2936,4618].map(i=>ring(areas[i].r[0]));
  const avoid=roadbeds().edge.map(r=>{
    const p=ring(r);
    return [p,Math.min(...p.map(([x])=>x)),Math.max(...p.map(([x])=>x)),
      Math.min(...p.map(([,y])=>y)),Math.max(...p.map(([,y])=>y))];
  });
  const tracks=(x,y)=>avoid.some(([p,x0,x1,y0,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1&&inZone(p,x,y));
  const staticOK=(x,y)=>!inside(x,y)&&treeNear(x,y,3.74)>=3.74&&roadGap(x,y)>3.05&&pathFree(x,y,3.09);
  const regions=[];
  let id=0;
  for(const [x,y,bearing,l,w,z,n,sep] of heaps){
    const a=bearing*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    for(let j=0;j<n;j++){
      const d=(j-(n-1)/2)*(w+sep),shift=(random(++id)-.5)*l*.21;
      const xy=(u,v)=>[x+c*(u+shift)+s*(v+d),y+s*(u+shift)-c*(v+d)];
      // Stop a row short of paths, standing trees, structures, the plot
      // edge and mapped road construction. Use the same mask on a phone.
      const length=l*(.771+.213*random(id,1)),width=w*(.77+.224*random(id,2));
      const pieces=Math.ceil(length/4.5),cross=Math.ceil(width/4.35);
      let start=-1;
      for(let k=0;k<=pieces+1;k++){
        let clear=k<=pieces;
        const u=(k/pieces-.5)*length;
        for(let h=0;clear&&h<=cross;h++){
          const [ex,ey]=xy(u,(h/cross-.5)*width);
          clear=accept.some(r=>inZone(r,ex,ey))&&!tracks(ex,ey)&&staticOK(ex,ey);
        }
        if(clear&&start<0)start=k;
        if(!clear&&start>=0){
          const run=(k-1-start)*length/pieces;
          if(run>(l<45?.81:1.37)*width){
            const row={xy,a:(start/pieces-.5)*length,length:run,width,h:z*(.79+.225*random(id,4)),id,loose:l<45};
            if(!regions.some(other=>overlap(other,row)))regions.push(row);
          }
          start=-1;
        }
      }
    }
  }
  return regions;
}
// Keep access between adjacent rows and leave intact the turning and
// working spaces around older banks. Test separating axes in both frames.
function overlap(a,b){
  const clear=(r,s)=>{
    const [x,y]=r.xy(r.a+r.length*.5,0),[u,v]=s.xy(s.a+s.length*.5,0);
    if((u-x)**2+(v-y)**2>(r.length+r.width+s.length+s.width+2)**2*.25)return true;
    const [x1,y1]=r.xy(r.a+r.length*.5+1,0),[u1,v1]=s.xy(s.a+s.length*.5+1,0);
    const c=x1-x,d=y1-y,p=u1-u,q=v1-v;
    const along=Math.abs(c*p+d*q),across=Math.abs(c*q-d*p);
    return 2*Math.abs((u-x)*c+(v-y)*d)>r.length+along*s.length+across*s.width+.74||
           2*Math.abs((v-y)*c-(u-x)*d)>r.width+across*s.length+along*s.width+.74;
  };
  return !clear(a,b)&&!clear(b,a);
}
const pigment=[0x987052,0x997755,0x86664a,0xaf8f6e,0xb2956e,0x896c59];
export function pileGeometry(list,low){
  const P=[],C=[],I=[],col=new T.Color();
  for(const {id,xy,length,width,a,h,loose} of list){
    const n=Math.max(4,Math.ceil(length/(low?6.8:2.84))),m=low?4:loose?6:8,start=P.length/3;
    const drift=random(id,9)*.78+.18,cut=.31+random(id,14)*.34;
    col.setHex(pigment[Math.floor(random(id,8)*pigment.length)]);
    for(let j=0;j<=n;j++){
      const u=(j/n)*length;
      const arc=Math.max(0,Math.min((j/n)/cut,(1-j/n)/(1-cut)));
      const cap=loose?Math.min(1,arc*1.18):Math.min(1,u/(width*(.41+.47*drift)),(length-u)/(width*(.94-.51*drift)));
      const middle=Math.sin(.306*u+id)*.051+(random(id,j*4)-.5)*.069
        +.068*drift*Math.sin(.157*u+id);
      const crest=h*(.82+.16*random(id,j)+.089*Math.cos(u*.57+id)+.083*Math.sin(u*.19));
      for(let i=0;i<=m;i++){
        const t=2*i/m-1;
        const v=width*(.424*t+middle*(1-Math.abs(t)))*(.682+.225*cap+.208*random(id*j+31,i))*(loose?.51+.47*Math.sqrt(arc):1);
        const slope=loose?.025:.077+.221*random(id,9);
        const ridge=1-Math.max(0,Math.abs(t)-slope)/(1-slope);
        const r=random(701*j+13*i,id);
        const z=(loose?cap*ridge:Math.min(cap,ridge))*crest*(.92+.16*r);
        const [x,y]=xy(a+u,v);
        P.push(x,z-.185,-y);
        const f=(.82+.196*r+.104*ridge)*(.95+.085*Math.sin(u+id));
        C.push(col.r*f,col.g*f,col.b*f);
        if(i&&j){
          const e=start+(m+1)*j+i;
          I.push(e-m-2,e-m-1,e-1,e-1,e-m-1,e);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));
  g.setAttribute('color',new T.Float32BufferAttribute(C,3));
  g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();return g;
}

const spoil={id:'spoil',body:`
  float grainMix=.52*sN(p*.46)+.32*sN(p*1.58)+.16*sN(p*3.7);
  float grainHeight=.37*sN(p*.132)+vSW.y*.257;
  float band=sin((grainHeight+grainMix*.21)*16.74);
  float grit=(sH(floor(p*15.12))-.5)*sAA(p*15.);
  diffuseColor.rgb*=.622+grainMix*.476+.077*band+.336*grit;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.619,.571,.501),.53*uWet);
  sNr.xy+=vec2(.16*grit,.087*band);
  sNr.z=.86-.27*uWet;
`};
export function spoilBanks(ctx){
  const list=pilePlan(ctx);
  const mat=ctx.surface(new ctx.Lit({vertexColors:true,side:T.DoubleSide}),ctx.SURF.gravel,spoil);
  mat.defines={...mat.defines,SK_OFF:1};
  for(const north of [false,true]){
    const rows=list.filter(r=>(r.xy(r.a,0)[1]>=2880)===north);
    if(!rows.length)continue;
    const m=new T.Mesh(pileGeometry(rows,ctx.lowq),mat);
    m.castShadow=!ctx.lowq;m.receiveShadow=true;m.raycast=()=>{};
    m.name='Sde Dov / stockpiles';m.userData.noPhoto=true;
    ctx.world.add(m);
  }
  return list.length;
}
