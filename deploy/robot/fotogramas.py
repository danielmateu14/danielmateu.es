# uso: fotogramas.py ALTO CARPETA PASOS COLUMNAS(2-18) [FILAS]   (ver LEEME.md)
import base64,time,sys,math,os
from playwright.sync_api import sync_playwright
H,D,N=int(sys.argv[1]),sys.argv[2],int(sys.argv[3]); a,b_=map(int,sys.argv[4].split('-')); ROWS=[int(r) for r in sys.argv[5].split(',')] if len(sys.argv)>5 else range(5)
os.makedirs(D,exist_ok=True); NC=21; V=[-.05,.2,.42,.7,1.0]
U=[.42*math.tan(math.radians((c-10)*7.2)) for c in range(NC)]
t0=time.time()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    def nueva():
        pg=b.new_page(viewport={'width':int(H*.9),'height':H}); pg.set_default_timeout(60000)
        pg.goto(f'http://127.0.0.1:8799/escena.html?h={H}'); pg.wait_for_function('window.listo',polling=200); return pg
    for r in ROWS:
        pg=nueva()
        for c in range(a,b_+1):
            f=f'{D}/{r}-{c:02d}.png'
            if os.path.exists(f): continue
            pg.evaluate(f'mira({.5+U[c]/.9},{V[r]})')
            d=pg.evaluate(f'()=>{{quieto({N});return corte(0,1,0,1)}}'); open(f,'wb').write(base64.b64decode(d.split(",")[1]))
        pg.close(); print('fila',r,round(time.time()-t0),flush=True)
    b.close()
