// A visit to every district should not leave a GPU texture and a decoded
// 2048-square image per km². Keep compact simulation labels, canopy rows
// and the original compressed Blob. Restore the same material/geometry
// from the Blob if the viewer returns. Never retire a visible tile.
export function tileClass(tile, index) {
  if (!tile?.m) return 0;
  if (tile.ready) return tile.m.userData.cls[index];
  return (tile.packed[index >> 1] >> ((index & 1)*4)) & 15;
}

export function putAway(tile) {
  if (!tile.ready || tile.m.visible || tile.pending) return false;
  const image=tile.texture.image, n=image.width, labels=tile.m.userData.cls;
  // 258 samples in each direction, three rows per line after the square.
  // slice (not subarray) releases the reference to the full class buffer.
  tile.tail=image.data.slice(n*n,n*(n+86));
  const packed=new Uint8Array(labels.length/2);
  for(let i=0;i<packed.length;i++) packed[i]=labels[2*i] | (labels[2*i+1]<<4);
  tile.packed=packed;
  tile.m.userData.cls=null;
  tile.texture.dispose();
  image.data=null;
  tile.ready=false;
  return true;
}

export function restoreTile(tile, classes, samples) {
  tile.m.userData.cls=classes;
  tile.texture.image.data=samples;
  tile.texture.needsUpdate=true;
  tile.packed=tile.tail=null;
  tile.ready=true;
  tile.m.visible=tile.wanted;
}

export function tileMemory(keys, tiles, mobile, span, load) {
  const limit=mobile?9:30;
  const index=Array.from(keys,key=>{
    const [i,j]=key.split('_').map(Number);
    return {key,i,j,x:(i+.5)*span,y:(j+.5)*span};
  });
  let serial=0, nearby=0, retired=0, restored=0;
  // Only a changed tile inside or right beside the near radius can
  // invalidate kerb ramps or a tree well at the current position.
  function complete(t) {
    t.pending=false;
    t.ready=true;
    t.m.visible=t.wanted;
    if(t.distance<155) nearby++;
    if(t.seen) restored++;
    t.seen=true;
  }
  function tick(x,y,dist) {
    serial++;
    const on=!mobile || dist<900, half=span*.5;
    const radius=mobile ? 500 : Math.min(3200,900+dist*1.2);
    let nearest=null, best=Infinity, count=0, oldest=null, pending=0;
    for(const row of index){
      const t=tiles.get(row.key);
      const d=Math.hypot(Math.max(0,Math.abs(x-row.x)-half),Math.max(0,Math.abs(y-row.y)-half));
      if(t){
        t.distance=d;
        t.wanted=on && d<radius*1.2;
        if(t.pending){pending++; continue;}
        if(t.ready) {
          t.m.visible=t.wanted;
          count++;
          if(t.wanted)t.used=serial;
          else if(!oldest || t.used<oldest.used)oldest=t;
          continue;
        }
        if(t.retry)continue;
      }
      if(on && d<radius && d<best){nearest=row;best=d;}
    }
    // An overview can legitimately see more than the cache target.
    // Amortise retirement over ticks after descending to street level.
    if(count>limit && oldest && putAway(oldest))retired++;
    if(nearest && pending<2){
      const {key,i,j}=nearest;
      const t=tiles.get(key)||{m:null};
      t.pending=t.wanted=true;
      t.used=serial;
      t.distance=best;
      tiles.set(key,t);
      load(key,i,j);
    }
  }
  function stats() {
    let ready=0, active=0, pending=0, bytes=0, gpu=0;
    for(const t of tiles.values()){
      if(t.pending)pending++;
      if(t.m?.visible)active++;
      if(t.ready){ready++;gpu+=t.texture.image.data.byteLength;}
      bytes+=(t.blob?.size||0)+(t.m?.userData.cls?.byteLength||0)+
        (t.tail?.byteLength||0)+(t.packed?.byteLength||0);
    }
    return {limit,ready,active,pending,restored,retired,bytes:bytes+gpu,textureBytes:gpu};
  }
  return {tick,complete,stats,revision:()=>nearby};
}
