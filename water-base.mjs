import * as THREE from 'three';

// Use the standard diffuse lighting for scattering through the body of
// water. The air/water interface uses the slope distribution and dielectric
// Fresnel in ocean.js, shared by the shore, open water and Yarkon. Replacing
// the stock surface reflection avoids counting the sky and sun twice.
export function waterBody(low,params={}) {
  return low ? new THREE.MeshLambertMaterial(params) :
    new THREE.MeshStandardMaterial({metalness:0,roughness:.15,envMapIntensity:0,...params});
}
export const scatteredLight='outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;';


// The camera can translate this patch to any stretch of coast. It must not
// acquire building offsets at (0,0) when world.add first sees its vertices.
// Its vertical datum is the same -DROP used by the static sea sheet.
export function wavePatch(material) {
  const g=new THREE.PlaneGeometry(124,124,124,124);
  g.rotateX(-Math.PI/2);
  material.defines={...material.defines,LOCAL_SPACE:1,SK_OFF:1};
  const m=new THREE.Mesh(g,material);
  m.name='shore breakers';
  m.frustumCulled=false;
  m.visible=false;
  m.raycast=()=>{};
  m.userData.hill=false;
  m.userData.noPhoto=true;
  return m;
}
