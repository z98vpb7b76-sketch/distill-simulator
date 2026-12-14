/* TinyNet：游戏里"真训练"用的迷你神经网络（小型循环网络 RNN）。
   - 纯 JavaScript，不依赖任何库，浏览器和 Node 都能跑；普通电脑 CPU 十几秒就能训练完。
   - 做法：把题目按"位"排成一串（加法从个位往高位，字母题从左到右），网络一位一位地看，
     用同一套参数算每一位，并把需要记住的东西（比如进位）放在"记忆"（隐藏状态）里带到下一位。
     这样学会的是"方法"，没见过的题也能做。
   - "讲解题过程"的题：额外提供每一位的中间结果（加法的进位）让网络对照着学，并拆出解题步骤当小例题，
     相当于思维链数据；"只给答案"只有最终答案。
   - 模型文件是普通 JSON（format: tinynet-2），本地 Python 服务（tools/tinynet.py）也能读同一个文件来答题。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module&&module.exports)module.exports=api;root.TinyNet=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';

const ALPHA='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/* ---------- 题型（编码器） ----------
   seq(p)      → 每一位的输入（数组，每项是一个 0/1 向量）
   target(p,a) → 每一位的正确输出类别
   aux(p)      → 每一位的中间结果（只在"讲解过程"时用来对照学习），可以没有 */
const TASKS={
 addition:{
  name:'加法',inputSize:33,classes:11,auxClasses:3,len:4,
  parse(prompt){const m=String(prompt).replace(/\s+/g,'').match(/^(\d{1,3}(?:\+\d{1,3}){0,2})=\?*$/);return m?m[1].split('+').map(Number):null;},
  seq(nums){const cols=[];for(let c=0;c<4;c++){const x=new Float32Array(33);for(let i=0;i<3;i++){const n=nums[i];const s=n===undefined?'':String(n);const d=s.length-1-c;x[i*11+(d>=0?+s[d]:10)]=1;}cols.push(x);}return cols;},
  target(nums,answer){const s=String(answer);if(!/^\d{1,4}$/.test(s))return null;return Array.from({length:4},(_,c)=>{const d=s.length-1-c;return d>=0?+s[d]:10;});},
  aux(nums){let carry=0;return Array.from({length:4},(_,c)=>{let sum=carry;for(const n of nums){const s=String(n),d=s.length-1-c;if(d>=0)sum+=+s[d];}carry=Math.floor(sum/10);return Math.min(carry,2);});},
  decode(cls){const s=cls.slice().reverse().map(k=>k===10?'':String(k)).join('');return s.replace(/^0+(?=\d)/,'')||'0';},
  steps(q){const out=[];for(const s of q.steps||[]){const t=String(s.text||'');let m=t.match(/^(\d) \+ (\d) = (\d+)$/);if(m){out.push({prompt:m[1]+' + '+m[2]+' = ?',answer:m[3]});continue;}m=t.match(/^(\d)\+(\d)\+进位1=(\d+)/);if(m)out.push({prompt:m[1]+' + '+m[2]+' + 1 = ?',answer:m[3]});}return out;}
 },
 caesar:{
  name:'字母移位',inputSize:27+26,classes:27,auxClasses:0,len:6,
  parse(prompt){const m=String(prompt).match(/([A-Z]{1,6})\s*每个字母向后移\s*(\d{1,2})\s*位/);if(!m)return null;const k=+m[2];return k>=0&&k<=25?{word:m[1],k}:null;},
  seq(p){return Array.from({length:6},(_,i)=>{const x=new Float32Array(53),c=p.word[i];x[c?ALPHA.indexOf(c):26]=1;x[27+p.k]=1;return x;});},
  target(p,answer){const s=String(answer);if(!/^[A-Z]{1,6}$/.test(s)||s.length!==p.word.length)return null;return Array.from({length:6},(_,i)=>s[i]?ALPHA.indexOf(s[i]):26);},
  aux:null,
  decode(cls){return cls.map(k=>k===26?'':ALPHA[k]).join('');},
  steps(q){const out=[];for(const s of q.steps||[]){const m=String(s.text||'').match(/^([A-Z]) 向后 (\d+) 位 → ([A-Z])$/);if(m)out.push({prompt:m[1]+' 每个字母向后移 '+m[2]+' 位（Z之后回A）',answer:m[3]});}return out;}
 }
};
const TASK_OF_EXAM={addition:'addition','code-shift':'caesar'};

function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

/* ---------- 网络：h_t = tanh(Wx·x_t + Wh·h_{t-1} + b)；每一位输出 softmax(Wy·h_t + by)，可选中间结果头 Wa ---------- */
function create(taskId,{hidden=48,seed=7}={}){const t=TASKS[taskId];if(!t)throw Error('不支持的题型 '+taskId);const r=rng(seed),I=t.inputSize,H=hidden,C=t.classes,A=t.auxClasses||0;
 const init=(n,fan)=>{const a=new Float32Array(n),sd=1/Math.sqrt(fan);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sd*1.7;return a;};
 return {format:'tinynet-2',task:taskId,inputSize:I,hidden:H,classes:C,auxClasses:A,len:t.len,
  Wx:init(I*H,I),Wh:init(H*H,H),b:new Float32Array(H),Wy:init(H*C,H),by:new Float32Array(C),Wa:init(H*Math.max(A,1),H),ba:new Float32Array(Math.max(A,1)),
  meta:{created:new Date().toISOString(),examples:0,epochs:0}};}
const KEYS=['Wx','Wh','b','Wy','by','Wa','ba'];
function softmax(z,off,n){let m=-1e9;for(let k=0;k<n;k++)m=Math.max(m,z[off+k]);let s=0;for(let k=0;k<n;k++){z[off+k]=Math.exp(z[off+k]-m);s+=z[off+k];}for(let k=0;k<n;k++)z[off+k]/=s;}
function run(net,xs){const H=net.hidden,I=net.inputSize,C=net.classes,A=net.auxClasses,hs=[],ps=[],as=[];let prev=new Float32Array(H);
 for(const x of xs){const h=new Float32Array(H);for(let j=0;j<H;j++)h[j]=net.b[j];for(let i=0;i<I;i++){if(!x[i])continue;const row=i*H;for(let j=0;j<H;j++)h[j]+=x[i]*net.Wx[row+j];}
  for(let i=0;i<H;i++){const pi=prev[i];if(!pi)continue;const row=i*H;for(let j=0;j<H;j++)h[j]+=pi*net.Wh[row+j];}for(let j=0;j<H;j++)h[j]=Math.tanh(h[j]);
  const p=new Float32Array(C);for(let k=0;k<C;k++)p[k]=net.by[k];for(let j=0;j<H;j++){const hj=h[j],row=j*C;for(let k=0;k<C;k++)p[k]+=hj*net.Wy[row+k];}softmax(p,0,C);
  let a=null;if(A){a=new Float32Array(A);for(let k=0;k<A;k++)a[k]=net.ba[k];for(let j=0;j<H;j++){const row=j*A;for(let k=0;k<A;k++)a[k]+=h[j]*net.Wa[row+k];}softmax(a,0,A);}
  hs.push(h);ps.push(p);as.push(a);prev=h;}
 return {hs,ps,as};}
function argmax(p){let b=0;for(let k=1;k<p.length;k++)if(p[k]>p[b])b=k;return b;}
function predictClasses(net,xs){return run(net,xs).ps.map(argmax);}

function optimizer(net){const z=a=>new Float32Array(a.length),m={},v={};for(const k of KEYS){m[k]=z(net[k]);v[k]=z(net[k]);}return {t:0,m,v};}
function trainBatch(net,opt,batch,lr=0.01){const H=net.hidden,I=net.inputSize,C=net.classes,A=net.auxClasses,g={};for(const k of KEYS)g[k]=new Float32Array(net[k].length);let loss=0,steps=0;
 for(const ex of batch){const {hs,ps,as}=run(net,ex.xs),T=ex.xs.length;let dnext=new Float32Array(H);
  for(let t=T-1;t>=0;t--){const h=hs[t],p=ps[t],y=ex.y[t];loss-=Math.log(Math.max(p[y],1e-9));steps++;const dh=new Float32Array(H);
   for(let j=0;j<H;j++){const row=j*C;let s=0;for(let k=0;k<C;k++){const dz=p[k]-(k===y?1:0);g.Wy[row+k]+=h[j]*dz;s+=net.Wy[row+k]*dz;}dh[j]=s+dnext[j];}
   for(let k=0;k<C;k++)g.by[k]+=p[k]-(k===y?1:0);
   if(A&&ex.aux){const a=as[t],ya=ex.aux[t];loss-=0.5*Math.log(Math.max(a[ya],1e-9));for(let j=0;j<H;j++){const row=j*A;let s=0;for(let k=0;k<A;k++){const dz=(a[k]-(k===ya?1:0))*0.5;g.Wa[row+k]+=h[j]*dz;s+=net.Wa[row+k]*dz;}dh[j]+=s;}for(let k=0;k<A;k++)g.ba[k]+=(a[k]-(k===ya?1:0))*0.5;}
   const dpre=new Float32Array(H);for(let j=0;j<H;j++)dpre[j]=dh[j]*(1-h[j]*h[j]);
   for(let j=0;j<H;j++)g.b[j]+=dpre[j];const x=ex.xs[t];for(let i=0;i<I;i++){if(!x[i])continue;const row=i*H;for(let j=0;j<H;j++)g.Wx[row+j]+=x[i]*dpre[j];}
   dnext=new Float32Array(H);if(t>0){const hp=hs[t-1];for(let i=0;i<H;i++){const row=i*H;let s=0;for(let j=0;j<H;j++){g.Wh[row+j]+=hp[i]*dpre[j];s+=net.Wh[row+j]*dpre[j];}dnext[i]=s;}}}}
 const B=batch.length;opt.t++;const b1=.9,b2=.999,c1=1-Math.pow(b1,opt.t),c2=1-Math.pow(b2,opt.t);
 for(const key of KEYS){const w=net[key],gr=g[key],m=opt.m[key],v=opt.v[key];for(let i=0;i<w.length;i++){let gi=gr[i]/B;if(gi>5)gi=5;else if(gi<-5)gi=-5;m[i]=b1*m[i]+(1-b1)*gi;v[i]=b2*v[i]+(1-b2)*gi*gi;w[i]-=lr*(m[i]/c1)/(Math.sqrt(v[i]/c2)+1e-8);}}
 return loss/Math.max(1,steps);}

/* ---------- 数据 ---------- */
function examples(taskId,questions){const t=TASKS[taskId],out=[];for(const {q,mode} of questions){const items=[{prompt:q.prompt,answer:q.answer,main:true}];if(mode==='process')items.push(...t.steps(q));
 for(const it of items){const p=t.parse(it.prompt);if(!p)continue;const y=t.target(p,it.answer);if(!y)continue;out.push({xs:t.seq(p),y,aux:mode==='process'&&t.aux?t.aux(p):null,prompt:it.prompt,answer:String(it.answer),main:!!it.main});}}return out;}
function shuffle(a,r){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function accuracy(net,set){if(!set.length)return 0;let ok=0;for(const e of set){const c=predictClasses(net,e.xs);if(c.every((k,i)=>k===e.y[i]))ok++;}return ok/set.length;}
async function train(net,data,{epochs=30,batch=16,lr=0.01,test=[],onEpoch=()=>{},budgetMs=24,seed=11,shouldStop=()=>false}={}){const r=rng(seed),opt=optimizer(net),yieldUI=()=>new Promise(res=>setTimeout(res,0));
 for(let ep=1;ep<=epochs;ep++){shuffle(data,r);let sum=0,cnt=0,t0=Date.now();for(let i=0;i<data.length;i+=batch){sum+=trainBatch(net,opt,data.slice(i,i+batch),lr);cnt++;if(Date.now()-t0>budgetMs){await yieldUI();t0=Date.now();if(shouldStop())return;}}
  net.meta.epochs=ep;onEpoch({epoch:ep,loss:sum/cnt,trainAcc:accuracy(net,data.filter(d=>d.main).slice(0,400)),testAcc:accuracy(net,test)});await yieldUI();if(shouldStop())return;}
 net.meta.examples=data.length;net.meta.trained=new Date().toISOString();}

function answer(net,prompt){const t=TASKS[net.task],p=t.parse(prompt);if(!p)return {ok:false,text:'这道题我没学过（只会'+t.name+'题）'};return {ok:true,text:t.decode(predictClasses(net,t.seq(p)))};}

/* ---------- 存成文件 / 读回 ---------- */
const b64=arr=>{const u=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);if(typeof Buffer!=='undefined')return Buffer.from(u).toString('base64');let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
const unb64=s=>{let u;if(typeof Buffer!=='undefined')u=new Uint8Array(Buffer.from(s,'base64'));else{const bin=atob(s);u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);}const c=new Uint8Array(u.length);c.set(u);return new Float32Array(c.buffer);};
function serialize(net,extra={}){const o={format:'tinynet-2',task:net.task,taskName:TASKS[net.task].name,inputSize:net.inputSize,hidden:net.hidden,classes:net.classes,auxClasses:net.auxClasses,len:net.len,meta:{...net.meta,...extra}};for(const k of KEYS)o[k]=b64(net[k]);return JSON.stringify(o);}
function load(json){const o=typeof json==='string'?JSON.parse(json):json;if(o.format!=='tinynet-2'||!TASKS[o.task])throw Error('不是游戏的小模型文件');const net={...o};for(const k of KEYS)net[k]=unb64(o[k]);if(net.Wx.length!==net.inputSize*net.hidden||net.Wh.length!==net.hidden*net.hidden)throw Error('模型文件损坏');return net;}
function paramCount(net){return KEYS.reduce((s,k)=>s+(k==='Wa'||k==='ba'?(net.auxClasses?net[k].length:0):net[k].length),0);}

return {TASKS,TASK_OF_EXAM,create,predictClasses,trainBatch,train,examples,accuracy,answer,serialize,load,paramCount,rng};
});
