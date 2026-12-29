// The physical survey and the route feed describe different things.
// Keep the unshifted row on each model. A shelter moved to clear a
// carriageway is never a new stop or a reason to move a GTFS point.
const nameKey = s => s.replace(/[״׳"'.’\s]/g,'');
const distance = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
function add(map,key,value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key,[value]);
}

// A public platform can have several stop IDs (and sets of routes).
// Require the code, location AND original name to agree before combining.
export function stopGroups(stops) {
  const ids = [], groups = new Map();
  for (let i=0; i<stops.length; ++i) {
    const [x,y,code,name] = stops[i];
    if (!+code) { ids.push([i]); continue; }
    const key = [code,x,y,name].join('|');
    add(groups,key,i);
    ids.push(groups.get(key));
  }
  return ids;
}

function soleNearest(point, candidates, locate) {
  let best, d1=Infinity, d2=Infinity;
  for (const candidate of candidates || []) {
    const d=distance(point,locate(candidate));
    if (d<d1) { best=candidate; d2=d1; d1=d; }
    else if (d<d2) d2=d;
  }
  if (d1<=23 && d2-d1>Math.max(6,d1*.5)) return best;
}

// Direction comes from the published route at this specific call.
// The GTFS point and the point being tested must be on the same side.
// Reject ambiguous centreline positions instead of guessing a platform.
function sameSide(point, ids, {stops,routes}, shapes) {
  const stop=stops[ids[0]];
  if (distance(stop,point)<.25) return true;
  let found=false;
  for (const id of ids) for (const rid of stops[id][5]) {
    const rt=routes[rid], shape=rt && shapes[rt.sh];
    if (!shape || rt.t!==3) continue;
    const idx=rt.st.indexOf(id), d=rt.sd[idx];
    if (!Number.isFinite(d) || rt.st.indexOf(id,idx+1)>=0) continue;
    const {pts,cum}=shape;
    let low=1, high=cum.length-1;
    while (low<high) {
      const mid=(low+high)>>1;
      if (cum[mid]<d) low=mid+1;
      else high=mid;
    }
    if (!pts[low]) continue;
    const [x,y]=pts[low-1], [u,v]=pts[low], len=cum[low]-cum[low-1];
    if (len<=0) continue;
    const dx=(u-x)/len, dy=(v-y)/len;
    const lateral=(stop[1]-y)*dx-(stop[0]-x)*dy;
    if (Math.abs(lateral)<1 || Math.abs(lateral)>18) continue;
    if (((point[1]-y)*dx-(point[0]-x)*dy)*Math.sign(lateral)<.8) return false;
    if (lateral<0) found=true; // a bus boards from its right
  }
  return found;
}

export function linkShelters(feed, shapes, survey, drawn, groups) {
  const {stops}=feed, coded=new Set(), models=new Map(), names=new Map(), codes=new Map();
  for (const row of survey) {
    if (+row[3]) coded.add(+row[3]);
    if (row[2]) add(models,nameKey(row[2]),row);
  }
  for (let i=0; i<stops.length; ++i) {
    if (groups[i][0]!==i) continue;
    const s=stops[i];
    if (+s[2]) add(codes,+s[2],i);
    if (s[3]) add(names,nameKey(s[3]),i);
  }
  const byModel=new Map(), target=new Map(), best=new Map();
  const station=i=>stops[i];
  for (const model of drawn) {
    const src=model.surveyStop;
    const code=+src[3], key=src[2] && nameKey(src[2]);
    const id=soleNearest(src,code ? codes.get(code) : names.get(key),station);
    if (id===undefined) continue;
    const stop=stops[id], ids=groups[id];
    if (code) byModel.set(model,id);
    else {
      if (coded.has(+stop[2])) continue;
      if (soleNearest(stop,models.get(key),s=>s)!==src) continue;
      if (!sameSide(src,ids,feed,shapes)) continue;
    }
    // Check again after collision avoidance, including the opposite
    // direction at a pair of stops with identical street names.
    const actual=[model.x,model.y], d=distance(actual,stop);
    if (soleNearest(actual,names.get(nameKey(stop[3])),station)!==id) continue;
    if (!sameSide(actual,ids,feed,shapes)) continue;
    byModel.set(model,id);
    if (d<(best.get(id)??Infinity)) { best.set(id,d); target.set(id,model); }
  }
  return {byModel,target};
}
