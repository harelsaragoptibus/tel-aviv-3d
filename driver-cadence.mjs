// Keep a separate time phase for every driver. An 83 ms frame must
// not collapse the scheduler to interval one for the whole city.
// The next deadline stays on its own clock even when a picture is late.
export function waitForPlan(d,id,dist2,priority,dt){
  if(priority||dist2<=250*250){
    d.planPeriod=d.planLeft=0;
    return false;
  }
  const period=dist2<=640*640 ? .078 : dist2<=1500*1500 ? .146 : .198;
  let left=d.planLeft;
  if(!d.planPeriod)left=period*((Math.imul(id|0,0x9e3779b1)>>>0)/4294967296);
  else if(d.planPeriod!==period)left*=period/d.planPeriod;
  d.planPeriod=period;
  left-=dt;
  if(left>1e-6 && (d.saved||0)+dt<.234){
    d.planLeft=left;
    return true;
  }
  d.planLeft=Math.min(period,Math.max(0,left+period));
  return false;
}
