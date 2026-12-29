// The transport inventory contains marked parking areas as well as
// physical racks. The white stencil may be used on the road or a hard
// pavement. Check the ends too, so the paint cannot finish in a bed.
export function canMark(row,ground,roadGap,ride,landing){
  const [,x,y,yaw,,w,,l]=row,c=Math.cos(yaw),s=Math.sin(yaw);
  for(const [u,v] of [[0,0],[.4,.36],[.4,-.36],[-.4,.36],[-.4,-.36]]){
    const a=x+u*w*c+v*l*s,b=y+u*w*s-v*l*c,k=ground(a,b);
    if(!(k>=1&&k<=5||k===9||k===0&&roadGap(a,b)<-.1))return false;
    if(ride(a,b,.18)||landing(a,b,.15))return false;
  }
  return true;
}

// One flat stencil, drawn in the same instance as the perimeter.
// Coordinates scale with the length and width of the surveyed bay.
export function bayPaint(THREE){
  const p=[];
  function face(a,b,c,d){
    for(const [x,z] of [a,c,b,c,d,b])p.push(x,0,z);
  }
  function bar(x,z,u,v,w){
    const f=.5*w/Math.hypot(v-z,u-x),a=(v-z)*f,b=(x-u)*f;
    face([x-a,z-b],[x+a,z+b],[u-a,v-b],[u+a,v+b]);
  }
  for(const s of [-1,1]){
    bar(-.5,.472*s,.5,.472*s,.056);
    bar(.482*s,-.444,.482*s,.444,.036);
    const ring=(i,r)=>[s*.19+Math.cos(i*Math.PI/6)*r,.093+Math.sin(i*Math.PI/6)*1.27*r];
    for(let i=0;i<12;i++)face(ring(i,.036),ring(i,.065),ring(i+1,.036),ring(i+1,.065));
  }
  bar(-.18,.091,-.1,.119,.035);
  bar(-.11,.119,.095,.119,.04);
  bar(.085,.11,.146,-.054,.036);
  bar(.19,.091,.119,-.217,.032);
  bar(.037,-.207,.137,-.226,.044);
  const n=p.length/3,normal=new Float32Array(n*3),col=new Float32Array(n*3);
  for(let j=0;j<n;j++){normal[3*j+1]=1;col.set([.733,.718,.644],3*j);}
  const g=new THREE.BufferGeometry();
  for(const [attr,data] of [['position',p],['normal',normal],['color',col]])
    g.setAttribute(attr,new THREE.Float32BufferAttribute(data,3));
  return g;
}
