// Positions come from the same vertex animation textures as the people.
// Split shoes only once in the neutral pose. The inside of a shoe can
// cross the body's centre line during a stride.
export function contactFrames(standing,walk,n,rows){
  const wait=rows.wait,phone=rows.phone;
  if(wait==null || !standing || !walk)return null;
  const feet=[[],[]],base=4*n*wait;
  for(let i=0;i<n;i++){
    const k=base+4*i;
    if(standing[k+1]<.085)feet[+(standing[k]>0)].push(i*4);
  }
  if(!feet[0].length||!feet[1].length)return null;

  // Measure the planted portion of each outsole and how far the leading
  // heel or toe clears the street. Raised toes should not darken the floor.
  function stance(data,row){
    const start=n*row*4;
    return feet.map(offsets=>{
      let lift=Infinity;
      for(const j of offsets)lift=Math.min(lift,data[start+j+1]);
      let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
      for(const j of offsets){
        const k=start+j;
        if(data[k+1]>lift+.039)continue;
        x0=Math.min(x0,data[k]);x1=Math.max(x1,data[k]);
        z0=Math.min(z0,data[k+2]);z1=Math.max(z1,data[k+2]);
      }
      return {x:(x0+x1)/2,z:(z0+z1)/2,lift,
        length:Math.min(.44,Math.max(.17,z1-z0+.128))};
    });
  }
  const fixed=[];
  fixed[wait]=stance(standing,wait);
  if(phone!=null)fixed[phone]=stance(standing,phone);
  return {fixed,cycle:Array.from({length:16},(_,i)=>stance(walk,i))};
}

// Add to the existing tyre/seat contact batch. The Y basis of its flat
// quad carries opacity, independently of the height of the instance.
export function pedestrianContact(people,folk,frames,eye,batch,matrix,low){
  if(!eye)return;
  const reach=low?17:27,limit=reach*reach;
  const data=matrix.elements;
  for(let i=0;i<people.length;i++){
    const source=frames[i];
    if(!source)continue;
    for(let group=0;group<2;group++){
      const mesh=group?folk[i].m:people[i];
      if(!mesh.count)continue;
      const factors=(group?folk[i].at:mesh.userData.ia).array;
      const a=mesh.instanceMatrix.array;
      for(let j=0;j<mesh.count;j++){
        if(batch.count+2>batch.instanceMatrix.count)return;
        const m=j*16,k=j*4,x=a[m+12],y=a[m+13],z=a[m+14];
        const d=(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2;
        if(d>=limit||a[m+5]<=0)continue;
        const t=group?0:factors[k]*16,frame=Math.floor(t),f=t-frame;
        const p=group?source.fixed[factors[k]]:source.cycle[frame&15];
        if(!p)continue; // cyclists, motor riders and seated poses
        const q=group?p:source.cycle[(frame+1)&15];
        // getMatrixAt unwinds level.js's per-instance bridge/coast lift.
        // The contact batch receives its own lift under each separate
        // footprint, so only the pose's local platform height is retained.
        mesh.getMatrixAt(j,matrix);
        const floor=data[13];
        const fade=Math.min(1,3.3*(1-d/limit));
        for(let side=0;side<2;side++){
          const s=p[side],b=q[side];
          const above=Math.max(0,(s.lift+(b.lift-s.lift)*f)*a[m+5]);
          const alpha=.915*fade/(1+885*above*above);
          if(alpha<.035)continue;
          const sx=s.x+(b.x-s.x)*f,sz=s.z+(b.z-s.z)*f;
          const l=s.length+(b.length-s.length)*f+.049+above*.8, w=.245+above*.86;
          // Local +Z is forward. Use the actor's actual yaw, child
          // scale, measured boardwalk height and floor of a raised platform.
          matrix.identity();
          data[0]=a[m+8]*l;data[2]=a[m+10]*l;
          data[8]=-a[m]*w;data[10]=-a[m+2]*w;
          data[5]=alpha;
          data[12]=x+a[m]*sx+a[m+8]*sz;
          data[13]=floor+.003;
          data[14]=z+a[m+2]*sx+a[m+10]*sz;
          batch.setMatrixAt(batch.count++,matrix);
        }
      }
    }
  }
}
