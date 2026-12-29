# python scripts/trees/far_pack.py OUTDIR REPO : the raw pictures of far_bake.mjs become tex/fartree_*.webp and fartrees.json
import sys,json,numpy as np
from PIL import Image
src,repo=sys.argv[1:3]; J=json.load(open(src+'/far.json')); w,h,c=J['w'],J['h'],J['cell']
def fine_leaf_coverage(a):
    # Jacaranda and royal poinciana use the same fine leaflets (cell 10).
    # Small sprays cover only a fraction of an atlas pixel. Approximate
    # two overlapping sprays before mip reduction, preserving open gaps
    # and fully opaque wood. Dormant branches keep their original masks.
    per_kind = 4 * len(J['el'])
    for kind in (7, 10):
        for cell in range(kind * per_kind, (kind + 1) * per_kind):
            y, x = divmod(cell, J['cols'])
            alpha = a[y*c:(y+1)*c, x*c:(x+1)*c, 3]
            p = alpha.astype(np.float32) / 255
            alpha[:] = np.rint(255 * p * (2 - p)).astype(np.uint8)

def fill(a):  # colour spreads into the clear parts, so that small pictures do not darken at the rim
    a=a.astype(np.float32); al=a[...,3:]/255; out=a[...,:3]*(al>0); have=(al>0).astype(np.float32); C=a.reshape(h//c,c,w//c,c,4)
    m=(C[...,:3]*(C[...,3:]/255)).sum((1,3))/np.maximum((C[...,3:]/255).sum((1,3)),1e-3); mean=np.repeat(np.repeat(m,c,0),c,1)
    for _ in range(10):
        s=np.zeros_like(out); n=np.zeros_like(have)
        for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)): s+=np.roll(out*have,(dy,dx),(0,1)); n+=np.roll(have,(dy,dx),(0,1))
        new=(have==0)&(n>0); out=np.where(new,s/np.maximum(n,1),out); have=np.where(new,1,have)
    return np.concatenate([np.where(have>0,out,mean),a[...,3:]],-1)
for name in ('colour','normal'):
    a=np.fromfile(f'{src}/{name}.raw',np.uint8).reshape(h,w,4)
    fine_leaf_coverage(a)
    f=fill(a)[::-1]  # row 0 of the drawing is its foot
    for tag,s in (('',1 if name=='colour' else 2),('_s',2 if name=='colour' else 4)):
        k=f.reshape(h//s,s,w//s,s,4).mean((1,3)); im=Image.fromarray(k.round().clip(0,255).astype(np.uint8),'RGBA' if name=='colour' else 'RGBA')
        if name=='normal': im=im.convert('RGB')
        im.save(f'{repo}/tex/fartree_{name}{tag}.webp',quality=86 if name=='colour' else 80,method=6,alpha_quality=90)
json.dump({k:J[k] for k in('cell','cols','rows','el','kinds')},open(repo+'/fartrees.json','w'),separators=(',',':'))
