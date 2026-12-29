import {Box3, Frustum, Matrix4, InstancedMesh, InstancedBufferAttribute, DynamicDrawUsage} from 'three';
import {uploadSpan} from './dynamic-buffers.mjs?v=142';
import {geometryBinding} from './instance-bindings.mjs?v=142';
import {includesBox} from './elevation-range.mjs?v=142';
import {maxHeight} from './city-field.mjs?v=142';

// One page is the immutable run of a particular fixture in one city
// block. Include the possible fully extended projection AND the retracted
// one. The last row of the matrix carries the parent building's elevation.
export function reliefPage(mesh) {
  const p=mesh.instanceMatrix.array,c=mesh.instanceColor.array,box=new Box3();
  for(let i=0;i<p.length;i+=16){
    const w=Math.abs(p[i])+Math.abs(p[i+8])+2;
    const d=Math.abs(p[i+2])+Math.abs(p[i+10])+2;
    const h=Math.abs(p[i+5])*1.22+2,up=p[i+3]*1e6;
    const x=p[i+12],y=p[i+13],z=p[i+14];
    box.min.x=Math.min(box.min.x,x-w);box.max.x=Math.max(box.max.x,x+w);
    box.min.z=Math.min(box.min.z,z-d);box.max.z=Math.max(box.max.z,z+d);
    box.min.y=Math.min(box.min.y,y-h+up);
    box.max.y=Math.max(box.max.y,y+h+(up||maxHeight));
  }
  return {box,p,c,count:mesh.count,start:-1};
}

// The shader multiplies every vertex by zero outside the plain radius
// and inside the detailed radius. Test complete horizontal rectangles of
// pivots only. Keep the transition band and a full metre on both sides.
export function retracted(box,outer,inner) {
  const {min,max}=box;
  const dx=Math.max(0,min.x-outer.x,outer.x-max.x);
  const dz=Math.max(0,min.z-outer.y,outer.y-max.z);
  if(dx*dx+dz*dz>(outer.z+1)**2)return true;
  if(inner.z<=1)return false;
  const x=Math.max(Math.abs(min.x-inner.x),Math.abs(max.x-inner.x));
  const z=Math.max(Math.abs(min.z-inner.y),Math.abs(max.z-inner.y));
  return x*x+z*z<(inner.z-1)**2;
}
function groups(page) {
  if(page.groups)return page.groups;
  const {p,c,count}=page;
  const chunks=[];
  for(let i=0;i<count;i+=64){
    const end=Math.min(count,i+64),box=new Box3();
    for(let j=i;j<end;j++){
      const x=p[j*16+12],z=p[j*16+14];
      box.min.x=Math.min(box.min.x,x);
      box.max.x=Math.max(box.max.x,x);
      box.min.z=Math.min(box.min.z,z);
      box.max.z=Math.max(box.max.z,z);
    }
    chunks.push({box,p:p.subarray(i*16,end*16),c:c.subarray(i*3,end*3),count:end-i});
  }
  page.groups=chunks;
  return chunks;
}

// Coarse rows have a common material, no individual shadows and the same
// shader fade as the near batches. Pack visible runs of a shape in cell
// insertion order. A still camera reuses the entire GPU buffer. A partial
// upload must retain any dirty span from an earlier skipped frame.
export function reliefPages(world,camera,kits,mat) {
  const view=new Frustum(),pv=new Matrix4(),lanes=new Map();
  const last=new Matrix4();
  let valid=false;
  function begin(unchanged=false){
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(unchanged&&valid&&pv.equals(last))return false;
    valid=true;
    last.copy(pv);
    view.setFromProjectionMatrix(pv);
    for(const lane of lanes.values()){
      lane.size=0;
      lane.pages.length=0;
    }
    return true;
  }
  function add(kind,row,outer,inner){
    if(!includesBox(view,row.box))return;
    let lane=lanes.get(kind);
    if(!lane)lanes.set(kind,lane={pages:[],mesh:null,size:0});
    if(outer && row.count>=96){
      for(const chunk of groups(row)){
        if(retracted(chunk.box,outer,inner))continue;
        lane.pages.push(chunk);
        lane.size+=chunk.count;
      }
    }else{
      lane.pages.push(row);
      lane.size+=row.count;
    }
  }
  function allocate(kind,lane){
    const n=Math.max(512,2**Math.ceil(Math.log2(lane.size*1.16)));
    const m=new InstancedMesh(kits[kind][1],mat,0);
    m.geometry=geometryBinding(m,m.geometry);
    m.instanceMatrix=new InstancedBufferAttribute(new Float32Array(n*16),16).setUsage(DynamicDrawUsage);
    m.instanceColor=new InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage);
    m.frustumCulled=false;
    m.receiveShadow=true;
    m.matrixAutoUpdate=m.matrixWorldAutoUpdate=false;
    m.raycast=()=>{};
    Object.assign(m.userData,{kind:'relief',relief:true,k:kind,off:true,mirrored:-1,occlude:false});
    world.add(m);
    const old=lane.mesh;
    if(old){world.remove(old);old.dispose();}
    lane.mesh=m;
    lane.resident=new Map();
    lane.next=new Map();
  }
  function finish(){
    for(const [kind,lane] of lanes){
      if(!lane.size){
        if(lane.mesh)lane.mesh.visible=false;
        lane.resident?.clear();
        lane.next?.clear();
        continue;
      }
      if(!lane.mesh||lane.mesh.instanceMatrix.count<lane.size)allocate(kind,lane);
      const {mesh:m,next,resident}=lane;
      let i=0,first=Infinity,end=0;
      for(const row of lane.pages){
        next.set(row,i);
        if(resident.get(row)!==i){
          m.instanceMatrix.array.set(row.p,i*16);
          m.instanceColor.array.set(row.c,i*3);
          if(i<first)first=i;
          end=i+row.count;
        }
        i+=row.count;
      }
      if(end){
        uploadSpan(m.instanceMatrix,first,end);
        uploadSpan(m.instanceColor,first,end);
      }
      resident.clear();
      lane.resident=next;
      lane.next=resident;
      m.visible=true;
      m.count=i;
    }
  }
  function hide(){
    valid=false;
    for(const lane of lanes.values())if(lane.mesh)lane.mesh.visible=false;
  }
  return {begin,add,finish,hide};
}
