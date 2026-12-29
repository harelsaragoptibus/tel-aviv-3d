// A triangle is split on its longest edge, so siblings share its midpoint.
// The packed split flags are baked once from the same splines as the eye,
// buildings and road vertices. No camera-dependent cracks or LOD changes.
export function eachRoot({width,height,span},visit){
  const stride=width+1;
  for(let j=0;j<height;j+=span)for(let i=0;i<width;i+=span){
    const a=j*stride+i,b=a+span*(stride+1);
    visit(a,b,a+span*stride);
    visit(b,a,a+span);
  }
}

export function surfaceTriangles(patches,heightAt){
  const positions=[],indices=[],heights=[],normals=[],uv=[];
  const gradient=[];
  for(const patch of patches){
    const {x,y,step,width,height,flags}=patch;
    const bits=atob(flags),stride=width+1;
    let bit=0;
    const read=()=>{const n=bit++;return (bits.charCodeAt(n>>3)>>(n&7))&1;};
    const row=new Int32Array(stride*(Math.min(height,patch.span)+1));
    function vertex(i){
      // Keep only the last strip, including its common border.
      const slot=i%row.length;
      if(row[slot]){
        const q=row[slot]-1;
        if(positions[3*q+2]===-(y+Math.floor(i/stride)*step))return q;
      }
      const px=x+(i%stride)*step, py=y+Math.floor(i/stride)*step;
      const h=heightAt(px,py,gradient);
      const n=heights.length;
      row[slot]=n+1;
      positions.push(px,0,-py);
      uv.push((px+20000)/40000,(py+20000)/40000);
      heights.push(Math.max(h,1e-5));
      const size=Math.sqrt(1+gradient[1]**2+gradient[2]**2);
      normals.push(-gradient[1]/size,1/size,gradient[2]/size);
      return n;
    }
    function face(a,b,c){
      if(read()){
        const m=(a+b)/2;
        face(c,a,m);face(b,c,m);
      }else if(read())indices.push(vertex(a),vertex(b),vertex(c));
    }
    eachRoot(patch,face);
    if(Math.ceil(bit/8)!==bits.length)throw Error('Mismatched terrain triangulation');
  }
  return {positions,indices,heights,normals,uv};
}
