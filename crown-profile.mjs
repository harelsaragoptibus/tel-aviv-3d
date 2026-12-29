// All three detail levels and the small phone meshes use the same dimensions.
// Select the 98.5th percentile without sorting thousands of twig vertices on
// the render thread. Repeated radii are common around the stem.
export function crownQuantile(a) {
  let l=0,r=a.length-1;
  const rank=Math.floor(a.length*.985);
  while(l<r){
    const p=a[(l+r)>>>1];
    let i=l,j=r;
    while(i<=j){
      while(a[i]<p)i++;
      while(a[j]>p)j--;
      if(i<=j){
        const v=a[i];a[i++]=a[j];a[j--]=v;
      }
    }
    if(rank<=j)r=j;
    else if(rank>=i)l=i;
    else break;
  }
  return a[rank];
}

// A soft shoulder compresses the lowest sprays towards the crown base.
// Folding them back up would reverse their normals. Branches, aerial roots
// and the trunk are marked with a negative u and stay joined.
export function fitCrown(p,uv,radius,height,low=0) {
  const n=p.length/3;
  if(!radius||!n)return;
  const d=new Float64Array(n);
  let top=0;
  for(let i=0,j=0;i<n;i++,j+=3){
    d[i]=p[j]*p[j]+p[j+2]*p[j+2];
    top=Math.max(top,p[j+1]);
  }
  const xz=radius/(Math.sqrt(crownQuantile(d))||1),up=height/(top||1);
  const knee=Math.min(.58,(height-low)*.148),cap=radius*.924,r2=cap*cap;
  for(let i=0,j=0;i<n;i++,j+=3){
    let x=p[j]*xz,y=p[j+1]*up,z=p[j+2]*xz;
    if(uv[i*2]>=0){
      if(y<low+knee)y=low+knee*knee/(low+2*knee-y);
      const sq=x*x+z*z;
      if(sq>r2){
        const r=Math.sqrt(sq),a=radius-cap;
        const k=(radius-a*a/(r-cap+a))/r;
        x*=k;z*=k;
      }
    }
    p[j]=x;p[j+1]=y;p[j+2]=z;
  }
}
