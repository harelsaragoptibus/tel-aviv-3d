import {nordauRows,nordauExtra} from './nordau-crowns.mjs?v=142';
import {sightings} from './palm-sightings.mjs?v=142';

// Only trees with inferred species. Dated sources and limitations in
// README. Local refinements use the kerb, alternating round / pinnate
// crowns, and the path on the median to resolve merged canopy records.
const streetRows=[
  ...nordauRows,
  // existing x,y, kind, crown radius dm, height dm, refined trunk x,y
  [-827,1.5,6,34,63,-827.25,5.75],
  [-822,4.5,6,32,65,-817.5,3.75],
  [-814,2.75,2,36,98,-810,-.5],
  [-802,-.25,6,33,67,-803.5,1.5],
  [-793.75,.25,6,31,60,-792,-1.75],
  [-790,-6.25,2,36,100,-787,-5],
  [-780.25,-3.5,6,33,65,-780,-4],
  [-772.25,-4.25,2,35,99,-775,-7.5],
  [-765.75,-6,6,31,69,-769,-6.5],
  [-761,-10.5,2,35,99,-762.5,-9.75],
  // Nordau / Dizengoff, on opposite sides of the central path.
  [-1638.75,542,28,25,55,-1641.25,543.25],
  [-1636.75,548.5,28,24,53,-1640,549.5],
  [-1644.75,549.25,6,32,72,-1645.25,550.5],
  [-1648.5,543.25,6,31,71,-1648.5,544.25],
  // KKL / Shlomo Ben Yosef. The other small tree in this island
  // has a spreading grey-green crown, seen from below in 2016.
  [405.5,3846.25,2,41,93],
  [396.75,3848,3,25,52],
  // Pair of fans beside the Worker at the Eastern Fair. The tree
  // east of the memorial is already identified as a Washingtonia.
  [-1700.75,1202.5,1,18,106],
  // Fan-shaped crown on the Rokach reserve, with another to the east.
  // Species and exact height are an interpretation of the road photo.
  [1146.25,1668.75,1,24,101]
];

const extra=[
  ...nordauExtra,
  [-832,2.5,2,33,97],
  [-822.5,1.75,2,36,96],
  [-799.75,-3.5,2,34,98],
  [1175.25,1678,1,23,97],
];
const key=(x,y)=>x*65536+y;

// This runs on the freshly unpacked tree table, before road, wall and
// tram clearance and the placement-cache hash. Keep all existing indices.
export function observePalms(D) {
  const src=new DataView(D.trees), n=src.getUint32(0,true);
  const out=new Uint8Array(4+8*(n+extra.length));
  out.set(new Uint8Array(D.trees));
  const v=new DataView(out.buffer);
  const changes=new Map();
  let aerial=0,streets=0;
  for(const [x,y,,,k,r,h] of sightings) changes.set(key(x,y),[k,r,h]);
  for(const [x,y,...row] of streetRows) changes.set(key(4*x,4*y),row);
  function write(p,k,r,h,x,y){
    if(x!=null && y!=null) {
      v.setInt16(p,Math.round(4*x),true);
      v.setInt16(p+2,Math.round(4*y),true);
    }
    out[p+4]=k; out[p+5]=7; out[p+6]=r; out[p+7]=h;
  }
  for(let i=0;i<n;i++){
    const p=4+8*i, source=out[p+5];
    if(source!==4&&source!==6)continue;
    const id=key(v.getInt16(p,true),v.getInt16(p+2,true));
    const row=changes.get(id);
    if(!row)continue;
    changes.delete(id);
    const [k,r,h,x,y]=row;
    write(p,k,r,h,x,y);
    if(streetRows.some(([sx,sy])=>id===key(sx*4,sy*4)))streets++;else aerial++;
  }
  let count=n;
  for(const [x,y,k,r,h] of extra)write(4+8*count++,k,r,h,x,y);
  v.setUint32(0,count,true);
  D.trees=out.buffer;
  return {aerial,streets,added:count-n,unmatched:changes.size};
}
