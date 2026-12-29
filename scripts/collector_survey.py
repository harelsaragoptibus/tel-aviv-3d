"""Fit solar hot-water collectors to 12.5 cm municipal orthophotos.

Use from the map directory with Python 3, Pillow, NumPy and C++17.
Build the helper in scratch and pass its location with --library.
It runs on one CPU and keeps only measurements, never image data.
Tile x_y.jpg is 512 by 512 metres, origin at the SW corner in map axes.
"""
import argparse
import base64
import ctypes as C
import collections
import math
from pathlib import Path
import struct
import json
import numpy as np
from PIL import Image

def footprints():
    d=base64.b64decode(Path('buildings.b64.txt').read_bytes())
    n=struct.unpack_from('<I',d)[0]
    off=8+12*n
    rk=Path('roofs.bin').read_bytes()
    for i in range(n):
        cm,year,size,f,style,flags,_=struct.unpack_from('<HHHBBHH',d,8+i*12)
        pts=[(u*.25,v*.25) for u,v in struct.iter_unpack('<hh',d[off:off+4*size])]
        off+=4*size
        if size<3 or style not in (0,1,2,3,4,5) or rk[i*4+3]==1 or cm>450:
            continue
        area=abs(sum(x*v-y*u for (x,y),(u,v) in zip(pts,pts[1:]+pts[:1])))/2
        if area<70 or area>2400:continue
        x=sum(a for a,b in pts)/size
        y=sum(b for a,b in pts)/size
        yield (math.floor(x/512),math.floor(y/512)),i,(cm/10,pts,area,f)

def load_library(lib):
    fun=C.CDLL(str(lib.resolve())).survey
    fun.argtypes=(C.c_int,C.c_int,C.c_void_p,C.c_int,C.c_void_p,C.c_float,C.c_void_p,C.c_int)
    fun.restype=C.c_int
    return fun

def scan(aerial,lib,selected=None):
    fit=load_library(lib)
    by=collections.defaultdict(list)
    for xy,i,record in footprints():
        if selected and xy not in selected:continue
        by[xy].append((i,*record))
    for (u,v),houses in sorted(by.items()):
        path=aerial/('%d_%d.jpg'%(u,v))
        if not path.is_file(): continue
        with Image.open(path) as src:
            rgb=np.ascontiguousarray(src.convert('RGB'),dtype=np.uint8)
        assert rgb.shape==(4096,4096,3),path
        N=50
        out=np.empty(4+8*N,dtype=np.float32)
        for i,h,pts,area,floors in houses:
            xy=np.array([[(x-u*512)*8-.5,((v+1)*512-y)*8-.5] for x,y in pts],np.float32)
            n=fit(4096,4096,rgb.ctypes.data,len(pts),xy.ctypes.data,h,out.ctypes.data,N)
            dx,dy,q,cover=map(float,out[:4])
            panels=[]
            for xp,yp,r,p,w,b,k,c in out[4:4+8*n].reshape((n,8)).tolist():
                x=(xp+.5)/8+512*u
                y=512*(v+1)-(yp+.5)/8
                panels.append([x,y,round(r,3),round(p,4),round(w),round(b),round(k),round(c)])
            yield [i,dx/8,-dy/8,round(q,4),round(cover,4),panels]
        print(path.name,len(houses),flush=True)
        del rgb

def edge_clear(x,y,pts,margin):
    inside=False
    for (ax,ay),(bx,by) in zip(pts,pts[1:]+pts[:1]):
        dx,dy=bx-ax,by-ay
        along=max(0,min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy or 1)))
        if (x-ax-along*dx)**2+(y-ay-along*dy)**2<margin**2:return False
        if (ay>y)!=(by>y) and x<ax+(y-ay)*dx/dy:inside=not inside
    return inside

def screened(groups):
    lookup={i:fields for _,i,fields in footprints()}
    for i,dx,dy,conf,cover,panels in groups:
        if conf<.36 or cover<.32 or not panels or len(panels)>36:continue
        h,pts,A,f=lookup[i]
        if abs(dx)+abs(dy)>8.5 or A>1170:continue
        usable=[]
        for x,y,r,q,tank,val,cap,contrast in panels:
            if q<.654 or contrast<41 or val<58 or cap<163:continue
            sx=x-dx
            sy=y-dy
            if not edge_clear(sx,sy,pts,1.01):continue
            usable.append((x,y,r,q,sx,sy))
        if len(usable)>max(14,A/25):continue
        for x,y,r,q,sx,sy in usable:
            # Two or more neighbouring panels along a short row lend
            # support to a weaker detection and refine its orientation.
            angles=[]
            for u,v,t,b,_,_ in usable:
                if x==u or abs(y-v)>2.3 or b<.696 or not 1.43<math.hypot(x-u,y-v)<4.62:continue
                a=math.atan((v-y)/(u-x))
                if abs(a)<.72 and abs(a-r)<.539 and abs(a-t)<.5:angles.append(a)
            # A detached unit is accepted if the evidence is strong
            # or a clear field of collectors occupies the same roof.
            if not angles and q<.757 and not (q>=.70 and len(usable)>=5 and max(t[3] for t in usable)>.838):continue
            if angles:r=.23*r+.77*sum(angles)/len(angles)
            # The model origin is 30 cm behind the panel centre.
            yield i,round((sx-.30*math.sin(r)+1600)*8),round((sy+.30*math.cos(r)+1800)*8),round(r*100),round(q*255),x,y

def write_plan(groups,path):
    selected=list(screened(groups))
    with path.open('wb') as stream:
        stream.write(struct.pack('<4sI',b'THS1',len(selected)))
        for i,x,y,r,q,_,_ in selected:
            stream.write(struct.pack('<IhhbB',i,x,y,r,q))
    print('accepted',len(selected),'in',len(set(p[0] for p in selected)),'footprints')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('aerial',type=Path)
    parser.add_argument('--library',required=True,type=Path)
    parser.add_argument('--measurements',required=True,type=Path)
    parser.add_argument('--use-cache',action='store_true')
    parser.add_argument('--plan',type=Path)
    parser.add_argument('--tile',type=int,nargs=2,action='append')
    args=parser.parse_args()
    if args.use_cache:
        groups=json.loads(args.measurements.read_text())
    else:
        groups=list(scan(args.aerial,args.library,set(map(tuple,args.tile or []))))
        args.measurements.write_text(json.dumps(groups,separators=(',',':')))
    if args.plan:write_plan(groups,args.plan)
    print('buildings',len(groups),'fits',sum(bool(r[5]) for r in groups),'candidates',sum(len(r[5]) for r in groups))
