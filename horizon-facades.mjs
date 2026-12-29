import * as THREE from 'three';
import { UNITS } from './shadow-shell.mjs?v=141';
import { earlyShells, shellOrder } from './ground-pass.mjs?v=141';

// The compressed district shell is already in surveyed world elevation.
// Reuse positions and index buffers between the far cascade and the camera.
// Distant bands use screen derivatives so windows converge to the average
// tint instead of sparkling when a floor becomes smaller than a pixel.
export function horizonFacades(world, Lit, uniforms, wallsFirst) {
  const material = new Lit({ side:THREE.DoubleSide, flatShading:true, roughness:.75 });
  material.lampOff=true;
  material.defines={...material.defines,LOCAL_SPACE:1,SK_OFF:1};
  if(wallsFirst) earlyShells(material);
  material.onBeforeCompile = shader => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uLate = uniforms.uLate;
    shader.vertexShader = `attribute vec4 aDistrict;
      varying vec3 vDistrictPos; varying vec4 vDistrict;
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vDistrictPos = (modelMatrix * vec4(position,1.)).xyz;
      vDistrict = aDistrict;
    `);
    shader.fragmentShader = `varying vec3 vDistrictPos; varying vec4 vDistrict;
      uniform float uNight, uLate;
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 section = normalize(cross(dFdx(vDistrictPos),dFdy(vDistrictPos)));
      float isWall=1.-step(.82,abs(section.y));
      float tag=floor(vDistrict.a*255.+.5);
      float tower=step(128.,tag), seed=mod(tag,128.)/128.;
      float band=vDistrictPos.y*mix(.308,.266,tower)+seed;
      float blur=max(.04,fwidth(band));
      float row=1.-smoothstep(.14,.14+min(.27,.5*blur),abs(fract(band)-.5));
      float legible=1.-smoothstep(.25,.84,blur);
      float windowArea=isWall*mix(mix(.26,.64,tower),mix(.46,.9,tower)*row,legible);
      vec3 glassTint=mix(vec3(.38,.42,.45),vec3(.47,.58,.65),tower);
      vec3 skyTone=mix(vec3(.68+.16*seed),vDistrict.rgb,isWall);
      skyTone=mix(skyTone,glassTint,windowArea);
      #ifdef STANDARD
        skyTone *= skyTone;
      #endif
      diffuseColor.rgb = skyTone;
      float lampRow=fract(seed*17.+floor(band)*.763);
      float lit=mix(.26,.065,uLate);
      float occupancy=mix(lit,1.-smoothstep(lit,lit+.06,lampRow),legible);
      totalEmissiveRadiance += vec3(1.,.67,.33)*occupancy*windowArea*uNight*.63;
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(.78,.22,windowArea);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=.14*tower*windowArea;`);
  };
  material.customProgramCacheKey=()=> 'district-windows-1';
  const distant=[];
  function add(tile, source, depthMesh) {
    if(!source.shadowIndices?.length) return null;
    const geo=new THREE.BufferGeometry(), depth=depthMesh?.geometry;
    geo.setAttribute('position',depth?.attributes.position || new THREE.BufferAttribute(source.shadowPositions,3));
    geo.setIndex(depth?.index || new THREE.BufferAttribute(source.shadowIndices,1));
    geo.setAttribute('aDistrict',new THREE.BufferAttribute(source.skylineColors,4,true));
    if (depth) {
      geo.boundingBox=depth.boundingBox;
      geo.boundingSphere=depth.boundingSphere;
    } else {
      geo.computeBoundingBox();
      geo.boundingSphere=geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    }
    const mesh=new THREE.Mesh(geo,material);
    mesh.position.set(tile.cx,0,-tile.cy);
    mesh.scale.setScalar(1/UNITS);
    mesh.userData={kind:'building',hill:false,tile,starts:source.skylineStarts,skyline:true};
    if(wallsFirst) mesh.renderOrder=shellOrder;
    mesh.updateMatrixWorld(true);
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false;
    world.add(mesh);
    distant.push(mesh);
    return mesh;
  }
  // Near buildings use the terrain-compensated picker, these vertices
  // already include the building lift. Compare in the original ray space.
  function pick(ray,hit) {
    const saved=ray.far;
    try {
      if (hit) ray.far=hit.distance;
      const other = ray.intersectObjects(distant.filter(m=>m.visible),false)[0];
      return other || hit;
    } finally {ray.far=saved;}
  }
  return { add, pick, material };
}
