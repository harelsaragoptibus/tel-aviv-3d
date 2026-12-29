import {BufferAttribute} from 'three';

// Keep the original positions, normals and survey order inside each pass.
// The first span contains every supporting surface. Only the last span
// can be omitted, so no level change requires another GPU buffer or mesh.
function spans(g,stride,detail,width) {
  const count=g.attributes.position.count;
  if(!count||g.index||count%stride) return g;
  const indices=count>65535?new Uint32Array(count):new Uint16Array(count);
  let start=0,end=count;
  for(let i=0;i<count;i+=stride){
    if(detail(i)){
      for(let j=0;j<stride;j++)indices[--end]=i+j;
    }else{
      for(let j=0;j<stride;j++)indices[start++]=i+j;
    }
  }
  if(start===count)return g;
  // Restore the original winding of the detail faces.
  indices.subarray(end).reverse();
  g.setIndex(new BufferAttribute(indices,1));
  g.userData.finish={width,first:start};
  return g;
}

export function tileFinish(g) {
  const uv=g.attributes.aCourse.array;
  return spans(g,3,i=>uv[3*i+2]===2,.264);
}

export function bridgeFinish(g) {
  const p=g.attributes.position.array;
  const square=(i,j)=>(p[i]-p[j])**2+(p[i+1]-p[j+1])**2+(p[i+2]-p[j+2])**2;
  // A bridge quad is ABC, ACD. Both opposite sides must be thin, so a
  // tapered wing, structural pier or large retaining face stays complete.
  return spans(g,6,i=>{
    const a=i*3,b=a+3,c=a+6,d=a+15;
    if(Math.max(p[a+1],p[b+1],p[c+1],p[d+1])-Math.min(p[a+1],p[b+1],p[c+1],p[d+1])>3)return false;
    const across=Math.max(square(a,b),square(c,d));
    const along=Math.max(square(a,d),square(b,c));
    return Math.min(across,along)<.56**2;
  },.56);
}

export function focalLength(camera,height=720){
  return Math.max(660,height)*.5*(camera.zoom||1)/Math.tan((camera.fov||50)*Math.PI/360);
}

// Bound the largest possible on-screen width. The nearer edge controls
// the whole page, with an overlap to prevent flicker at the boundary.
export function chooseDetail(g,box,eye,focal) {
  const finish=g?.userData?.finish;
  if(!finish)return;
  const {min,max}=box;
  const x=Math.max(0,min.x-eye.x,eye.x-max.x);
  const y=Math.max(0,min.y-eye.y,eye.y-max.y);
  const z=Math.max(0,min.z-eye.z,eye.z-max.z);
  const cutoff=focal*finish.width/(g.drawRange.count===finish.first ? .23 : .20);
  g.drawRange.count=x*x+y*y+z*z>cutoff*cutoff?finish.first:g.index.count;
}
