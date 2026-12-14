/* TinyStruct：按题目结构自动搭的"逐项对应网络"，配合通用网络 TinySeq 使用。
   - 看一批训练题，自动找出"答案的每一项对应题目里某一串字的每一个字"的题型（比如字母移位、替换表、倒序、字母变数字），
     这样的题交给专用网络：每个字单独判断该变成什么，不用像通用网络那样从头写整串答案。
   - 专用网络本身是一个小型神经网络（一层隐藏层）：输入是"这个字 + 题目模板 + 题目里的数字"，输出是这一项的答案。
   - 也可以由老师直接给出结构描述（desc），格式和自动找到的一样；找不到合适结构的题仍交给通用网络。
   - 模型文件 tinynet-bundle-1 = 通用网络（tinynet-4）+ 若干专用网络（tinyitem-1）；本地 Python（tools/tinynet_struct.py）读同一个文件。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module&&module.exports)module.exports=api;root.TinyStruct=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';

const NB=64,NUMS=2,SEPS=['','-','、',' ',',','，'],UNK='\u0005',HID=64;
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
/* ---------- 题目切分：大写字母串 A、小写字母串 a、数字串 0，其余每个字单独一段 ---------- */
function cls(c){return c>='A'&&c<='Z'?'A':c>='a'&&c<='z'?'a':c>='0'&&c<='9'?'0':'';}
function runs(text){const out=[],n={A:0,a:0,'0':0};let i=0;const s=String(text);while(i<s.length){const k=cls(s[i]);if(!k){out.push({cls:'',text:s[i]});i++;continue;}let j=i;while(j<s.length&&cls(s[j])===k)j++;out.push({cls:k,ord:n[k]++,text:s.slice(i,j)});i=j;}return out;}
function template(text){return runs(text).map(r=>r.cls==='A'?'Ⓐ':r.cls==='a'?'ⓐ':r.cls==='0'?'#':r.text).join('');}
function segment(rs,seg){return rs.find(r=>r.cls===seg.cls&&r.ord===seg.ord)||null;}
function numbers(rs,seg){return rs.filter(r=>r.cls==='0'&&!(seg.cls==='0'&&r.ord===seg.ord)).slice(0,NUMS).map(r=>Math.min(NB-1,parseInt(r.text,10)));}
/* 把答案拆成和题目那串字一一对应的若干项 */
function splitAnswer(answer,n,desc){const a=String(answer);if(desc.order==='one')return n===1?[a]:null;const parts=desc.sep===''?[...a]:a.split(desc.sep);return parts.length===n?parts:null;}
function keyOf(item,tpl,nums){return item+'|'+tpl+'|'+nums.join(',');}

/* ---------- 自动找结构 ---------- */
function candidates(samples){const out=[];const segs=new Map();for(const s of samples)for(const r of runs(s.prompt))if(r.cls&&r.cls!=='')segs.set(r.cls+r.ord,{cls:r.cls,ord:r.ord});
 for(const seg of segs.values()){const lens=samples.map(s=>{const r=segment(runs(s.prompt),seg);return r?r.text.length:-1;});if(lens.some(n=>n<0))continue;
  if(lens.every(n=>n===1))out.push({seg,order:'one',sep:null});else for(const sep of SEPS)for(const order of ['fwd','rev'])out.push({seg,order,sep});}
 return out;}
function score(samples,desc){let fit=0;const table=new Map();for(const s of samples){const rs=runs(s.prompt),r=segment(rs,desc.seg);if(!r)continue;const parts=splitAnswer(s.answer,r.text.length,desc);if(!parts)continue;fit++;const tpl=template(s.prompt),nums=numbers(rs,desc.seg),items=[...r.text];
  items.forEach((c,i)=>{const out=parts[desc.order==='rev'?items.length-1-i:i],k=keyOf(c,tpl,nums);if(!table.has(k))table.set(k,new Map());const m=table.get(k);m.set(out,(m.get(out)||0)+1);});}
 let total=0,bad=0;for(const m of table.values()){const v=[...m.values()],sum=v.reduce((a,b)=>a+b,0);total+=sum;bad+=sum-Math.max(...v);}
 return {fit:fit/Math.max(1,samples.length),conflict:bad/Math.max(1,total),keys:table.size,items:total};}
/* samples: [{prompt, answer}]。返回找到的结构（每个结构覆盖若干题目模板）；minSamples 以下的模板不判断 */
function detect(samples,{minSamples=20,minFit=0.9,maxConflict=0.1}={}){const groups=new Map();for(const s of samples){const t=template(s.prompt);if(!groups.has(t))groups.set(t,[]);groups.get(t).push(s);}
 const found=new Map();
 for(const [tpl,list] of groups){if(list.length<minSamples)continue;let best=null;for(const d of candidates(list)){const sc=score(list,d);if(sc.fit<minFit||sc.conflict>maxConflict)continue;
   // 结构要"有用"：每一项的写法确实由这个字决定（不是整串答案都一样）
   if(sc.keys<2)continue;if(!best||sc.conflict<best.sc.conflict-1e-9||(Math.abs(sc.conflict-best.sc.conflict)<1e-9&&sc.fit>best.sc.fit))best={d,sc};}
  if(!best)continue;const d=best.d,sig=d.seg.cls+d.seg.ord+'|'+d.order+'|'+d.sep;if(!found.has(sig))found.set(sig,{seg:d.seg,order:d.order,sep:d.sep,templates:[]});found.get(sig).templates.push(tpl);}
 return [...found.values()];}

/* ---------- 专用网络 tinyitem-1 ---------- */
function create(desc,samples,{hidden=HID,seed=7}={}){const inV=[UNK],outV=[],ii=new Map([[UNK,0]]),oi=new Map();
 for(const s of samples){const rs=runs(s.prompt);if(!desc.templates.includes(template(s.prompt)))continue;const r=segment(rs,desc.seg);if(!r)continue;const parts=splitAnswer(s.answer,r.text.length,desc);if(!parts)continue;for(const c of r.text)if(!ii.has(c)){ii.set(c,inV.length);inV.push(c);}for(const p of parts)if(!oi.has(p)){oi.set(p,outV.length);outV.push(p);}}
 const T=desc.templates.length,D=inV.length+T+NUMS*NB,O=Math.max(1,outV.length),r=rng(seed),init=(n,sc)=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sc;return a;};
 return {format:'tinyitem-1',desc:{seg:desc.seg,order:desc.order,sep:desc.sep,templates:[...desc.templates]},inV,outV,D,H:hidden,O,W1:init(D*hidden,0.5),b1:new Float32Array(hidden),W2:init(hidden*O,Math.sqrt(1/hidden)),b2:new Float32Array(O),meta:{}};}
function indexes(net){if(!net._ii){net._ii=new Map(net.inV.map((c,i)=>[c,i]));net._oi=new Map(net.outV.map((c,i)=>[c,i]));net._ti=new Map(net.desc.templates.map((t,i)=>[t,i]));}return net;}
/* 一道题 → 每一项的输入特征（只有几个位置是 1）和正确答案编号 */
function features(net,prompt){indexes(net);const tpl=template(prompt),t=net._ti.get(tpl);if(t===undefined)return null;const rs=runs(prompt),r=segment(rs,net.desc.seg);if(!r)return null;const nums=numbers(rs,net.desc.seg),V=net.inV.length,T=net.desc.templates.length;
 const ctx=[V+t,...nums.map((v,k)=>V+T+k*NB+v)];return {items:[...r.text].map(c=>[net._ii.has(c)?net._ii.get(c):0,...ctx]),n:r.text.length};}
function forward(net,act){const H=net.H,O=net.O,h=new Float64Array(H);for(let j=0;j<H;j++)h[j]=net.b1[j];for(const a of act){const row=a*H;for(let j=0;j<H;j++)h[j]+=net.W1[row+j];}for(let j=0;j<H;j++)h[j]=Math.tanh(h[j]);
 const z=new Float64Array(O);for(let k=0;k<O;k++)z[k]=net.b2[k];for(let j=0;j<H;j++){const v=h[j];if(!v)continue;const row=j*O;for(let k=0;k<O;k++)z[k]+=v*net.W2[row+k];}return {h,z};}
function examples(net,samples){const out=[];indexes(net);for(const s of samples){const f=features(net,s.prompt);if(!f)continue;const parts=splitAnswer(s.answer,f.n,net.desc);if(!parts)continue;f.items.forEach((act,i)=>{const y=net._oi.get(parts[net.desc.order==='rev'?f.n-1-i:i]);if(y!==undefined)out.push({act,y});});}return out;}
async function train(net,samples,{epochs=40,lr=0.01,batch=32,seed=11,onEpoch=()=>{},shouldStop=()=>false}={}){const data=examples(net,samples),r=rng(seed),seen=new Set(data.map(x=>x.act.join(','))),H=net.H,O=net.O,P=['W1','b1','W2','b2'],m={},v={};for(const k of P){m[k]=new Float32Array(net[k].length);v[k]=new Float32Array(net[k].length);}let t=0;net.seen=[...seen].sort();net._seen=seen;
 for(let ep=1;ep<=epochs;ep++){for(let i=data.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[data[i],data[j]]=[data[j],data[i]];}let loss=0;const lrE=lr*(0.15+0.85*0.5*(1+Math.cos(Math.PI*(ep-1)/Math.max(1,epochs))));
  for(let s=0;s<data.length;s+=batch){const part=data.slice(s,s+batch),g={W1:new Map(),b1:new Float64Array(H),W2:new Float64Array(H*O),b2:new Float64Array(O)};
   for(const ex of part){const {h,z}=forward(net,ex.act);let mx=-Infinity;for(const x of z)if(x>mx)mx=x;let sum=0;const p=new Float64Array(O);for(let k=0;k<O;k++){p[k]=Math.exp(z[k]-mx);sum+=p[k];}for(let k=0;k<O;k++)p[k]/=sum;loss-=Math.log(Math.max(1e-12,p[ex.y]));p[ex.y]-=1;
    const dh=new Float64Array(H);for(let j=0;j<H;j++){const row=j*O;let acc=0;for(let k=0;k<O;k++){g.W2[row+k]+=h[j]*p[k];acc+=net.W2[row+k]*p[k];}dh[j]=acc*(1-h[j]*h[j]);}for(let k=0;k<O;k++)g.b2[k]+=p[k];
    for(let j=0;j<H;j++)g.b1[j]+=dh[j];for(const a of ex.act){let row=g.W1.get(a);if(!row){row=new Float64Array(H);g.W1.set(a,row);}for(let j=0;j<H;j++)row[j]+=dh[j];}}
   t++;const b1=.9,b2=.999,c1=1-Math.pow(b1,t),c2=1-Math.pow(b2,t),n=part.length;
   const step=(k,idx,gv)=>{const gg=gv/n;m[k][idx]=b1*m[k][idx]+(1-b1)*gg;v[k][idx]=b2*v[k][idx]+(1-b2)*gg*gg;net[k][idx]-=lrE*(m[k][idx]/c1)/(Math.sqrt(v[k][idx]/c2)+1e-8);};
   for(const [a,row] of g.W1)for(let j=0;j<H;j++)step('W1',a*H+j,row[j]);for(let j=0;j<H;j++)step('b1',j,g.b1[j]);for(let i=0;i<H*O;i++)step('W2',i,g.W2[i]);for(let k=0;k<O;k++)step('b2',k,g.b2[k]);}
  onEpoch({epoch:ep,loss:loss/Math.max(1,data.length)});if(shouldStop())return;if(ep%5===0)await new Promise(res=>setTimeout(res,0));}
 net.meta.examples=data.length;}
function itemAnswer(net,prompt){const f=features(net,prompt);if(!f)return null;const outs=f.items.map(act=>{const {z}=forward(net,act);let best=0;for(let k=1;k<z.length;k++)if(z[k]>z[best])best=k;return net.outV[best]??'';});if(net.desc.order==='rev')outs.reverse();return net.desc.order==='one'?outs[0]:outs.join(net.desc.sep);}
function b64(a){const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return typeof btoa==='function'?btoa(s):Buffer.from(s,'binary').toString('base64');}
function unb64(s){const bin=typeof atob==='function'?atob(s):Buffer.from(s,'base64').toString('binary'),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Float32Array(u.buffer);}
function packItem(net){return {format:'tinyitem-1',desc:net.desc,inV:net.inV,outV:net.outV,D:net.D,H:net.H,O:net.O,W1:b64(net.W1),b1:b64(net.b1),W2:b64(net.W2),b2:b64(net.b2),seen:net.seen||[],meta:net.meta};}
function packExpert(net){if(net.format==='tinycol-1'){const o={format:'tinycol-1',desc:net.desc,D:net.D,Hb:net.Hb,H:net.H,meta:net.meta};for(const k of colKeys(net))o[k]=b64(net[k]);return o;}return packItem(net);}
function unpackExpert(o){if(o.format==='tinycol-1'){const n={...o};for(const k of colKeys(o))n[k]=unb64(o[k]);return n;}if(o.format!=='tinyitem-1')throw Error('不是专用网络（需要 tinyitem-1 或 tinycol-1）');return {...o,W1:unb64(o.W1),b1:unb64(o.b1),W2:unb64(o.W2),b2:unb64(o.b2)};}
function answerExpert(net,prompt){return net.format==='tinycol-1'?colAnswer(net,prompt):itemAnswer(net,prompt);}

/* ---------- 竖式网络 tinycol-1：题目里的数字按位对齐，从个位往高位一列一列算（加减乘除、找零、温度这类） ----------
   先从高位往低位扫一遍（看清几个数谁大；除法在这一遍里一位一位试商、记住余数），再从个位往高位逐列写答案，把"进位/借位"记在记忆里带到下一列。
   第 2 版（desc.v=2）每一列还会看三种"数字配对"：同一列上下两个数字（加减法查表用）；这一列的数字和第二个数、前一列的数字和第二个数（第二个数只有一位时，乘法查口诀、拿到前一位的进位用）。
   同一对数字在所有题、所有列里共用一套参数，所以从"38×9"里学到的 8×9，换到"8×9"这道题也能用。答案可以带"余几"。 */
const DIG=12,MAXL=12,ANS=/^-?\d+(余\d)?$/,PAIRS=363;
function numRuns(prompt){const rs=runs(prompt),out=[];rs.forEach((r,i)=>{if(r.cls!=='0')return;const p=rs[i-1],pp=rs[i-2];out.push({text:r.text,neg:!!(p&&p.text==='-'&&!(pp&&pp.cls==='0'))});});return out;}
function colDetect(samples,{minSamples=20,minFit=0.9}={}){const groups=new Map();for(const s of samples){const t=template(s.prompt);if(!groups.has(t))groups.set(t,[]);groups.get(t).push(s);}const byK=new Map();
 for(const [tpl,list] of groups){if(list.length<minSamples)continue;const ks=new Set(list.map(s=>numRuns(s.prompt).length));if(ks.size!==1)continue;const K=[...ks][0];if(K<1||K>3)continue;
  const L=Math.max(...list.map(s=>Math.max(...numRuns(s.prompt).map(n=>n.text.length))))+2;if(L>MAXL)continue;const fit=list.filter(s=>ANS.test(String(s.answer))&&String(s.answer).replace('-','').split('余')[0].length<=L).length/list.length;if(fit<minFit)continue;
  if(!byK.has(K))byK.set(K,{type:'column',K,L:0,templates:[]});const d=byK.get(K);d.templates.push(tpl);d.L=Math.max(d.L,L);}
 return [...byK.values()];}
function gruInit(I,H,r){const sc=Math.sqrt(1/(I+H)),m=n=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sc;return a;};return {Wz:m((I+H)*H),Wr:m((I+H)*H),Wn:m((I+H)*H),bz:new Float32Array(H),br:new Float32Array(H),bn:new Float32Array(H)};}
const sig=x=>1/(1+Math.exp(-x));
function gruF(p,I,H,x,hp){const z=new Float64Array(H),r=new Float64Array(H),n=new Float64Array(H),h=new Float64Array(H);for(let j=0;j<H;j++){z[j]=p.bz[j];r[j]=p.br[j];n[j]=p.bn[j];}
 for(let i=0;i<I;i++){const v=x[i];if(!v)continue;const row=i*H;for(let j=0;j<H;j++){z[j]+=v*p.Wz[row+j];r[j]+=v*p.Wr[row+j];n[j]+=v*p.Wn[row+j];}}
 for(let i=0;i<H;i++){const v=hp[i];if(!v)continue;const row=(I+i)*H;for(let j=0;j<H;j++){z[j]+=v*p.Wz[row+j];r[j]+=v*p.Wr[row+j];}}
 for(let j=0;j<H;j++){z[j]=sig(z[j]);r[j]=sig(r[j]);}
 for(let i=0;i<H;i++){const v=r[i]*hp[i];if(!v)continue;const row=(I+i)*H;for(let j=0;j<H;j++)n[j]+=v*p.Wn[row+j];}
 for(let j=0;j<H;j++){n[j]=Math.tanh(n[j]);h[j]=(1-z[j])*n[j]+z[j]*hp[j];}return {x,hp,z,r,n,h};}
function gruB(p,g,I,H,c,dh){const {x,hp,z,r,n}=c,dx=new Float64Array(I),dhp=new Float64Array(H),dz=new Float64Array(H),dr=new Float64Array(H),dn=new Float64Array(H),drh=new Float64Array(H);
 for(let j=0;j<H;j++){dhp[j]=dh[j]*z[j];dn[j]=dh[j]*(1-z[j])*(1-n[j]*n[j]);dz[j]=dh[j]*(hp[j]-n[j])*z[j]*(1-z[j]);g.bn[j]+=dn[j];}
 for(let i=0;i<I;i++){const v=x[i],row=i*H;let acc=0;for(let j=0;j<H;j++){if(v)g.Wn[row+j]+=v*dn[j];acc+=p.Wn[row+j]*dn[j];}dx[i]+=acc;}
 for(let i=0;i<H;i++){const v=r[i]*hp[i],row=(I+i)*H;let acc=0;for(let j=0;j<H;j++){if(v)g.Wn[row+j]+=v*dn[j];acc+=p.Wn[row+j]*dn[j];}drh[i]=acc;}
 for(let i=0;i<H;i++){dr[i]=drh[i]*hp[i]*r[i]*(1-r[i]);dhp[i]+=drh[i]*r[i];}
 for(let j=0;j<H;j++){g.bz[j]+=dz[j];g.br[j]+=dr[j];}
 for(let i=0;i<I;i++){const v=x[i],row=i*H;let acc=0;for(let j=0;j<H;j++){if(v){g.Wz[row+j]+=v*dz[j];g.Wr[row+j]+=v*dr[j];}acc+=p.Wz[row+j]*dz[j]+p.Wr[row+j]*dr[j];}dx[i]+=acc;}
 for(let i=0;i<H;i++){const v=hp[i],row=(I+i)*H;let acc=0;for(let j=0;j<H;j++){if(v){g.Wz[row+j]+=v*dz[j];g.Wr[row+j]+=v*dr[j];}acc+=p.Wz[row+j]*dz[j]+p.Wr[row+j]*dr[j];}dhp[i]+=acc;}
 return {dx,dhp};}
const GK=['Wz','Wr','Wn','bz','br','bn'];
function colKeys(net){return [...GK.map(k=>'B'+k),...GK.map(k=>'F'+k),'Wo','bo','Ws','bs',...(net&&net.desc&&net.desc.v>=2?['Wq','bq']:[])];}
const pairsOn=net=>net.desc.v>=2&&net.desc.K>=2;
function colCreate(desc,{seed=7,hb=24,hidden=48}={}){const r=rng(seed),T=desc.templates.length,D=desc.K*DIG+T+(desc.K>=2?PAIRS:0),net={format:'tinycol-1',desc:{type:'column',v:2,K:desc.K,L:desc.L,templates:[...desc.templates],accepted:[...desc.templates]},D,Hb:hb,H:hidden,meta:{}};
 const B=gruInit(D,hb,r),F=gruInit(D+hb,hidden,r);for(const k of GK){net['B'+k]=B[k];net['F'+k]=F[k];}const m=(n,sc)=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sc;return a;};
 net.Wo=m(hidden*11,Math.sqrt(1/hidden));net.bo=new Float32Array(11);net.Ws=m(hidden*2,Math.sqrt(1/hidden));net.bs=new Float32Array(2);net.Wq=m(hb*11,Math.sqrt(1/hb));net.bq=new Float32Array(11);return net;}
const part=(net,pre)=>({Wz:net[pre+'Wz'],Wr:net[pre+'Wr'],Wn:net[pre+'Wn'],bz:net[pre+'bz'],br:net[pre+'br'],bn:net[pre+'bn']});
function colInputs(net,prompt){if(!net._ti)net._ti=new Map(net.desc.templates.map((t,i)=>[t,i]));const t=net._ti.get(template(prompt));if(t===undefined)return null;const nums=numRuns(prompt),L=net.desc.L,K=net.desc.K;if(nums.length!==K||nums.some(n=>n.text.length>L-1))return null;
 const dig=(s,j)=>j<s.length?+s[s.length-1-j]:10,P0=K*DIG+net.desc.templates.length,pairs=pairsOn(net),b0=nums.length>1&&nums[1].text.length===1?+nums[1].text:10;
 const xs=[];for(let j=0;j<L;j++){const x=new Float64Array(net.D);nums.forEach((nm,k)=>{if(!pairs||k>=2)x[k*DIG+dig(nm.text,j)]=1;if(nm.neg)x[k*DIG+11]=1;});x[K*DIG+t]=1;if(pairs){const a=dig(nums[0].text,j);x[P0+11*a+dig(nums[1].text,j)]=1;x[P0+121+11*a+b0]=1;x[P0+242+11*(j>0?dig(nums[0].text,j-1):10)+b0]=1;}xs.push(x);}return xs;}
function colForward(net,xs){const L=xs.length,D=net.D,Hb=net.Hb,H=net.H,B=part(net,'B'),F=part(net,'F'),cb=new Array(L),cf=new Array(L),outs=[];let h=new Float64Array(Hb);
 for(let j=L-1;j>=0;j--){cb[j]=gruF(B,D,Hb,xs[j],h);h=cb[j].h;}let hf=new Float64Array(H);
 for(let j=0;j<L;j++){const u=new Float64Array(D+Hb);u.set(xs[j]);u.set(cb[j].h,D);cf[j]=gruF(F,D+Hb,H,u,hf);hf=cf[j].h;const z=new Float64Array(11);for(let k=0;k<11;k++)z[k]=net.bo[k];for(let i=0;i<H;i++){const v=hf[i],row=i*11;for(let k=0;k<11;k++)z[k]+=v*net.Wo[row+k];}outs.push(z);}
 const zs=new Float64Array(2);for(let k=0;k<2;k++)zs[k]=net.bs[k];for(let i=0;i<H;i++)for(let k=0;k<2;k++)zs[k]+=hf[i]*net.Ws[i*2+k];
 let zq=null;if(net.desc.v>=2){zq=new Float64Array(11);for(let k=0;k<11;k++)zq[k]=net.bq[k];const hb0=cb[0].h;for(let i=0;i<Hb;i++){const v=hb0[i],row=i*11;for(let k=0;k<11;k++)zq[k]+=v*net.Wq[row+k];}}return {cb,cf,outs,zs,zq};}
function softmax(z){let mx=-Infinity;for(const v of z)if(v>mx)mx=v;const p=new Float64Array(z.length);let s=0;for(let k=0;k<z.length;k++){p[k]=Math.exp(z[k]-mx);s+=p[k];}for(let k=0;k<z.length;k++)p[k]/=s;return p;}
function colTargets(net,answer){const m=String(answer).match(ANS)&&String(answer).match(/^(-?)(\d+)(?:余(\d))?$/);if(!m)return null;if(m[3]!==undefined&&net.desc.v<2)return null;const neg=m[1]==='-',d=m[2],L=net.desc.L;if(d.length>L)return null;const ys=[];for(let j=0;j<L;j++)ys.push(j<d.length?+d[d.length-1-j]:10);return {ys,neg:neg?1:0,rem:m[3]!==undefined?+m[3]:10};}
function colZeros(net){const g={};for(const k of colKeys(net))g[k]=new Float64Array(net[k].length);return g;}
function colBackward(net,xs,tg,g){const L=xs.length,D=net.D,Hb=net.Hb,H=net.H,B=part(net,'B'),F=part(net,'F'),gB=part(g,'B'),gF=part(g,'F'),fw=colForward(net,xs);let loss=0;
 const dhfOut=[];for(let j=0;j<L;j++){const p=softmax(fw.outs[j]);loss-=Math.log(Math.max(1e-12,p[tg.ys[j]]));p[tg.ys[j]]-=1;const hf=fw.cf[j].h,dh=new Float64Array(H);for(let i=0;i<H;i++){const row=i*11;let acc=0;for(let k=0;k<11;k++){g.Wo[row+k]+=hf[i]*p[k];acc+=net.Wo[row+k]*p[k];}dh[i]=acc;}for(let k=0;k<11;k++)g.bo[k]+=p[k];dhfOut.push(dh);}
 {const p=softmax(fw.zs);loss-=Math.log(Math.max(1e-12,p[tg.neg]));p[tg.neg]-=1;const hf=fw.cf[L-1].h;for(let i=0;i<H;i++)for(let k=0;k<2;k++){g.Ws[i*2+k]+=hf[i]*p[k];dhfOut[L-1][i]+=net.Ws[i*2+k]*p[k];}for(let k=0;k<2;k++)g.bs[k]+=p[k];}
 let carry=new Float64Array(H);const dhb=xs.map(()=>new Float64Array(Hb));
 if(fw.zq){const p=softmax(fw.zq);loss-=Math.log(Math.max(1e-12,p[tg.rem]));p[tg.rem]-=1;const hb0=fw.cb[0].h;for(let i=0;i<Hb;i++){const row=i*11;let acc=0;for(let k=0;k<11;k++){g.Wq[row+k]+=hb0[i]*p[k];acc+=net.Wq[row+k]*p[k];}dhb[0][i]+=acc;}for(let k=0;k<11;k++)g.bq[k]+=p[k];}
 for(let j=L-1;j>=0;j--){const dh=new Float64Array(H);for(let i=0;i<H;i++)dh[i]=dhfOut[j][i]+carry[i];const {dx,dhp}=gruB(F,gF,D+Hb,H,fw.cf[j],dh);for(let i=0;i<Hb;i++)dhb[j][i]+=dx[D+i];carry=dhp;}
 let cb=new Float64Array(Hb);for(let j=0;j<L;j++){const dh=new Float64Array(Hb);for(let i=0;i<Hb;i++)dh[i]=dhb[j][i]+cb[i];cb=gruB(B,gB,D,Hb,fw.cb[j],dh).dhp;}
 return loss;}
function colAnswer(net,prompt){const xs=colInputs(net,prompt);if(!xs)return null;const fw=colForward(net,xs);let digits='';for(let j=0;j<xs.length;j++){let best=0;for(let k=1;k<11;k++)if(fw.outs[j][k]>fw.outs[j][best])best=k;if(best===10)break;digits=best+digits;}
 if(!digits)return '';digits=digits.replace(/^0+(?=\d)/,'');let rem='';if(fw.zq){let b=0;for(let k=1;k<11;k++)if(fw.zq[k]>fw.zq[b])b=k;if(b!==10)rem='余'+b;}return (fw.zs[1]>fw.zs[0]&&digits!=='0'?'-':'')+digits+rem;}
async function colTrain(net,samples,{epochs=30,lr=0.01,batch=32,seed=11,onEpoch=()=>{},shouldStop=()=>false}={}){const data=[];for(const s of samples){const xs=colInputs(net,s.prompt),tg=xs&&colTargets(net,s.answer);if(tg)data.push({xs,tg});}
 const r=rng(seed),keys=colKeys(net),m={},v={};for(const k of keys){m[k]=new Float32Array(net[k].length);v[k]=new Float32Array(net[k].length);}let t=0;
 for(let ep=1;ep<=epochs;ep++){for(let i=data.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[data[i],data[j]]=[data[j],data[i]];}let loss=0;const lrE=lr*(0.15+0.85*0.5*(1+Math.cos(Math.PI*(ep-1)/Math.max(1,epochs))));
  for(let s=0;s<data.length;s+=batch){const chunk=data.slice(s,s+batch),g=colZeros(net);for(const ex of chunk)loss+=colBackward(net,ex.xs,ex.tg,g);t++;const b1=.9,b2=.999,c1=1-Math.pow(b1,t),c2=1-Math.pow(b2,t),n=chunk.length;
   for(const k of keys){const P=net[k],G=g[k],M=m[k],Vv=v[k];for(let i=0;i<P.length;i++){let gg=G[i]/n;if(gg>5)gg=5;else if(gg<-5)gg=-5;M[i]=b1*M[i]+(1-b1)*gg;Vv[i]=b2*Vv[i]+(1-b2)*gg*gg;P[i]-=lrE*(M[i]/c1)/(Math.sqrt(Vv[i]/c2)+1e-8);}}
   if(s%(batch*20)===0)await new Promise(res=>setTimeout(res,0));if(shouldStop())return;}
  onEpoch({epoch:ep,loss:loss/Math.max(1,data.length)});}
 net.meta.examples=data.length;}
/* 题目"形状"：模板 + 每个数的位数（比如"两位数 × 一位数"和"两位数 × 两位数"算两种形状） */
function shapeOf(prompt){return template(prompt)+'|'+numRuns(prompt).map(n=>n.text.length).join(',');}
/* 竖式网络先拿 15% 的训练题当"小考"（按题目分，小考里都是训练时没见过的题），只接手它考得好（≥80%）的题目形状，其余交回通用网络 */
async function colTrainChecked(desc,samples,{epochs=30,minAcc=0.8,seed=7,hidden=48,hb=24,onEpoch,shouldStop}={}){const mine=samples.filter(s=>desc.templates.includes(template(s.prompt))),r=rng(seed+101),side=new Map(),hold=[],train=[];for(const s of mine){if(!side.has(s.prompt))side.set(s.prompt,r()<0.15);(side.get(s.prompt)?hold:train).push(s);}
 const net=colCreate(desc,{seed,hidden,hb});await colTrain(net,train,{epochs,onEpoch,shouldStop});const groups=new Map();for(const s of hold){const k=shapeOf(s.prompt);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(s);}
 const checked={};for(const [k,h] of groups)checked[k]={n:h.length,acc:Math.round(100*h.filter(s=>colAnswer(net,s.prompt)===String(s.answer)).length/h.length)};
 net.meta.checked=checked;net.desc.accepted=Object.keys(checked).filter(k=>checked[k].n>=3&&checked[k].acc>=minAcc*100);return net.desc.accepted.length?net:null;}

/* ---------- 问法对照：玩家的写法千奇百怪，小模型只认识练过的问法 ----------
   先把常见的同义写法统一（3*3、3x3、3乘3 → 3×3；除以、/ → ÷；等于 → =；？→ ?），
   再和练过的题目比"样子"：数字、字母的个数和顺序要一样，其余文字越像越好。
   找到最像的练过问法，就把玩家给的数字、字母填进去，比如"3*3" → "3 × 3 = ?"。界面上应先问玩家"你是想问……吗？" */
function unify(text){return String(text).normalize('NFKC').replace(/[？]/g,'?').replace(/乘以|乘/g,'×').replace(/除以/g,'÷').replace(/等于多少|等于几|得多少|是多少|是几|等于/g,'=?').replace(/(\d)\s*[xX*＊]\s*(\d)/g,'$1×$2').replace(/(\d)\s*\/\s*(\d)/g,'$1÷$2').replace(/(\d)\s*-\s*(\d)/g,'$1−$2').replace(/加/g,'+').replace(/减/g,'−');}
function slots(text){return runs(text).filter(r=>r.cls).map(r=>({cls:r.cls,text:r.text}));}
function literal(text){return runs(text).map(r=>r.cls?'\u0001':r.text).join('').replace(/\s+/g,'').replace(/=\?+|=|\?/g,'=?');}
function bigrams(s){const out=new Map();for(let i=0;i<s.length-1;i++){const b=s.slice(i,i+2);out.set(b,(out.get(b)||0)+1);}return out;}
function likeness(a,b){if(a===b)return 1;const A=bigrams(a),B=bigrams(b);let both=0,n=0,na=0;for(const [k,v] of A){both+=Math.min(v,B.get(k)||0);n+=v;na+=v;}for(const v of B.values())n+=v;if(!na)return 0;return .7*both/na+.3*(2*both/n);}
const CJK=/[\u4e00-\u9fff]/g;
/* 玩家写的数字、字母按顺序填进练过问法里的同类位置；练过问法里多出来的固定字母（比如"Z之后回A"）保持原样 */
function align(ks,us){const map=[];let j=0;for(let i=0;i<ks.length;i++){const ok=j<us.length&&(ks[i].cls==='0')===(us[j].cls==='0');map.push(ok?j++:-1);}return j===us.length?map:null;}
/* 汉字题（成语、部首、首都、元素符号……）要换的内容本身就是汉字，没法像数字、字母那样直接认出来。
   办法：拿练过的题两两比较，相同的开头和结尾就是这类题的"框"（比如"「」的部首是什么？"、"的首都是什么？"），中间不同的就是要换的内容。
   玩家的话里，去掉"框"里的关键词（部首、首都、元素符号……）和"什么、哪里、请问"这类问句用词，剩下的第一段就是要问的内容，再装进框里。 */
const STOP=new Set([...'的是吗呢啊呀么哪几个和与？?。，,、！!：: 　请问一下告诉我是什么哪里哪儿多少'].concat([]));
const STOPW=['请问','告诉我','是什么','什么','哪里','哪儿','多少','一下','是啥','啥','呢','吗','啊'];
const BREAK=new Set([...STOP,...'「」“”‘’（）()[]《》']);
function keywords(text){const out=[];let cur='';for(const c of String(text)){if(BREAK.has(c)){if(cur.length>=2)out.push(cur);cur='';}else cur+=c;}if(cur.length>=2)out.push(cur);return out;}
function framesOf(known){const list=[...new Set((known||[]).map(String))].filter(k=>/[\u4e00-\u9fff]/.test(k)).slice(0,120),out=new Map();
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];let p=0;while(p<a.length&&p<b.length&&a[p]===b[p])p++;let s=0;while(s<a.length-p&&s<b.length-p&&a[a.length-1-s]===b[b.length-1-s])s++;
  if(p+s<3||p+s>=Math.min(a.length,b.length))continue;let pre=a.slice(0,p),suf=a.slice(a.length-s);
  // 框不能把要换的字切开：开头框以括号、引号、冒号、空格结束时最可靠；否则把开头框缩到最后一个这类符号
  const cut=Math.max(pre.lastIndexOf('「'),pre.lastIndexOf('“'),pre.lastIndexOf('：'),pre.lastIndexOf(' '),pre.lastIndexOf('，'),-1);if(pre&&!/[「“： ，]$/.test(pre))pre=cut>=0?pre.slice(0,cut+1):'';
  while(suf&&/[一-鿿]/.test(suf[0])&&!'的之是'.includes(suf[0]))suf=suf.slice(1);if(/「$/.test(pre)&&!suf.startsWith('」'))continue;if(/“$/.test(pre)&&!suf.startsWith('”'))continue;if(!suf&&!pre)continue;
  const kw=keywords(pre+suf);if(!kw.length)continue;const key=pre+'\u0001'+suf;if(!out.has(key))out.set(key,{pre,suf,kw,support:0});out.get(key).support++;}
 return [...out.values()];}
function frameRewrite(input,known){const u=unify(input).replace(/[(（]\s*[)）]|_{2,}|＿+/g,'（　）'),fr=framesOf(known);let best=null;
 // 打分：框里的关键词有几个在玩家的话里出现过（出现其中任意两个连续的字就算）
 for(const f of fr){const hit=f.kw.filter(w=>[...Array(w.length-1).keys()].some(i=>u.includes(w.slice(i,i+2)))).length;if(!hit)continue;const sc=hit/f.kw.length;if(!best||sc>best.score||(sc===best.score&&f.support>best.f.support))best={f,score:sc};}
 if(!best||best.score<0.3)return null;
 // 去掉框里的关键词片段和问句用词，剩下第一段就是内容
 let rest=u.split('（　）').join('\u0003');for(const w of best.f.kw)for(let i=0;i<w.length-1;i++){const b=w.slice(i,i+2);rest=rest.split(b).join('\u0002\u0002');}
 for(const w of STOPW)rest=rest.split(w).join('\u0002'.repeat(w.length));
 const runs2=rest.split(/[\u0002的是吗呢啊？?。，,、！!：: 　]+/).filter(Boolean);if(!runs2.length)return null;const slot=runs2[0].replace(/^[「“]|[」”]$/g,'').split('\u0003').join('（　）');if(!slot)return null;
 return {prompt:best.f.pre+slot+best.f.suf,score:Math.round(best.score*100)/100};}
/* ---------- 固定问法：只能按练过的出题格式问，格式里固定的字不能改，只能改空格里的内容 ----------
   forms(known) 从练过的题里整理出几种问法，每种是一串"固定文字 + 空格"，比如
     [空:数字] × [空:数字] = ?
     [空:大写字母] 每个字母向后移 [空:数字] 位（Z之后回A）
     「[空:汉字]」的部首是什么？
   空格里允许填什么（数字、大写字母、小写字母、汉字）和最多几个字，都按练过的题定。fill(form, 值们) 拼回题目。 */
function slotKind(cls){return cls==='0'?'number':cls==='A'?'upper':cls==='a'?'lower':'text';}
const KIND_TEST={number:/^\d+$/,upper:/^[A-Z]+$/,lower:/^[a-z]+$/};
function forms(known,limit=12){const list=[...new Set((known||[]).map(String))],byT=new Map();for(const k of list){const t=template(k);if(!byT.has(t))byT.set(t,[]);byT.get(t).push(k);}
 const out=[],used=new Set();
 // 1) 数字、字母会变的题：同一模板的几道题比一比，会变的位置才是空格（"Z之后回A"里的 Z、A 不变，就不是空格）
 for(const [t,ex] of byT){const rs=runs(ex[0]),slotIdx=[];let si=0;const vals=ex.map(e=>runs(e).filter(r=>r.cls).map(r=>r.text));
  const parts=[];for(const r of rs){if(!r.cls){parts.push({text:r.text});continue;}const i=si++,col=vals.map(v=>v[i]),varies=new Set(col).size>1,edit=ex.length>1?varies:(r.cls==='0'||r.text.length>=2);
   if(edit){parts.push({slot:slotIdx.length,src:i,kind:slotKind(r.cls),value:r.text,maxLength:Math.max(...col.map(x=>x.length))+(r.cls==='0'?1:2)});slotIdx.push(i);}else parts.push({text:r.text});}
  if(!slotIdx.length)continue;for(const e of ex)used.add(e);out.push({id:'t:'+t,parts:merge(parts),examples:ex.slice(0,6),count:ex.length});}
 // 2) 汉字放在「」或“”里的题：引号里的内容就是空格，可以有好几个（比如"左边是「禾」，右边是「希」"）
 const QUOTE=/「[^「」]*」|“[^“”]*”/g,byQ=new Map();for(const k of list){if(used.has(k)||!QUOTE.test(k))continue;QUOTE.lastIndex=0;const q=k.replace(QUOTE,m=>m[0]+'\u0001'+m[m.length-1]);if(!byQ.has(q))byQ.set(q,[]);byQ.get(q).push(k);}
 for(const [q,ex] of byQ){if(ex.length<2)continue;const pieces=q.split('\u0001'),contents=ex.map(k=>(k.match(QUOTE)||[]).map(m=>m.slice(1,-1)));const parts=[];pieces.forEach((t,i)=>{parts.push({text:t});if(i<pieces.length-1)parts.push({slot:i,src:i,kind:'text',value:contents[0][i],maxLength:Math.max(...contents.map(c=>(c[i]||'').length))+2});});
  for(const e of ex)used.add(e);out.push({id:'q:'+q,parts:merge(parts),examples:ex.slice(0,6),count:ex.length});}
 // 3) 其余汉字题：用"框"（相同的开头和结尾），中间那段就是空格
 const rest=list.filter(k=>!used.has(k));for(const f of framesOf(rest)){const ex=rest.filter(k=>k.length>f.pre.length+f.suf.length&&k.startsWith(f.pre)&&k.endsWith(f.suf));if(ex.length<2)continue;
  // 空格里如果夹着固定的小标题（比如成语题的"。意思提示："），拆成两个空：前面填内容，后面填提示；没有提示的题另成一种问法
  const LABEL=/^(.+?)([。，；])([^。，；：]{2,8})：(.+)$/,byLabel=new Map(),plain=[];for(const k of ex){const m=k.slice(f.pre.length,k.length-f.suf.length).match(LABEL);if(m){const key=m[2]+m[3]+'：';if(!byLabel.has(key))byLabel.set(key,[]);byLabel.get(key).push([k,m[1],m[4]]);}else plain.push(k);}
  for(const [label,rows] of byLabel){if(rows.length<2){plain.push(...rows.map(r=>r[0]));continue;}out.push({id:'f:'+f.pre+'\u0001'+label+'\u0001'+f.suf,parts:merge([{text:f.pre},{slot:0,kind:'text',value:rows[0][1],maxLength:Math.max(...rows.map(r=>r[1].length))+2},{text:label},{slot:1,kind:'text',value:rows[0][2],maxLength:Math.max(...rows.map(r=>r[2].length))+4},{text:f.suf}]),examples:rows.map(r=>r[0]).slice(0,6),count:rows.length});}
  if(plain.length<2)continue;const mid=plain.map(k=>k.slice(f.pre.length,k.length-f.suf.length));out.push({id:'f:'+f.pre+'\u0001'+f.suf,parts:merge([{text:f.pre},{slot:0,kind:'text',value:mid[0],maxLength:Math.max(...mid.map(m=>m.length))+2},{text:f.suf}]),examples:plain.slice(0,6),count:plain.length});}
 // 同一批题被好几个框盖住时，留盖住题最多、框最具体的
 // 4) 只差一段固定文字的几种问法合成一种，那段文字也变成空格（比如"循环块 ○●……"和"循环块 ■☆……"合成"循环块 □……"）
 for(let pass=0;pass<2;pass++){const groups=new Map();out.forEach((f,fi)=>{f.parts.forEach((p,i)=>{if(p.text===undefined)return;const key=i+'#'+f.parts.map((q,j)=>j===i?'*':q.text!==undefined?'L:'+q.text:'S:'+q.kind).join('|');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(fi);});});
  const gone=new Set(),add=[];for(const [key,idx] of groups){const fsx=idx.filter(i=>!gone.has(i)).map(i=>out[i]);if(fsx.length<2)continue;const li=+key.split('#')[0],texts=fsx.map(f=>f.parts[li].text);
   let a=0;while(texts.every(t=>a<t.length&&t[a]===texts[0][a]))a++;let b=0;while(texts.every(t=>b<t.length-a&&t[t.length-1-b]===texts[0][texts[0].length-1-b]))b++;
   // 只合并"符号不同"的问法（至少 3 种）：不同的那段里有汉字、字母、数字或运算符（× + − ÷ = < >）就不合并，免得把"乘"和"加"、"首都"和"简称"这种意思不同的问法混成一种
   if(fsx.length<3||texts.some(t=>/[一-鿿A-Za-z0-9×+−÷=<>\-*\/]/.test(t.slice(a,t.length-b))))continue;
   const parts=[];let slotNo=0;fsx[0].parts.forEach((p,j)=>{if(j!==li){parts.push(p.text!==undefined?{text:p.text}:{...p,slot:slotNo++,maxLength:Math.max(...fsx.map(f=>f.parts[j].maxLength))});return;}
    parts.push({text:texts[0].slice(0,a)});parts.push({slot:slotNo++,kind:'text',value:texts[0].slice(a,texts[0].length-b),maxLength:Math.max(...texts.map(t=>t.length-a-b))+2});parts.push({text:texts[0].slice(texts[0].length-b)});});
   idx.forEach(i=>gone.add(i));const ex=fsx.flatMap(f=>f.examples);add.push({id:'m:'+fsx[0].id,parts:merge(parts),examples:ex.slice(0,6),count:fsx.reduce((n,f)=>n+f.count,0)});}
  if(!add.length)break;out.splice(0,out.length,...out.filter((_,i)=>!gone.has(i)),...add);}
 out.sort((a,b)=>b.count-a.count||text(b).length-text(a).length);const keep=[],covered=new Set();for(const f of out){const fresh=f.examples.filter(e=>!covered.has(e));if(!fresh.length&&f.id.startsWith('f:'))continue;f.examples.forEach(e=>covered.add(e));keep.push(f);if(keep.length>=limit)break;}
 return keep.map(f=>({...f,label:text(f)}));
 function merge(parts){const m=[];for(const p of parts){if(p.text!==undefined&&m.length&&m[m.length-1].text!==undefined)m[m.length-1].text+=p.text;else if(p.text!==''||p.slot!==undefined)m.push({...p});}return m;}
 function text(f){return f.parts.map(p=>p.text!==undefined?p.text:'□').join('');}}
/* 拼回题目；某个空填得不合格时返回 {error}。大写、小写字母会自动转成练过的大小写 */
function fill(form,values){const out=[];for(const p of form.parts){if(p.text!==undefined){out.push(p.text);continue;}let v=String(values[p.slot]??'').replace(/^[ \t]+|[ \t]+$/g,'');if(p.kind==='upper')v=v.toUpperCase();if(p.kind==='lower')v=v.toLowerCase();
  if(!v)return {error:'第 '+(p.slot+1)+' 个空还没填'};if(v.length>p.maxLength)return {error:'第 '+(p.slot+1)+' 个空最多 '+p.maxLength+' 个字'};
  if(KIND_TEST[p.kind]&&!KIND_TEST[p.kind].test(v))return {error:'第 '+(p.slot+1)+' 个空只能填'+{number:'数字',upper:'英文字母',lower:'英文字母'}[p.kind]};
  if(p.kind==='text'&&/[\r\n]/.test(v))return {error:'不能换行'};out.push(v);}
 return {prompt:out.join('')};}
/* 从某种问法的一道例题里拿出各个空的值（"随机换一道"时用） */
function valuesOf(form,prompt){const esc=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),pat={number:'(\\d+)',upper:'([A-Z]+)',lower:'([a-z]+)',text:'(.+?)'};const re=new RegExp('^'+form.parts.map(p=>p.text!==undefined?esc(p.text):pat[p.kind]).join('')+'$','s'),m=String(prompt).match(re);return m?m.slice(1):[];}
/* 存进模型的"它认识的问法"（net.meta.known，最多 limit 道）：练得多的题目样子优先，每种最多 3 道（用来分清哪些字会变、哪些不变）；
   只出现一次的样子（汉字题每道都不一样）用剩下的名额均匀挑 */
function knownPrompts(samples,limit=120){const by=new Map();for(const x of samples||[]){const t=template(x.prompt);if(!by.has(t))by.set(t,{list:[],n:0});const g=by.get(t);g.n++;const q=String(x.prompt);if(g.list.length<3&&!g.list.includes(q))g.list.push(q);}
 const groups=[...by.values()].sort((a,b)=>b.n-a.n),out=[];for(const g of groups.filter(g=>g.n>1)){if(out.length+g.list.length>limit)break;out.push(...g.list);}
 const single=groups.filter(g=>g.n===1),room=limit-out.length;if(single.length<=room)out.push(...single.map(g=>g.list[0]));else{const step=single.length/room;for(let k=0;k<room;k++)out.push(single[Math.floor(k*step)].list[0]);}return out;}
/* known：练过的题目文字（几十道就够）。返回 {prompt, score, changed}；找不到像的问法时 prompt 原样返回、changed=false。
   玩家写的汉字必须都在练过的问法里出现（不然"法国的首都"会被换成别的国家），汉字内容从不改动 */
function rewrite(input,known){const raw=String(input).trim(),u=unify(raw),us=slots(u),ul=literal(u),han=ul.match(CJK)||[];let best=null;
 const seen=new Set();for(const k of known||[]){const t=template(k);if(seen.has(t))continue;seen.add(t);const kl=literal(k);if(han.some(c=>!kl.includes(c)))continue;const ks=slots(k),map=align(ks,us);if(!map)continue;
  const extra=map.filter(x=>x<0).length,sc=likeness(ul,kl)*Math.pow(.9,extra);if(!best||sc>best.score)best={k,ks,map,score:sc};}
 if(!best||best.score<0.5){const f=/[一-鿿]/.test(raw)?frameRewrite(raw,known):null;if(f&&f.prompt!==raw)return {...f,changed:true};return {prompt:raw,score:best?Math.round(best.score*100)/100:0,changed:false};}
 let i=0;const out=runs(best.k).map(r=>{if(!r.cls)return r.text;const m=best.map[i++];if(m<0)return r.text;const v=us[m].text;return r.cls==='A'?v.toUpperCase():r.cls==='a'?v.toLowerCase():v;}).join('');
 return {prompt:out,score:Math.round(best.score*100)/100,changed:out!==raw};}

/* ---------- 组合：通用网络 + 专用网络 ---------- */
/* samples: [{prompt, answer, ...}]（只用答案）。返回训练好的专用网络列表 */
async function trainExperts(samples,{descs=null,epochs=40,colEpochs=30,hidden=HID,onEpoch=()=>{},shouldStop=()=>false}={}){const found=descs||[...detect(samples),...colDetect(samples)],nets=[];
 // 逐项对应优先：已经被逐项网络接手的模板，不再给竖式网络
 const taken=new Set();for(const d of found){if(shouldStop())break;const tell=info=>onEpoch({...info,expert:nets.length,experts:found.length});
  if(d.type==='column'){const rest={...d,templates:d.templates.filter(t=>!taken.has(t))};if(!rest.templates.length)continue;const net=await colTrainChecked(rest,samples,{epochs:colEpochs,onEpoch:tell,shouldStop});if(net)nets.push(net);continue;}
  const net=create(d,samples,{hidden});if(net.outV.length<2)continue;await train(net,samples,{epochs,onEpoch:tell,shouldStop});nets.push(net);for(const t of d.templates)taken.add(t);}
 return nets;}
/* 只有这道题的每一项都在训练里见过同样的组合时才交给专用网络（没见过的组合它猜不出来，交回通用网络） */
function known(net,prompt){const f=features(net,prompt);if(!f||!f.n)return false;if(!net._seen)net._seen=new Set(net.seen||[]);return f.items.every(a=>net._seen.has(a.join(',')));}
function covers(nets,prompt){const t=template(prompt),sh=shapeOf(prompt);return nets.find(n=>n.format==='tinycol-1'?n.desc.accepted.includes(sh)&&!!colInputs(n,prompt):n.desc.templates.includes(t)&&known(n,prompt))||null;}
/* 专用网络管的题交给专用网络，其余交给通用网络 */
/* 下面几个是实验脚本用的：bundle={generic, experts}。游戏里直接把专用网络挂在通用网络上（net.experts），用 TinySeq.answer / serialize / load 即可 */
const attach=b=>Object.assign(b.generic,{experts:b.experts||[]});
function answer(bundle,prompt,Seq=globalThis.TinySeq){return Seq.answer(attach(bundle),prompt);}
function accuracy(bundle,test,limit=Infinity,Seq=globalThis.TinySeq){const list=test.slice(0,limit);if(!list.length)return 0;let ok=0;for(const t of list)if(answer(bundle,t.prompt,Seq).text===String(t.answer))ok++;return ok/list.length;}
function serialize(bundle,Seq=globalThis.TinySeq){return Seq.serialize(attach(bundle));}
function load(json,Seq=globalThis.TinySeq){const net=Seq.load(json);return {generic:net,experts:net.experts||[],meta:net.meta};}
/* 给界面看的说明 */
function describe(net){const d=net.desc;if(net.format==='tinycol-1'){const n=new Set((d.accepted||d.templates).map(k=>k.split('|')[0])).size;return '列竖式：'+(d.K>1?'把题里的 '+d.K+' 个数':'把题里的数')+'对齐，从个位往高位一列一列算（管 '+n+' 种题）';}
 const what={A:'字母',a:'字母','0':'数字'}[d.seg.cls]||'字',n=d.templates.length,tail='（管 '+n+' 种题）';
 if(d.order==='one')return '看题里的'+what+'，直接写出答案，像查表'+tail;
 return (d.order==='rev'?'把题里的'+what+'倒过来，再一个一个换成答案':'把题里的'+what+'一个一个换成答案')+(d.sep?'，中间用「'+d.sep+'」隔开':'')+tail;}

return {forms,fill,valuesOf,framesOf,frameRewrite,knownPrompts,rewrite,unify,colTrainChecked,runs,template,detect,colDetect,colCreate,colTrain,colAnswer,colBackward,colForward,colInputs,colTargets,colZeros,colKeys,numRuns,create,train,trainExperts,answerExpert,answer,accuracy,covers,serialize,load,packExpert,unpackExpert,describe,examples,FORMAT:'tinynet-bundle-1'};
});
