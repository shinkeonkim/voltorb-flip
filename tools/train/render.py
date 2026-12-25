import struct,sys,random
import numpy as np
from PIL import Image
R=sys.argv[1]
def pal(f):
    d=open(f,'rb').read(); n=struct.unpack('<I',d[0x20:0x24])[0]; o=0x28
    v=struct.unpack('<%dH'%(n//2),d[o:o+n]); return np.array([[(c&31)*255//31,(c>>5&31)*255//31,(c>>10&31)*255//31] for c in v],np.uint8)
P=pal(R+'/voltorb_flip_00000000.NCLR')
im=Image.open(R+'/voltorb_flip_00000002.png'); T=np.array(im)
if T.max()>15: raise SystemExit(T.max())
def tile(e):
    i=e&1023; t=T[(i//32)*8:(i//32)*8+8,(i%32)*8:(i%32)*8+8]
    if e&1024:t=t[:,::-1]
    if e&2048:t=t[::-1]
    return t
d=open(R+'/voltorb_flip_00000004.NSCR','rb').read(); m=np.array(struct.unpack('<1024H',d[0x24:0x24+2048])).reshape(32,32)
def render(board,flipped):
    m0=m.copy(); m2=np.zeros((32,32),int)
    up={1:0x14,2:0x11,3:0x0e,0:0x0b}
    for r in range(5):
        for c in range(5):
            if flipped[r][c]:
                for k in range(9): m0[r*4+1+k//3,c*4+1+k%3]=up[board[r][c]]+k//3*32+k%3
    for i in range(5):
        row=board[i]; col=[board[r][i] for r in range(5)]
        for L,(x,y,vx,vy) in((row,(22,1+4*i,23,2+4*i)),(col,(2+4*i,21,3+4*i,22))):
            s=sum(L);v=L.count(0)
            m2[y,x]=s//10+1;m2[y,x+1]=s%10+1;m2[vy,vx]=v+203;m2[vy+1,vx]=v+235
    out=np.zeros((192,256,3),np.uint8)
    for y in range(24):
        for x in range(32):
            out[y*8:y*8+8,x*8:x*8+8]=P[tile(m0[y,x])]
            t=tile(m2[y,x]);q=t>0
            out[y*8:y*8+8,x*8:x*8+8][q]=P[t[q]]
    return out
if __name__=='__main__':
    print([tuple(p) for p in P]); np.set_printoptions(linewidth=250)
    Image.fromarray(T.astype(np.uint8)*16).resize((1024,256),0).save('tiles.png')
    random.seed(3);b=[0]*7+[2]*4+[3]*2+[1]*12;random.shuffle(b);b=[b[i:i+5] for i in range(0,25,5)]
    a=render(b,[[(r+c)%3==0 for c in range(5)] for r in range(5)])
    Image.fromarray(a).resize((1024,768),0).save('screen.png')
