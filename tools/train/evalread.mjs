import fs from 'fs';const [,,site,dir]=process.argv;const R=await import(site+'/reader.js');
const meta=JSON.parse(fs.readFileSync(dir+'/meta.json'));const st=[0,1,2].map(()=>({n:0,pose:0,hint:0,card:0,cards:0,wrongLock:0,ms:0}));
for(const [i,m] of meta.entries()){const img={width:640,height:640,data:new Uint8ClampedArray(fs.readFileSync(`${dir}/${i}.rgba`))};const s=st[m.hard];s.n++;const t=performance.now();const p=R.locate(img);const e=Math.max(...p.q.map((v,k)=>Math.abs(v-m.q[k])));const r=R.read(img,p.q);s.ms+=performance.now()-t;
const d=R.decode(r.hints);const ok=JSON.stringify([d?.rows,d?.cols])===JSON.stringify([m.rows,m.cols]);if(e<8)s.pose++;if(ok)s.hint++;const bad=r.cards.filter((c,k)=>c.v!==m.cards[k]).length;s.cards+=25;s.card+=25-bad;
const rd=R.createReader();let o;for(let k=0;k<4;k++)o=rd.frame(img);if(o.hints&&JSON.stringify([o.hints.rows,o.hints.cols])!==JSON.stringify([m.rows,m.cols]))s.wrongLock++;if(o.hints)s.lock=(s.lock||0)+1;
if(!ok||bad||e>8)console.log(i,'hard',m.hard,'score',p.score.toFixed(2),'err',e.toFixed(1),'hint',ok,'avg',d?.avg.toFixed(2),'fixed',d?.fixed,'badcards',bad, r.cards.map((c,k)=>c.v!==m.cards[k]?`${m.cards[k]}→${c.v}`:'').filter(Boolean).join())}
console.table(st.map(s=>({...s,ms:(s.ms/s.n).toFixed(0)})))
