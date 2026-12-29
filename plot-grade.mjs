import * as THREE from 'three';
import {splitPlot, onHill} from './hill.js?v=141';
import {uploadPrefix} from './dynamic-buffers.mjs?v=141';

// Lots retain their triangles between nearby views. Cache the subdivision
// with the lot, allowing the plot cache to release it on eviction.
const lots=new WeakMap();
export function queuePlot(layer,points) {
  const n=points.length/3;
  if (!n || layer.n+n>layer.cap) return;
  let part=lots.get(points);
  if(!part || part.length!==points.length){
    part=splitPlot(points);
    part.length=points.length;
    lots.set(points,part);
  }
  layer.parts.push(part);
  layer.n+=n;
}

function fill(m,parts,field,n) {
  if(n && (m.geometry.attributes.position?.count||0)<n){
    const size=3*Math.max(32,2**Math.ceil(Math.log2(n/3)));
    const normals=new Float32Array(size*3);
    for(let i=1;i<normals.length;i+=3)normals[i]=1;
    m.geometry.dispose();
    const g=m.geometry=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  }
  m.geometry.setDrawRange(0,n);
  if(!n)return;
  const P=m.geometry.attributes.position;
  let at=0;
  for(const part of parts){
    const block=part[field];
    if(block.length){P.array.set(block,at);at+=block.length;}
  }
  uploadPrefix(P,n);
}

export function paintPlots(layer){
  const {m,parts}=layer;
  let flat=0,hill=0;
  for(const part of parts){
    flat+=part.plain.length/3;
    hill+=part.slope.length/3;
  }
  m.visible=flat+hill>0;
  fill(m,parts,'plain',flat);
  let child=m.userData.onHill;
  if(!child && hill){
    child=m.userData.onHill=onHill(new THREE.Mesh(new THREE.BufferGeometry(),m.material),m);
    child.raycast=()=>{};
    child.frustumCulled=false;
    m.add(child);
  }
  if(child){
    child.visible=hill>0;
    fill(child,parts,'slope',hill);
  }
  parts.length=0;
}
