// The lower envelope of planes gives the exact height at a point on
// the roof. The same intersection parameters close the rake and eaves.
export function roofPlanes(axis, overhang, rise) {
  const { x, y, ux, uy, hu, hv, form } = axis;
  const u = p => (p[0]-x)*ux + (p[1]-y)*uy;
  const v = p => (p[1]-y)*ux - (p[0]-x)*uy;
  const a = hu+overhang, b = hv+overhang;
  const along = rise/(form === 'pyramidal' ? a : b);
  const across = rise/b;
  if (form==='skillion') return [p => .5*across*(b+v(p))];
  const slopes = [p => across*(b+v(p)), p => across*(b-v(p))];
  if (form!=='gabled') slopes.push(p => along*(a+u(p)), p => along*(a-u(p)));
  return slopes;
}

export function edgeKnots(slopes, a, b) {
  const lo=slopes.map(f=>f(a)), hi=slopes.map(f=>f(b));
  const points=[0,1];
  for(let k=0;k<lo.length;k++)for(let j=0;j<k;j++){
    const x=lo[k]-lo[j], y=hi[k]-hi[j];
    if(x*y>=0)continue;
    const t=x/(x-y), h=lo[k]+t*(hi[k]-lo[k]);
    if(t<1e-6 || t>1-1e-6 || points.some(v=>Math.abs(t-v)<1e-6)) continue;
    if(lo.every((v,i)=>v+t*(hi[i]-v)>=h-1e-6))points.push(t);
  }
  return points.sort((a,b)=>a-b);
}
