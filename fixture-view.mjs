import { opticalReach } from './local-optics.mjs?v=142';

// A post can still stand out at 200 m when a bicycle underneath it no
// longer occupies a pixel. Compare the slant distance with each kit's own
// reach. Keep the existing radius in street views and a margin on descent.
export function fixtureView(camera, ground, low) {
  const ceiling = low ? 150 : 300;
  if (!camera) return { rise:0, radius:ceiling };
  const p = camera.position;
  const rise = Math.min(ceiling,Math.max(0,p.y-ground-9)/opticalReach(camera));
  const radius = Math.ceil(Math.sqrt(ceiling**2-rise**2));
  return { rise, radius };
}

export function fixtureCells(x,y,radius,side) {
  const cells = [];
  const edge = radius + Math.SQRT1_2*side;
  for (let i=Math.floor((x-radius)/side);i<=Math.floor((x+radius)/side);i++) {
    for (let j=Math.floor((y-radius)/side);j<=Math.floor((y+radius)/side);j++) {
      const d = Math.hypot((i+.5)*side-x,(j+.5)*side-y);
      if (d <= edge) cells.push([d,i,j]);
    }
  }
  return cells.sort((a,b)=>a[0]-b[0]);
}

// Queries for collision or seating always build a complete cell. Rendering
// can prepare these same cells in slices, publishing a progressively wider
// ring as it is filled in. Cancelling a view never discards a built cell.
export function stageFixtures(cells, build, publish, preload) {
  let cursor=0, next=6;
  const near=[];
  return function advance(budget, clock=()=>performance.now()) {
    if (cursor===cells.length) return true;
    const stop=clock()+budget;
    do {
      const [d,i,j]=cells[cursor++];
      const cell=build(i,j);
      near.push([d,cell]);
      preload(cell);
    } while (cursor<cells.length && clock()<stop);
    if (cursor>=next || cursor===cells.length) {
      publish(near);
      next=Math.max(next*2, cursor+12);
    }
    return cursor===cells.length;
  };
}
