import {Object3D} from 'three';

// The stones and beach furniture are already in world coordinates. Group
// batches by their original visibility centres. The fine and coarse copies
// of a stone cluster use the same centre, including at a cell boundary.
export function coastalPages(world, side=240) {
  const bins=new Map(), cells=[];
  function push(row){
    const x=row.cx??row.x, y=row.cy??row.y;
    const id=Math.floor(x/side)*104729+Math.floor(y/side);
    let cell=bins.get(id);
    if(!cell){
      const group=new Object3D();
      group.userData.noPhoto=true;
      group.matrixAutoUpdate=group.matrixWorldAutoUpdate=false;
      group.visible=false;
      bins.set(id,cell={rows:[],group,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity,high:0});
      cells.push(cell);
    }
    const reach=row.max||row.reach+90;
    cell.x0=Math.min(cell.x0,x-reach);cell.x1=Math.max(cell.x1,x+reach);
    cell.y0=Math.min(cell.y0,y-reach);cell.y1=Math.max(cell.y1,y+reach);
    cell.high=Math.max(cell.high,row.max?150:40+row.reach*(row.reach>=1000?1.6:1));
    row.m.matrixAutoUpdate=row.m.matrixWorldAutoUpdate=false;
    row.m.visible=false;
    cell.group.add(row.m);
    cell.rows.push({row,x,y});
  }
  function publish(){
    for(const c of cells)world.add(c.group);
  }
  function tick(x,y,dist,on) {
    const d=Math.max(0,dist-40);
    for(const c of cells){
      if(!on||dist>=c.high||x<c.x0||y<c.y0||x>c.x1||y>c.y1){
        // Occlusion and reflection lists can also inspect a leaf directly.
        if(c.group.visible)for(const {row} of c.rows)row.m.visible=false;
        c.group.visible=false;
        continue;
      }
      let any=false;
      for(const e of c.rows){
        const {m,reach,min,max}=e.row;
        const dx=e.x-x,dy=e.y-y,t=dx*dx+dy*dy;
        m.visible=max?t<max*max&&dist<150:
          t<(reach+90)**2&&(d<reach||reach>=1000)&&d<reach*1.6&&!(min&&t<min*min&&dist<150);
        any||=m.visible;
      }
      c.group.visible=any;
    }
  }
  return {push,publish,tick};
}
