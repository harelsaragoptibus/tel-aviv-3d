import * as T from 'three';

// One local, depth-tested mesh for all currently nearby craft. The
// water plane here is level in each quality mode. Its normal ripples,
// not its vertex height. Use linear colours like the water itself.
export function riverWake(world,boats,lowq,level,afloat) {
  const n=lowq ? 8 : 14, size=boats.reduce((sum,b)=>sum+2+2*(b.oars?.count||0),0);
  const vertices=size*(n+1)*3;
  const pos=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
  const col=new T.BufferAttribute(new Uint8Array(vertices*4).fill(255),4,true).setUsage(T.DynamicDrawUsage);
  const ind=[];
  for(let strip=0;strip<size;strip++)for(let i=0;i<n;i++)for(let j=0;j<2;j++){
    const a=(strip*(n+1)+i)*3+j;
    ind.push(a,a+1,a+3,a+3,a+1,a+4);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',col);
  geometry.setIndex(ind);
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
  mat.forceSinglePass=true;
  mat.color.setRGB(.49,.59,.53);
  const mesh=new T.Mesh(geometry,mat);
  mesh.userData.noPhoto=mesh.userData.flatBase=true;
  mesh.userData.ride='x';
  mesh.name='Yarkon wakes';
  mesh.raycast=()=>{};
  mesh.visible=mesh.frustumCulled=false;
  world.add(mesh);
  const old={},loop=2*Math.PI;
  const cos=[],sin=[];
  for(let i=0;i<=n;i++){cos.push(Math.cos(i*loop/n));sin.push(Math.sin(i*loop/n));}
  let k;
  function crest(x,y,u,v,alpha,height) {
    const z=level+.006;
    pos.setXYZ(k,x-u,z,v-y);
    pos.setXYZ(k+1,x,z+height,-y);
    pos.setXYZ(k+2,x+u,z,-v-y);
    col.setW(k,0);
    col.setW(k+1,alpha);
    col.setW(k+2,0);
    k+=3;
  }
  // The pressure wave leaves along the length of the blade. Cross
  // ripples interrupt its two flanks, especially after release.
  function eddy(x,y,r,alpha,dx,dy,t){
    if(alpha<.004)return;
    const phase=x*1.14+y*2.32-t*2.6;
    for(let i=0;i<=n;i++){
      const a=cos[i],b=sin[i];
      const q=Math.sin(phase+3.6*a+1.7*b),w=Math.sin(phase*.73-5.8*b+2.5*a);
      const along=a*(1.15+.14*q), across=b*(.62+.14*w)+.10*q;
      const u=dx*along-dy*across,v=dy*along+dx*across;
      const width=(.029+.07*r)*(1+.35*q);
      const broken=T.MathUtils.smoothstep(.39*q+.39*w+.65*Math.abs(b),.10,.78);
      const light=alpha*broken*(.74+.26*w);
      crest(x+u*r,y+v*r, width*(dx*a-dy*b),width*(dy*a+dx*b),light,.082*light);
    }
  }
  // Source positions are evaluated at the emission time. The trailing
  // crest follows the stern around bends; a blade eddy stays where the
  // blade left the water while its radius grows.
  function draw(b,t,phase,d) {
    const fade=1-T.MathUtils.smoothstep(d,lowq ? 25 : 48,lowq ? 57 : 105);
    if(fade<.025)return;
    const scull=b.kind==='scull',row=b.kind==='row';
    const stern=scull ? 3.64 : row ? 1.92 : 1.42, half=scull ? .08 : row ? .34 : .53;
    for(const side of [-1,1])for(let i=0;i<=n;i++){
      const u=i/n,age=u*(scull ? 1.56 : 1.85);
      const {x,y,yaw}=afloat(b,t-age,old), c=Math.cos(yaw),s=Math.sin(yaw);
      const ripple=Math.sin(18*u-t*3.2+b.id+side),spread=side*(half+(.21+.20*b.speed)*age+.022*ripple);
      const width=.051+.09*u;
      const cross=Math.sin(x*3.1+y*6.9-t*3.2);
      const power=fade*(1-u*u)*(.092+.033*ripple+.037*cross)*(i?1:0);
      crest(x-c*stern+s*spread,y-s*stern-c*spread,width*s,-width*c,power,.11*power);
    }
    if(!b.oars)return;
    const tip=scull ? 1.91 : 1.80, m=b.oars.instanceMatrix.array;
    const age=((phase-1.25)%loop+loop)%loop/(scull ? 2.65 : 2.24);
    const trail=fade*T.MathUtils.smoothstep(age,0,.12)*(1-T.MathUtils.smoothstep(age,.12,1.18));
    const {x,y,yaw}=afloat(b,t-age,old), c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=-.238*Math.sin(1.25),dy=-(scull ? .417 : .654)/tip;
    for(let i=0;i<b.oars.count;i++){
      const j=i*16,depth=level-m[j+13]-tip*m[j+1];
      const wet=T.MathUtils.smoothstep(depth,-.09,.036);
      eddy(m[j+12]+tip*m[j],-m[j+14]-tip*m[j+2],.125+.072*wet,.142*wet*fade,m[j],-m[j+2],t);
      const u=(scull ? -.15 : i<2 ? -.58 : .50)+dx*tip;
      const v=(i%2?1:-1)*((scull ? .825 : .72)+Math.sqrt(1-dx*dx-dy*dy)*tip);
      const side=i%2?1:-1;
      eddy(x+c*u+s*v,y+s*u-c*v,.165+.34*age,.097*trail,s*side,-c*side,t);
    }
  }
  function begin(){k=0;}
  function end(night,drops){
    mesh.visible=k>0 && night<.98 && drops<.25;
    if(!mesh.visible)return;
    mat.opacity=(1-night)*(1-T.MathUtils.smoothstep(drops,.04,.25));
    geometry.setDrawRange(0,k/(3*(n+1))*n*12);
    for(const a of [pos,col]){
      a.clearUpdateRanges();
      a.addUpdateRange(0,k*a.itemSize);
      a.needsUpdate=true;
    }
  }
  return {mesh,begin,draw,end};
}
