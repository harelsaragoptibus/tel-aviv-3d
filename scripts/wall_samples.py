"""Re-check the local, attributed Commons reference photographs in README.
Read only. Measurements in the file's sRGB colour space include shade and
white balance. They bound plausible hue and contrast, not reflectance.
"""
from pathlib import Path
from statistics import median
import sys
from PIL import Image

points = {
    'bograshov_st': [734,[258,122],[81,99],[180,37],[271,150],[191,90]],
    'haviva_reik': [734,[55,194],[515,302],[657,219],[643,236]],
    'maronite_st': [438,[31,72],[34,208],[162,194],[192,208],[383,213],[368,174]],
    'jaffa_east': [438,[136,156],[261,126],[407,105]],
    'ben_yehuda': [514,[75,144],[120,132]],
    'jabotinsky': [438,[32,81],[44,80]],
}

def collect(root):
    for file,(scale,*marks) in points.items():
        with Image.open(root / (file+'.jpg')) as src:
            image=src.convert('RGB')
            f=src.width/scale
            for x,y in marks:
                radius=max(2,int(f*2.8))
                u,v=round(x*f),round(y*f)
                pixels=[image.getpixel((i,j)) for i in range(u-radius,u+radius+1)
                        for j in range(v-radius,v+radius+1)]
                yield file,(x,y),[int(median(values)) for values in zip(*pixels)]

if __name__=='__main__':
    for name, p, rgb in collect(Path(sys.argv[1])):
        print(name, *p, *rgb)
