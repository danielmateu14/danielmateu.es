# Monta las láminas del robot a partir de los fotogramas de rej.py (carpeta fr/f)
from PIL import Image
import math,os,sys
S,D=sys.argv[1],'/var/www/danielmateu.es/static/imagenes/robot'; os.makedirs(D,exist_ok=True)
Y0,Y1=.12,.84
def lam(n,cols,por,H,q):
    w,h=round(H*.9),round(H*(Y1-Y0)); tot=0
    for r in range(5):
        if not all(os.path.exists(f'{S}/{r}-{c:02d}.png') for c in cols): print(n,r,'falta'); continue
        s=Image.new('RGB',(w*por,h*math.ceil(len(cols)/por)),(10,10,10))
        for k,c in enumerate(cols):
            im=Image.open(f'{S}/{r}-{c:02d}.png').convert('RGB'); W,HH=im.size
            s.paste(im.resize((w,h),Image.LANCZOS,box=(0,Y0*HH,W,Y1*HH)),((k%por)*w,(k//por)*h))
        f=f'{D}/{n}-{r}.webp'; s.save(f,quality=q,method=5); tot+=os.path.getsize(f)
    print(n,(w,h),s.size,round(tot/1024),'KB')
lam('pc',range(2,19),6,700,80); lam('movil',range(5,16),4,520,74)
im=Image.open(f'{S}/2-10.png').convert('RGB')
im.resize((900,1000),Image.LANCZOS).save(D+'-1000.webp',quality=84,method=6); im.resize((540,600),Image.LANCZOS).save(D+'-600.webp',quality=84,method=6)
