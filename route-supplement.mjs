// Optional descriptions of public routes absent from the shipped timetable.
// Never associate a new route with a different operating date. Keep this
// short-lived cache independent of ride IDs, plates, stops and positions.
const serviceDate = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'
});
export function dateOfService(ms){
  const [day,month,year]=serviceDate.format(ms).split('/');
  return [year,month,day].join('-');
}

export function operatorFallback(id,agencies,names){
  const agency=agencies[id],op=agency?.he;
  return op?{op,opEn:agency.en||names[op]||''}:{};
}

const clean=value=>typeof value==='string' ? value.trim() : '';
function description(row){
  const label=String(row.route_short_name??'').trim();
  const op=clean(row.agency_name),to=clean(row.route_long_name);
  const ends=to.split('<->').map(s=>{
    const i=s.lastIndexOf('-');
    return (i>0?s.slice(0,i):s).trim();
  }).filter(Boolean);
  const info={};
  if(!/^(nan|null|none|undefined|)$/i.test(label))info.line=label;
  if(op)info.op=op;
  if(ends.length){info.to=ends.at(-1);info.ends=ends;}
  return Object.keys(info).length?info:null;
}

// An optional metadata failure must neither reject a position update nor
// cause every incoming packet to request all the same missing routes again.
export function routeSupplement(load,now=Date.now){
  const routes=new Map(),waiting=new Set(),later=new Map();
  let day='',generation=0;
  return {
    get(ref){return routes.get(String(ref));},
    async refresh(refs,date,apply){
      if(day!==date){
        day=date;generation++;
        routes.clear();waiting.clear();later.clear();
      }
      const token=generation,requests=[];
      for(const value of refs){
        const ref=String(value);
        if(!/^\d+$/.test(ref)||waiting.has(ref)||routes.has(ref)||now()<(later.get(ref)?.next||0))continue;
        requests.push(ref);
        waiting.add(ref);
      }
      for(let i=0;i<requests.length;i+=80){
        const group=requests.slice(i,i+80);
        let rows;
        try{rows=await load(group,date);}
        catch{rows=null;}
        if(generation!==token)return; // discard results from a previous day
        const accepted=new Set(group);
        let added=0;
        if(Array.isArray(rows))for(const row of rows){
          const ref=String(row?.line_ref);
          if(!accepted.has(ref))continue;
          const fields=description(row);
          if(fields){
            routes.set(ref,fields);
            later.delete(ref);
            accepted.delete(ref);
            added++;
          }
        }
        for(const ref of group)waiting.delete(ref);
        for(const ref of accepted){
          const count=(later.get(ref)?.count||0)+1;
          const delay=Array.isArray(rows)?600000:Math.min(300000,15000*2**Math.min(count-1,5));
          later.set(ref,{count,next:now()+delay});
        }
        if(added)apply();
      }
    }
  };
}
