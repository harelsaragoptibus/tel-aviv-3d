// Distance from the NE end of the municipal pedestrian centreline.
// The 2023 aerial shows an open forecourt, then a near-continuous pair of
// pale roofs with a few transverse openings farther down HaCarmel. The
// stock changes daily. Reconstruct the character of the textile end from
// the street photograph, without inventing addresses or named shops.
export function marketRow(s,side,q) {
  if (s<32 || s>423) return null;
  if ([80,132,179,213,249,288,311,326,359].some(v=>Math.abs(s-v)<1.88))return null;
  const covered=s<304 || (s>329 && s<418);
  let kind=q<.54?'food':q<.64?'spice':q<.70?'olive':q<.92?'cloth':'bags';
  if(s<39)kind=side<0?'hats':'cloth';
  else if(s<90)kind=q<.54?'cloth':q<.69?'hats':q<.9?'bags':'food';
  else if(q>.969)kind='hats';
  const textile=kind==='cloth'||kind==='bags'||kind==='hats';
  return {kind,covered,textile};
}

// Give each vendor a position inside their own bay. A second browsing
// customer is possible only where there is room for the through lane.
export function browsing(o,at,q,pair,shift) {
  if (o<2.6 || q>.88)return [];
  return o>3 && pair<.48 ? [at(-.54+.18*shift,-1.07),at(.55-.22*shift,-1.15)]
    : [at(1.4*(shift-.5),-1.04)];
}

export function canvasFrame(B,box,at,o,z,side,s,low,C) {
  const light=(Math.floor(s/2.55)+(side===1?1:2))%3===0;
  const rust=0x71665b, zinc=0x92918a;
  // Two steel outriggers support the loose centre edges and the smaller
  // battens. A pair of stays picks the fluorescent fixture up from them.
  const edge=.33, centre=-o+.09, front=z-.174;
  for(const u of [-1.18,1.18]){
    box(B,u,.5*(edge+centre),front,front+.055,.046,edge-centre,rust);
    box(B,u,-.51,front-.44,front+.11,.047,.045,zinc);
    if(!low){
      const a=at(u,-.51), b=at(u,-1.47), p=[a[0],front-.375,-a[1]];
      B.quad(p,[b[0],front,-b[1]],[b[0],front+.048,-b[1]],[p[0],p[1]+.048,p[2]],C(zinc));
    }
  }
  for(const v of low ? (light?[-.92]:[]) : [centre,-.92])box(B,0,v,front-.037,front,2.52,.033,zinc);
  if(!light)return null;
  for(const u of [-.51,.51])box(B,u,-.92,front-.24,front-.005,.014,.014,rust);
  box(B,0,-.92,front-.278,front-.224,1.33,.133,0x5c615e);
  for(const u of [-.645,.645])box(B,u,-.92,front-.344,front-.273,.052,.133,0x929089);
  return [...at(0,-.92),front-.31];
}


// Keep the trunk and a little branch clearance out of the complete
// overhead rectangle. Checking the outer counter alone missed trees
// beside the centre seam and immediately behind the uprights.
export function blockCanvas(x,y,nx,ny,o,trees) {
  return trees(x+nx*o*.5,y+ny*o*.5,4.1).some(([tx,ty])=>{
    const dx=tx-x,dy=ty-y;
    const v=dx*nx+dy*ny,u=dy*nx-dx*ny;
    return Math.abs(u)<1.82 && v>-.62 && v<o+1.28;
  });
}
