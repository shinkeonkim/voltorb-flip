# 합성 카메라 프레임: 원근·흐림·노이즈·색 치우침·LCD 격자·주변 배경
import sys,random,json,os
import numpy as np
from PIL import Image,ImageFilter
argv=sys.argv; REF,OUT,NB,SEED=argv[1],argv[2],int(argv[3]),int(argv[4]); 
exec(open(os.path.join(os.path.dirname(__file__),'render.py')).read().split("if __name")[0])
CF=json.load(open(argv[5]))
random.seed(SEED);rng=np.random.default_rng(SEED);os.makedirs(OUT,exist_ok=True);meta=[]
def coeffs(dst,src):
    A=[];b=[]
    for (X,Y),(x,y) in zip(dst,src):
        A+=[[X,Y,1,0,0,0,-x*X,-x*Y],[0,0,0,X,Y,1,-y*X,-y*Y]];b+=[x,y]
    return np.linalg.solve(np.array(A,float),np.array(b,float))
for n in range(NB):
    hard=n%3
    V,a,b=random.choice(random.choice(CF))[:3]
    bd=[0]*V+[2]*a+[3]*b;bd+=[1]*(25-len(bd));random.shuffle(bd)
    fl=[random.random()<[0,.3,.6][n%3] for _ in bd]
    g=lambda L:[L[i:i+5] for i in range(0,25,5)]
    scr=render(g(bd),g(fl))
    S=640;K=6
    hi=np.repeat(np.repeat(scr,K,0),K,1).astype(np.float32)
    if hard: hi[::K]*=.75; hi[:,::K]*=.75
    pad=60;can=np.full((192*K+2*pad*K,256*K+2*pad*K,3),rng.integers(10,235),np.float32)
    can[pad*K-8*K:-pad*K+8*K,pad*K-8*K:-pad*K+8*K]=15
    can[pad*K:-pad*K,pad*K:-pad*K]=hi
    w=S*random.uniform(.6,.86);h=w*.96;rot=random.uniform(-1,1)*[.03,.07,.11][hard]
    cx=S/2+random.uniform(-1,1)*S*.05;cy=S/2+random.uniform(-1,1)*S*.05
    q=[]
    for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1)):
        x,y=sx*w/2,sy*h/2;j=w*[.01,.03,.05][hard]
        q.append((cx+x*np.cos(rot)-y*np.sin(rot)+random.uniform(-j,j),cy+x*np.sin(rot)+y*np.cos(rot)+random.uniform(-j,j)))
    src=[((pad+u)*K,(pad+v)*K) for u,v in((0,0),(200,0),(200,192),(0,192))]
    im=Image.fromarray(can.clip(0,255).astype(np.uint8)).filter(ImageFilter.BoxBlur(K*200/w/2))
    im=im.transform((S,S),Image.PERSPECTIVE,coeffs(q,src),Image.BILINEAR,fillcolor=(90,80,70)).filter(ImageFilter.GaussianBlur([.5,1.1,1.8][hard]))
    f=np.asarray(im).astype(np.float32)/255
    f=f**random.uniform(.75,1.3)*np.array([random.uniform(.8,1.1),1,random.uniform(.8,1.15)])*random.uniform(.6,1)+random.uniform(0,.1)
    yy=np.linspace(0,1,S)[:,None,None];f=f*(1-.25*random.random()*yy)
    if hard==2: # 반사광
        X,Y=np.meshgrid(np.arange(S),np.arange(S));f+=.25*np.exp(-((X-random.uniform(100,540))**2+(Y-random.uniform(100,540))**2)/(2*60**2))[:,:,None]
    f+=rng.normal(0,[.01,.03,.05][hard],f.shape)
    Image.fromarray((f.clip(0,1)*255).astype(np.uint8)).save(f'{OUT}/{n}.png')
    rgba=np.dstack([(f.clip(0,1)*255).astype(np.uint8),np.full((S,S),255,np.uint8)]);rgba.tofile(f'{OUT}/{n}.rgba')
    H=lambda L:[sum(L),L.count(0)]
    meta.append(dict(hard=hard,q=[float(v) for p in q for v in p],rows=[H(r) for r in g(bd)],cols=[H([r[i] for r in g(bd)]) for i in range(5)],cards=[v if s else None for v,s in zip(bd,fl)]))
json.dump(meta,open(f'{OUT}/meta.json','w'))
