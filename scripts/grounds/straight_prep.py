#!/usr/bin/env python
# First half of straight.mjs: puts the ground tiles of the whole city into one picture, with the houses, the streets, the green areas and the
# mapped footpaths beside it, and says from the aerial which streets have red pavers.
#   python straight_prep.py <gnd folder of the 1 m classes> <work folder>
import sys,os,json,math,struct,base64,gzip; GND=os.path.abspath(sys.argv[1]); OUT=os.path.abspath(sys.argv[2])
import numpy as np; from PIL import Image,ImageDraw
W=os.path.expanduser('~/Documents/GitHub/tel-aviv-3d/.audit/work/'); SITE=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))+'/'; os.chdir(W); sys.path.insert(0,W+'ref/grounds')
from lib import crop,xy
T=1024; ids=[tuple(map(int,f[:-5].split('_'))) for f in os.listdir(GND) if f.endswith('.webp')]; I0,I1=min(i for i,_ in ids),max(i for i,_ in ids); J0,J1=min(j for _,j in ids),max(j for _,j in ids)
w,h=(I1-I0+1)*T,(J1-J0+1)*T; X0,Y1=I0*T,(J1+1)*T; L=np.zeros((h,w),'uint8')
for i,j in ids: a=np.asarray(Image.open(f'{GND}/{i}_{j}.webp').convert('RGB'))[...,0]; L[(J1-j)*T:(J1-j+1)*T,(i-I0)*T:(i-I0+1)*T]=np.round(a[:T]/20)
M=json.load(open(SITE+'meta.json')); RC=M['roadClasses']
def b64(f): b=base64.b64decode(open(SITE+f).read()); return gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b
b=b64('roads.b64.txt'); n,np_=struct.unpack('<II',b[:8]); C=np.frombuffer(b,'<i2',np_*2,8+12*n).reshape(-1,2)/M['q']; R=[]; off=0
for i in range(n): c,wd,ln,ly,fl,nm,k=struct.unpack('<BBBbHHH',b[8+i*12:18+i*12]); R.append(dict(i=i,c=RC[c],w=wd/4,fl=fl,nm=nm,p=C[off:off+k])); off+=k
F=json.load(open(SITE+'roadfix.json'))
for f in F['fix']:
    if f[2]: R[f[0]]['p']=np.array(f[2],float).reshape(-1,2)/4; R[f[0]]['w']=f[1]/4
    else: R[f[0]]['fl']|=4
b=b64('buildings.b64.txt'); n,np_=struct.unpack('<II',b[:8]); C=np.frombuffer(b,'<i2',np_*2,8+12*n).reshape(-1,2)/M['q']; BL=[]; off=0
for i in range(n): k=struct.unpack('<HHH',b[8+i*12:14+i*12])[2]; BL.append(C[off:off+k]); off+=k
FX=json.load(open(SITE+'fixes.json')); OPEN={'drop','canopy','tent','deck'} # as the page builds them: houses that are gone, and roofs one walks under
for f in FX['fix']:
    if len(f)>5 and f[5] and f[5].get('p'): BL[f[0]]=np.array(f[5]['p'],float).reshape(-1,2)
    if FX['kinds'][f[1]] in OPEN: BL[f[0]]=None
for i in FX['drop']: BL[i]=None
BL=[p for p in BL if p is not None]
AR=json.load(open(SITE+'areas.json')); GREEN={'park','garden','garden_tlv','grass','village_green','meadow','grassland','scrub','wood','forest','cemetery','recreation_ground','wetland'}; STAY={'plaza','playground','parking','pitch','track','swimming_pool','water','pier','stadium','dog_park'}
STREET={'primary','secondary','tertiary','unclassified','residential','living_street','primary_link','secondary_link','tertiary_link','trunk','road'}; DRIVE=STREET|{'motorway','motorway_link','trunk_link','service','busway','bus_guideway'}
px=lambda P:[(float(x)-X0,Y1-float(y)) for x,y in P]
Z=Image.new('L',(w,h),0); d=ImageDraw.Draw(Z) # 1 house, 2 green, 4 mapped place, 8 near a carriageway
g=Image.new('L',(w,h),0); dg=ImageDraw.Draw(g); st=Image.new('L',(w,h),0); ds=ImageDraw.Draw(st); ho=Image.new('L',(w,h),0); dh=ImageDraw.Draw(ho); ro=Image.new('L',(w,h),0); dr=ImageDraw.Draw(ro)
for a in AR:
    q=[[(r[i],r[i+1]) for i in range(0,len(r),2)] for r in a['r']]
    if len(q[0])<3: continue
    if a['k'] in GREEN: dg.polygon(px(q[0]),fill=1)
    elif a['k'] in STAY: ds.polygon(px(q[0]),fill=1)
for p in BL: dh.polygon(px(p),fill=1,outline=1)
for r in R:
    if r['c'] in DRIVE and not r['fl']&4 and len(r['p'])>1: dr.line(px(r['p']),fill=1,width=round(r['w']+(9 if r['c'] in STREET else 2)))
Z=np.asarray(ho)|np.asarray(g)<<1|np.asarray(st)<<2|np.asarray(ro)<<3
# ---- the pavement of every street: how red it is in the aerial, by street name, else by itself
red={}; step=1536
key=np.zeros((h,w),'int32'); km=Image.fromarray(key,'I') if 0 else Image.new('I',(w,h),0); dk=ImageDraw.Draw(km); names={}
for r in sorted((r for r in R if r['c'] in STREET|{'pedestrian'} and not r['fl']&4 and len(r['p'])>1),key=lambda r:-r['w']): k=r['nm'] or 100000+r['i']; dk.line(px(r['p']),fill=int(k),width=round(r['w']+15))
key=np.asarray(km).astype('int32'); pave=np.isin(L,(2,3,4,5))&(key>0)&((Z&2)==0)
S={}
for y in range(0,h,step):
    for x in range(0,w,step):
        m=pave[y:y+step,x:x+step]
        if not m.any(): continue
        hh,ww=m.shape; a=np.asarray(crop(X0+x,Y1-y-hh,X0+x+ww,Y1-y).resize((ww,hh),Image.BOX)).astype('f4'); s=a.sum(2); ok=m&(s>200)&(s<560); gi=(2*a[...,1]-a[...,0]-a[...,2])/(s+1); ok&=gi<.06; rr=(a[...,0]-a[...,1])/(s+1)*3; k=key[y:y+step,x:x+step][ok]; v=rr[ok]
        u,inv=np.unique(k,return_inverse=True); c=np.bincount(inv); t=np.bincount(inv,v); hot=np.bincount(inv,(v>.03).astype('f4'))
        for q,cc,tt,hh_ in zip(u,c,t,hot): o=S.setdefault(int(q),[0,0.,0.]); o[0]+=int(cc); o[1]+=float(tt); o[2]+=float(hh_)
ST={k:(c,t/c,hh_/c) for k,(c,t,hh_) in S.items()}; json.dump(ST,open(OUT+'/red.json','w')); named=[(M['streets'][k-1],)+v for k,v in ST.items() if k<100000 and v[0]>400]; named.sort(key=lambda q:-q[2])
print('streets measured',len(ST),'named and large',len(named)); q=np.array([v[3] for v in named]); print('share of red pixels, deciles',np.round(np.quantile(q,np.arange(0,1.01,.1)),3))
for nm in('פינסקר','דיזנגוף','אלנבי','אבן גבירול','שדרות רוטשילד','בוגרשוב','שינקין','ארלוזורוב'): print(nm[::-1],[v[1:] for v in named if v[0]==nm])
L.tofile(OUT+'/L.u8'); Z.astype('uint8').tofile(OUT+'/Z.u8'); key.tofile(OUT+'/K.i32')
PT=[]
for e in json.load(open('ref/streets/osm_hw.json'))['elements']:
    t=e.get('tags') or {}; hw=t.get('highway'); q=e.get('geometry')
    if hw not in('footway','path','pedestrian','track','steps','bridleway') or not q or t.get('footway') in('sidewalk','crossing') or t.get('tunnel') or t.get('indoor')=='yes' or t.get('area')=='yes' or t.get('bridge') or t.get('layer','0') not in('0',): continue
    try: wd=float(t.get('width','').split()[0])
    except Exception: wd={'footway':2.6,'path':2.0,'cycleway':2.8,'pedestrian':5,'track':3.2,'steps':2.6,'bridleway':2}[hw]
    sf=t.get('surface',''); k=1 if 'asphalt' in sf else 8 if sf in('unpaved','ground','dirt','earth','sand','gravel','fine_gravel','compacted') else 3 if 'concrete' in sf else 2 if sf in('paving_stones','sett','bricks') else 0
    PT.append([round(max(1.8,min(8,wd)),2),k,{'path':1,'track':1}.get(hw,0)]+[round(v,2) for p in q if p for v in(xy(p)[0]-X0,Y1-xy(p)[1])])
json.dump(dict(w=w,h=h,I0=I0,I1=I1,J0=J0,J1=J1,ids=ids,paths=PT,bike=[]),open(OUT+'/prep.json','w')); print(w,h,len(PT),'paths')
