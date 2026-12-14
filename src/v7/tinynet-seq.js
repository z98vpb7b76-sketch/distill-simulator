/* TinySeq：通用"文字进、文字出"的迷你神经网络（字符级 编码器-解码器 + 注意力）。
   - 任何题目都不用单独适配：编码器一个字一个字读题目，解码器一个字一个字写答案。
   - 注意力：解码器每写一个字，都会回头"看"题目里的每个字，自己决定看哪里（比如凯撒密码写第 2 个字母时看题目的第 2 个字母）。
   - "讲解题过程"的样本写成"步骤 ∴ 答案"，网络先写步骤再写答案（思维链）；判分只看 ∴ 后面。
   - 纯 JavaScript，不依赖任何库，浏览器和 Node 都能跑；本地 Python（tools/tinynet_seq.py）能读同一个模型文件。
   - 模型文件 format: tinynet-4（普通 JSON）。
   结构：字嵌入 E（编码器、解码器共用）→ 编码器 GRU（enc*）→ 解码器 GRU（dec*，起始状态 = 编码器最后状态）
        → 注意力 score_s = h·Wa·e_s，context = Σ softmax(score)_s · e_s → 输出 softmax(Wo·[h, context] + bo)。 */
(function(root,factory){const api=factory();api.setSource('('+factory.toString()+')');if(typeof module==='object'&&module&&module.exports)module.exports=api;root.TinySeq=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';

const BOS='\u0002',EOS='\u0004',UNK='\u0005',THEREFORE='∴';
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

/* ---------- 词表 ---------- */
function buildVocab(samples){const set=new Set([BOS,EOS,UNK,THEREFORE]);for(const s of samples){for(const c of s.prompt)set.add(c);for(const c of (s.target??String(s.answer)))set.add(c);}return [...set];}
function encode(net,text){return Array.from(text,c=>net.index.get(c)??net.index.get(UNK));}

/* ---------- 参数 ---------- */
const GRU=['Wz','Wr','Wn','bz','br','bn'];
const KEYS=['E',...GRU.map(k=>'enc'+k),...GRU.map(k=>'dec'+k),'Wa','Wo','bo'];
function create(vocab,{hidden=96,embed=32,seed=7,arch='gru',dim,ffn,le=2,ld=2,pos=256}={}){if(arch==='tf'){const d=dim||(hidden<=64?32:hidden>=128?64:48);return createTF(vocab,{seed,dim:d,ffn:ffn||2*d,le,ld,pos});}const r=rng(seed),V=vocab.length,H=hidden,M=embed,I=M+H;
 const init=(n,fan)=>{const a=new Float32Array(n),sd=1/Math.sqrt(fan);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sd*1.7;return a;};
 const net={format:'tinynet-4',vocab,V,H,M,E:init(V*M,M),Wa:init(H*H,H),Wo:init(2*H*V,2*H),bo:new Float32Array(V),meta:{created:new Date().toISOString()}};
 for(const p of ['enc','dec']){net[p+'Wz']=init(I*H,I);net[p+'Wr']=init(I*H,I);net[p+'Wn']=init(I*H,I);net[p+'bz']=new Float32Array(H).fill(1);net[p+'br']=new Float32Array(H);net[p+'bn']=new Float32Array(H);}
 net.index=new Map(vocab.map((c,i)=>[c,i]));return net;}
const sig=x=>1/(1+Math.exp(-x));

/* ---------- GRU 一步（p = 'enc' 或 'dec'） ---------- */
function gruStep(net,p,tok,hp,keep){const {H,M}=net,I=M+H,Wz=net[p+'Wz'],Wr=net[p+'Wr'],Wn=net[p+'Wn'],bz=net[p+'bz'],br=net[p+'br'],bn=net[p+'bn'];
 const x=new Float64Array(I),eo=tok*M;for(let k=0;k<M;k++)x[k]=net.E[eo+k];for(let j=0;j<H;j++)x[M+j]=hp[j];
 const z=new Float64Array(H),r=new Float64Array(H);z.set(bz);r.set(br);
 for(let i=0;i<I;i++){const xi=x[i];if(!xi)continue;const row=i*H;for(let j=0;j<H;j++){z[j]+=xi*Wz[row+j];r[j]+=xi*Wr[row+j];}}
 for(let j=0;j<H;j++){z[j]=sig(z[j]);r[j]=sig(r[j]);}
 const xr=new Float64Array(I);for(let k=0;k<M;k++)xr[k]=x[k];for(let j=0;j<H;j++)xr[M+j]=r[j]*hp[j];
 const n=new Float64Array(H);n.set(bn);for(let i=0;i<I;i++){const xi=xr[i];if(!xi)continue;const row=i*H;for(let j=0;j<H;j++)n[j]+=xi*Wn[row+j];}
 for(let j=0;j<H;j++)n[j]=Math.tanh(n[j]);
 const h=new Float64Array(H);for(let j=0;j<H;j++)h[j]=(1-z[j])*n[j]+z[j]*hp[j];
 return keep?{tok,x,z,r,xr,n,hp,h}:{h};}
/* GRU 一步的反向：输入 dh，梯度累加到 g，返回 dhp */
function gruBack(net,p,st,dh,g){const {H,M}=net,I=M+H,Wz=net[p+'Wz'],Wr=net[p+'Wr'],Wn=net[p+'Wn'],gWz=g[p+'Wz'],gWr=g[p+'Wr'],gWn=g[p+'Wn'];
 const dn=new Float32Array(H),dz=new Float32Array(H),dhp=new Float32Array(H);
 for(let j=0;j<H;j++){dn[j]=dh[j]*(1-st.z[j])*(1-st.n[j]*st.n[j]);dz[j]=dh[j]*(st.hp[j]-st.n[j])*st.z[j]*(1-st.z[j]);dhp[j]=dh[j]*st.z[j];}
 const dxr=new Float32Array(I);for(let i=0;i<I;i++){const xi=st.xr[i],row=i*H;let s=0;for(let j=0;j<H;j++){if(xi)gWn[row+j]+=xi*dn[j];s+=Wn[row+j]*dn[j];}dxr[i]=s;}
 const gbn=g[p+'bn'],gbz=g[p+'bz'],gbr=g[p+'br'];for(let j=0;j<H;j++)gbn[j]+=dn[j];
 const dr=new Float32Array(H);for(let j=0;j<H;j++){dr[j]=dxr[M+j]*st.hp[j]*st.r[j]*(1-st.r[j]);dhp[j]+=dxr[M+j]*st.r[j];}
 const dx=new Float32Array(I);for(let k=0;k<M;k++)dx[k]=dxr[k];
 for(let i=0;i<I;i++){const xi=st.x[i],row=i*H;let s=0;for(let j=0;j<H;j++){if(xi){gWz[row+j]+=xi*dz[j];gWr[row+j]+=xi*dr[j];}s+=Wz[row+j]*dz[j]+Wr[row+j]*dr[j];}dx[i]+=s;}
 for(let j=0;j<H;j++){gbz[j]+=dz[j];gbr[j]+=dr[j];}
 const eo=st.tok*M;for(let k=0;k<M;k++)g.E[eo+k]+=dx[k];
 for(let j=0;j<H;j++)dhp[j]+=dx[M+j];return dhp;}

/* ---------- 编码 + 解码一步（带注意力） ---------- */
function encodePrompt(net,ptoks,keep){const steps=[];let h=new Float64Array(net.H);for(const t of ptoks){const st=gruStep(net,'enc',t,h,keep);steps.push(st);h=st.h;}return steps;}
/* 给定解码器隐藏 h 和编码器各步 es，算注意力和输出概率 */
function attendOut(net,h,es){const {H,V}=net,S=es.length,wh=new Float64Array(H);
 // wh = Wa^T h  （score_s = h·Wa·e_s = wh·e_s）
 for(let i=0;i<H;i++){const hi=h[i],row=i*H;for(let j=0;j<H;j++)wh[j]+=hi*net.Wa[row+j];}
 const a=new Float64Array(S);let m=-1e9;for(let s=0;s<S;s++){let v=0;const e=es[s];for(let j=0;j<H;j++)v+=wh[j]*e[j];a[s]=v;if(v>m)m=v;}
 let sum=0;for(let s=0;s<S;s++){a[s]=Math.exp(a[s]-m);sum+=a[s];}for(let s=0;s<S;s++)a[s]/=sum;
 const c=new Float64Array(H);for(let s=0;s<S;s++){const as=a[s],e=es[s];for(let j=0;j<H;j++)c[j]+=as*e[j];}
 const p=new Float64Array(V);p.set(net.bo);for(let j=0;j<H;j++){const hj=h[j],r1=j*V;if(hj)for(let k=0;k<V;k++)p[k]+=hj*net.Wo[r1+k];}for(let j=0;j<H;j++){const cj=c[j],r2=(H+j)*V;if(cj)for(let k=0;k<V;k++)p[k]+=cj*net.Wo[r2+k];}
 let mx=-1e9;for(let k=0;k<V;k++)mx=Math.max(mx,p[k]);let ps=0;for(let k=0;k<V;k++){p[k]=Math.exp(p[k]-mx);ps+=p[k];}for(let k=0;k<V;k++)p[k]/=ps;
 return {wh,a,c,p};}

/* ---------- 训练用：一条样本的前向 + 反向 ---------- */
function pack(net,sample){const ptoks=encode(net,sample.prompt),atoks=encode(net,sample.target),bos=net.index.get(BOS),eos=net.index.get(EOS);return {ptoks,dIn:[bos,...atoks],dOut:[...atoks,eos]};}
function zeros(net){const g={};for(const k of keysOf(net))g[k]=new Float32Array(net[k].length);return g;}
function backward(net,sample,g){if(net.arch==='tf')return tfLoss(net,sample,g);const {H,V}=net,{ptoks,dIn,dOut}=pack(net,sample);
 const enc=encodePrompt(net,ptoks,true),es=enc.map(s=>s.h),S=es.length;
 const dec=[];let h=es.length?es[S-1]:new Float32Array(H);for(const t of dIn){const st=gruStep(net,'dec',t,h,true);st.att=attendOut(net,st.h,es);dec.push(st);h=st.h;}
 let loss=0;const des=es.map(()=>new Float32Array(H));let dhNext=new Float32Array(H);
 for(let t=dec.length-1;t>=0;t--){const st=dec[t],{wh,a,c,p}=st.att,y=dOut[t];loss-=Math.log(Math.max(p[y],1e-9));
  const dz=new Float32Array(V);for(let k=0;k<V;k++)dz[k]=p[k]-(k===y?1:0);for(let k=0;k<V;k++)g.bo[k]+=dz[k];
  const dh=new Float32Array(H),dc=new Float32Array(H);
  for(let j=0;j<H;j++){const r1=j*V,r2=(H+j)*V,hj=st.h[j],cj=c[j];let s1=0,s2=0;for(let k=0;k<V;k++){const d=dz[k];g.Wo[r1+k]+=hj*d;g.Wo[r2+k]+=cj*d;s1+=net.Wo[r1+k]*d;s2+=net.Wo[r2+k]*d;}dh[j]=s1+dhNext[j];dc[j]=s2;}
  // context = Σ a_s e_s ；a = softmax(score)，score_s = wh·e_s，wh = Wa^T h
  const da=new Float32Array(S);let dot=0;for(let s=0;s<S;s++){let v=0;const e=es[s];for(let j=0;j<H;j++)v+=dc[j]*e[j];da[s]=v;dot+=a[s]*v;}
  const dwh=new Float32Array(H);for(let s=0;s<S;s++){const ds=a[s]*(da[s]-dot),e=es[s],de=des[s];for(let j=0;j<H;j++){de[j]+=a[s]*dc[j]+ds*wh[j];dwh[j]+=ds*e[j];}}
  for(let i=0;i<H;i++){const hi=st.h[i],row=i*H;let s=0;for(let j=0;j<H;j++){g.Wa[row+j]+=hi*dwh[j];s+=net.Wa[row+j]*dwh[j];}dh[i]+=s;}
  dhNext=gruBack(net,'dec',st,dh,g);}
 // 解码器起始状态 = 编码器最后一步
 if(S)for(let j=0;j<H;j++)des[S-1][j]+=dhNext[j];
 let dEnc=new Float32Array(H);for(let t=S-1;t>=0;t--){const dh=new Float32Array(H);for(let j=0;j<H;j++)dh[j]=des[t][j]+dEnc[j];dEnc=gruBack(net,'enc',enc[t],dh,g);}
 return {loss,cnt:dOut.length};}

function lossOf(net,sample){if(net.arch==='tf')return tfLoss(net,sample,null).loss;const {ptoks,dIn,dOut}=pack(net,sample),es=encodePrompt(net,ptoks,false).map(s=>s.h);let h=es.length?es[es.length-1]:new Float32Array(net.H),L=0;dIn.forEach((t,i)=>{h=gruStep(net,'dec',t,h,false).h;L-=Math.log(attendOut(net,h,es).p[dOut[i]]);});return L;}

/* ---------- 新结构：迷你 Transformer（format: tinyformer-1） ----------
   和大模型同一类结构：读题的编码器 + 写答案的解码器，靠注意力同时看所有位置。
   结构：字嵌入 E + 位置嵌入 P → 编码器（自注意力、前馈）× le → 解码器（遮住后文的自注意力、看题目的注意力、前馈）× ld → 输出 Wo。
   每层都是先归一化再计算（pre-norm），一条样本一条样本地算，前向时记下每一步，反向时倒着走一遍。 */
const tfLayerKeys=(L,kind)=>{const a=p=>['Wq','Wk','Wv','bq','bk','bv','Wo','bo'].map(k=>p+k),n=p=>[p+'g',p+'b'],f=p=>['W1','b1','W2','b2'].map(k=>p+k);const out=[];for(let i=0;i<L;i++){const p=kind+i;out.push(...n(p+'n1'),...a(p+'a'),...n(p+'n2'));if(kind==='d')out.push(...a(p+'c'),...n(p+'n3'));out.push(...f(p+'f'));}return out;};
const tfKeys=net=>['E','P','Wo','bo',...tfLayerKeys(net.le,'e'),...tfLayerKeys(net.ld,'d'),'eng','enb','dng','dnb'];
const keysOf=net=>net.arch==='tf'?tfKeys(net):KEYS;
function createTF(vocab,{dim=48,heads=4,le=2,ld=2,ffn=96,pos=256,seed=7}={}){const r=rng(seed),V=vocab.length,D=dim;
 const net={format:'tinyformer-1',arch:'tf',vocab,V,D,F:ffn,heads,le,ld,Pos:pos,meta:{created:new Date().toISOString()}};
 const w=(n,fan)=>{const a=new Float32Array(n),sd=1/Math.sqrt(fan);for(let i=0;i<n;i++)a[i]=(r()*2-1)*sd;return a;},z=n=>new Float32Array(n);
 net.E=w(V*D,D);net.P=w(pos*D,D);net.Wo=w(D*V,D);net.bo=z(V);
 const norm=p=>{net[p+'g']=z(D).fill(1);net[p+'b']=z(D);},att=p=>{for(const k of ['Wq','Wk','Wv','Wo'])net[p+k]=w(D*D,D);for(const k of ['bq','bk','bv','bo'])net[p+k]=z(D);},ff=p=>{net[p+'W1']=w(D*ffn,D);net[p+'b1']=z(ffn);net[p+'W2']=w(ffn*D,ffn);net[p+'b2']=z(D);};
 for(const [kind,L] of [['e',le],['d',ld]])for(let i=0;i<L;i++){const p=kind+i;norm(p+'n1');att(p+'a');norm(p+'n2');if(kind==='d'){att(p+'c');norm(p+'n3');}ff(p+'f');}
 norm('en');norm('dn');net.index=new Map(vocab.map((c,i)=>[c,i]));return net;}
function tfTensor(n,d,tape){return {n,d,a:new Float64Array(n*d),g:tape?new Float64Array(n*d):null};}
function tfEmbed(net,G,tape,toks){const D=net.D,y=tfTensor(toks.length,D,tape);toks.forEach((tok,t)=>{const e=tok*D,p=t*D,o=t*D;for(let k=0;k<D;k++)y.a[o+k]=net.E[e+k]+net.P[p+k];});if(tape)tape.push(()=>{toks.forEach((tok,t)=>{const e=tok*D,p=t*D,o=t*D;for(let k=0;k<D;k++){const d=y.g[o+k];G.E[e+k]+=d;G.P[p+k]+=d;}});});return y;}
function tfLinear(net,G,tape,x,wk,bk,O){const I=x.d,W=net[wk],b=net[bk],y=tfTensor(x.n,O,tape);for(let t=0;t<x.n;t++){const rx=t*I,ry=t*O;for(let i=0;i<I;i++){const v=x.a[rx+i],rw=i*O;for(let o=0;o<O;o++)y.a[ry+o]+=v*W[rw+o];}for(let o=0;o<O;o++)y.a[ry+o]+=b[o];}
 if(tape)tape.push(()=>{const gw=G[wk],gb=G[bk];for(let t=0;t<x.n;t++){const rx=t*I,ry=t*O;for(let o=0;o<O;o++)gb[o]+=y.g[ry+o];for(let i=0;i<I;i++){const v=x.a[rx+i],rw=i*O;let s=0;for(let o=0;o<O;o++){const d=y.g[ry+o];gw[rw+o]+=v*d;s+=W[rw+o]*d;}x.g[rx+i]+=s;}}});return y;}
function tfNorm(net,G,tape,x,p){const D=x.d,gm=net[p+'g'],be=net[p+'b'],y=tfTensor(x.n,D,tape),ms=new Float64Array(x.n),ss=new Float64Array(x.n);for(let t=0;t<x.n;t++){const r=t*D;let m=0;for(let k=0;k<D;k++)m+=x.a[r+k];m/=D;let v=0;for(let k=0;k<D;k++){const c=x.a[r+k]-m;v+=c*c;}const s=Math.sqrt(v/D+1e-5);ms[t]=m;ss[t]=s;for(let k=0;k<D;k++)y.a[r+k]=(x.a[r+k]-m)/s*gm[k]+be[k];}
 if(tape)tape.push(()=>{const gg=G[p+'g'],gb=G[p+'b'];for(let t=0;t<x.n;t++){const r=t*D,m=ms[t],s=ss[t];let sum=0,dot=0;for(let k=0;k<D;k++){const d=y.g[r+k],c=x.a[r+k]-m,w=d*gm[k];gg[k]+=d*c/s;gb[k]+=d;sum+=w;dot+=w*c;}const mean=sum/D,f=dot/(D*s*s*s);for(let k=0;k<D;k++){const c=x.a[r+k]-m;x.g[r+k]+=(y.g[r+k]*gm[k]-mean)/s-f*c;}}});return y;}
function tfAdd(tape,x,y){const z=tfTensor(x.n,x.d,tape);for(let i=0;i<z.a.length;i++)z.a[i]=x.a[i]+y.a[i];if(tape)tape.push(()=>{for(let i=0;i<z.a.length;i++){x.g[i]+=z.g[i];y.g[i]+=z.g[i];}});return z;}
function tfRelu(tape,x){const y=tfTensor(x.n,x.d,tape);for(let i=0;i<y.a.length;i++)y.a[i]=x.a[i]>0?x.a[i]:0;if(tape)tape.push(()=>{for(let i=0;i<y.a.length;i++)if(x.a[i]>0)x.g[i]+=y.g[i];});return y;}
function tfAttend(net,G,tape,q,kv,p,causal){const D=q.d,h=net.heads,dh=D/h,sc=1/Math.sqrt(dh),Q=tfLinear(net,G,tape,q,p+'Wq',p+'bq',D),K=tfLinear(net,G,tape,kv,p+'Wk',p+'bk',D),Va=tfLinear(net,G,tape,kv,p+'Wv',p+'bv',D),N=q.n,M=kv.n,out=tfTensor(N,D,tape),weights=new Float64Array(N*h*M);
 for(let t=0;t<N;t++){const S=causal?t+1:M;for(let c=0;c<h;c++){const base=(t*h+c)*M,o=c*dh;let mx=-Infinity;for(let s=0;s<S;s++){let v=0;for(let j=0;j<dh;j++)v+=Q.a[t*D+o+j]*K.a[s*D+o+j];v*=sc;weights[base+s]=v;if(v>mx)mx=v;}let sum=0;for(let s=0;s<S;s++){const e=Math.exp(weights[base+s]-mx);weights[base+s]=e;sum+=e;}for(let s=0;s<S;s++){const a=weights[base+s]/=sum;for(let j=0;j<dh;j++)out.a[t*D+o+j]+=a*Va.a[s*D+o+j];}}}
 if(tape)tape.push(()=>{const r=new Float64Array(M);for(let t=0;t<N;t++){const S=causal?t+1:M;for(let c=0;c<h;c++){const base=(t*h+c)*M,o=c*dh;let bar=0;for(let s=0;s<S;s++){let v=0;for(let j=0;j<dh;j++)v+=out.g[t*D+o+j]*Va.a[s*D+o+j];r[s]=v;bar+=weights[base+s]*v;}for(let s=0;s<S;s++){const a=weights[base+s],ds=a*(r[s]-bar)*sc;for(let j=0;j<dh;j++){Va.g[s*D+o+j]+=a*out.g[t*D+o+j];Q.g[t*D+o+j]+=ds*K.a[s*D+o+j];K.g[s*D+o+j]+=ds*Q.a[t*D+o+j];}}}}});
 return tfLinear(net,G,tape,out,p+'Wo',p+'bo',D);}
function tfFeed(net,G,tape,x,p){return tfLinear(net,G,tape,tfRelu(tape,tfLinear(net,G,tape,x,p+'W1',p+'b1',net.F)),p+'W2',p+'b2',net.D);}
function tfEncode(net,G,tape,toks){let x=tfEmbed(net,G,tape,toks);for(let l=0;l<net.le;l++){const p='e'+l,y=tfNorm(net,G,tape,x,p+'n1');x=tfAdd(tape,x,tfAttend(net,G,tape,y,y,p+'a',false));x=tfAdd(tape,x,tfFeed(net,G,tape,tfNorm(net,G,tape,x,p+'n2'),p+'f'));}return tfNorm(net,G,tape,x,'en');}
function tfDecode(net,G,tape,toks,mem){let x=tfEmbed(net,G,tape,toks);for(let l=0;l<net.ld;l++){const p='d'+l,y=tfNorm(net,G,tape,x,p+'n1');x=tfAdd(tape,x,tfAttend(net,G,tape,y,y,p+'a',true));x=tfAdd(tape,x,tfAttend(net,G,tape,tfNorm(net,G,tape,x,p+'n2'),mem,p+'c',false));x=tfAdd(tape,x,tfFeed(net,G,tape,tfNorm(net,G,tape,x,p+'n3'),p+'f'));}return tfLinear(net,G,tape,tfNorm(net,G,tape,x,'dn'),'Wo','bo',net.V);}
function tfLoss(net,sample,g){const {ptoks,dIn,dOut}=pack(net,sample),P=net.Pos,tape=g?[]:null,mem=tfEncode(net,g,tape,ptoks.slice(-P)),T=Math.min(P,dIn.length),logits=tfDecode(net,g,tape,dIn.slice(0,T),mem),V=net.V;let loss=0;for(let t=0;t<T;t++){const r=t*V;let mx=-Infinity;for(let k=0;k<V;k++)if(logits.a[r+k]>mx)mx=logits.a[r+k];let sum=0;for(let k=0;k<V;k++)sum+=Math.exp(logits.a[r+k]-mx);const y=dOut[t];loss-=logits.a[r+y]-mx-Math.log(sum);if(g){for(let k=0;k<V;k++)logits.g[r+k]=Math.exp(logits.a[r+k]-mx)/sum;logits.g[r+y]-=1;}}if(g)for(let i=tape.length-1;i>=0;i--)tape[i]();return {loss,cnt:T};}
function tfGenerate(net,prompt,maxLen=64){const eos=net.index.get(EOS),mem=tfEncode(net,null,null,encode(net,prompt).slice(-net.Pos)),toks=[net.index.get(BOS)],V=net.V;let out='';for(let i=0;i<maxLen&&toks.length<net.Pos;i++){const lg=tfDecode(net,null,null,toks,mem),r=(toks.length-1)*V;let best=0;for(let k=1;k<V;k++)if(lg.a[r+k]>lg.a[r+best])best=k;if(best===eos)break;out+=net.vocab[best];toks.push(best);}return out;}

/* ---------- 优化器 ---------- */
function optimizer(net){const m={},v={};for(const k of keysOf(net)){m[k]=new Float32Array(net[k].length);v[k]=new Float32Array(net[k].length);}return {t:0,m,v};}
function applyGrad(net,opt,g,n,lr){opt.t++;const b1=.9,b2=.999,c1=1-Math.pow(b1,opt.t),c2=1-Math.pow(b2,opt.t);
 const keys=keysOf(net);let scale=1;if(net.arch==='tf'){let sum=0;for(const k of keys){const a=g[k];for(let i=0;i<a.length;i++){const x=a[i]/n;sum+=x*x;}}const norm=Math.sqrt(sum);if(norm>1)scale=1/norm;}
 for(const k of keys){const w=net[k],gr=g[k],m=opt.m[k],v=opt.v[k];for(let i=0;i<w.length;i++){let gi=gr[i]/n*scale;if(gi>5)gi=5;else if(gi<-5)gi=-5;m[i]=b1*m[i]+(1-b1)*gi;v[i]=b2*v[i]+(1-b2)*gi*gi;w[i]-=lr*(m[i]/c1)/(Math.sqrt(v[i]/c2)+1e-8);}}}

/* ---------- 生成答案 ---------- */
function generate(net,prompt,maxLen=64){if(net.arch==='tf')return tfGenerate(net,prompt,maxLen);const es=encodePrompt(net,encode(net,prompt),false).map(s=>s.h),eos=net.index.get(EOS);let h=es.length?es[es.length-1]:new Float32Array(net.H),tok=net.index.get(BOS),out='';
 for(let i=0;i<maxLen;i++){h=gruStep(net,'dec',tok,h,false).h;const {p}=attendOut(net,h,es);let best=0;for(let k=1;k<net.V;k++)if(p[k]>p[best])best=k;if(best===eos)break;out+=net.vocab[best];tok=best;}
 return out;}
/* 组合模型：net.experts 是按题目结构搭的专用网络（tinynet-struct.js）。专用网络接手的题交给它，其余由通用网络回答；没加载 TinyStruct 时只用通用网络 */
const ST=()=>globalThis.TinyStruct;
function answer(net,prompt){const T=ST();if(T&&net.experts&&net.experts.length){const e=T.covers(net.experts,prompt);if(e){const text=T.answerExpert(e,prompt);return {text,raw:text,by:'expert'};}}const out=generate(net,prompt,net.meta?.maxLen||96),i=out.lastIndexOf(THEREFORE);return {text:i>=0?out.slice(i+1):out,raw:out,by:'generic'};}

/* ---------- 训练 ---------- */
/* samples: [{prompt, answer, steps?}]；mode: 'answer' 只学答案，'process' 学"步骤 ∴ 答案" */
function toTargets(samples,mode){return samples.map(s=>({prompt:String(s.prompt),answer:String(s.answer),target:mode==='process'&&s.steps?s.steps+THEREFORE+s.answer:String(s.answer)}));}
function accuracy(net,set,limit=Infinity){let ok=0,n=0;for(const s of set){if(n>=limit)break;n++;if(answer(net,s.prompt).text===String(s.answer))ok++;}return n?ok/n:0;}
function shuffle(a,r){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
/* 训练若干轮。workers>1 时交给 trainParallel（浏览器 / Node 多线程），这里是单线程版本 */
/* 回答最长能写多少字：至少要能写完训练里最长的答案（含步骤） */
function fitLen(net,data){net.meta=net.meta||{};let L=0;for(const d of data)L=Math.max(L,(d.target||'').length);net.meta.maxLen=Math.max(net.meta.maxLen||96,L+8);}
async function train(net,data,{epochs=10,batch=16,lr=0.005,test=[],testLimit=200,onEpoch=()=>{},onBatch=()=>{},budgetMs=24,seed=11,shouldStop=()=>false}={}){fitLen(net,data);const r=rng(seed),opt=net._opt||(net._opt=optimizer(net)),yieldUI=()=>new Promise(res=>setTimeout(res,0));let t0=Date.now();
 for(let ep=1;ep<=epochs;ep++){shuffle(data,r);let sum=0,cnt=0;const lrE=lr*(0.15+0.85*0.5*(1+Math.cos(Math.PI*(ep-1)/Math.max(1,epochs))));for(let i=0;i<data.length;i+=batch){const g=zeros(net),part=data.slice(i,i+batch);for(const s of part){const o=backward(net,s,g);sum+=o.loss;cnt+=o.cnt;}applyGrad(net,opt,g,part.length,lrE);onBatch(ep-1+Math.min(1,(i+batch)/data.length));if(Date.now()-t0>budgetMs){await yieldUI();t0=Date.now();if(shouldStop())return;}}
  net.meta.epochs=(net.meta.epochs||0)+1;onEpoch({epoch:ep,loss:sum/Math.max(1,cnt),testAcc:accuracy(net,test,testLimit)});await yieldUI();if(shouldStop())return;}
 net.meta.examples=data.length;net.meta.trained=new Date().toISOString();}
/* 只跑一轮、不评估：给多线程的子线程用 */
function trainEpoch(net,data,{batch=16,lr=0.005,seed=11}={}){const r=rng(seed),opt=net._opt||(net._opt=optimizer(net));shuffle(data,r);let sum=0,cnt=0;for(let i=0;i<data.length;i+=batch){const g=zeros(net),part=data.slice(i,i+batch);for(const s of part){const o=backward(net,s,g);sum+=o.loss;cnt+=o.cnt;}applyGrad(net,opt,g,part.length,lr);}return sum/Math.max(1,cnt);}

/* ---------- 参数打包（多线程之间传参数用） ---------- */
function getParams(net){return keysOf(net).map(k=>net[k].slice());}
function setParams(net,list){keysOf(net).forEach((k,i)=>net[k].set(list[i]));}
function averageParams(lists){const out=lists[0].map(a=>new Float32Array(a.length));for(const l of lists)l.forEach((a,i)=>{const o=out[i];for(let j=0;j<a.length;j++)o[j]+=a[j];});for(const o of out)for(let j=0;j<o.length;j++)o[j]/=lists.length;return out;}


/* ---------- 多线程训练 ----------
   把题目平均分给几个后台线程，每个线程各自训练一轮，然后把大家的参数取平均，再进入下一轮。
   浏览器用 Web Worker（双击 html 打开也能用，代码从本文件自身生成，不需要额外文件），Node 用 worker_threads。 */
let SRC=null;function setSource(s){SRC=s;}
const nodeModule=name=>(typeof process!=='undefined'&&process.getBuiltinModule)?process.getBuiltinModule(name):require(name);
function workerCode(node){return (node?"const {parentPort}=process.getBuiltinModule?process.getBuiltinModule('worker_threads'):require('worker_threads');const post=m=>parentPort.postMessage(m);parentPort.on('message',m=>handle(m));":"const post=m=>postMessage(m);onmessage=e=>handle(e.data);")+
 "const TinySeq="+SRC+"();let net=null;function handle(m){if(m.model)net=TinySeq.load(m.model);TinySeq.setParams(net,m.params);const g=TinySeq.zeros(net);let loss=0,cnt=0;for(const x of m.shard){const o=TinySeq.backward(net,x,g);loss+=o.loss;cnt+=o.cnt;}post({grads:TinySeq.keysOf(net).map(k=>g[k]),loss,cnt,n:m.shard.length});}";}
function spawn(node){if(node){const {Worker}=nodeModule('worker_threads');const w=new Worker(workerCode(true),{eval:true});let e=null;return {send:m=>w.postMessage(m),on:f=>{e=()=>f(null);w.on('message',f);w.once('error',e);},off:f=>{w.off('message',f);w.off('error',e);},end:()=>w.terminate()};}
 const url=URL.createObjectURL(new Blob([workerCode(false)],{type:'text/javascript'})),w=new Worker(url);let h=null;/* 用完要取下监听，否则每批数据都被留在内存里 */return {send:m=>w.postMessage(m),on:f=>{h=e=>f(e.data);w.addEventListener('message',h);w.onerror=()=>f(null);},off:()=>{w.removeEventListener('message',h);h=null;w.onerror=null;},end:()=>{w.terminate();URL.revokeObjectURL(url);}};}
function defaultWorkers(){try{if(typeof navigator!=='undefined'&&navigator.hardwareConcurrency)return Math.max(1,Math.min(6,navigator.hardwareConcurrency-1));return Math.max(1,Math.min(6,nodeModule('os').cpus().length-1));}catch{return 1;}}
async function trainParallel(net,data,{workers=defaultWorkers(),epochs=10,batch=net.arch==='tf'?64:48,lr=net.arch==='tf'?0.002:0.008,test=[],testLimit=200,onEpoch=()=>{},onBatch=()=>{},seed=11,shouldStop=()=>false}={}){
 fitLen(net,data);
 const node=typeof window==='undefined'&&typeof process!=='undefined'&&!!process.versions?.node,W=Math.max(1,Math.min(workers,Math.floor(batch/4)));
 if(W<=1||!SRC||(!node&&typeof Worker==='undefined'))return train(net,data,{epochs,batch:16,lr:net.arch==='tf'?0.001:0.005,test,testLimit,onEpoch,onBatch,seed,shouldStop});
 // 同步数据并行：每一小批由各线程分头算梯度，主线程汇总后统一更新（和单线程大批量训练等价）
 const pool=Array.from({length:W},()=>spawn(node)),model=serialize(net),r=rng(seed),opt=net._opt||(net._opt=optimizer(net));
 try{let first=true;for(let ep=1;ep<=epochs;ep++){shuffle(data,r);let lossSum=0,cntSum=0;
   for(let off=0;off<data.length;off+=batch){const part=data.slice(off,off+batch),params=getParams(net),shards=pool.map((_,i)=>part.filter((_,j)=>j%W===i));
    const res=await Promise.all(pool.map((w,i)=>new Promise(ok=>{const f=m=>{w.off(f);ok(m);};w.on(f);w.send({model:first?model:null,params,shard:shards[i]});})));
    if(res.some(x=>!x))throw Error('训练线程中断');
    first=false;const g={};keysOf(net).forEach((k,i)=>{const a=new Float32Array(net[k].length);for(const x of res){const b=x.grads[i];for(let j=0;j<a.length;j++)a[j]+=b[j];}g[k]=a;});
    applyGrad(net,opt,g,part.length,lr*(0.15+0.85*0.5*(1+Math.cos(Math.PI*(ep-1)/Math.max(1,epochs)))));for(const x of res){lossSum+=x.loss;cntSum+=x.cnt;}onBatch(ep-1+Math.min(1,(off+batch)/data.length));if(shouldStop())return;}
   net.meta.epochs=(net.meta.epochs||0)+1;onEpoch({epoch:ep,loss:lossSum/Math.max(1,cntSum),testAcc:accuracy(net,test,testLimit)});if(shouldStop())return;}
  net.meta.examples=data.length;net.meta.trained=new Date().toISOString();}
 finally{pool.forEach(w=>w.end());}}

/* ---------- 存取 ---------- */
const b64=arr=>{const u=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);if(typeof Buffer!=='undefined')return Buffer.from(u).toString('base64');let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
const unb64=s=>{let u;if(typeof Buffer!=='undefined')u=new Uint8Array(Buffer.from(s,'base64'));else{const bin=atob(s);u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);}const c=new Uint8Array(u.length);c.set(u);return new Float32Array(c.buffer);};
function serialize(net,extra={}){const o=net.arch==='tf'?{format:'tinyformer-1',arch:'tf',vocab:net.vocab,V:net.V,D:net.D,F:net.F,heads:net.heads,le:net.le,ld:net.ld,Pos:net.Pos,meta:{...net.meta,...extra}}:{format:'tinynet-4',vocab:net.vocab,V:net.V,H:net.H,M:net.M,meta:{...net.meta,...extra}};for(const k of keysOf(net))o[k]=b64(net[k]);const T=ST();if(T&&net.experts&&net.experts.length)return JSON.stringify({format:'tinynet-bundle-1',generic:o,experts:net.experts.map(T.packExpert),meta:o.meta});return JSON.stringify(o);}
function load(json){const o=typeof json==='string'?JSON.parse(json):json;if(o.format==='tinynet-bundle-1'){const net=load(o.generic),T=ST();net.experts=T?(o.experts||[]).map(T.unpackExpert):[];if(o.meta)net.meta={...net.meta,...o.meta};return net;}if(o.format!=='tinynet-4'&&o.format!=='tinyformer-1')throw Error('不是通用小模型文件（需要 tinynet-4、tinyformer-1 或 tinynet-bundle-1）');const net={...o};for(const k of keysOf(net))net[k]=unb64(o[k]);net.index=new Map(net.vocab.map((c,i)=>[c,i]));if(net.arch==='tf'?net.E.length!==net.V*net.D||net.Wo.length!==net.D*net.V:net.E.length!==net.V*net.M||net.Wo.length!==2*net.H*net.V)throw Error('模型文件损坏');delete net._opt;return net;}
function paramCount(net){return keysOf(net).reduce((s,k)=>s+net[k].length,0);}

return {setSource,trainParallel,defaultWorkers,create,buildVocab,toTargets,train,trainEpoch,answer,generate,accuracy,serialize,load,paramCount,getParams,setParams,averageParams,backward,zeros,lossOf,pack,rng,KEYS,keysOf,THEREFORE};
});
