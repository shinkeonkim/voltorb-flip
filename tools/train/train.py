import torch,numpy as np,base64,sys
torch.manual_seed(0);torch.set_num_threads(6)
D=[np.load(f'g{i}.npz') for i in range(1,7)]
f=lambda ds:(torch.tensor(np.concatenate([d['X'] for d in ds]).astype(np.float32).reshape(-1,256)),torch.tensor(np.concatenate([d['Y'] for d in ds]).astype(np.int64)))
X,Y=f(D[:5]);Xv,Yv=f(D[5:])
n=torch.nn.Sequential(torch.nn.Linear(256,64),torch.nn.ReLU(),torch.nn.Linear(64,10))
E=25;B=512;o=torch.optim.AdamW(n.parameters(),2e-3,weight_decay=.05);S=torch.optim.lr_scheduler.OneCycleLR(o,6e-3,total_steps=E*(len(X)//B+1))
for e in range(E):
    p=torch.randperm(len(X))
    for i in range(0,len(X),B):
        j=p[i:i+B];x=X[j]+.1*torch.randn(len(j),256);l=torch.nn.functional.cross_entropy(n(x),Y[j],label_smoothing=.03);o.zero_grad();l.backward();o.step();S.step()
    if e%6==0 or e==E-1: print(e,l.item(),(n(Xv).argmax(1)==Yv).float().mean().item())
q=[];sc=[]
for t in n.parameters():
    a=t.detach().numpy();s=np.abs(a).max()/127;q.append(np.round(a/s).astype(np.int8).ravel());sc.append(float('%.6g'%s))
b=base64.b64encode(np.concatenate(q).tobytes()).decode()
open(sys.argv[1],'w').write('// 숫자 분류기(256→64→10) 가중치. 합성 화면으로 학습했다 — tools/train/README.md 참고. int8 + 층별 배율.\nexport const SCALE = %s;\nexport const WEIGHTS = "%s";\n'%(sc,b));print(len(b))
