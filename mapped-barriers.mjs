// The broad grounds layer and the detailed entrance tiles both contain
// mapped barriers. Match only complete source paths of the same kind.
// Compare the panels actually admitted this refresh, after gate, path,
// hill, street, visibility and per-mesh capacity checks.
const surveys = new WeakMap();
const key = row => row.slice(2).join(',');
// School rings are inferred fences. Keep the surveyed barrier if its
// whole path is identical, regardless of the order of the two sources.
export function* mappedGroundRows(rows) {
  const surveyed = new Set();
  for (const row of rows) if (row[0] !== 4) surveyed.add(key(row));
  for (const row of rows) if (row[0] !== 4 || !surveyed.has(key(row))) yield row;
}
export function barrierLayers(world) {
  if (surveys.has(world)) return surveys.get(world);
  const shared = new Map(), active = new Set();
  let previous = [], current = [];
  const layer = {
    revision:0,
    ground(row) {
      const [kind,height] = row;
      // Preserve the recorded height, including 4.5 m noise walls.
      // Sports cages around play surfaces are a separate court layer.
      if (kind!==0 && kind!==1 && kind!==3) return;
      const entry = {kind,height,visible:[]};
      shared.set(key(row),entry);
      return entry;
    },
    detail(row) {
      const entry = shared.get(key(row));
      if (entry && row[0]===(entry.kind===1 ? 0 : 1)) return entry;
    },
    begin() {
      for (const entry of active) entry.visible.length = 0;
      active.clear();
      current.length=0;
    },
    show(entry,matrix) {
      entry.visible.push(matrix);
      active.add(entry);
      current.push(matrix);
    },
    end() {
      if (previous.length!==current.length || current.some((m,i)=>m!==previous[i])) layer.revision++;
      [previous,current]=[current,previous];
    },
  };
  surveys.set(world,layer);
  return layer;
}

// Subtract just the visible runs of the same edge from its coarse panel.
// A nearby orthogonal return, a gap at a door, or an unloaded detail tile
// must not make a whole 3–5 m fallback panel disappear.
export function uncovered(entry,matrix,unit) {
  if (!entry?.visible.length) return null;
  const w = Math.hypot(matrix[0],matrix[2]);
  const ux=matrix[0]/w, uz=matrix[2]/w, half=unit*w*.5;
  let cuts;
  for (const m of entry.visible) {
    const x=m[12]-matrix[12], z=m[14]-matrix[14];
    if (Math.abs(x)>half+Math.abs(m[0])*.5+.006 || Math.abs(z)>half+Math.abs(m[2])*.5+.006) continue;
    const r=Math.hypot(m[0],m[2])*.5;
    if (Math.abs(x*uz-z*ux)>.006 || Math.abs(m[0]*uz-m[2]*ux)>.006*r) continue;
    const s=x*ux+z*uz;
    if (s+r> -half && s-r<half) (cuts??=[]).push([s-r,s+r]);
  }
  if (!cuts) return null;
  cuts.sort((a,b)=>a[0]-b[0]);
  const parts=[];
  function keep(a,b) {
    if (b-a<.001) return; // precision of a Float32 instance at city coordinates
    const m=matrix.slice(), shift=(a+b)*.5/w, scale=(b-a)/(2*half);
    for (let k=0;k<3;k++) { m[12+k]+=shift*m[k]; m[k]*=scale; }
    parts.push(m);
  }
  let start=-half;
  for (const [a,b] of cuts) {
    if (a>start) keep(start,a);
    start=Math.max(start,b);
    if (start>=half) return parts;
  }
  keep(start,half);
  return parts;
}

// Follow the shore grade along a fence. A sheared local x axis keeps
// posts upright on slopes. At a vertical quay there are two distinct
// footings, each trimmed to the terrain break.
export function barrierGrade(x,y,yaw,length,level,emit) {
  const ux = Math.cos(yaw), uy = Math.sin(yaw);
  const sample = s => {
    const h = level(x+s*ux,y+s*uy);
    return h<0 && h>-3 ? h : 0;
  };
  function panel(a,b,left,right) {
    const m = (a+b)*.5, mid = sample(m), run = b-a;
    if (run<.002) return;
    if (Math.abs(left-right)>1.45) {
      let lo=a, hi=b, l=left, h=right;
      for (let i=0;i<18;i++) {
        const s=(lo+hi)*.5, z=sample(s);
        if (Math.abs(l-z)<Math.abs(h-z)) { lo=s; l=z; }
        else { hi=s; h=z; }
      }
      if (Math.abs(l-h)>1) {
        const cut = (lo+hi)*.5;
        panel(a,cut,left,l);
        panel(cut,b,h,right);
        return;
      }
    }
    if (run>.10 && (
      Math.abs((left+right)*.5-mid)>.035 ||
      ((left||right||mid) && run>.25 && (
        Math.abs(sample((a+m)*.5)-(.75*left+.25*right))>.04 ||
        Math.abs(sample((b+m)*.5)-(.25*left+.75*right))>.04
      ))
    )) {
      panel(a,m,left,mid);
      panel(m,b,mid,right);
      return;
    }
    emit(x+m*ux,y+m*uy,run,(left+right)*.5,right-left);
  }
  panel(-length*.5,length*.5,sample(-length*.5),sample(length*.5));
}
