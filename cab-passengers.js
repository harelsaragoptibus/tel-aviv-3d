import * as T from 'three';

// Seated examples reuse the local street meshes and their sit pose. Only the
// cabin positions and normals are copied. Textures retain their normal lifetime
// in the streamed asset manager. This is scenery, not a live occupancy count.
export function passengers(scene,seats,low){
  const riders=low?[0,3]:[0,3,6,1,4];
  const chosen=low?[1,5]:[1,4,7,12,16];
  const pool=[];
  return function sync(source){
    for(let j=0;j<riders.length;j++){
      const i=riders[j],seat=seats[chosen[j]];
      if(!seat)continue;
      const src=source?.(i), mesh=src?.mesh;
      const img=mesh?.userData.animation?.value?.image, map=mesh?.material.map;
      if(!img?.data||!map){
        if(pool[j]){pool[j].visible=false;pool[j].material.map=null;}
        continue;
      }
      if(!pool[j]){
        const geo=new T.BufferGeometry(), n=img.width;
        const pos=new Float32Array(3*n), start=n*src.row;
        for(let k=0;k<n;k++)for(let a=0;a<3;a++)pos[3*k+a]=img.data[(k+start)*4+a];
        geo.setAttribute('position',new T.BufferAttribute(pos,3));
        geo.setAttribute('uv',mesh.geometry.attributes.uv.clone());
        geo.setIndex(mesh.geometry.index.clone());
        geo.computeVertexNormals();
        const mat=new T.MeshLambertMaterial({map,alphaTest:.44,side:T.DoubleSide});
        mat.defines={SK_OFF:'',LOCAL_SPACE:''};
        const item=new T.Mesh(geo,mat);
        item.position.set(seat.x+.029,.383-src.low,seat.z);
        item.rotation.y=Math.PI/2;
        scene.add(item);pool[j]=item;
      }
      pool[j].material.map=map;pool[j].visible=true;
    }
  };
}
