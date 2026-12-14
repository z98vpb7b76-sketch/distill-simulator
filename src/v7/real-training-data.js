/* Prepare reproducible examples without changing the game notebook or grading. */
(function(root){'use strict';
 const E=root.DirectionalEngine, LIMIT=6000;
 const norm=x=>String(x??'').normalize('NFKC').replace(/\s+/g,'').trim();
 /* 乘除法的讲解只留真正在算的那几步（每一位的乘积和进位、每一步的试商和余数），去掉"交换两个数"和重复的口诀，步骤又短又清楚 */
 function muldiv(q){const out=[];for(const st of q.steps||[]){const t=String(st.text||st.label||st),id=st.id||'';if(id==='commute'||st.type==='fact'||id==='place'||id==='remainder')continue;let m;
   if(id==='carry'&&(m=t.match(/^(.+?)=(\d+)；写\d，进\d+$/))){out.push(m[1].replace('+前位进位','+')+'='+m[2]);continue;}
   if(id==='multiply-place'&&(m=t.match(/部分积为(\d+)，按位值乘(\d+)/))){out.push('得'+(+m[1]*+m[2]));continue;}
   if(id==='divide'&&(m=t.match(/当前(\d+)，试商(\d+)，乘回(\d+)/))){out.push(m[1]+'→'+m[2]+'余'+(+m[1]-+m[3]));continue;}
   out.push(t);}
  const parts=out.filter(x=>x.startsWith('得')).map(x=>+x.slice(1));if(parts.length>1)out.push(parts.join('+')+'='+parts.reduce((a,b)=>a+b,0));
  return out.join('，').slice(0,240);}
 function compact(q){if((q.steps||[]).some(st=>st.id==='multiply-place'||st.id==='divide'))return muldiv(q);return (q.steps||[]).map(s=>String(s.text||s.label||s)).map(t=>{let m=t.match(/^(\d\+\d(?:\+进位1)?)=(\d+)；写(\d)，进(\d)/);if(m)return m[1].replace('+进位1','+1')+'='+m[2];m=t.match(/^(\d) \+ (\d) = (\d+)$/);if(m)return m[1]+'+'+m[2]+'='+m[3];m=t.match(/^([A-Z]) 向后 \d+ 位 → ([A-Z])$/);return m?m[1]+m[2]:t;}).filter(Boolean).join('，').slice(0,240);}
 function isRule(row){if(E.hasGenerator?.(row.leaf))return true;const l=E.catalog.leaves.find(x=>x.id===row.leaf);if(!l||l.custom||row.q.custom||l.category==='chinese')return false;if(l.category==='arithmetic')return true;return !row.q.single;}
 function finalReport(session){return [...(session.attempts||[])].reverse().find(x=>x.kind==='final')||null;}
 function prepare(session,report=finalReport(session),options={}){if(!session||!report||!Array.isArray(report.questions))throw Error('请先准备期末试卷，再准备真训练数据。');const factor=[10,20,40].includes(Number(options.factor))?Number(options.factor):20;
  const history=session.history.slice(0,report.historyAtTest??session.history.length);if(!history.length)throw Error('本局还没有教过题，先上课再训练。');
  const excluded=new Set();for(const q of report.questions)for(const v of [q.prompt,q.basePrompt])if(v)excluded.add(norm(v));
  // 考卷是从池子里随机抽的：整个池子都不进训练，否则下一场可能抽到练过的题
  const small=new Set((session.spec?.leaves||[]).filter(l=>E.hasGenerator?.(l)&&E.isSmallFormula?.(l)));
  for(const l of session.spec?.leaves||[])if(E.hasGenerator?.(l)&&!small.has(l))for(const q of E.examPool?.(l)||[])excluded.add(norm(q.prompt));
  const groups=new Map();for(const row of history){const count=(isRule(row)?factor:3)*(options.boost||1);if(!groups.has(row.leaf))groups.set(row.leaf,{leaf:row.leaf,rows:[],weight:0});const g=groups.get(row.leaf);g.rows.push({row,count});g.weight+=count;}
  const total=[...groups.values()].reduce((n,g)=>n+g.weight,0),cap=Math.min(options.limit||LIMIT,total);let used=0;
  for(const g of groups.values()){const exact=g.weight*cap/total;g.quota=Math.floor(exact);g.remainder=exact-g.quota;used+=g.quota;}
  for(const g of [...groups.values()].sort((a,b)=>b.remainder-a.remainder||a.leaf.localeCompare(b.leaf)).slice(0,cap-used))g.quota++;
  const result=[],stats=[], seed=session.seed>>>0,seenRow=new Map();
  for(const g of groups.values()){let previous=-1,cumulative=0,index=0,generated=0;for(let k=0;k<g.quota;k++){
    const slot=Math.floor((k+.5)*g.weight/g.quota);while(index<g.rows.length-1&&slot>=cumulative+g.rows[index].count){cumulative+=g.rows[index++].count;}const row=g.rows[index].row,rule=isRule(row),bad=!!(row.wrong||row.q.teacherWrong);
    let q=row.q;
    // 老师写了出题公式：每轮都换一批新题，题少也能练出方法
    if(rule&&!bad&&E.hasGenerator?.(g.leaf)){const rng=E.rng(E.hash(seed+'|formula|'+g.leaf+'|'+k+'|'+history.length+'|'+(options.round||0)));for(let tries=0;tries<200;tries++){const c=E.generated(g.leaf,rng);if(c&&(small.has(g.leaf)||!excluded.has(norm(c.prompt)))){q={...q,prompt:c.prompt,answer:c.answer,steps:c.work?[{text:c.work}]:[]};generated++;break;}}}
    else if(rule&&!bad){const rng=E.rng(E.hash(seed+'|v30-expand|'+g.leaf+'|'+k+'|'+slot));let found=null;for(let tries=0;tries<3000;tries++){const candidate=E.question(g.leaf,Math.floor(rng()*1e7));if(!excluded.has(norm(candidate.prompt))){found=candidate;break;}}if(!found)throw Error('「'+g.leaf+'」找不到不与期末题重复的训练题，请换一场考试。');q=found;generated++;}
    if(rule&&bad&&excluded.has(norm(q.prompt)))throw Error('老师教错的题与期末题相同，无法同时保留错答案并避免泄题；请重新期末考试。');
    // 死记类题每条练 3 遍：第 1 遍原题，后面换成别的问法（见 phrasings.js），训练量不变
    let prompt=String(q.prompt)
    if(!rule){const n=seenRow.get(row)||0,alt=Array.isArray(q.variants)&&q.variants.length?q.variants.map(String):root.Phrasings?root.Phrasings.variants(prompt):[];seenRow.set(row,n+1);if(n%3>0&&alt.length)prompt=alt[(n%3-1+E.hash(prompt))%alt.length]}
    result.push({leaf:g.leaf,mode:row.mode,prompt,answer:String(q.answer),steps:row.mode==='process'?compact(q):'',wrong:bad});previous=slot;
   }stats.push({leaf:g.leaf,taught:g.rows.length,requested:g.weight,included:g.quota,generated});}
  return {samples:result,stats,formula:stats.some(x=>x.generated>0&&E.hasGenerator?.(x.leaf)),requested:total,limit:LIMIT,excludedExamQuestions:excluded.size,knowledgeMayOverlap:true};}
 function targets(samples,S=root.TinySeq){return samples.flatMap(s=>S.toTargets([s],s.mode==='process'?'process':'answer'));}
 // 题少时每遍更新次数也少：不足 4000 条就按比例多练几遍，保证总练习量（40 道只练 20 遍只答对 5%）
 const epochsFor=(samples,epochs,enough=4000)=>samples>0&&samples<enough?Math.min(400,Math.ceil(epochs*enough/samples)):epochs;
 root.RealTrainingData={prepare,targets,compact,isRule,finalReport,LIMIT,epochsFor};
})(globalThis);
