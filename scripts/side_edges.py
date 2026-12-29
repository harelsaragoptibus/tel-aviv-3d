"""Recover neutral edge strips where narrow streets have no kerb survey.

Run from join3 with Python 3 and Pillow. The existing road width sets
the position, ground classes supply evidence of the change of surface.
No new parking, lane or street-width information is inferred. The output
stores intervals (half metres) along each road, left then right.
"""
from base64 import b64decode
from collections import defaultdict
from functools import lru_cache
import json
from math import hypot, floor, ceil, dist
from pathlib import Path
import struct
import argparse
from PIL import Image, ImageDraw

MAIN = {'primary','secondary','tertiary','residential','unclassified','road'}
CROSS = MAIN | {'service','motorway','trunk','living_street','busway',
                 'bus_guideway','pedestrian','steps','cycleway','track','footway','path'}
CELL = 16
PAVE = (2,3,4,5)
ABSENT = 255

# Kfar Saba St, Neve Tzedek. On the 2022 aerial, parking is between
# two paved strips. The ground raster has a broad tree canopy and classifies
# the south edge as yard or asphalt. Leave out the visible driveways and
# the ends of both zebra crossings. Only chainage is manually interpreted.
REVIEWED = {(7024,0):((12,22),(25,36),(40,48),(61,71)),
            (7024,1):((12,21),(25,38),(44,60),(62,71))}


def roads():
    meta = json.loads(Path('meta.json').read_text())
    raw = b64decode(Path('roads.b64.txt').read_bytes())
    n, = struct.unpack_from('<I',raw)
    off = 8+n*12
    model=[]
    for i in range(n):
        k,w,_,level,flags,_,count=struct.unpack_from('<BBBbHHH',raw,8+i*12)
        p=[(x*.25,y*.25) for x,y in struct.iter_unpack('<hh', raw[off:off+4*count])]
        off += 4*count
        model.append((meta['roadClasses'][k],w*.25,level,flags,p))
    # Use the same bypasses, splits and changes in width as drawRoad().
    change=json.loads(Path('roadfix.json').read_text())
    assert n==change['n']
    for add,key in enumerate(('fix','more')):
        for i,w,q in change[key]:
            kind,_,level,flags,_=model[i]
            line=list(zip((x/4 for x in q[::2]), (y/4 for y in q[1::2])))
            row=(kind,w*.25,level,flags&~4 if q else flags|4,line)
            if add:
                model.append(row)
            else:
                model[i]=row
    for i,(kind,w,level,flags,p) in enumerate(model):
        if flags&6 or level or len(p)<2:
            continue
        yield i,kind,w,p


def measurements():
    data = Path('kerbs.bin').read_bytes()
    k = {}
    pos = 4
    for j in range(struct.unpack_from('<I',data)[0]):
        i,m=struct.unpack_from('<HB',data,pos)
        pos+=3
        k[i]=(data[pos:pos+m], data[pos+m:pos+2*m])
        pos+=3*m
    assert pos==len(data)
    cuts=defaultdict(list)
    data = Path('kgap.bin').read_bytes()
    pos=4
    for side,rows in enumerate(struct.unpack_from('<HH',data)):
        for j in range(rows):
            i,m=struct.unpack_from('<HB',data,pos)
            pos+=3
            cuts[i,side]=[(s*.5,(s+n)*.5) for s,n in struct.iter_unpack('<HB',data[pos:pos+3*m])]
            pos+=3*m
    assert pos==len(data)
    return k,cuts


@lru_cache(6)
def tile(i,j):
    path = Path('gnd') / f'{i}_{j}.webp'
    if not path.exists():
        return None
    with Image.open(path) as image:
        return image.getchannel('R').point(lambda v: (v+10)//20).load()


def cover(x,y):
    i,j=floor(x/1024),floor(y/1024)
    t=tile(i,j)
    return t[floor(x*2)-i*2048, (j+1)*2048-1-floor(y*2)] if t else 0


def keys(a,b,r):
    for x in range(floor((min(a[0],b[0])-r)/CELL),floor((max(a[0],b[0])+r)/CELL)+1):
        for y in range(floor((min(a[1],b[1])-r)/CELL),floor((max(a[1],b[1])+r)/CELL)+1):
            yield x,y


def wall_mask():
    # A small lazy stencil for each 256 m tile, with an extra margin for
    # the stone and subpixel uncertainty at a building corner.
    by_tile=defaultdict(list)
    corrections=json.loads(Path('fixes.json').read_text())
    omitted=set(corrections['drop'])
    moved={q[0]:q[5]['p'] for q in corrections['fix'] if len(q)>5 and isinstance(q[5],dict) and 'p' in q[5]}
    raw=b64decode(Path('buildings.b64.txt').read_bytes())
    n,=struct.unpack_from('<I',raw)
    off=8+12*n
    for i in range(n):
        count,=struct.unpack_from('<H',raw,8+12*i+4)
        ring=list(struct.iter_unpack('<hh',raw[off:off+4*count]))
        off+=4*count
        if i in omitted:
            continue
        if i in moved:
            adjusted=[round(x*4) for x in moved[i]]
            ring=list(zip(adjusted[::2],adjusted[1::2]))
        if len(ring)<3:
            continue
        xs,ys=zip(*ring)
        for a in range((min(xs)-4)//1024,(max(xs)+4)//1024+1):
            for b in range((min(ys)-4)//1024,(max(ys)+4)//1024+1):
                by_tile[a,b].append(ring)
    @lru_cache(18)
    def mask(a,b):
        im=Image.new('1',(1024,1024))
        draw=ImageDraw.Draw(im)
        for poly in by_tile.get((a,b),()):
            p=[(x-a*1024,y-b*1024) for x,y in poly]
            draw.polygon(p,fill=1)
            draw.line(p+p[:1],fill=1,width=7,joint='curve')
        return im.load()
    def blocked(x,y):
        u,v=round(x*4),round(y*4)
        return mask(u//1024,v//1024)[u%1024,v%1024]
    return blocked


def corridors(routes,k):
    grid=defaultdict(list)
    for i,typ,w,poly in routes:
        if typ not in CROSS and not typ.endswith('_link'):
            continue
        # Avoid exits onto another road or a bicycle track. Footpaths
        # crossing the road also stay open, parallel paths are sidewalks.
        foot=typ in ('footway','steps','pedestrian','path')
        widest=max((v for side in k.get(i,()) for v in side if v!=ABSENT),default=0)
        r=(.75 if foot else w/2+widest/20)+.66
        for a,b in zip(poly,poly[1:]):
            dx,dy=b[0]-a[0],b[1]-a[1]
            ll=dx*dx+dy*dy
            if ll<.01:
                continue
            row=i,a[0],a[1],dx,dy,ll,r*r,foot
            for cell in keys(a,b,r):
                grid[cell].append(row)
    def clear(i,x,y,u,v):
        for rid,ax,ay,dx,dy,ll,rr,foot in grid.get((floor(x/CELL),floor(y/CELL)),()):
            if i==rid or (foot and (dx*u+dy*v)**2<.30*ll):
                continue
            px,py=x-ax,y-ay
            t=max(0,min(1,(px*dx+py*dy)/ll))
            if (px-dx*t)**2+(py-dy*t)**2 < rr:
                return False
        return True
    return clear


def breaks(p):
    # Use the same mitred end tangents as streets.js line(). Do not add
    # edging on a folded corner or extrapolate beyond the road endpoints.
    normals=[]
    for j,a in enumerate(p):
        b,c=p[max(0,j-1)],p[min(len(p)-1,j+1)]
        ax,ay=a[0]-b[0],a[1]-b[1]
        bx,by=c[0]-a[0],c[1]-a[1]
        na,nb=hypot(ax,ay),hypot(bx,by)
        ax/=na or 1
        ay/=na or 1
        bx/=nb or 1
        by/=nb or 1
        length=hypot(ax+bx,ay+by) or 1
        x,y=(ax+bx)/length,(ay+by)/length
        scale=max(.6,ax*x+ay*y) if na else 1
        normals.append((-y/scale,x/scale))
    s=0
    for j,(a,b) in enumerate(zip(p,p[1:])):
        length=dist(a,b)
        if length>.001:
            yield a,b,normals[j],normals[j+1],s,s+length
        s+=length


def candidates(route,k,cuts,blocked,clear):
    i,typ,w,p=route
    length=sum(dist(a,b) for a,b in zip(p,p[1:]))
    # Road has no kerb dataset, or incomplete readings within a survey.
    if i not in k and not (typ=='residential' and w<5):
        return
    if typ not in MAIN or w>11 or length<7:
        return
    for d,sign in enumerate([1,-1]):
        existing=k[i][d] if i in k else None
        if existing and ABSENT not in existing:
            continue
        gaps=cuts.get((i,d),())
        reviewed = REVIEWED.get((i,d),())
        positive=[]
        for a,b,u,v,s,e in breaks(p):
            for j in range(max(4,ceil((s-.25)*2)),min(floor((length-2)*2),ceil((e-.25)*2))):
                t=j*.5+.25
                if existing:
                    idx=min(len(existing)-1,j//16)
                    if existing[idx]!=ABSENT:
                        continue
                    if any(g-.8<t<q+.8 for g,q in gaps):
                        continue
                f=(t-s)/(e-s)
                nx,ny=(u[0]+(v[0]-u[0])*f)*sign,(u[1]+(v[1]-u[1])*f)*sign
                if nx*nx+ny*ny>1.11:
                    continue
                x=a[0]+(b[0]-a[0])*f+nx*(w/2+.135)
                y=a[1]+(b[1]-a[1])*f+ny*(w/2+.135)
                def read(off):
                    return cover(x+nx*off,y+ny*off)
                if not any(a<t<b for a,b in reviewed):
                    if read(.52) not in PAVE and read(.91) not in PAVE:
                        continue
                    if read(-.58)!=1 and read(-1.1)!=1:
                        continue
                    if read(.52)==1 or read(.91)==1:
                        continue
                if blocked(x,y) or not clear(i,x,y,nx,ny):
                    continue
                positive.append(j)
        intervals=[]
        for j in positive:
            if intervals and intervals[-1]==j:
                intervals[-1]+=1
            else:
                intervals.extend([j,j+1])
        for a,b in zip(intervals[::2],intervals[1::2]):
            if b-a>=5:
                yield d,a,b


def compile_edges():
    k,cuts=measurements()
    routes=list(roads())
    clear=corridors(routes,k)
    blocked=wall_mask()
    runs={}
    for route in sorted(routes,key=lambda r:(r[3][0][0]//1024,r[3][0][1]//1024)):
        i=route[0]
        for side,a,b in candidates(route,k,cuts,blocked,clear):
            runs.setdefault(2*i+side,[]).extend((a,b))
    return [[key,*runs[key]] for key in sorted(runs)]


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    data=compile_edges()
    print('Streets',len(set(row[0]//2 for row in data)), 'intervals',sum(len(row)//2 for row in data),
          'metres',sum(sum(r[2::2])-sum(r[1::2]) for r in data)*.5)
    args.output.write_text(
        '// Inferred neutral edge lengths. Regenerate from local road and pavement data with scripts/side_edges.py.\n'
        'export const edgeRuns='+json.dumps(data,separators=(',',':'))+';\n')
