# kinds, sizes and places -> trees.b64.txt (8 bytes a tree: x, y in quarter metres, kind, source, crown radius and height in decimetres)
from geo import *; from sp import NAMES; import re,sys
s=open('../../wt/trees/trees.js').read(); KD=[(float(a),float(b)) for a,b in re.findall(r"\{ n: '[^\n]*?R: ([\d.]+), H: ([\d.]+)",s)][:28]; assert len(KD)==28; UN=[float(v) for v in re.findall(r', U: ([\d.]+), up:',s)][:28]; UP=[int(v) for v in re.findall(r', up: (\d)',s)][:28]; assert len(UN)==len(UP)==28
Z=np.load('seeds.npz'); T=Z['T']; SH=Z['SH']; P=np.load('post.npz')['P'].astype(np.float32); F=np.load('feat.npz'); st,sd=F['st'],F['sd']; n=len(T); h01=lambda a,b:abs(math.sin(a*12.9898+b*78.233)*43758.5453)%1
lab=T[:,2].astype(int); kind=lab.copy(); un=np.nonzero(lab<0)[0]; conf=P.max(1); how=collections.Counter()
G=collections.defaultdict(list)
for i in range(n):
    if st[i]>=0 and sd[i]<7: G[st[i],int(T[i,0]//40),int(T[i,1]//40)].append(i)
LR=np.array([math.log(r*(.95 if k in(1,2) else .82)) for k,(r,_) in enumerate(KD)]); pri=np.bincount(lab[lab>=0],minlength=28)+20.; pri/=pri.sum()
YARD=np.array([.16,.06,.03,.04,.05,.01,.16,.05,.01,.003,.05,.006,.01,.02,.06,.05,.003,.02,.06,.06,.02,.05,.01,.10,.05,.025,.02,.008]); YARD/=YARD.sum()
from PIL import Image,ImageDraw # mapped green areas, 2 m cells
W,Hh=int(HALF[0]),int(HALF[1]); im=Image.new('1',(W,Hh)); dd=ImageDraw.Draw(im)
for a_ in json.load(open(BASE+'areas.json')):
    if a_['k'] in('park','garden','garden_tlv','grass','village_green','recreation_ground','wood','forest','meadow','scrub','cemetery','grassland','plaza','beach','playground'): r_=a_['r'][0]; dd.polygon([((r_[q]+W)/2,(r_[q+1]+Hh)/2) for q in range(0,len(r_),2)],fill=1)
im=np.asarray(im); park=im[np.clip((T[:,1]+Hh)/2,0,Hh-1).astype(int),np.clip((T[:,0]+W)/2,0,W-1).astype(int)]
def park_at(x,y): return bool(im[min(Hh-1,max(0,int((y+Hh)/2))),min(W-1,max(0,int((x+W)/2)))])
SW=.33 if len(SH) else .8 # without the canopy polygons the crown areas are rough, so size says little
for i in un:
    p=P[i].copy()
    if lab[i]==-2: q=np.zeros(28); q[[1,2]]=p[[1,2]]+.01; kind[i]=int(q.argmax()); how['mapped as palm']+=1; continue
    if st[i]>=0 and sd[i]<7: # a tree in a street row leans on the other trees of that row
        c=[j for u in(-1,0,1) for v in(-1,0,1) for j in G.get((st[i],int(T[i,0]//40)+u,int(T[i,1]//40)+v),()) if j!=i]
        if c: c=np.array(c); d=np.hypot(T[c,0]-T[i,0],T[c,1]-T[i,1]); w=np.exp(-d/20)*np.where(lab[c]>=0,3,1); m=(P[c]*w[:,None]).sum(0)/w.sum(); p=p*(m+.02)**.8; p/=p.sum()
        kind[i]=int(p.argmax()); how['street row']+=1; conf[i]=p.max(); continue
    if park[i]: tag='park'
    else: # yards: nobody surveyed them; a typical mix, weighted by crown size and by what little the crown itself shows
        lk=np.exp(-.5*((math.log(max(T[i,4],4)/math.pi)/2-LR)/SW)**2); p=YARD*lk*(p/pri)**.3; p/=p.sum(); tag='yard'
    if p.max()>=.5: kind[i]=int(p.argmax()); how[tag+', clear']+=1
    else: # not decided: drawn from what the evidence allows, the same every time
        q=p**(1.6 if tag=='park' else 1.1); q/=q.sum(); kind[i]=int(min(27,np.searchsorted(np.cumsum(q),h01(T[i,0],T[i,1])))); how[tag+', weighted draw']+=1
print(dict(how)); 
# ---- drawn city: walls and asphalt
B=[(h,s,p) for h,s,p in buildings()]; CW=collections.defaultdict(list); CF=collections.defaultdict(list); CR=collections.defaultdict(list); CE=12
for q,(h,s_,p) in enumerate(B):
    lo,hi=p.min(0),p.max(0)
    for u in range(int((lo[0]-7)//CE),int((hi[0]+7)//CE)+1):
        for v in range(int((lo[1]-7)//CE),int((hi[1]+7)//CE)+1): CF[u,v].append(q)
for r in roads():
    if r[0] not in DRIVE|{'road','cycleway'} or r[2]&4: continue
    hw=r[1]/2-(.45 if r[0]=='cycleway' else 0) # a trunk stands half a metre off a bicycle path
    for (ax,ay),(bx,by) in zip(r[4],r[4][1:]):
        for u in range(int((min(ax,bx)-hw-7)//CE),int((max(ax,bx)+hw+7)//CE)+1):
            for v in range(int((min(ay,by)-hw-7)//CE),int((max(ay,by)+hw+7)//CE)+1): CR[u,v].append((ax,ay,bx,by,hw))
CR={k:np.array(v) for k,v in CR.items()}; Wc={}
def walls(c):
    if c not in Wc:
        E=[]; 
        for q in CF.get(c,()):
            p=B[q][2]; r=np.roll(p,-1,0); E.append(np.column_stack((p,r,np.full(len(p),q),np.full(len(p),1. if B[q][0]>4 and B[q][1]!=10 else 0.))))
        Wc[c]=np.concatenate(E) if E else None
    return Wc[c]
def near(x,y,S):
    dx,dy=S[:,2]-S[:,0],S[:,3]-S[:,1]; t=(((x-S[:,0])*dx+(y-S[:,1])*dy)/np.maximum(dx*dx+dy*dy,1e-6)).clip(0,1); qx,qy=S[:,0]+dx*t,S[:,1]+dy*t; return np.hypot(x-qx,y-qy),qx,qy
def inside(x,y,p):
    q=np.roll(p,-1,0); m=(p[:,1]>y)!=(q[:,1]>y); return bool((x<(q[m,0]-p[m,0])*(y-p[m,1])/(q[m,1]-p[m,1])+p[m,0]).sum()&1)
def place(x,y,r,mr=.95):
    x0,y0=x,y; wd=99.
    for it in range(5):
        c=(int(x//CE),int(y//CE)); W=walls(c); R=CR.get(c); ok=True; wd=99.; rg=99.
        if R is not None: d,qx,qy=near(x,y,R); g=d-R[:,4]; k=int(g.argmin()); rg=g[k]
        if W is not None:
            d,wx,wy=near(x,y,W); j=int(d.argmin()); ins=any(inside(x,y,B[q][2]) for q in CF[c])
            hiw=W[:,5]>0; wd=float(d[hiw].min()) if hiw.any() else 99.
            if ins: v=(wx[j]-x,wy[j]-y); L=math.hypot(*v) or 1; x+=v[0]/L*(L+.7); y+=v[1]/L*(L+.7); ok=False
            elif d[j]<.6: v=(x-wx[j],y-wy[j]); L=math.hypot(*v) or 1; x+=v[0]/L*(.75-d[j]); y+=v[1]/L*(.75-d[j]); ok=False
            elif it<3 and hiw.any() and wd<r and wd<4: # make room for the crown, never nearer to the asphalt than a tree pit
                k2=np.nonzero(hiw)[0][int(d[hiw].argmin())]; v=(x-wx[k2],y-wy[k2]); L=math.hypot(*v) or 1; s=min(r-wd,.8,max(0,rg-mr-.05)); 
                if s>.15: x+=v[0]/L*s; y+=v[1]/L*s; ok=False
        if ok and rg<mr-.05:
            s=mr-rg; ex,ey=x-qx[k],y-qy[k]; L=math.hypot(ex,ey)
            if L<.05: a,b=R[k,2]-R[k,0],R[k,3]-R[k,1]; L=math.hypot(a,b) or 1; ex,ey=-b,a
            x+=ex/L*s; y+=ey/L*s; ok=False
        if math.hypot(x-x0,y-y0)>5.2: return None
        if ok: return x,y,wd
    c=(int(x//CE),int(y//CE)); W=walls(c); R=CR.get(c)
    if R is not None and (near(x,y,R)[0]-R[:,4]).min()<.82: return None
    if W is not None:
        if any(inside(x,y,B[q][2]) for q in CF[c]): return None
        m=W[:,5]>0; wd=float(near(x,y,W[m])[0].min()) if m.any() else 99.
    return x,y,wd
out=[]; H=collections.defaultdict(list); dr=collections.Counter(); order=sorted(range(n),key=lambda i:(lab[i]<0,-T[i,4])); moved=[]
for i in order:
    k=kind[i]; R,Ht=KD[k]; a=T[i,4]; x,y=T[i,:2]; young=a<=0
    if young: r=R*(.8 if k in(1,2,4,26,27) else .5)
    else: r=math.sqrt(a/math.pi)*1.1; r=min(max(r,R*(.7 if k in(1,2) else .42)),R*(1.25 if k in(1,2,4,26) else 1.45))
    f=r/R; e=h01(T[i,0]+3,T[i,1]); row=h01(float(st[i])*7.7+T[i,0]//120,T[i,1]//120)
    if k==1: ht=Ht*(.72+.42*row+.1*(e-.5))
    elif k==2: ht=Ht*(.7+.3*row+.15*(e-.5))
    elif k in(4,27): ht=Ht*(.6+.5*e)
    else: ht=Ht*(.42+.58*min(1.35,f))*(.94+.12*e)
    low=UN[k]>0 and not UP[k]; q=place(x,y,min(r,4.5),min(2.4,.45+.85*.62*r) if low else .95)
    if not q: dr['no room beside road or wall']+=1; continue
    nx,ny,wd=q; c=(int(nx//4),int(ny//4))
    if low: # a low crown is cut back to the kerb: when hardly anything would be left, no tree stands there
        c2=CR.get((int(nx//CE),int(ny//CE))); g=99 if c2 is None else float((near(nx,ny,c2)[0]-c2[:,4]).min())
        if (g-.45)/.85<.45*r: dr['low crown at the kerb']+=1; continue
    lim=1.6 if k in(1,2,4) else 2.1
    if any(math.hypot(nx-u,ny-v)<lim for p in(-1,0,1) for t in(-1,0,1) for u,v in H.get((c[0]+p,c[1]+t),())): dr['on top of another tree']+=1; continue
    rr=min(r,max(.33*r,wd*.965)); 
    if rr<.55 and k not in(24,25): dr['crown cannot fit']+=1; continue
    H[c].append((nx,ny)); out.append((nx,ny,k,{1:1,2:2,3:1,4:4,5:3}[int(T[i,3])],rr,ht)); moved.append(math.hypot(nx-x,ny-y))
nt=len(out); sh=0
for x,y,a in SH: # canopy patches under 6 m2: bushes
    if a<2.0: continue
    q=place(x,y,.9)
    if not q: continue
    nx,ny,wd=q; c=(int(nx//4),int(ny//4)); r=min(1.5,math.sqrt(a/math.pi)*1.05)
    if any(math.hypot(nx-u,ny-v)<1.4 for p in(-1,0,1) for t in(-1,0,1) for u,v in H.get((c[0]+p,c[1]+t),())): continue
    r=min(r,wd*.96); 
    if r<.5: continue
    H[c].append((nx,ny)); v=h01(ny,nx); k=24 if park_at(nx,ny) else 25 if v<.15 else 23 if v<.27 else 24; out.append((nx,ny,k,4,r,1.0+r*(.9+.5*h01(nx,ny)))); sh+=1
gen=0; raw=rd('trees.b64.txt') # the base's generated trees stand only where the city's canopy survey does not reach (neighbouring towns): kept, marked source 0, kind and size typical
for i in range(struct.unpack('<I',raw[:4])[0]):
    x,y,k,src=struct.unpack('<hhBB',raw[4+i*6:10+i*6])
    if src: continue
    x*=QU; y*=QU; R,Ht=KD[k]; e=h01(x,y); r=R*(.65+.4*e); low=UN[k]>0 and not UP[k]; q=place(x,y,min(r,4.5),min(2.4,.45+.85*.62*r) if low else .95)
    if not q: continue
    nx,ny,wd=q; c=(int(nx//4),int(ny//4))
    if any(math.hypot(nx-u,ny-v)<2.1 for p in(-1,0,1) for t in(-1,0,1) for u,v in H.get((c[0]+p,c[1]+t),())): continue
    rr=min(r,max(.33*r,wd*.965))
    if rr<.55: continue
    H[c].append((nx,ny)); out.append((nx,ny,k,0,rr,Ht*(.75+.3*e))); gen+=1
print('generated outside the survey',gen)
print('trees',nt,'bushes',sh,'left out',dict(dr),'moved over 1 m',round(np.mean(np.array(moved)>1),2),'by source',collections.Counter(o[3] for o in out)); q=lambda v:max(-32767,min(32767,round(v/QU)))
b=struct.pack('<I',len(out))+b''.join(struct.pack('<hhBBBB',q(x),q(y),k,s,min(255,round(r*10)),min(255,round(h*10))) for x,y,k,s,r,h in out); open('../../wt/trees/trees.b64.txt','w').write(base64.b64encode(b).decode()); print(len(b)*4//3//1000,'KB'); print({NAMES[k]:c for k,c in sorted(collections.Counter(o[2] for o in out).items(),key=lambda t:-t[1])})
