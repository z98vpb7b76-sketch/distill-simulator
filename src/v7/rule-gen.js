/* 老师写的出题公式：用自带的小解析器算，不执行任何代码。只认下面的运算和函数。 */
(function(root){'use strict';
 const MAX_VARS=14,MAX_LIST=200,MAX_RANGE=1e13,MAX_TEXT=1500;
 const gcd=(a,b)=>{a=Math.abs(Math.trunc(a));b=Math.abs(Math.trunc(b));while(b)[a,b]=[b,a%b];return a};
 const FUN={
  gcd,lcm:(a,b)=>{const g=gcd(a,b);if(!g)throw Error('zero');return Math.abs(a*b)/g},
  frac:(a,b)=>{if(!b)throw Error('zero');if(!a)return '0';const g=gcd(a,b),s=(a<0)!==(b<0)?'-':'',x=Math.abs(a)/g,y=Math.abs(b)/g;return s+(y===1?x:x+'/'+y)},
  min:Math.min,max:Math.max,abs:Math.abs,floor:Math.floor,ceil:Math.ceil,str:x=>String(x),int:x=>Math.trunc(Number(x)),
  round:(x,n=0)=>{const k=10**Math.min(6,Math.max(0,n));return Math.round(x*k)/k},
  mod:(a,b)=>{if(!b)throw Error('zero');return ((a%b)+b)%b},
  bin:n=>{if(!Number.isInteger(n)||n<0)throw Error('不是非负整数');return n.toString(2)},
  dec:s=>{const t=String(s);if(!/^[01]{1,30}$/.test(t))throw Error('不是二进制');return parseInt(t,2)},
  letter:i=>{if(!Number.isInteger(i))throw Error('不是整数');return String.fromCharCode(97+((i%26)+26)%26)},
  index:c=>{const t=String(c).toLowerCase();if(!/^[a-z]$/.test(t))throw Error('不是字母');return t.charCodeAt(0)-97},
  shift:(w,k)=>[...String(w)].map(c=>/[a-z]/.test(c)?String.fromCharCode(97+(((c.charCodeAt(0)-97+k)%26)+26)%26):/[A-Z]/.test(c)?String.fromCharCode(65+(((c.charCodeAt(0)-65+k)%26)+26)%26):c).join(''),
  sortup:(...x)=>[...x].sort((a,b)=>a-b).join('、'),
  sortdown:(...x)=>[...x].sort((a,b)=>b-a).join('、'),
  last:(w,n)=>String(w).slice(-n),
  drop:(w,n)=>String(w).slice(0,-n),
  xor:(a,b)=>{if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)throw Error('不是非负整数');return a^b},
  hex:n=>{if(!Number.isInteger(n)||n<0)throw Error('不是非负整数');return n.toString(16).toUpperCase()},
  b64:n=>{if(!Number.isInteger(n)||n<0||n>63)throw Error('超出范围');return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[n]},
  digit:(n,i)=>{const s=String(Math.trunc(Math.abs(n)));if(!Number.isInteger(i))throw Error('不是整数');const c=s[i<0?s.length+i:i];if(c===undefined)throw Error('超出范围');return Number(c)},
  pow:(a,b)=>{if(!Number.isInteger(b)||b<0||b>30)throw Error('指数不对');const v=a**b;if(!Number.isFinite(v)||Math.abs(v)>1e15)throw Error('太大');return v},
  len:w=>[...String(w)].length,
  rev:w=>[...String(w)].reverse().join(''),
  at:(w,i)=>{const a=[...String(w)];if(!Number.isInteger(i))throw Error('不是整数');const c=a[i<0?a.length+i:i];if(c===undefined)throw Error('超出范围');return c},
  mid:(w,a,b)=>[...String(w)].slice(a,b===undefined?undefined:b).join(''),
  upper:w=>String(w).toUpperCase(),
  lower:w=>String(w).toLowerCase(),
  repeat:(w,n)=>{if(!Number.isInteger(n)||n<0||n>20)throw Error('次数不对');return String(w).repeat(n)},
  addwork:(a,b)=>{if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)throw Error('addwork 只接受非负整数');const x=String(a),y=String(b),n=Math.max(x.length,y.length),out=[];let c=0;for(let i=1;i<=n;i++){const p=+(x[x.length-i]||0),q=+(y[y.length-i]||0),s=p+q+c;out.push(p+'+'+q+(c?'+进1':'')+'='+s+(s>=10?'进1':''));c=s>=10?1:0}if(c)out.push('最高位写1');return out.join(' ')+' 得'+(a+b)},
  subwork:(a,b)=>{if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)throw Error('subwork 只接受非负整数');if(a<b){return '小减大，反过来算：'+FUN.subwork(b,a).replace(/得(\d+)$/,'得-$1')}const x=String(a),y=String(b),out=[];let w=0;for(let i=1;i<=x.length;i++){const p=+x[x.length-i],q=+(y[y.length-i]||0),t=p-w;if(i>y.length&&!w&&i>1){out.push(p+'');continue}const pre=w?p+'退1 ':'';if(t<q){out.push(pre+(t+10)+'-'+q+'='+(t+10-q)+'借1');w=1}else{out.push(pre+t+'-'+q+'='+(t-q));w=0}}return out.join(' ')+' 得'+(a-b)},
  digitsum:n=>{if(!Number.isInteger(n))throw Error('不是整数');return [...String(Math.abs(n))].reduce((s,c)=>s+Number(c),0)},
  isprime:n=>{if(!Number.isInteger(n)||n<2)return false;for(let i=2;i*i<=n;i++)if(n%i===0)return false;return true},
  pick:(i,...x)=>{if(!Number.isInteger(i)||!x.length)throw Error('序号不对');return x[((i%x.length)+x.length)%x.length]},
  if:(c,a,b)=>c?a:b};
 function parse(text,names){
  const src=String(text);if(src.length>500)throw Error('公式太长');
  const re=/\s*(\d+(?:\.\d+)?|"[^"]{0,120}"|[A-Za-z_][A-Za-z0-9_]*|>=|<=|==|!=|&&|\|\||\/\/|[-+*/%(),<>!])/y,toks=[];let i=0;
  while(i<src.length){re.lastIndex=i;const m=re.exec(src);if(!m){if(!src.slice(i).trim())break;throw Error('公式写法不对')}toks.push({and:'&&',or:'||',not:'!'}[m[1]]||m[1]);i=re.lastIndex;}
  if(!toks.length)throw Error('公式是空的');let p=0;const peek=()=>toks[p],take=()=>toks[p++],need=t=>{if(take()!==t)throw Error('公式写法不对')};
  const bin=(next,ops)=>()=>{let a=next();while(ops[peek()]){const f=ops[take()],l=a,r=next();a=e=>f(l(e),r(e));}return a};
  const num=x=>{if(typeof x!=='number'||!Number.isFinite(x))throw Error('不是数字');return x};
  function primary(){const t=take();if(t===undefined)throw Error('公式不完整');
   if(t==='('){const a=or();need(')');return a}
   if(t==='-'){const a=primary();return e=>-num(a(e))}
   if(t==='!'){const a=primary();return e=>!a(e)}
   if(/^\d/.test(t)){const v=Number(t);return ()=>v}
   if(t[0]==='"'){const v=t.slice(1,-1);if(/\{[^{}]+\}/.test(v)){const tp=template(v,names);return e=>tp(e)}return ()=>v}
   if(!/^[A-Za-z_]/.test(t))throw Error('公式写法不对');
   if(peek()==='('&&(t==='each'||t==='iter'||t==='fold')){take();const lit=()=>{const x=take();if(!x||x[0]!=='"')throw Error(t+' 的写法：表达式和步骤模板要放在引号里');return x.slice(1,-1)},comma=()=>need(',');const inner=new Set([...names,'acc','x','i','prev','next']);
    if(t==='iter'){const init=or();comma();const cond=parse(lit(),inner);comma();const upd=parse(lit(),inner);comma();const tp=template(lit(),inner);need(')');return e=>{let acc=init(e);const out=[];for(let k=1;k<=12;k++){const env=Object.assign(Object.create(null),e,{acc,i:k});if(!cond(env))break;const next=upd(env);env.next=next;out.push(tp(env));acc=next}return out.join(' ')}}
    const text=or();comma();const init=or();comma();const upd=parse(lit(),inner);let tp=null;if(t==='each'){comma();tp=template(lit(),inner)}need(')');
    return e=>{const str=String(text(e));let acc=init(e);const out=[];for(let k=0;k<str.length&&k<16;k++){const ch=str[k],env=Object.assign(Object.create(null),e,{x:/\d/.test(ch)?Number(ch):ch,i:k+1,prev:acc,acc});acc=upd(env);env.acc=acc;if(tp)out.push(tp(env))}return tp?out.join(' '):acc}}
   if(peek()==='('){if(!Object.hasOwn(FUN,t))throw Error('不支持的函数：'+t);take();const args=[];if(peek()!==')'){args.push(or());while(peek()===','){take();args.push(or())}}need(')');const f=FUN[t];return t==='if'?(e=>args[0](e)?args[1](e):args[2](e)):(e=>f(...args.map(a=>a(e))))}
   if(!names.has(t))throw Error('没有这个变量：'+t);return e=>e[t];}
  const mul=bin(primary,{'*':(a,b)=>num(a)*num(b),'//':(a,b)=>{if(!b)throw Error('zero');return Math.floor(num(a)/num(b))},'/':(a,b)=>{if(!b)throw Error('zero');return num(a)/num(b)},'%':(a,b)=>{if(!b)throw Error('zero');return num(a)%num(b)}}),
   add=bin(mul,{'+':(a,b)=>num(a)+num(b),'-':(a,b)=>num(a)-num(b)}),
   cmp=bin(add,{'>':(a,b)=>a>b,'<':(a,b)=>a<b,'>=':(a,b)=>a>=b,'<=':(a,b)=>a<=b,'==':(a,b)=>a===b,'!=':(a,b)=>a!==b}),
   and=bin(cmp,{'&&':(a,b)=>a&&b}),or=bin(and,{'||':(a,b)=>a||b});
  const out=or();if(p!==toks.length)throw Error('公式写法不对');return out;}
 const show=v=>{if(typeof v==='string')return v;if(typeof v==='boolean')throw Error('答案不能是真假');if(!Number.isFinite(v))throw Error('算不出数');return String(Number.isInteger(v)?v:+v.toFixed(6))};
 function template(text,names){const src=String(text??'');if(!src.trim()||src.length>MAX_TEXT)throw Error('模板长度不对');const parts=[];{let i=0,buf='';while(i<src.length){if(src[i]==='{'){let d=0,q=false,j=i;for(;j<src.length;j++){const ch=src[j];if(ch==='"')q=!q;else if(!q&&ch==='{')d++;else if(!q&&ch==='}'){d--;if(!d)break}}if(j<src.length&&j>i+1){if(buf)parts.push(buf);buf='';parts.push(parse(src.slice(i+1,j),names));i=j+1;continue}}buf+=src[i++]}if(buf)parts.push(buf)}return e=>parts.map(x=>typeof x==='string'?x:show(x(e))).join('')}
 // 老师有时把步骤写成好几段（数组），拼成一段文字，免得训练时变成乱码
 const flatSteps=s=>Array.isArray(s)?s.map(x=>typeof x==='string'?x:x&&typeof x==='object'?String(x.text??''):'').filter(Boolean).join(' '):s;
 function compile(spec){if(spec&&Array.isArray(spec.steps))spec={...spec,steps:flatSteps(spec.steps)};
  if(!spec||typeof spec!=='object'||!spec.vars||typeof spec.vars!=='object'||Array.isArray(spec.vars))throw Error('缺少变量');
  const names=new Set(Object.keys(spec.vars));if(!names.size||names.size>MAX_VARS)throw Error('变量数量不对');
  const vars=[...names].map(n=>{if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)||Object.hasOwn(FUN,n)||['and','or','not'].includes(n))throw Error('变量名不对：'+n);const v=spec.vars[n];if(!Array.isArray(v)||!v.length||v.length>MAX_LIST)throw Error('变量取值不对：'+n);
   if(v.length===2&&v.every(Number.isInteger)){if(v[1]<v[0]||v[1]-v[0]>MAX_RANGE)throw Error('变量范围不对：'+n);return {n,lo:v[0],hi:v[1]}}
   if(!v.every(x=>typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&x.length<=40))throw Error('变量取值不对：'+n);return {n,list:[...v]}});
  const where=spec.where?parse(spec.where,names):null,prompt=template(spec.prompt,names),answer=template(spec.answer,names),work=spec.steps?template(spec.steps,names):null;
  const make=e=>{if(where&&!where(e))return null;const p=prompt(e).trim(),a=answer(e).trim();return p&&a&&a.length<=80?{prompt:p,answer:a,...(work?{work:work(e).trim().slice(0,400)}:{})}:null};
  function sample(rng){for(let t=0;t<200;t++){const e=Object.create(null);for(const v of vars)e[v.n]=v.list?v.list[Math.floor(rng()*v.list.length)]:v.lo+Math.floor(rng()*(v.hi-v.lo+1));try{const q=make(e);if(q)return q}catch{}}return null}
  function matches(example){if(!example?.vars)return false;const e=Object.create(null);for(const v of vars){if(!Object.hasOwn(example.vars,v.n))return false;e[v.n]=example.vars[v.n]}const norm=x=>String(x??'').normalize('NFKC').replace(/\s+/g,'');try{const q=make(e);return !!q&&norm(q.prompt)===norm(example.prompt)&&norm(q.answer)===norm(example.answer)}catch{return false}}
  const probe=[];let seed=7;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<60;i++){const q=sample(rng);if(q)probe.push(q.prompt)}if(!probe.length)throw Error('公式出不了题');
  return {spec,sample,matches};}
 // 过程里写的算式（如 8+5=13）程序自己算一遍，有错就说明这份过程不能用
 function workIsRight(gen,count=40){let seed=23;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<count;i++){const q=gen.sample(rng);if(!q?.work)continue;for(const m of q.work.matchAll(/(?<![\d/.×*÷+\-]\s*)(?<![\d/.×*÷+\-])(\d+)\s*([+\-×*])\s*(\d+)\s*=\s*(\d+)(?![\d/.])/g)){const a=Number(m[1]),b=Number(m[3]),v=m[2]==='+'?a+b:m[2]==='-'?a-b:a*b;if(v!==Number(m[4]))return false;}}return true;}
 // 只留下能用的公式；格式不对的扔掉，不让整份题库失败
 function clean(list){return (Array.isArray(list)?list:[]).slice(0,8).flatMap(g=>{try{compile(g);const {vars,where,prompt,answer}=g,steps=flatSteps(g.steps);return [{vars,...(where?{where}:{}),prompt,answer,...(steps?{steps}:{})}]}catch{return []}})}
 // 答案有好几位、步骤里却几乎没有中间结果：小模型学不会这种一步到位的写法
 function coarseAdd(gen){let seed=13,bad=0,n=0;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<20;i++){const q=gen.sample(rng);if(!q)continue;n++;for(const mm of String(q.work||'').matchAll(/(\d+)\s*([+\-])\s*(\d+)\s*=\s*\d+/g)){const A=mm[1],B=mm[3];if((A.length>=2&&B.length>=2)||A.length>=3||B.length>=3){bad++;break}}}return n>0&&bad/n>=0.3}
 function jumpText(w){w=String(w||'');if(/和\s*[=为是]\s*\d{2,}(?!\s*[+\-×÷*\/\d.])/.test(w))return true;if(/(相加|加起来|加在一起|合计|总和|求和|累加|之和)[^\d=]{0,4}[=得是为]?\s*\d{2,}(?!\s*[+\-×÷*\/\d.])/.test(w))return true;for(const m of w.matchAll(/(倒读|倒着读|倒序|逆序|反过来读|反着读|从下往上|从后往前)[^\d]{0,6}(\d{7,})/g))return true;for(const m of w.matchAll(/(?<![\d.])\d+(?:\s*[+]\s*\d+){2,}\s*=/g)){const t=m[0].replace(/=$/,'').split('+').map(x=>x.trim()).filter(x=>x!=='0'),sum=t.reduce((a,x)=>a+Number(x),0),multi=t.filter(x=>x.length>=2).length;if(multi>=2||t.length>=3&&(multi>=1||sum>=10))return true}if(/-?\d+\s*%\s*\d+\s*=/.test(w))return true;for(const m of w.matchAll(/(?<![\d.])(\d+)\s*([+\-])\s*\(?(-?\d+)\)?\s*=/g)){const A=m[1].replace('-',''),B=m[3].replace('-','');if(A.length>=2&&B.length>=2&&!(A.length===2&&B.length===2&&+A%10===0&&+B%10===0))return true}for(const m of w.matchAll(/(?<![\d.])(\d+)\s*÷\s*(\d+)/g)){if(/^10+$/.test(m[2])||m[2]==='1')continue;if(m[1].length>=3&&m[2].length>=2)return true;if(m[1].length>=4||m[1].length>=3&&m[2]!=='2')return true}const sig=x=>x.replace(/0+$/,'').length;for(const m of w.matchAll(/(?<![\d.])(\d+)\s*[×*]\s*(\d+)\s*=/g)){const a=sig(m[1]),b=sig(m[2]);if(a>=2&&b>=2)return true;const big=a>=b?m[1]:m[2],small=a>=b?m[2]:m[1];if(sig(small)>=1&&!/^10*$/.test(small)&&(sig(big)>=4||sig(big)>=3&&small.replace(/0+$/,'')!=='2'))return true}return false}
 function hidden(gen){const spec=gen&&gen.spec;if(!spec||typeof spec.steps!=='string')return null;let marked;try{marked=compile({...spec,steps:spec.steps.replace(/\{([^{}]+)\}/g,'⟦{$1}⟧'),check:undefined})}catch(e){return null}
  let seed=23,bad=0,n=0,example='';const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;
  for(let i=0;i<20;i++){const q=marked.sample(rng);if(!q)continue;n++;const known=new Set(String(q.prompt).match(/\d+(?:\.\d+)?/g)||[]),w=String(q.work||'');let miss='';
   const re=/⟦([^⟧]*)⟧/g;let m,last=0;while((m=re.exec(w))){const before=w.slice(last,m.index);for(const r of before.matchAll(/\d+(?:\.\d+)?/g))known.add(r[0]);last=re.lastIndex;const c=m[1].trim();
    if(!/^[+-]?\d+(?:\.\d+)?$/.test(c)){for(const r of c.matchAll(/[=→得]\s*(-?\d+(?:\.\d+)?)/g))known.add(r[1].replace('-',''));continue}
    const v=c.replace(/^[+-]/,''),prev=w.slice(0,m.index).replace(/⟦|⟧/g,'').trimEnd().slice(-1);
    const after=w.slice(m.index+m[0].length).replace(/⟦|⟧/g,''),fill=after.match(/^\s*=\s*(\d+(?:\.\d+)?)/);if(fill&&known.has(fill[1])){known.add(v);continue}const isKey=/^\s*(→|对应)/.test(after)&&Number(v)>1&&!/[=→得余≈读拼]/.test(prev)&&!known.has(v)&&![...known].some(k=>k.length>=3&&v.length>=3&&k.includes(v));if(isKey){if(!miss)miss=w.slice(Math.max(0,m.index-12),m.index).replace(/⟦|⟧/g,'')+c+'→';known.add(v);continue}const isAns=v===String(q.answer).trim().replace('-','')&&!w.slice(m.index+m[0].length).replace(/⟦|⟧/g,'').trim();const leftOp=/^\s*[+\-]\s*[\d⟦]/.test(after);if(/[=→得余≈读拼]/.test(prev)||known.has(v)||Number(v)<=1||!(/[+\-]/.test(prev)||isAns||leftOp)){known.add(v);continue}
    if(!miss)miss=w.slice(Math.max(0,m.index-12),m.index).replace(/⟦|⟧/g,'')+c;}
   if(miss){bad++;if(!example)example=miss}}
  return n?{rate:bad/n,example}:null}
 function jumpExample(gen){let seed=19;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<20;i++){const q=gen.sample(rng);if(!q)continue;const w=String(q.work||'');if(!jumpText(w))continue;const parts=w.split(/[\s，,；;]+/).filter(Boolean);for(let k=0;k<parts.length;k++){if(jumpText(parts[k]))return parts[k].slice(0,40);if(k&&jumpText(parts[k-1]+' '+parts[k]))return (parts[k-1]+' '+parts[k]).slice(0,40)}return w.slice(0,40)}return ''}
 function longExample(gen){let seed=17,best=null;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<16;i++){const q=gen.sample(rng);if(!q)continue;const t=String(q.work||'')+String(q.answer||'');if(!best||t.length>best.length)best=t}return best||''}
 function elided(gen){let seed=37;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<8;i++){const q=gen.sample(rng);if(!q)continue;const m=String(q.work||'').match(/依次|继续|以此类推|依此类推|同理可得|同理|如此反复|重复上述|……|\.\.\.|…/);if(m)return m[0]}return ''}
 function maxSteps(gen){let seed=41,mx=0;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<20;i++){const q=gen.sample(rng);if(q)mx=Math.max(mx,(String(q.work||'').match(/[=→]/g)||[]).length)}return mx}
 function carryAdd(t){t=String(t||'');for(const m of t.matchAll(/(?<![\d.×*÷+\-])(\d+)\s*\+\s*(\d+)\s*=\s*(\d+)/g)){const A=m[1],B=m[2];if(A.length<2&&B.length<2)continue;let c=0;for(let k=1;k<=Math.max(A.length,B.length);k++){const v=+(A[A.length-k]||0)+ +(B[B.length-k]||0)+c;c=v>=10?1:0;if(c)return m[0]}}return ''}
 function bareAdd(gen){let seed=43,bad=0,n=0,ex='';const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<20;i++){const q=gen.sample(rng);if(!q)continue;n++;const e=carryAdd(q.work);if(e){bad++;if(!ex)ex=e}}return n&&bad/n>=0.3?ex:''}
 function jumpy(gen){let seed=19,bad=0,n=0;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<20;i++){const q=gen.sample(rng);if(!q)continue;n++;const w=String(q.work||'');let hit=jumpText(w);for(const m of w.matchAll(/(?<![\d.])(\d+)\s*([+\-])\s*\(?(-?\d+)\)?\s*=/g)){const A=m[1].replace('-',''),B=m[3].replace('-','');if(A.length>=2&&B.length>=2&&!(A.length===2&&B.length===2&&+A%10===0&&+B%10===0))hit=true}if(hit)bad++}return n>0&&bad/n>=0.2}
 function coarse(gen,count=12){let seed=31,bad=0,seen=0;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;for(let i=0;i<count;i++){const q=gen.sample(rng);if(!q)continue;const longDigits=(String(q.prompt).match(/\d{9,}/g)||[]).filter(x=>/[2-9]/.test(x)).reduce((n,x)=>n+x.length,0);if(longDigits){seen++;if((String(q.work||'').match(/[=→]/g)||[]).length*2<Math.min(longDigits,12))bad++;continue;}if((String(q.prompt).match(/\d{5,}/g)||[]).length&&(String(q.work||'').match(/[=→]/g)||[]).length<=1){seen++;bad++;continue;}const a=String(q.answer).replace(/\s/g,'');if(a.length<3||!/^[0-9A-Za-z./+\-]+$/.test(a))continue;seen++;const work=String(q.work||'');if((a.match(/\d/g)||[]).length>=5&&(work.match(/[=→]/g)||[]).length<=1){bad++;continue;}if((a.match(/[A-Za-z]/g)||[]).length>=3){const pool=[...work.split(a).join(' ')];let hit=0;for(const ch of a){const at=pool.indexOf(ch);if(at>=0){hit++;pool.splice(at,1);}}if(hit*2<a.length)bad++;}else if(!/[=→]/.test(work)||/\d{2,}\s*[×*]\s*\d{2,}\s*=/.test(work)||/\d{3,}\s*[÷/]\s*\d{2,}\s*=/.test(work)||/\d+\s*÷\s*\d{2,}\s*=\s*\d*\.?\d+%?/.test(work)&&!/[×*]/.test(work))bad++;}return seen>0&&bad*2>seen;}
 // 公式大概能出多少种不同的题（抽 400 次数一数）
 function variety(gen){let seed=5;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000,seen=new Set();for(let i=0;i<400;i++){const q=gen.sample(rng);if(q)seen.add(q.prompt);}return seen.size;}
 // 例题能不能由公式出出来：题面模板里单独的变量要落在它的取值范围里（只查简单变量，表达式不查）
 function uncovered(gens,prompts){const pats=gens.map(g=>{const spec=g.spec,names=[];const src=String(spec.prompt).split(/(\{[^{}]+\})/).map(x=>{if(/^\{[^{}]+\}$/.test(x)){const n=x.slice(1,-1).trim();if(/^[A-Za-z_]\w*$/.test(n)&&spec.vars[n]){names.push(n);return '(.+?)'}return '.+?'}return x.normalize('NFKC').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}).join('');return {re:new RegExp('^'+src+'$'),names,vars:spec.vars}});const norm=t=>String(t).normalize('NFKC').trim();return prompts.filter(t=>!pats.some(p=>{const m=norm(t).match(p.re);if(!m)return false;return p.names.every((n,i)=>{const v=p.vars[n],raw=m[i+1];if(v.length===2&&v.every(Number.isInteger)&&!v.some(x=>typeof x==='string')){const x=Number(raw);return Number.isFinite(x)&&x>=v[0]&&x<=v[1]}return v.map(String).includes(raw)})}))}
 // 公式出的数是不是比例题大很多（例题都是一位数，公式却出四位数）
 function tooBig(gens,prompts){const top=t=>Math.max(0,...(String(t).match(/\d+/g)||[]).map(Number));const ex=Math.max(0,...prompts.map(top));if(!ex)return false;let seed=13;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000,vals=[];for(let i=0;i<120;i++){const q=gens[i%gens.length].sample(rng);if(q)vals.push(top(q.prompt));}vals.sort((x,y)=>x-y);const mid=vals[Math.floor(vals.length/2)]||0,most=vals[vals.length-1]||0;return mid>Math.max(ex*3,ex+20)?'big':ex>Math.max(most*2,most+10)?'small':false;}
 // 答案的样子：数字换成 9、字母换成 w，看公式给的答案和例题是不是同一种写法（整数/小数/分数/带单位）
 const shapeOf=a=>{const t=String(a).normalize('NFKC').replace(/\s/g,''),m=t.match(/^(.*\d)(\D*)$/),core=m?m[1]:t,unit=m?m[2]:'';return (core.startsWith('-')?'负':'')+(/[A-Za-z]/.test(core)?'字':/\//.test(core)?'分':/\./.test(core)?'小':/\d/.test(core)?'整':'文')+'|'+unit;};
 function shapeGap(gens,answers){const ok=new Set(answers.map(shapeOf));if(!ok.size)return [];let seed=19;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000,bad=[];let n=0;for(let i=0;i<80;i++){const q=gens[i%gens.length].sample(rng);if(!q)continue;n++;if(!ok.has(shapeOf(q.answer)))bad.push(q.answer);}return n&&bad.length*10>n*3?bad.slice(0,3):[];}
 // 步骤里有多少道“甲 运算 乙 = 丙”能被程序验算（老师心算长题容易错，这类公式不因老师心算对不上就扔掉）
 function verifiedSteps(gen){let seed=23;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;const q=gen.sample(rng);return q?.work?[...q.work.matchAll(/(?<![\d/.])(\d+)\s*([+\-×*])\s*(\d+)\s*=\s*(\d+)(?![\d/.])/g)].length:0;}
 // 每道题平均要算几步（步骤里 = 和 → 的个数）。实测超过 12 步的题（比如条形码校验位）小模型只能到七十分左右
 function stepCount(gen){let seed=7;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000;let t=0,c=0;for(let i=0;i<30;i++){const q=gen.sample(rng);if(!q)continue;t+=(String(q.work||'').match(/[=→]/g)||[]).length;c++;}return c?t/c:0;}
 // 步骤里有没有“三位以上 × 三位以上”这种一步算完的大数（末尾的 0 不算，×100 这种很容易）。圆面积 2708×2708 一步算完，实测只有 5 分
 function bigMath(gen){let seed=7;const rng=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x80000000,sig=x=>x.replace('.','').replace(/^0+/,'').replace(/0+$/,'').length;let hit=0,n=0;for(let i=0;i<20;i++){const q=gen.sample(rng);if(!q)continue;n++;for(const m of String(q.work||'').matchAll(/(\d+(?:\.\d+)?)\s*[×*]\s*(\d+(?:\.\d+)?)\s*=/g))if(sig(m[1])>=3&&sig(m[2])>=3){hit++;break;}}return n?hit/n:0;}
 root.RuleGen={compile,clean,workIsRight,verifiedSteps,stepCount,bigMath,coarse,variety,uncovered,tooBig,shapeGap,shapeOf,coarseAdd,jumpy,jumpText,hidden,jumpExample,longExample,elided,maxSteps,bareAdd,carryAdd};
})(globalThis);
