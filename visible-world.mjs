// Thousands of streamed street blocks are usually hidden. Three r160
// visits them in updateMatrixWorld even though projectObject and shadow
// rendering both skip an invisible subtree. Limit the list only inside
// the synchronous main draw, before camera-only occlusion. Keep
// parents, child order, transforms and the full graph for other cameras.
export function visibleWorld(world, draw) {
  const active=[];
  let busy=false;
  return function render(prepare){
    if(busy) return draw();
    const all=world.children;
    for(let i=0;i<all.length;i++){
      const m=all[i];
      if(m.visible!==false) active.push(m);
    }
    busy=true;
    try {
      // A hidden wall can cast a visible shadow. Occlusion marks it
      // invisible while Three builds the camera list, then restores it
      // inside the shadow pass. Include it here for both operations.
      prepare?.();
      world.children=active;
      return draw();
    } finally {
      world.children=all;
      active.length=0;
      busy=false;
    }
  };
}
