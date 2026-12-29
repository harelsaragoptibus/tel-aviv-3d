"""Attach OSM observations to existing building IDs, without a spatial service.

Run from the map directory with a JSON export containing ways and geometry.
Public Overpass query (2026-12-28):
[out:json][timeout:95][bbox:32.020,34.738,32.151,34.852];way[building][~"^(building:colour|building:color|roof:shape|roof:colour|building:material|height|building:levels)$"~"."];out tags geom;
Keep the OSM record ID and original tag values, not just the rendered colour.
"""
import base64, collections, json, math, re, struct, sys
from pathlib import Path

def box(ring):
    x,y = zip(*ring)
    return min(x),min(y),max(x),max(y)

def overlap(a,b):
    return max(0, min(a[2],b[2])-max(a[0],b[0])) * max(0, min(a[3],b[3])-max(a[1],b[1]))

def area(p):
    return abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1])))*.5

def cells(b):
    return int((b[0]+b[2])//32),int((b[1]+b[3])//32)

def spans(ring,y):
    xs = sorted(p[0]+(y-p[1])*(q[0]-p[0])/(q[1]-p[1])
                for p,q in zip(ring,ring[1:]+ring[:1]) if (p[1]>y)!=(q[1]>y))
    return list(zip(xs[::2],xs[1::2]))

def iou(p,q):
    # Integrate the intersection along horizontal lines, refining at every
    # change of edge. Unlike centroids, this rejects courtyards and wings.
    ap,aq=area(p),area(q)
    if min(ap,aq)<12 or min(ap,aq)<.65*max(ap,aq):return 0
    y=sorted(set(a[1] for a in p+q))
    both=0
    for lo,hi in zip(y,y[1:]):
        n=max(1,math.ceil((hi-lo)/.65))
        step=(hi-lo)/n
        for j in range(n):
            v=lo+(j+.5)*step
            a,b=spans(p,v),spans(q,v)
            both+=step*sum(max(0,min(x1,u1)-max(x0,u0)) for x0,x1 in a for u0,u1 in b)
    return min(1,both/max(1,ap+aq-both))

def buildings():
    raw=base64.b64decode(Path('buildings.b64.txt').read_bytes())
    n,=struct.unpack_from('<I',raw)
    offset=8+12*n
    for i in range(n):
        h,y,k,f,s,fl,_=struct.unpack_from('<HHHBBHH',raw,8+i*12)
        start=offset
        offset+=4*k
        if k<3 or fl&32 or s>7: continue
        pts=[(x/4,y/4) for x,y in struct.iter_unpack('<hh',raw[start:offset])]
        yield i,pts,h/10,y,f,s,fl

def matches(observations):
    d=collections.defaultdict(list)
    for i,p,*rest in buildings():
        b=box(p)
        d[cells(b)].append((b,p,i,*rest))
    meta=json.loads(Path('meta.json').read_text())
    ox,oy=meta['origin']
    kx,ky=meta['k']
    found=collections.defaultdict(list)
    for w in observations:
        tags=w.get('tags',{})
        if tags.get('building') in (None,'construction','no','roof','ruins','hut','tent','greenhouse'):continue
        if tags.get('building:part') not in (None,'no') or tags.get('demolished:building'):continue
        p=[((a['lon']-ox)*kx,(a['lat']-oy)*ky) for a in w.get('geometry',[]) if a]
        if len(p)<4 or p[0]!=p[-1]:continue
        p.pop()
        b=box(p)
        x,y=cells(b)
        options=[]
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                for r,q,i,*rest in d[x+dx,y+dy]:
                    ab=overlap(b,r)
                    if ab<.61*max(overlap(b,b),overlap(r,r)):continue
                    score=iou(p,q)
                    if score>.64:options.append((score,i,rest))
        options.sort(reverse=True)
        if not options or options[0][0]<.76 or len(options)>1 and options[1][0]>options[0][0]-.13:continue
        score,i,rest=options[0]
        found[i].append((score,w['id'],tags,rest))
    for i,group in sorted(found.items()):
        if len(group)>1:continue
        score,way,tags,info=group[0]
        yield i,way,round(score,3),tags,info

def export(src, path):
    # OSM levels and explicit heights used only after review against GIS 513.
    # Way + original field values retained so users can audit every change.
    rows=list(matches(src['elements']))
    out=[]
    for i,w,c,t,z in rows:
        wall=t.get('building:colour') or t.get('building:color')
        roof=t.get('roof:shape')
        tone=t.get('roof:colour')
        material=t.get('building:material')
        levels=t.get('building:levels','')
        floors=int(levels) if levels.isdigit() and 0<int(levels)<100 else None
        height=t.get('height','')
        height=float(height) if re.fullmatch(r'[0-9]+(?:[.][0-9]+)?',height) and 2<float(height)<400 else None
        if not (wall or roof or tone or material or floors or height):continue
        row=[i,w,round(c*100),wall,roof,tone,material,floors,height]
        while row[-1] is None:row.pop()
        out.append(row)
    txt=('// © OpenStreetMap contributors, ODbL 1.0. www.openstreetmap.org/copyright\n'
         '// Derived from '+src['osm3s']['timestamp_osm_base']+' by scripts/osm_observations.py.\n'
         '// Building index, way, footprint overlap %, wall, roof form, roof colour, wall material, levels, height.\n'
         'export const observations = [\n')
    txt+=',\n'.join(json.dumps(x,separators=(',',':')) for x in out)+'\n];\n'
    Path(path).write_text(txt)
    print('ways',len(src['elements']),'matches',len(rows),'observations',len(out))
    for field in ['building:colour','building:levels','roof:shape','height','building:material']:
        pop=[(i,t[field],z) for i,_,_,t,z in rows if field in t]
        print(field,len(pop),collections.Counter('estimated' if z[-1]&16 else 'context' if z[-1]&8 else 'survey' for _,_,z in pop))

if __name__=='__main__':
    export(json.loads(Path(sys.argv[1]).read_text()),sys.argv[2])
