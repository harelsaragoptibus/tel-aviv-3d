// Static park geometry, assembled in two draws. Geometry is in world
// coordinates and each connected structure has a single foundation height.
// No child is attached to a building at the model-space origin.
import * as T from 'three';
const Y=new T.Vector3(0,1,0),X=new T.Vector3(1,0,0);
const mix=(a,b,u)=>a.clone().lerp(b,u);
const tone=new Map();
export class ParkKit {
  constructor(){
    this.vertices=[];this.lifts=[];this.rgb=[];this.indices=[];this.lift=0;
  }
  point(p,c){
    if(!tone.has(c))tone.set(c,new T.Color(c));
    const k=tone.get(c);
    this.vertices.push(p.x,p.y,p.z);
    this.rgb.push(k.r,k.g,k.b);
    this.lifts.push(this.lift);
    return this.lifts.length-1;
  }
  face(a,b,c,d,tone){
    const n=this.point(a,tone);this.point(b,tone);this.point(c,tone);
    this.indices.push(n,n+1,n+2);
    if(d){this.point(d,tone);this.indices.push(n,n+2,n+3);}
  }
  tube(a,b,r,c,n=5,end=r,caps=false){
    const axis=b.clone().sub(a);
    if(axis.lengthSq()<1e-8)return;
    axis.normalize();
    const u=axis.clone().cross(Math.abs(axis.y)<.91?Y:X).normalize(),v=axis.clone().cross(u);
    const base=this.lifts.length;
    for(let j=0;j<n;j++){
      const t=j*Math.PI*2/n,radial=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
      this.point(a.clone().addScaledVector(radial,r),c);
      this.point(b.clone().addScaledVector(radial,end),c);
      const i=base+2*j,k=base+2*((j+1)%n);
      this.indices.push(i,k,i+1,i+1,k,k+1);
      if(caps && j>0 && j<n-1)this.indices.push(base,k,i,base+1,i+1,k+1);
    }
  }
  // A rail strip with continuous junctions. Rings use the transported
  // frame of the track so upright and inverted sections have no seam.
  rail(path,r,shade,shift=0,dip=0,n=5) {
    const base=this.lifts.length;
    for(let j=0;j<path.length;j++){
      const {p,up,side}=path[j];
      for(let k=0;k<n;k++){
        const a=k/n*2*Math.PI;
        this.point(p.clone().addScaledVector(side,shift+r*Math.cos(a)).addScaledVector(up,dip+r*Math.sin(a)),shade);
        if(j){
          const i=base+(j-1)*n+k,h=base+(j-1)*n+(k+1)%n;
          this.indices.push(i,i+n,h,i+n,h+n,h);
        }
      }
    }
  }
  // Double-sided vertical sheet for markings, glazing and vents sitting
  // on solid backing. Share the slab convention of bottom centre.
  panel(p,sx,sy,yaw,c){
    const dx=Math.cos(yaw)*sx*.5,dz=-Math.sin(yaw)*sx*.5;
    const a=p.clone().add(new T.Vector3(-dx,0,-dz)),b=p.clone().add(new T.Vector3(dx,0,dz));
    this.face(a,b,b.clone().addScaledVector(Y,sy),a.clone().addScaledVector(Y,sy),c);
  }
  slab(p,sx,sy,sz,yaw,c) {
    const dx=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)).multiplyScalar(sx*.5);
    const dz=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)).multiplyScalar(sz*.5);
    const ring=h=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>p.clone().addScaledVector(dx,a).addScaledVector(dz,b).addScaledVector(Y,h));
    const a=ring(0),b=ring(sy);
    for(let i=0;i<4;i++){const j=(i+1)%4;this.face(a[i],b[i],b[j],a[j],c);}
    this.face(...a,c);this.face(...b.reverse(),c);
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setAttribute('aLift',new T.Float32BufferAttribute(this.lifts,1));
    g.setIndex(this.indices);
    g.computeVertexNormals();g.computeBoundingSphere();return g;
  }
}
export {Y,mix};
