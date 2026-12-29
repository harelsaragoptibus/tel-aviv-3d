import * as THREE from 'three';

// The building stores one vertical offset for its entire footprint. The
// renderer reads it from this unused element of each affine matrix. Zero
// asks for the terrain at every vertex, which would tilt a level roof.
// Keep the original translation for picking and distance to the camera.
export function roofSeat(building){
  return (building.hl || 1e-6) * 1e-6;
}

// Share the moving batch's instance buffer. Small contact marks soften
// the join even when the hardware shadow thins to a fraction of a texel.
export function roofContacts(world,copy,room){
  const floor=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  const mat=new THREE.MeshBasicMaterial({
    color:0x322d29,transparent:true,opacity:room?.30:.34,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 vContact;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vContact=position.xz;
      ${room?`vec2 span=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
      transformed.xz *= .5+.36/max(span,vec2(.2));`:
      `transformed.xz *= vec2(.76,1.15);`}
    `);
    sh.fragmentShader='varying vec2 vContact;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=abs(vContact);
      ${room?`diffuseColor.a *= 1.-smoothstep(.73,1.,max(q.x,q.y));`:
      `float cradle=smoothstep(.22,.88,vContact.y) * (1.-smoothstep(.84,1.,vContact.y));
      diffuseColor.a *= (.7+.3*cradle)*(1.-smoothstep(.43,1.,q.x))*(1.-smoothstep(.67,1.,q.y));`}
    `);
  };
  mat.customProgramCacheKey=()=>room?'roof-base':'collector-base';
  const patch=new THREE.InstancedMesh(floor,mat,0);
  patch.instanceMatrix=copy.instanceMatrix;
  patch.raycast=()=>{};patch.matrixAutoUpdate=false;
  patch.frustumCulled=false;patch.userData.kind='rooftop';
  patch.visible=false;
  world.add(patch);
  return enabled=>{
    patch.count=enabled?copy.count:0;
    patch.visible=patch.count>0;
  };
}

// Dark, cool absorber under glass, oxidised aluminium around it, and
// an enamel jacket on the water tank. The raised pipes stay matte.
export function solarFinish(material){
  if(!material.isMeshStandardMaterial)return material;
  material.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float bluePlate=smoothstep(.003,.014,diffuseColor.b-diffuseColor.r);
      float rim=smoothstep(.11,.28,diffuseColor.r)*(1.-smoothstep(.38,.64,diffuseColor.r));
      roughnessFactor=mix(mix(.49,.33,rim),.22,bluePlate);
      metalnessFactor=max(metalnessFactor,mix(rim*.57,.23,bluePlate));
    `);
  };
  return material;
}
