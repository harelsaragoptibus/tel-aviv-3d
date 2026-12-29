import * as THREE from 'three';

// The street index samples one point per metre. A single soft pixel in
// the middle of a walk can survive that reduction, yet disappear under
// the actual trunk. Check its immediate surroundings in the visible map.
const solid = k => (k >= 2 && k <= 5) || k === 9;
export function pavingAt(samples, n, east, south, span = 1024) {
  const u = east * n / span, v = south * n / span;
  const i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= n || j >= n) return null;
  const centre = samples[j*n+i] & 15;
  if (centre === 0 || centre === 10) return null;
  let hard = 0;
  for (let r = Math.max(0,j-1); r <= Math.min(n-1,j+1); r++)
    for (let c = Math.max(0,i-1); c <= Math.min(n-1,i+1); c++)
      if (solid(samples[r*n+c] & 15)) hard++;
  // Keep large beds, medians, and the asphalt itself unaltered.
  if (hard < (solid(centre) ? 3 : 7)) return null;
  const cell = n*(n+Math.floor(south/8)) + Math.floor(east/8);
  return samples[cell]*Math.PI/32;
}

// An iron insert is useful around slim trees. Wide buttresses and palms
// get open soil. Avoid neighbouring openings with overlapping corners.
const slim = new Set([8,14,15,18,19,20,21,23]);
export function treeWells(ctx, x, y, radius, hash) {
  const result = [], taken = new Map();
  const key = (a,b) => a*65536+b;
  function clashes(x,y,a,b) {
    for (let i=a-1; i<=a+1; i++) for (let j=b-1; j<=b+1; j++) {
      const row = taken.get(key(i,j));
      if (row) for (const p of row)
        if ((p.x-x)**2+(p.y-y)**2 < 2.04**2) return true;
    }
    return false;
  }
  for (const tree of ctx.trees(x,y,radius)) {
    const [a,b,kind] = tree;
    if ((kind >= 24 && kind <= 26) || !tree[7]) continue;
    const patched = ctx.hasWell(tree);
    const angle = patched ? 0 : ctx.pavingAt(a,b);
    if (angle == null || ctx.gap(a,b)<1.03 || ctx.inside(a,b) ||
        !ctx.clear(a,b,1.03) || ctx.occupied(a,b,.78)) continue;
    const i = Math.floor(a/2.1), j = Math.floor(b/2.1);
    if (clashes(a,b,i,j)) continue;
    const seed = hash(a,b);
    const grate = !patched && slim.has(kind) && tree[7] <= 1.05 &&
      (seed > .65 || !ctx.pathFree(a,b,.48));
    const p = {x:a,y:b,grate,angle:angle+Math.floor(seed*4)*Math.PI/2};
    const k = key(i,j);
    if (!taken.has(k)) taken.set(k,[]);
    taken.get(k).push(p);
    result.push(p);
  }
  return result;
}

// All dimensions in metres. The stone or iron edge is a chamfer in the
// paving with less than 1 cm of relief. Darken the contact at either end
// of the exposed soil and vary its height by a few millimetres.
export function wellGeometry(iron, mobile) {
  const positions=[], colours=[], indices=[];
  const c = new THREE.Color();
  function point(x,z,h,hex,value=1) {
    const idx=positions.length/3;
    positions.push(x,h,z);
    c.set(hex).multiplyScalar(value);
    colours.push(c.r,c.g,c.b);
    return idx;
  }
  function square(half,height,shade) {
    return [[-1,-1],[-1,1],[1,1],[1,-1]].map(([x,z])=>point(x*half,z*half,height,shade));
  }
  function join(a,b) {
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      indices.push(a[i],b[i],b[j],a[i],b[j],a[j]);
    }
  }
  const inner = iron ? 0x393b39 : 0x787268;
  const lip = iron ? 0x646863 : 0xbbb6a9;
  const top = iron ? 0x545854 : 0xaaa598;
  let edge = square(.612,.003,inner);
  for (const [r,h,col] of [[.626,.009,lip],[.696,.009,top],[.717,.002,inner]]) {
    const next = square(r,h,col);
    join(edge,next); edge=next;
  }
  if (iron) {
    function bar(x,z,hw,hd,y,colour) {
      const a=point(x-hw,z-hd,y,colour,.78), b=point(x-hw,z+hd,y,colour);
      const d=point(x+hw,z+hd,y,colour), e=point(x+hw,z-hd,y,colour,.78);
      indices.push(a,b,d,a,d,e);
    }
    bar(0,0,.615,.615,.003,0x302b23);
    for(const s of [-1,1]){
      bar(.389*s,0,.021,.611,.0088,0x636661);
      bar(0,.389*s,.37,.021,.0088,0x636661);
    }
    for(let i=-7;i<=7;i++){
      if(Math.abs(i)<5) {
        for(const s of [-1,1]) bar(.512*s,i*.082,.104,.024,.007,0x5e625f);
      } else bar(0,i*.082,.615,.024,.007,0x5e625f);
    }
  } else {
    const div=mobile?2:3, n=div*4;
    const core=point(0,0,.006,0x39271b), soil=[], lip=[];
    for (let i=0;i<n;i++) {
      const k=Math.floor(i/div), t=(i%div)/div*2-1;
      const x=[-1,t,1,-t][k], z=[t,1,-t,-1][k];
      const scale=(.457+.032*Math.sin(19*i))/Math.hypot(x,z);
      soil.push(point(x*scale,z*scale,.006+.0021*Math.sin(31*i),0x886746,.88+.22*Math.cos(9*i)));
      lip.push(point(x*.613,z*.613,.003,0x49351e,.84+.12*Math.sin(17*i)));
    }
    for (let i=0;i<n;i++) indices.push(core,soil[i],soil[(i+1)%n]);
    join(soil,lip);
    if (!mobile) for(let i=0;i<9;i++) {
      const r=.44+.115*Math.sin(i*22.48), a=i*2.41;
      const x=r*Math.cos(a), z=r*Math.sin(a);
      const colour=[0x9d723a,0x695634,0xa88a53][i%3];
      const dx=Math.cos(i*4.55), dz=Math.sin(i*4.55);
      const p=point(x-.043*dx,z-.043*dz,.0084,colour);
      const q=point(x-.016*dz,z+.016*dx,.0092,colour,1.14);
      const t=point(x+.043*dx,z+.043*dz,.0083,colour,.84);
      const u=point(x+.016*dz,z-.016*dx,.0086,colour,.58);
      indices.push(p,q,t,p,t,u);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
