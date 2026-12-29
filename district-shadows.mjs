import * as T from 'three';
import { UNITS } from './shadow-shell.mjs?v=143';

// This scene is visited only when the outer cascade really needs an update.
// Its meshes have fixed world matrices and can be culled per district.
export function districtShadows() {
  const scene = new T.Scene(), trees = new T.Group(), planting = new T.Group();
  scene.add(trees);
  trees.add(planting);
  const staticDepth = new T.MeshDepthMaterial({ side:T.DoubleSide, depthPacking:T.RGBADepthPacking });
  staticDepth.defines = { LOCAL_SPACE:1, SK_OFF:1 };
  // Each crown occupies a handful of texels at this distance. Place its
  // silhouette in the light's view, with positions and radii from the final
  // survey after the lane and building clearance tests.
  const canopy = new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 crown;
      varying vec2 uvShadow;
      void main(){
        uvShadow=position.xy;
        vec4 p=modelViewMatrix*vec4(crown.xyz,1.);
        p.xy+=position.xy*crown.w / ${UNITS.toFixed(1)};
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      #include <packing>
      varying vec2 uvShadow;
      void main(){
        if(dot(uvShadow,uvShadow)>1.) discard;
        gl_FragColor=packDepthToRGBA(gl_FragCoord.z);
      }`
  });
  const set = (group, tile, geometry, material) => {
    const o = new T.Mesh(geometry,material);
    o.position.set(tile.cx,0,-tile.cy);
    o.scale.setScalar(1/UNITS);
    o.customDepthMaterial = material;
    o.castShadow = true;
    group.add(o);
    o.updateMatrixWorld(true);
    o.matrixAutoUpdate = false;
    return o;
  };
  function houses(tile, positions, indices) {
    if (!indices?.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(positions,3));
    g.setIndex(new T.BufferAttribute(indices,1));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere());
    return set(scene,tile,g,staticDepth);
  }
  function crowns(tile, height) {
    const rows = [[],[]];
    for (const tr of tile.trees) {
      const [x,y] = tr, m = tr[5]?.instanceMatrix.array, k = tr[6]*16;
      if (!m || !tr[7] || !(m[k] || m[k+2])) continue;
      const radius = tr[7]*tr[11]*.87, h = tr[8]*tr[12];
      if (radius < .72 || h < 1.8) continue;
      const centre = h-Math.min(h*.39,radius);
      rows[tr[3] === 0 ? 1 : 0].push(
        Math.round((x-tile.cx)*UNITS),
        Math.round((centre+height(x,y)+m[k+13])*UNITS),
        Math.round((tile.cy-y)*UNITS),Math.round(radius*UNITS));
    }
    rows.forEach((points,generated) => {
      if (!points.length) return;
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
      g.setIndex([0,1,2, 0,2,3]);
      g.instanceCount = points.length/4;
      const attr = new T.InstancedBufferAttribute(Int16Array.from(points),4);
      g.setAttribute('crown',attr);
      g.boundingSphere = new T.Box3().setFromBufferAttribute(attr).getBoundingSphere(new T.Sphere());
      g.boundingSphere.radius += 24*UNITS;
      set(generated ? planting : trees,tile,g,canopy);
    });
  }
  return { scene, houses, crowns,
    get revision() { return (trees.visible ? 1 : 0) + (planting.visible ? 2 : 0); },
    show(all,gen) { trees.visible=all; planting.visible=gen; }
  };
}
