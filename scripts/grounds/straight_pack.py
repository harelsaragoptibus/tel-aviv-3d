#!/usr/bin/env python
# Second half of straight.mjs: cuts the picture of the city into tiles again. A tile is 2048 px wide (half a metre), class * 20, and below it
# the direction of the nearest street as before (128 x 128 cells of 8 m).   python straight_pack.py <old gnd> <work> <new gnd>
import sys,os,json; import numpy as np; from PIL import Image
OLD,WK,NEW=sys.argv[1:4]; P=json.load(open(WK+'/prep.json')); O=np.memmap(WK+'/O.u8','uint8','r',shape=(P['h']*2,P['w']*2)); tot=0
for i,j in P['ids']:
    a=np.asarray(Image.open(f'{OLD}/{i}_{j}.webp').convert('RGB'))[1024:,:128,0]; x=(i-P['I0'])*2048; y=(P['J1']-j)*2048; o=np.zeros((2176,2048),'uint8'); o[:2048]=O[y:y+2048,x:x+2048]*20; o[2048:,:128]=a
    f=f'{NEW}/{i}_{j}.webp'; Image.fromarray(o).convert('RGB').save(f,'WEBP',lossless=True,quality=100,method=5); tot+=os.path.getsize(f)
print(len(P['ids']),'tiles',tot,'bytes')
