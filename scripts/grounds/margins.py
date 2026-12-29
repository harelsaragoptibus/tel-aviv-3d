"""Build antialiased surface boundaries from straight_pack's half-metre labels.

Usage: python margins.py OLD_GND LOCAL_OSM_HW OUT [TILE ...]
An unmodified straight_pack output is the source (never the destination).
No web requests. The only land-cover change closes narrow survey slivers
between two matching paved surfaces along a mapped pedestrian alignment.
The bearing rows and the code/20 convention stay readable by old clients.
"""
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
import argparse
import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw

N, METRES, PAD = 2048, 1024, 16
PITCH = 2
STRIP = 128
# Same frame and pedestrian exclusions as straight_prep.py.
def path_index(source):
    sections = defaultdict(list)
    defaults = dict(footway=2.6, path=2, pedestrian=5, track=3.2, steps=2.6, bridleway=2)
    for element in json.loads(Path(source).read_bytes())['elements']:
        tag = element.get('tags', {})
        hw = tag.get('highway')
        if hw not in defaults or tag.get('footway') in ('sidewalk', 'crossing'):
            continue
        if any(tag.get(k) not in (None, 'no', '0') for k in ('tunnel','bridge','layer')):
            continue
        if tag.get('area') == 'yes' or tag.get('surface') in ('unpaved','earth','dirt','sand','ground'):
            continue
        try:
            w = float(tag.get('width','').split()[0])
        except (ValueError,IndexError):
            w = defaults[hw]
        width = round(2 * (min(8,max(1.8,w))+4.0))
        line = [((p['lon']-34.7935)*94314.5157, (p['lat']-32.0875)*110950)
                for p in element.get('geometry', []) if p]
        for p,q in zip(line,line[1:]):
            a,b = p
            x,y = q
            for i in range(math.floor((min(a,x)-12)/METRES),math.floor((max(a,x)+12)/METRES)+1):
                for j in range(math.floor((min(b,y)-12)/METRES),math.floor((max(b,y)+12)/METRES)+1):
                    sections[i,j].append((p,q,width))
    return sections

def paths(strokes, i, j):
    size=N+PAD*2
    im=Image.new('L',(size,size))
    paint=ImageDraw.Draw(im)
    def xy(p):
        return (math.floor((p[0]-i*METRES)*PITCH)+PAD,
                math.floor(((j+1)*METRES-p[1])*PITCH)+PAD)
    for p,q,w in strokes:
        paint.line((xy(p),xy(q)),fill=1,width=w)
    return np.asarray(im)

def close_strips(base, near):
    # Only bridge equal paving on both sides. Keep soil, planted beds,
    # cycling colours, asphalt, all unmapped land and real wide medians.
    r,c=np.nonzero((near>0)&((base==6)|(base==8)))
    ok=(r>=6)&(r<len(base)-6)&(c>=6)&(c<base.shape[1]-6)
    r,c=r[ok],c[ok]
    dst=base.copy()
    if not len(r):
        return dst
    match=np.zeros(len(r),np.uint8)
    weight=np.full(len(r),20,np.uint8)
    for dx,dy,limit in [(0,1,6),(1,0,6),(1,-1,4),(1,1,4)]:
        def sides(s):
            run=np.zeros(len(r),np.uint8)
            code=run.copy()
            for k in range(1,limit):
                kind=base[r+k*s*dy,c+k*s*dx]
                end=(kind!=base[r,c])&(run==0)
                run[end]=k
                code[end]=kind[end]
            return code,run
        a,u=sides(-1)
        b,v=sides(1)
        score=u+v
        same=(a==b)&(a>=2)&(a<=5)&(score<=limit)
        score*=3 if dx and dy else 2
        take=same&(score<weight)
        weight[take],match[take]=score[take],a[take]
    hit=match>0
    dst[r[hit],c[hit]]=match[hit]
    # A crossing of two matched runs can leave a single grass sample
    # surrounded by paving. Remove only if at least six of eight agree.
    rr,cc=r[~hit],c[~hit]
    if len(rr):
        for kind in (2,3,4,5):
            around=sum((dst[rr+dy,cc+dx]==kind).astype(np.uint8)
                       for dy in (-1,0,1) for dx in (-1,0,1) if dy or dx)
            isolated=around>=6
            dst[rr[isolated],cc[isolated]]=kind
    return dst

def weights(grid):
    # Give paving seams an interpolated position within the half-metre
    # raster. A cut passing halfway between two centres gets code 8 on
    # either side, so axis-aligned edges need no extra information.
    hard=((grid>=2)&(grid<=5)) | (grid==9)
    soft=((grid>=6)&(grid<=8)) | (grid==11)
    edge=np.zeros_like(hard)
    for dy,dx in [(0,1),(1,-1),(1,0),(1,1)]:
        a=np.s_[1:-1,1:-1]
        b=np.s_[1+dy:grid.shape[0]-1+dy,1+dx:grid.shape[1]-1+dx]
        delta=(hard[a]&soft[b])|(soft[a]&hard[b])
        edge[a]|=delta
        edge[b]|=delta
    edge[:7]=edge[-7:]=False
    edge[:,:7]=edge[:,-7:]=False
    r,c=np.nonzero(edge)
    # The signed area offset divided by the side length estimates the
    # distance to a straight cut. Reject a wide estimate near a corner,
    # another path or the opposite side of a narrow walk.
    table=np.zeros((grid.shape[0]+1,grid.shape[1]+1),dtype=np.int32)
    inner=table[1:,1:]
    np.cumsum(hard,axis=1,dtype='int32',out=inner)
    np.cumsum(inner,axis=0,dtype='int32',out=inner)
    sign=np.where(hard[r,c],1,-1)
    def distance(k):
        a,b=r-k,r+k+1
        x,y=c-k,c+k+1
        width=2*k+1
        total=table[b,y]-table[a,y]-table[b,x]+table[a,x]
        return sign*(total/width-width*.5)
    small,mid,wide=distance(2),distance(4),distance(7)
    d=np.where(np.abs(mid-small)<.36,mid,small)
    d=np.where((np.abs(wide-mid)<.26)&(np.abs(wide-d)<.31),wide,d)
    delta=np.clip(np.round(d*16).astype(np.int16),1,15)-8
    centre=grid[r,c]
    coded=grid*20
    coded[r,c]=(20*centre+delta).astype(np.uint8)
    return coded

def build(original, hw, out, keys):
    if original.resolve()==out.resolve():
        raise ValueError('Use a separate output folder')
    out.mkdir(parents=True,exist_ok=True)
    index=path_index(hw)
    @lru_cache(maxsize=9)
    def read(i,j):
        p=original/f'{i}_{j}.webp'
        if not p.is_file():
            return None
        with Image.open(p) as image:
            im=np.array(image.convert('L'))
        assert im.shape==(N+STRIP,N)
        if (im[:N]%20).any() or im[:N].max()>220:
            raise ValueError('Expected unmodified straight_pack classes in '+p.name)
        return im

    totals=np.zeros(4,dtype=np.int64)
    for key in keys:
        i,j=map(int,key.split('_'))
        im=read(i,j)
        full=np.pad(im[:N],PAD,mode='edge')
        # Use real neighbours. Loading a subset of tiles must yield the
        # same shared-edge codes as the citywide generation.
        bands=[(slice(None,PAD),slice(N-PAD,N)),(slice(PAD,N+PAD),slice(None,N)),(slice(N+PAD,None),slice(None,PAD))]
        for dx,(tx,sx) in enumerate(bands,-1):
            for dy,(ty,sy) in enumerate(bands,-1):
                if dx==dy==0:
                    continue
                adj=read(i+dx,j-dy)
                if adj is not None:
                    full[ty,tx]=adj[sy,sx]
        grid=full//20
        masked=paths(index[i,j],i,j)
        changed=close_strips(grid,masked)
        centre=np.s_[PAD:-PAD,PAD:-PAD]
        code=weights(changed)[centre]
        base=grid[centre]
        clean=changed[centre]
        assert np.array_equal((code+10)//20,clean)
        assert np.all((clean==base) | (((base==6)|(base==8)) & (clean>=2)&(clean<=5)&(masked[centre]!=0)))
        target=out/f'{key}.webp'
        result=im.copy()
        result[:N]=code
        staging=out/f'.{key}.part'
        Image.fromarray(result).save(staging,format='WEBP',lossless=True,method=4)
        with Image.open(staging) as saved:
            assert np.array_equal(np.asarray(saved.convert('L')),result)
        os.replace(staging,target)
        stats=[np.count_nonzero(clean!=base),np.count_nonzero(code!=20*clean),
               (original/target.name).stat().st_size,target.stat().st_size]
        totals+=stats
        print(key,*stats,flush=True)
    print('TOTAL changed pixels, boundary pixels, bytes before, bytes after',*totals)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('original',type=Path)
    p.add_argument('hw',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('keys',nargs='*')
    args=p.parse_args()
    keys=args.keys or sorted(file.stem for file in args.original.glob('*.webp'))
    build(args.original,args.hw,args.out,keys)
