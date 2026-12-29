// Use only for pages that already have a coarser representation. Full
// geometry for the near field and all unlayered objects remains immediate.
// An expanding aerial view can otherwise upload hundreds of distant cells
// during a single turn of the camera.
export function distanceQueue(low, point, tick=()=>performance.now()) {
  const must = low ? 585 : 940, maxBytes=(low ? 1.6 : 3.1)*1048576;
  const queued=new Set();
  let items=[];
  function order(pages) {
    items=[];
    queued.clear();
    const immediate=[];
    // A broad view already has a terrain road mask. Avoid reconstructing
    // hundreds of marked lanes synchronously at a new aerial position.
    const roadRange=low ? Math.min(must,Math.max(195,690-point.y*1.25)) : must;
    for (const p of pages) {
      if (!p.roadScale) { immediate.push(p);continue; }
      const d=p.bounds.distanceToPoint(point);
      if (d<(p.roadScale===1?roadRange:must)) { immediate.push(p);continue; }
      p.tier=d*(p.fallback ? .98 : p.roadScale===1 ? .89 : 1);
      items.push(p);
      queued.add(p);
    }
    items.sort((a,b)=>a.tier-b.tier);
    return immediate;
  }
  function fill(staged, delegate, publish) {
    const stop=tick()+(low ? 1.6 : 2.1);
    let uploaded=0,limit=low?20:36,steps=128;
    for (const page of items) {
      let work=staged.get(page);
      if (work?.pending) continue;
      if (!work && page.remote?.task==='walls' && delegate(page)) continue;
      if (!work) {
        staged.set(page,work={result:page.build(),bytes:0});
      }
      if (work.result?.next) {
        let step;
        while(!(step=work.result.next()).done) {
          if (--steps<=0 || tick()>=stop) return;
        }
        work.result=step.value;
      }
      uploaded+=publish(page,work.result);
      queued.delete(page);
      if (--limit<=0 || uploaded>=maxBytes || tick()>=stop) return;
    }
  }
  return { order, fill, queued };
}
