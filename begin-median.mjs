// At the Azrieli footbridge the west shoulder had been traced through the
// narrow paved divider to the next southbound carriageway. Both inner edges
// were also marked as a junction for more than 120 m. Footprint and extent
// checked against the city's August 2022 aerial. Width is an estimate.
const WEST=473, EAST=14570;
const range = (id,side) => id===WEST && side>0 ? [40,168] :
    id===EAST && side<0 ? [20,144] : null;

export function dividerGaps(id,side,gaps) {
  const run=range(id,side);
  if(!run) return gaps;
  const [a,b]=run, clipped=[];
  for(const [s,t] of gaps){
    if(s<a) clipped.push([s,Math.min(t,a)]);
    if(t>b) clipped.push([Math.max(s,b),t]);
  }
  return clipped;
}

// Restore the inner face along the reserved strip, and pass the same widths
// to the clearance tests, the paint and the shader. Keep the raw survey intact.
export function beginMedian(records) {
  const k=records.get(WEST);
  if(!k || k.m!==24 || records.get(EAST)?.m!==18) return false;
  const l=k.l.slice();
  // Extra centimetres in units of five, at eight-metre intervals. The
  // nominal widths stay clear of the divider, even at its narrow north end.
  l.set([0,0,4,10,16,23,29,35,40,43,46,48,48,46,40,32,24,15],4);
  // The readings are distances at cell centres. Interpolate over the
  // eight metres, instead of stepping from one value to the next.
  function median(s) {
    const t=Math.max(4,Math.min(21,s/8-.5)),i=Math.floor(t);
    return (l[i]+(l[i+1]-l[i])*(t-i))*.05;
  }
  records.set(WEST,{...k,l,median});
  return true;
}
