"""Broad city relief from local layer 513, with no network access.

Run from the map root with the path of the GIS export. The height of the
bottom of a structure is evidence for ground level, not a terrain survey.
A fixed baseline and the detailed Old Jaffa field are part of the map.
"""
from collections import defaultdict
from math import floor, ceil, hypot, exp
from statistics import median
from pathlib import Path
import base64, json, sys

C, X, Y, W, H, BASE, STEP = 112, -5824, -7168, 112, 128, 6.3, .2
meta = json.loads(Path('meta.json').read_text())
lon, lat = meta['origin']
kx, ky = meta['k']
source = []
for i, row in enumerate(json.loads(Path(sys.argv[1]).read_text())):
    g, a = row.get('geometry'), row['attributes']
    z = a.get('min_height')
    if not g or not z or not -2 < z < 66:
        continue
    pts = g['rings'][0]
    x = (sum(p[0] for p in pts)/len(pts)-lon)*kx
    y = (sum(p[1] for p in pts)/len(pts)-lat)*ky
    source.append((x,y,z-BASE,i))

def smooth(x):
    x = min(1., max(0., x))
    return x*x*(3-2*x)

def knot(x,y):
    return (x-X)/C,(y-Y)/C

# Pin every spline coefficient contributing to a shore or river edge.
# Small ornamental pools are supported locally by their surroundings.
fixed = set()
for area in json.loads(Path('areas.json').read_text()):
    if area['k'] not in ('sea','water'):
        continue
    p=area['r'][0]
    if hypot(max(p[::2])-min(p[::2]),max(p[1::2])-min(p[1::2]))<340:
        continue
    poly=list(zip(p[::2],p[1::2]))
    for (x,y),(u,v) in zip(poly,poly[1:]+poly[:1]):
        n=max(1,ceil(hypot(x-u,y-v)/15))
        for k in range(n):
            tx,ty=knot(x+(u-x)*k/n,y+(v-y)*k/n)
            for j in range(floor(ty-1.6),ceil(ty+1.6)+1):
                for i in range(floor(tx-1.6),ceil(tx+1.6)+1):
                    if max(abs(tx-i),abs(ty-j))<1.63: fixed.add((i,j))
for j in range(H):
    for i in range(W):
        x,y=X+i*C,Y+j*C
        # Support of this control covers +/- 1.5 cells. Do not superimpose
        # another datum on the existing ridge, or extrapolate off the map.
        if (x<-3000 and y<-3200) or min(i,j,W-1-i,H-1-j)<3:
            fixed.add((i,j))

def fit(crossval=False):
    grid=defaultdict(list)
    for x,y,z,i in source:
        if not crossval or i%9:
            grid[floor(x/C),floor(y/C)].append((x,y,z))
    b=[0.]*(W*H)
    for j in range(3,H-3):
        y=Y+j*C
        for i in range(3,W-3):
            if (i,j) in fixed:
                continue
            x=X+i*C
            near=[]
            for q in range(floor(y/C)-4,floor(y/C)+4):
                for p in range(floor(x/C)-4,floor(x/C)+4):
                    for u,v,z in grid.get((p,q),()):
                        d=hypot(u-x,v-y)
                        if d<=410:
                            near.append((d,z))
            if len(near)<5:
                continue
            near.sort()
            count=min(len(near),48)
            centre=median(z for d,z in near[:count])
            total=weight=0
            for d,z in near[:128]:
                if abs(z-centre)>max(4,.042*d):
                    continue
                w=exp(-(d/154)**2)/(1+(abs(z-centre)/5)**2)
                total+=z*w
                weight+=w
            if weight>0:
                b[j*W+i]=max(0,total/weight)*smooth((410-near[4][0])/315)

    def neighbours(k):
        return b[k+1],b[k-1],b[k+W],b[k-W]
    # Limit grade near a gap in coverage. Repeated smoothing also bounds
    # the change in grade where a street meets the level river corridor.
    for pass_no in range(8):
        f=b[:]
        for j in range(2,H-2):
            for i in range(2,W-2):
                k=j*W+i
                if (i,j) in fixed: continue
                n=neighbours(k)
                t=.16 if pass_no<5 else .41
                f[k]=min((1-t)*b[k]+t*sum(n)/4,min(n)+5.6)
        b=f
    # Grade the public square and the bridge landing as continuous slabs.
    # These are inferred elevations from the fitted surroundings. A level
    # footprint avoids warping the reflecting pool and the steel structure.
    for x,y,w,h in [(-1310,-1650,61,85),(-2617,-3077,21,21)]:
        level=sample(b,x,y)/STEP
        for j in range(H):
            for i in range(W):
                if (i,j) in fixed: continue
                reach=max(abs(X+i*C-x)-w,abs(Y+j*C-y)-h)
                grade=smooth((reach-C*1.5)/(2.8*C))
                b[j*W+i]=level*(1-grade)+b[j*W+i]*grade
    # Preserve the grade bound as the paths approach their flat landings.
    for _ in range(3):
        b=[min(v, min(neighbours(k))+5.6) if v else 0 for k,v in enumerate(b)]
    return bytes(min(255,round(h/STEP)) for h in b)


def sample(b,x,y):
    u,v=knot(x,y)
    i,j=floor(u-.5),floor(v-.5)
    if i<0 or j<0 or i+2>=W or j+2>=H:return 0
    def weights(t):
        return (.5*(1-t)**2,.5+t*(1-t),.5*t*t)
    a,c=weights(u-.5-i),weights(v-.5-j)
    return STEP*sum(a[h]*c[k]*b[(j+k)*W+i+h] for k in range(3) for h in range(3))

if '--validate' in sys.argv:
    b=fit(True)
    rows=[(abs(sample(b,x,y)-z),abs(z)) for x,y,z,i in source
          if i%9==0 and sample(b,x,y)>.2]
    print('held out',len(rows),'median absolute errors (relief, baseline)',
          [round(median(c),2) for c in zip(*rows)])
    print('p90 absolute errors', [round(sorted(c)[int(len(rows)*.9)],2) for c in zip(*rows)])
b=fit()
h=[sample(b,x,y) for x,y,z,i in source]
print('records',len(source),'above 20 cm',sum(a>.2 for a in h),'controls',sum(v>0 for v in b),'highest',round(max(h),2))
step=max(abs(b[j*W+i]-b[j*W+i+d]) for i in range(W-1) for j in range(H-1) for d in (1,W))
print('max step',round(step*STEP,2))
assert step*STEP<6.2
out=Path('city-heights.mjs')
out.write_text('// Generated by scripts/city_heights.py from the municipal building layer.\n'
    f'export const C={C}, X={X}, Y={Y}, W={W}, H={H}, STEP={STEP};\n'
    f"export const controls='{base64.b64encode(b).decode()}';\n")
