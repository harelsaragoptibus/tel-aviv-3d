// node scripts/terrain_tiles.mjs, after updating either height field.
// Bottom-up longest-edge bisection. Use the sum of the midpoint error
// and the worse child error to bound deviation over the sampled grid.
// Shared edges propagate splits across root boundaries before encoding.
import {writeFileSync} from 'node:fs';
import {hillAt,townAt} from '../hill.js';
import {eachRoot} from '../terrain-surface.mjs';
import {X,Y,W,H,C} from '../city-heights.mjs';
function bake(grid,evalHeight,tolerance){
  const {width,height,step,span,x,y}=grid, stride=width+1;
  if(width%span || height%span || span&(span-1))throw Error('uneven terrain roots');
  const field=new Float32Array(stride*(height+1));
  for(let j=0;j<=height;j++)for(let i=0;i<=width;i++)field[j*stride+i]=evalHeight(x+i*step,y+j*step);
  const split=new Uint8Array(field.length);
  const depth=2*Math.log2(span);
  function error(a,b,c,n){
    if(!n)return 0;
    const m=(a+b)/2;
    const local=Math.abs(field[m]-(field[a]+field[b])/2);
    const max=local+Math.max(error(c,a,m,n-1),error(b,c,m,n-1));
    if(max>tolerance)split[m]=1;
    return max;
  }
  eachRoot(grid,(a,b,c)=>error(a,b,c,depth));
  let changed;
  function join(a,b,c,n){
    if(!n)return 0;
    const m=(a+b)/2;
    const left=join(c,a,m,n-1),right=join(b,c,m,n-1);
    if(!split[m] && (left||right)){split[m]=1;changed=true;}
    return split[m];
  }
  do{changed=false;eachRoot(grid,(a,b,c)=>join(a,b,c,depth));}while(changed);
  let count=0,bit=0;
  const flags=[];
  function push(value){
    const at=bit>>3;
    flags[at]=(flags[at]||0)|(value<<(bit++&7));
  }
  function emit(a,b,c,n){
    const m=(a+b)/2;
    if(n && split[m]){
      push(1);emit(c,a,m,n-1);emit(b,c,m,n-1);
    }else{
      push(0);
      // The level support plane already covers the lowest five centimetres.
      if(Math.max(field[a],field[b],field[c])>.02){push(1);count++;}
      else push(0);
    }
  }
  eachRoot(grid,(a,b,c)=>emit(a,b,c,depth));
  console.log(x,y,count,'triangles',flags.length,'bytes');
  return {...grid,flags:Buffer.from(flags).toString('base64')};
}
const patches=[
  bake({x:X,y:Y,width:W*32,height:H*32,step:C/32,span:64},townAt,.052),
  bake({x:-5208,y:-6672,width:84*8,height:140*8,step:3,span:32},hillAt,.05)
];
writeFileSync(new URL('../terrain-faces.mjs',import.meta.url),
  '// Generated from city-heights, spiegel-grid and ridge by scripts/terrain_tiles.mjs.\nexport const patches='+JSON.stringify(patches)+';\n');
