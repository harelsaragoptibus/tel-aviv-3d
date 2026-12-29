// Raw SIRI reports are used only for queue priority. Actual placement
// still requires a mapped track, the fit test and free lane reservations.
export function reportRange2(reports,time,distance2){
  const n=reports.length-1;
  if(time<=reports[0].t)return distance2(reports[0].x,reports[0].y);
  if(time>=reports[n].t)return distance2(reports[n].x,reports[n].y);
  let i=0,j=n;
  while(j-i>1){
    const k=(i+j)>>1;
    if(reports[k].t<=time)i=k;
    else j=k;
  }
  const a=reports[i],b=reports[j];
  const s=(time-a.t)/Math.max(1,b.t-a.t);
  return distance2(a.x+s*(b.x-a.x),a.y+s*(b.y-a.y));
}

export function boarding(c){
  const front=[],close=[],out=[],queue=[];
  let phase=0;
  return {
    begin(frame){
      front.length=close.length=out.length=queue.length=0;
      phase=frame&3;
    },
    offer(r,t,index){
      if(t<(r.back||0))return;
      if(c.focused?.(r)||r.rail){front.push(r);return;}
      // Only unscheduled journeys take turns. A visible driver, a
      // withdrawal and every expiry are always processed in step().
      if((index&3)!==phase)return;
      const d2=c.distance2?reportRange2(r.p,t,c.distance2):0;
      if(d2<=320*320)front.push(r);
      else if(d2<=1150*1150)close.push(r);
      else out.push(r);
    },
    pending(){
      for(const r of front)queue.push(r);
      for(const r of close)queue.push(r);
      for(const r of out)queue.push(r);
      return queue;
    }
  };
}
