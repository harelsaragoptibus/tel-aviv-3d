// Stationary copies use the same fairing, tyres and frame as moving riders.
// Keep paint separate from rubber and metal even on a dark-coloured scooter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scooterTrim } from './scooter-trim.mjs?v=142';
import { part, box, tube } from './rides.js?v=142';

export const kits = { moped: 'plainF', bike: 'bike', kick: 'kick' };
const scales = { moped:[.935,1,.94], bike:[1,1,1], kick:[1,1,.92] };
const legs = {
  moped:[[-.24,.36,.08],[-.31,.012,.23]],
  bike:[[-.19,.34,.02],[-.28,.012,.2]],
  kick:[[-.19,.134,.04],[-.24,.012,.13]],
};

export function parkedCycle(name, source) {
  const leg = legs[name], [x,,z] = leg[1];
  const steel = { rough:.46, metal:.72 };
  const body = new THREE.BufferGeometry();
  // Take only the original triangle attributes. The car kit also carries
  // per-copy animation state that belongs to its own batch.
  for (const field of ['position','normal','color','aKit','aWheel'])
    body.setAttribute(field,source.getAttribute(field));
  const g = mergeGeometries([body,
    ...(name==='moped' ? scooterTrim() : []),
    part(tube(leg,name==='moped'?.014:.009,1,6),0x47494b,steel),
    part(box(.065,.016,.036,x,.008,z),0x35383a,steel),
  ]);
  g.scale(...scales[name]);
  const kit = g.getAttribute('aKit'), n = kit.count;
  const mask = new Uint8Array(n), finish = new Uint8Array(n*2);
  for (let i=0;i<n;i++) {
    mask[i] = kit.getX(i) ? 255 : 0;
    finish[i*2] = Math.round(255 * kit.getY(i));
    finish[i*2+1] = Math.round(255 * kit.getW(i));
  }
  g.setAttribute('aFinish', new THREE.Uint8BufferAttribute(finish,2,true));
  g.setAttribute('aPaint', new THREE.Uint8BufferAttribute(mask,1,true));
  g.deleteAttribute('aWheel');
  g.deleteAttribute('aKit');
  return g;
}

// Most fixture meshes use the lower face as the datum. These few had a
// clearance built into the asset as well. Wall bills and lamp heads hang
// deliberately above ground. Keep the top of playground pads as a datum.
const sit = new Set(['glass','solar','elec','battery','bigBlue','bigOrange',
  'catHouse','pCar','bike','kick','moped']);
export function seatFixture(g, name) {
  if (sit.has(name)) {
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0);
  }
  return g;
}

const shape = { moped:[-.58,.62,.34,.18], bike:[-.52,.54,.23,.095], kick:[-.42,.44,.17,.095] };
// The car footprint has four dark corners. Tiny single tyres instead
// need a round core and a broad penumbra, in the same draw.
export function contactMaterial(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float vTyre;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTyre=instanceMatrix[1].y*(1.-step(.84,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz)));');
    shader.fragmentShader = 'varying float vTyre;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\nfloat r=length(vMapUv-vec2(.5)); if(vTyre>.0)diffuseColor.a=.67*vTyre*(1.-smoothstep(.04,.49,r));');
  };
  return material;
}

// Reuse the undercarriage batch. Small, soft contact spots at each wheel
// survive in the shade of buildings even when the sun shadow disappears.
export function tyreContact(rows, x, y, batch, matrix, size) {
  if (!rows) return;
  for (const [name,px,py,yaw] of rows) {
    if ((px-x)**2 + (py-y)**2 > 28**2) continue;
    const info = shape[name];
    for (let i=0;i<2;i++) {
      if (batch.count >= batch.instanceMatrix.count) return;
      const a = info[i];
      matrix.makeRotationY(yaw).scale(size.set(info[2],1,info[3]));
      matrix.setPosition(px+a*Math.cos(yaw),.005,-py-a*Math.sin(yaw));
      batch.setMatrixAt(batch.count++,matrix);
    }
  }
}
