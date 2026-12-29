// A curbside placement may clear one direction of a divided boulevard but
// still sit on an island. Use the two actual carriageways, measuring clear
// width between asphalt edges, even when their widths or axes differ.
export function betweenLanes(x,y,p,q,widths){
  const along=p.dx*q.dx+p.dy*q.dy;
  if(along>-.827)return false;
  const ax=x-p.px,ay=y-p.py,bx=x-q.px,by=y-q.py;
  if(ax*bx+ay*by>=0)return false;
  // Left of both one-way tracks in right-hand traffic. A local street
  // facing the wrong way or a Y at a junction is not a divided road.
  const a=ay*p.dx-ax*p.dy,b=by*q.dx-bx*q.dy;
  const w=widths[p.e]*.5,h=widths[q.e]*.5;
  if(a<w-.26||b<h-.26||a+b>w+h+12.8)return false;
  // A cross section beyond an endpoint is allowed only for a small
  // break where survey edges meet. Don't project through an intersection.
  return Math.abs(p.dx*ax+p.dy*ay)<2.64&&Math.abs(q.dx*bx+q.dy*by)<2.64;
}
export function isRefuge(nearEdges,ed,ew,classes,ec){
  const candidate=Uint8Array.from(ed,(v,i)=>+(!!v&&ew[i]>=3&&
    /^(primary|secondary|tertiary|trunk|motorway|busway|unclassified|residential|road)(_link)?$/.test(classes[ec[i]])));
  return (x,y)=>{
    const edges=nearEdges(x,y,22);
    for(let j=0;j<edges.length;j++){
      const p=edges[j];
      if(!candidate[p.e])continue;
      for(let k=0;k<j;k++){
        const q=edges[k];
        if(candidate[q.e]&&betweenLanes(x,y,p,q,ew))return true;
      }
    }
    return false;
  };
}
