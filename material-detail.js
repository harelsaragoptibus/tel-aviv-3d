// Desktop reuses the normal and roughness already fetched with the colour.
// Project grooves in world metres. No extra texture unit, UV seam or draw.
const COURSING = `
void ashlar(vec2 p, float scale, inout vec3 paint, inout vec3 nr) {
  // Dressed limestone, alternating beds. Slight colour changes are per
  // stone, the fractures and tool marks use the surface scan.
  vec2 q=p/scale;
  float row=floor(q.y/.32), lengthM=.62+.24*mH(vec2(21.,row));
  vec2 span=vec2(lengthM,.32);
  vec2 b=q/span+vec2(.44*mod(row,2.)+.16*mH(vec2(row,5.)),0.);
  vec2 v=fract(b)-.5, edge=(.5-abs(v))*span;
  float seed=mH(floor(b)+.17);
  float px=max(fwidth(p.x),fwidth(p.y))/scale;
  float near1=1.-smoothstep(.075,.28,px);
  float depth=1.-smoothstep(.001,.016+px,min(edge.x,edge.y));
  paint*=mix(vec3(1.),mix(vec3(.90,.85,.77),vec3(1.05,1.04,1.015),seed),near1);
  paint*=1.-.32*depth*near1*(1.-smoothstep(.02,.13,px));
  nr.xy=nr.xy*.80+sign(v)*(1.-smoothstep(vec2(.001),vec2(.019+px),edge))*.31*near1;
  nr.z=clamp(.68+.18*nr.z+.09*depth,.69,.96);
}
`;
export const limestone = COURSING;

const GRAIN_NORMAL = `#include <normal_fragment_maps>
{
  vec3 axis = abs(vGN);
  vec3 delta = axis.y>axis.x && axis.y>axis.z ? vec3(gNr.x,0.,gNr.y)
    : axis.x>axis.z ? vec3(0.,gNr.y,gNr.x) : vec3(gNr.xy,0.);
  delta = mat3(viewMatrix)*delta;
  normal=normalize(normal + (delta-normal*dot(normal,delta))*GRAIN_RELIEF);
}`;

// Use a separate roughness for each substrate. Grain is shallow on a
// sealed panel. The flaked and cast surfaces scatter more light.
export function scannedDetail(sh, weight, stone=false) {
  if (!sh.fragmentShader.includes('#include <roughnessmap_fragment>')) return;
  if (stone) {
    sh.fragmentShader = sh.fragmentShader.replace('vec3 gNr;', 'vec3 gNr;\n'+COURSING)
      .replace('diffuseColor.rgb *= mix(vec3(1.0), det,',
        'if (a.y<max(a.x,a.z)*.55) ashlar(q,1.0,diffuseColor.rgb,gNr); diffuseColor.rgb *= mix(vec3(1.0), det,');
  }
  sh.fragmentShader=sh.fragmentShader
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor = clamp(mix(roughnessFactor,gNr.z,.48),.42,.99);`)
    .replace('#include <normal_fragment_maps>', GRAIN_NORMAL.replace('GRAIN_RELIEF',weight.toFixed(3)));
}

export const TREE_SURFACE = `
  vec3 treeDetail = vec3(0.,0.,.80);
  vec3 fibre = vec3(0.);
`;

// Tree coordinates are local, including the direction of the bark. Keep
// the three projected samples and rotate their tangent detail with the tree.
export const BARK = `
  float bl = vLP.y>7. ? 13. : 11.;
  vec3 bw=pow(abs(normalize(vLN)),vec3(4.)), dx,dy,dz,nx,ny,nz;
  bw/=max(.001,bw.x+bw.y+bw.z);
  mSample(bl,vLP.zy*.9,true,dx,nx);
  mSample(bl,vLP.xz*.9,true,dy,ny);
  mSample(bl,vLP.xy*.9,true,dz,nz);
  diffuseColor.rgb*=dx*bw.x+dy*bw.y+dz*bw.z;
  fibre=vec3(0.,nx.y,nx.x)*bw.x+vec3(ny.x,0.,ny.y)*bw.y+vec3(nz.xy,0.)*bw.z;
  treeDetail.z=clamp(.59+.36*dot(vec3(nx.z,ny.z,nz.z),bw),.69,.98);
`;

export const WOOD_NORMAL = `#include <normal_fragment_maps>
  if(vLuv.x<0.) {
    vec3 g=normalize(vLN);
    // A branch may be twisted, so use the local face differentials
    // instead of assuming one orientation across all the instances.
    vec3 ux=dFdx(vLP), uy=dFdy(vLP);
    vec3 tg=fibre-g*dot(fibre,g);
    vec3 eyeX=dFdx(-vViewPosition), eyeY=dFdy(-vViewPosition);
    vec3 a=cross(eyeY,normal), b=cross(normal,eyeX);
    float inv=inversesqrt(max(1.e-12,max(dot(a,a),dot(b,b))));
    vec3 relief=(a*dot(ux,tg)+b*dot(uy,tg))*inv;
    normal=normalize(normal+.64*relief*inversesqrt(max(1.e-10,max(dot(ux,ux),dot(uy,uy)))));
  }`;

export const LEAF_ROUGH = `#include <roughnessmap_fragment>
  roughnessFactor=vLuv.x<0. ? treeDetail.z : mix(.48,.73,clamp(diffuseColor.g*2.2,0.,1.));`;
