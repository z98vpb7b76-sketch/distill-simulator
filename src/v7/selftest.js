/* 出题后自测：用题库自己的公式出几千道练习，后台用显卡练一个小模型，再拿没练过的新题逐个学习点考一遍。
   只是"保底体检"：告诉玩家每个学习点大概能学到几成，学不会的可以让老师重写。不花大模型的钱。 */
(function(root){'use strict';
 const BOS='\u0002',EOS='\u0004',UNK='\u0005',THEREFORE='∴';
 function rng(seed){let s=seed|0;return ()=>(s=(Math.imul(s,1103515245)+12345)&0x7fffffff)/0x80000000}
 const norm=t=>String(t).normalize('NFKC').replace(/\s+/g,'');
 // 组装自测任务：规律类学习点用公式出题；没公式的用题库里的学习题练、考试题考；记忆类不测（背得下就会）
 function buildJob(bank,{perPoint=1200,tests=30,steps,dim=96}={}){
  const R=root.RuleGen,units=new Map((bank.units||[]).map(u=>[u.id,u])),train=[],testMap={},names={},chars=new Set([BOS,EOS,UNK,THEREFORE]);
  const add=s=>{for(const c of String(s))chars.add(c)};
  for(const p of bank.learningPoints||[]){
   const memory=(p.units||[]).length&&(p.units||[]).every(id=>units.get(id)?.kind==='memory');if(memory)continue;
   names[p.id]=p.name;const gens=R&&Array.isArray(p.generators)?R.clean(p.generators).map(g=>{try{return R.compile(g)}catch{return null}}).filter(Boolean):[];
   if(gens.length){const r=rng(97+Object.keys(names).length),held=new Set(),t=[],pool=new Set();
    for(let i=0;i<3000;i++){const q=gens[i%gens.length].sample(r);if(q)pool.add(norm(q.prompt))}
    // 题目本来就少（比如 12 个地支对生肖）：这类是查表，考的就是练过的题，不留出新题
    const small=pool.size<tests*4;
    const G=gens.length,per=G>1?Math.max(12,Math.ceil(tests/G)):tests,tg=gens.map(()=>[]);for(let i=0;i<6000&&tg.some(x=>x.length<per);i++){const g=i%G;if(tg[g].length>=per)continue;const q=gens[g].sample(r);if(q&&!held.has(norm(q.prompt))){held.add(norm(q.prompt));tg[g].push([q.prompt,String(q.answer),(q.work?q.work+THEREFORE:'')+q.answer])}}
    if(small)held.clear();
    let n=0;for(let i=0;i<perPoint*6&&n<perPoint;i++){const q=gens[i%gens.length].sample(r);if(!q||held.has(norm(q.prompt)))continue;const target=(q.work?q.work+THEREFORE:'')+q.answer;train.push([q.prompt,target]);n++;add(q.prompt);add(target)}
    if(G>1)tg.forEach((x,g)=>{if(x.length){testMap[p.id+'#'+g]=x;names[p.id+'#'+g]=p.name}});else testMap[p.id]=tg[0];tg.flat().forEach(([a,b])=>{add(a);add(b)});}
   else{const learn=(bank.learn||[]).filter(q=>q.point===p.id),exam=(bank.exam||[]).filter(q=>q.point===p.id&&!learn.some(x=>norm(x.prompt)===norm(q.prompt)));if(!learn.length||!exam.length)continue;
    for(let k=0;k<Math.ceil(perPoint/learn.length);k++)for(const q of learn){const st=(q.steps||[]).map(s=>s.text).join(' ').trim(),target=(st?st+THEREFORE:'')+q.answer;train.push([q.prompt,target]);add(q.prompt);add(target)}
    testMap[p.id]=exam.slice(0,tests).map(q=>{const st=(q.steps||[]).map(s=>s.text).join(' ').trim();return [q.prompt,String(q.answer),(st?st+THEREFORE:'')+q.answer]});testMap[p.id].forEach(([a,b])=>{add(a);add(b)});}
  }
  /* 学习点越多，每个点分到的练习越少：练习量跟着学习点数量加（每点 500 轮，1500–4000 轮），更接近游戏里正式训练的量 */if(!steps)steps=Math.min(4000,Math.max(1500,500*new Set(Object.keys(testMap).map(k=>k.split('#')[0])).size));return {job:{vocab:[...chars],train,tests:testMap,steps,dim},names};
 }
 // 在浏览器里调用游戏服务器跑自测（需要本地训练组件）；onProgress({done,total})
 async function run(bank,{onProgress,signal}={}){
  const {job,names}=buildJob(bank);if(!job.train.length)return {skipped:'这份题库没有需要自测的规律类学习点'};
  const st=await (await fetch('/api/native/python')).json().catch(()=>({}));if(!st.available)return {skipped:'这台电脑没有本地训练组件，跳过自测'};
  const r=await fetch('/api/selftest/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(job),signal});const first=await r.json().catch(()=>({}));if(!r.ok)return {skipped:first.error||'自测没能开始'};
  for(let i=0;i<900;i++){if(signal?.aborted)throw new DOMException('已取消','AbortError');await new Promise(z=>setTimeout(z,1500));const s=await (await fetch('/api/selftest/status')).json().catch(()=>({}));
   if(s.state==='training'||s.state==='testing')onProgress?.(s);else if(s.state==='done'){const res=s.result||{};const f=fold(bank,Object.entries(res.scores||{}).map(([id,acc])=>({id,name:names[id]||id,acc,wrong:(res.wrong||{})[id]||[]})));return {scores:f.scores,bank:f.bank,trimmed:f.trimmed,seconds:res.seconds}}else if(s.state==='error')return {skipped:'自测出错：'+(s.error||'')};}
  return {skipped:'自测超时'};
 }
 /* 同一个学习点里有几种题型（几个出题公式）时分开打分：学得会的留下，学不会的题型单独去掉 */
 function fold(bank,scores,pass=.6){const R=root.RuleGen,CE=root.CustomExams,groups=new Map(),out=[],trimmed=[];let next=null;const mean=a=>a.reduce((n,x)=>n+x.acc,0)/a.length;
  for(const x of scores){const at=String(x.id).indexOf('#');if(at<0){out.push(x);continue}const pid=String(x.id).slice(0,at);if(!groups.has(pid))groups.set(pid,[]);groups.get(pid).push({...x,g:Number(String(x.id).slice(at+1))})}
  for(const [pid,list] of groups){const cur=next||bank,p=(cur.learningPoints||[]).find(q=>q.id===pid),ok=list.filter(x=>x.acc>=pass),bad=list.filter(x=>x.acc<pass),whole={id:pid,name:p?.name||list[0].name,acc:mean(list),wrong:list.flatMap(x=>x.wrong||[]).slice(0,3)};
   if(!p||!R||!CE||!ok.length||!bad.length){out.push(whole);continue}
   try{const b=structuredClone(cur),q=b.learningPoints.find(z=>z.id===pid),gens=R.clean(q.generators),drop=new Set(bad.map(x=>x.g)),keep=gens.filter((_,i)=>!drop.has(i));if(!keep.length||keep.length===gens.length)throw Error('skip');
    const kinds=bad.map(x=>{try{let sd=5;const e=R.compile(gens[x.g]).sample(()=>(sd=(Math.imul(sd,1103515245)+12345)&0x7fffffff)/0x80000000);return '“'+String(e.prompt).slice(0,30)+'”这类题（'+Math.round(x.acc*100)+'%）'}catch{return ''}}).filter(Boolean);
    const unit=(b.learn.find(z=>z.point===pid)?.steps?.[0]?.unit)||q.units[0];q.generators=keep;b.learn=b.learn.filter(z=>z.point!==pid);b.exam=b.exam.filter(z=>z.point!==pid);
    const k=z=>String(z?.prompt||'').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,''),taken=new Set([...b.learn,...b.exam].map(k)),cs=keep.map(R.compile),rows=[];let sd=29;const rng=()=>(sd=(Math.imul(sd,1103515245)+12345)&0x7fffffff)/0x80000000;
    for(let i=0;i<400&&rows.length<8;i++){const e=cs[i%cs.length].sample(rng);if(!e||taken.has(k(e)))continue;taken.add(k(e));rows.push({point:pid,prompt:e.prompt,answer:String(e.answer),steps:[{unit,text:String(e.work||q.explain||'').slice(0,200)}]})}
    if(rows.length<4)throw Error('few');b.learn.push(...rows.slice(0,Math.max(2,rows.length-3)));b.exam.push(...rows.slice(Math.max(2,rows.length-3)));next=CE.validate(b);
    trimmed.push('「'+p.name+'」里的'+kinds.join('、'));out.push({id:pid,name:p.name,acc:mean(ok),wrong:ok.flatMap(x=>x.wrong||[]).slice(0,3)})}
   catch(e){out.push(whole)}}
  return {scores:out,bank:next,trimmed}}
 // 结果怎么说给玩家听
 function verdict(res,pass=.6){if(!res||res.skipped)return {text:res?.skipped||'',weak:[]};const weak=res.scores.filter(x=>x.acc<pass);
  return {weak,text:'自测（用新题考，满分 100%）：'+res.scores.map(x=>x.name+' '+Math.round(x.acc*100)+'%'+(x.acc<pass?'⚠':'')).join('，')+(weak.length?'。标 ⚠ 的学习点小模型多半学不会，建议让老师重写。':'。')}}
 root.SelfTest={buildJob,run,verdict,fold};
 if(typeof module==='object'&&module.exports)module.exports=root.SelfTest;
})(typeof globalThis!=='undefined'?globalThis:this);
