import { AlwaysStencilFunc, EqualStencilFunc, KeepStencilOp, ReplaceStencilOp,
  AlwaysDepth, LessEqualDepth } from 'three';

// First the bridge channel (-4900), then all opaque city shells, then
// the shore copy (-4000) and the town. A wall can hide a kilometre of
// textured asphalt. Keep the existing paint order among the flat layers.
export const shellOrder = -4520;
const channel = 1;
const wall = 2;

export function earlyShells(mat) {
  // Preserve bit zero written by the Ayalon channel. Bit one means a
  // shell passed depth here. It is only needed for the inset river.
  Object.assign(mat,{
    stencilWrite:true,stencilFunc:AlwaysStencilFunc,
    stencilWriteMask:wall,stencilRef:wall,
    stencilFail:KeepStencilOp,stencilZFail:KeepStencilOp,stencilZPass:ReplaceStencilOp
  });
}

export function surfaceDepth(m,early) {
  const mat=m.material;
  m.userData.flatLayer=true;
  const inset=mat.userData.insetRiver===true;
  mat.depthTest=early||inset;
  mat.depthWrite=inset;
  mat.depthFunc=inset?AlwaysDepth:LessEqualDepth;
  // A lowered river writes real depth *through* the town plane. It
  // must spare both channels and buildings. Other ground obeys depth,
  // including the sloped portion in front of a house's foundation.
  mat.stencilWrite=true;
  mat.stencilRef=0;
  mat.stencilFunc=EqualStencilFunc;
  mat.stencilFuncMask=channel|(early&&inset?wall:0);
}
