# 숫자 조각 학습 자료: 16×16, 0.75px 간격, 숫자 8×8 의 가운데 기준
import sys,os
REF,OUT,N,SEED=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'render.py')).read().split("if __name")[0].replace('R=sys.argv[1]','R=REF'))
from PIL import ImageFilter
rng=np.random.default_rng(SEED)
G=(np.arange(16)-7.5)*.75;GX,GY=np.meshgrid(G,G)
base=render([[1]*5]*5,[[0]*5]*5)
X=[];Y=[]
def put(o,e,x,y):
    t=tile(e);q=t>0;o[y:y+8,x:x+8][q]=P[t[q]]
def blank():
    s=globals()['m'];o=np.zeros((192,256,3),np.uint8)
    for y in range(24):
        for x in range(32):o[y*8:y*8+8,x*8:x*8+8]=P[tile(s[y,x])]
    return o
B=blank();K=4
for n in range(N):
    o=B.copy();pos=[]
    for i in range(10):
        x,y=(168,8+32*i) if i<5 else (8+(i-5)*32,168)
        t,u,v=rng.integers(0,2),rng.integers(0,10),rng.integers(0,6)
        put(o,t+1,x+8,y);put(o,u+1,x+16,y);put(o,v+203,x+16,y+8);put(o,v+235,x+16,y+16)
        pos+=[(x+12,y+4,t),(x+20,y+4,u),(x+20,y+17,v)]
    hi=np.repeat(np.repeat(o,K,0),K,1).astype(np.float32)
    if rng.random()<.5: a=rng.uniform(.6,1);hi[::K]*=a;hi[:,::K]*=a
    im=Image.fromarray(hi.astype(np.uint8)).filter(ImageFilter.GaussianBlur(K*rng.uniform(.15,1.15)))
    f=np.asarray(im).astype(np.float32)/255
    f=f**rng.uniform(.6,1.5)*np.array([rng.uniform(.75,1.15),1,rng.uniform(.75,1.2)])
    L=(f@np.array([.3,.59,.11])).astype(np.float32)
    ns=rng.uniform(0,.05)
    for (cx,cy,d) in pos:
        r=rng.uniform(-.1,.1);sx,sy=rng.uniform(.92,1.08,2);sh=rng.uniform(-.06,.06)
        x=cx+rng.normal(0,.6)+sx*GX*np.cos(r)-GY*np.sin(r)+sh*GY;y=cy+rng.normal(0,.6)+GX*np.sin(r)+sy*GY*np.cos(r)
        a=(x*K-.5).clip(0,256*K-2);b=(y*K-.5).clip(0,192*K-2);i,j=a.astype(int),b.astype(int);a=a-i;b=b-j
        p=L[j,i]*(1-a)*(1-b)+L[j,i+1]*a*(1-b)+L[j+1,i]*(1-a)*b+L[j+1,i+1]*a*b
        p=p+rng.normal(0,.15)*GX/6*p+rng.normal(0,.15)*GY/6*p
        if rng.random()<.3: p=p+rng.uniform(0,.08)*np.sin(GX*rng.uniform(-3,3)+GY*rng.uniform(-3,3)+rng.uniform(0,6))
        p=p+rng.normal(0,ns,p.shape);p-=p.mean();p/=max(p.std(),.01);X.append(p.astype(np.float16));Y.append(d)
np.savez(OUT,X=np.array(X),Y=np.array(Y,np.uint8))
