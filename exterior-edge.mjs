// A surveyed courtyard adds a pair of seam edges and its own ring.
export function exteriorEdge(b,e) {
  for (const [at,count] of b.shift || []) if(e>=at)e+=count;
  return e;
}
