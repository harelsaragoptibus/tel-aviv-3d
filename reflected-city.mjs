// Build the reflection height field from the same footprints as the camera.
// Some records are rocks, duplicate outlines, road shelters or surveyed
// proxies for hand-built landmarks. They must never become mirrored walls.
export function* reflectedCity(tiles, tileWidth, x, y, radius, detail=false) {
  const reach=radius+60;
  for(const t of tiles) {
    if(Math.abs(t.cx-x)>reach+tileWidth*.5 || Math.abs(t.cy-y)>reach+tileWidth*.5)continue;
    for(const b of t.buildings) {
      if(!b.pts || b.onRoad || b.hidden || Math.abs(b.cx-x)>reach || Math.abs(b.cy-y)>reach)continue;
      const l=b.paint?(b.paint[0]+b.paint[1]+b.paint[2])/765:.75;
      const lift=(b.hl||0)+(b.shoreLevel||0);
      if(!b.vols) {
        const roof=Math.max(2.2,b.h)+lift;
        yield detail ? [b.pts,roof,l,b,null,lift+(b.arc?.y||0)] : [b.pts,roof,l];
        continue;
      }
      for(const v of b.vols) {
        if(!(v.y1>(v.y0??0)) || !v.pts || v.pts.length<3)continue;
        const ring=v.p1 || v.pts;
        yield detail ? [ring,v.y1+lift,l,b,v,lift+(v.y0||0)] : [ring,v.y1+lift,l];
      }
    }
  }
}
