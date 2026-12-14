/* V15: a deterministic card game around the existing probabilistic notebook.
 * No gold, no score bonuses: every point comes from answering a generated question. */
(function(root){'use strict';
const E=root.DirectionalEngine;
// 每场考试的题量系数（2026-10-31 由 tmp/balance/grid.cjs 校准）：让好打法约 70–87 分，乱打低 10–20 分。
/* v59：生活 / 逻辑 / 英语 9 场同理按网格模拟降题量（life-units 1.5→.6、life-temperature 1→.25、logic-symbol/turn 1.5→.6、logic-sort/inference .7→.28、english-plural .7→.42、english-past/number 1→.6），好打乱打差距从 1–6 分拉到 5–12 分；life-time、life-money 调题量无效，保持 */ /* v59：汉语类反义词 / 量词 .7→.5、偏旁归类 1.5→.5，题量原来大到怎么打都能教满（好打乱打只差 3–7 分），降后差 9–11 分 */const VOL={'code-shift':.45,'code-reverse':.3,'code-number':.45,'code-binary':.45,'code-substitute':.7,'han-combine':2.2,'han-opposite':.5,'han-measure':.5,'han-idiom':2.2,'han-radical':.5,addition:1.5,subtraction:1.5,multiplication:1.5,division:2.2,mixed:2.2,fraction:2.2,
 // 新加 18 个方向（2026-10-31 tmp/balance/grid2.cjs 校准）；扩充词库后的 7 个方向 2026-11-01 用 grid3.cjs 重新校准
 'life-time':2.2,'life-units':0.6,'life-money':2.2,'life-date':0.45,'life-temperature':0.25,'logic-sequence':0.7,'logic-symbol':0.6,'logic-sort':0.28,'logic-turn':0.6,'logic-inference':0.28,'english-plural':0.42,'english-past':0.6,'english-number':0.6,'english-antonyms':1.5,'memory-capital':2.2,'memory-province':1,'memory-element':1.5,'memory-flag':0.7};
// 组合考试（2–3 个方向）：题量系数取各方向平均再乘 MIX_K；1.6 时好打法分数和单方向相当（tmp/balance/mix.cjs）。
const MIX_K=root.__MIX_K??1.6;
const volOf=id=>{const custom=E.exams.find(x=>x.id===id&&x.customVersion===2);if(custom)return Math.max(.1,Math.min(1.5,.05*custom.averageExamUnits));if(typeof id==='string'&&id.startsWith('mix-')){const p=id.slice(4).split('+');return p.reduce((s,x)=>s+(VOL[x]??1),0)/p.length*MIX_K;}return VOL[id]??1;},scaleN=(n,v)=>Math.max(1,Math.round(n*v)),scaleText=(t,v)=>t.replace(/(\d+) 道/g,(m,d)=>scaleN(+d,v)+' 道');
// v57（用户 2026-12-09 定：做费用平衡、学习牌太少、备课重做）：备课改成从牌库找 2 张教材；精讲大课 5→4、追问过程 1→0、学以致用 2→1、讲得更细 2→1、打包 2→1、期中大考 8→6、全力冲刺每点 2→4 道；挑牌加「教材保底」。模拟见 tmp/balance2。
const defs={
 answer:['答案教材',1,'教 6 道 · 只给答案','生成训练数据',6,'answer'],
 practice:['基础练习',2,'教 10 道 · 只给答案','扩大基础数据',10,'answer'],
 guided:['分步练习',2,'教 4 道 · 讲解题过程','补充推理标注',4,'process'],
 process:['过程教材',3,'教 6 道 · 讲解题过程','带过程的数据',6,'process'],
 batch:['大批答案',4,'教 20 道 · 只给答案','批量生成答案',20,'answer'],
 master:['精讲大课',4,'教 8 道 · 讲解题过程','高质量推理数据',8,'process'],
 sea:['题海战术',6,'教 16 道 · 平均分给学习点','扩大基础数据'],
 mentor:['名师一对一',7,'最弱学习点教 6 道 · 效果 ×1.5','精准补弱'],
 allin:['全力冲刺',0,'花光行动值，每点教 4 道','集中算力'],
 midterm:['期中大考',6,'每点测 10 题，再补最弱点 5 道','评测后补弱'],
 quiz2:['重点小测',1,'测一个学习点 10 题','局部评测'],
 draw:['多摸一张',1,'翻 1 张并拿走','多准备一份数据'],
 prepare:['备课',2,'从牌库找 2 张教材','一次准备两份数据'],
 look:['翻看牌库',1,'看顶上 3 张，拿走 1 张','挑选数据'],
 tutor:['定向找资料',2,'找最弱学习点的教材','针对弱项找数据'],
 apply:['学以致用',1,'教 4 道答案，再摸 1 张','边学边准备'],
 testdraw:['测完再找',1,'小测一次，再摸 1 张','评测后补数据'],
 representative:['课代表',3,'之后每回合多挑 1 张；用后消耗','自动化数据流水线'],
 swap:['换一手',1,'弃任意手牌，摸同样张数','换一批数据'],
 quiz:['学习点小测',1,'测一个学习点 10 题','局部评测'],
 mock:['模拟考',2,'测本场范围 30 题','全面评测'],
 focus:['精选错题',1,'下一张教材专补错题','筛选薄弱样本'],
 detail:['讲得更细',1,'下一张过程教材效果翻倍','提高数据质量'],
 clean:['删掉不考的',1,'移除无关教材；用后消耗','数据清洗'],
 review:['再复习一轮',3,'重学上次教材','多训练一轮'],
 overtime:['加班',0,'本回合 +2 行动值','临时多租算力'],
 ramp:['提前备课',2,'以后上限 +1，最多 +2','扩充算力'],
 save:['省电模式',1,'下回合 +3 行动值','错峰训练'],
 sprint:['一次性冲刺',0,'行动值翻倍，下回合 0','透支算力'],
 discount:['批量折扣',1,'本回合教材费用 −1','批量调用更便宜'],
 upgrade:['追问过程',0,'把手中答案改为过程','补充推理标注'],
 copy:['复印',2,'复制一张手中教材','数据增强'],
 pack:['打包',1,'下一张教材题量翻倍','批量生成'],
 weather:['天气预报',0,'看后两回合事件','提前了解风险'],
 insurance:['保险',1,'抵消下一次坏事件','留备用方案'],
 hourglass:['时光沙漏',4,'多 1 回合；用后消耗','延长训练时间']
};
const drawKinds=['draw','prepare','look','tutor','apply','testdraw','representative','swap'];
const materialKinds=['answer','practice','guided','process','batch','master'];
const rarity=k=>['hourglass','representative'].includes(k)?'罕见':['master','ramp','sprint','copy','pack'].includes(k)?'稀有':'普通';
const material=c=>!!c&&materialKinds.includes(c.kind), leafName=id=>E.catalog.leaves.find(l=>l.id===id)?.name||id;
const deckSize=examId=>{const n=Math.max(1,(E.examSpec(examId,1).leaves||[]).length);return n<=3?24:n===4?28:n===5?32:Math.min(42,32+(n-5)*4);};
const maxCopy=(c,examId)=>c.rarity==='罕见'?1:material(c)&&!c.leaf?Math.max(4,Math.min(8,Math.ceil(Math.max(1,(E.examSpec(examId,1).leaves||[]).length)*1.1))):2;
const shuffle=(a,r)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const dateKey=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hong_Kong'}).format(new Date());
const dailySeed=(date=dateKey())=>E.hash('challenge-v15|'+date);
const challengeExams=(daily=false)=>E.exams.filter(x=>!daily||!x.custom).filter(x=>x.level==='direction'&&!['addition','subtraction','multiplication','division','mixed','fraction','code-reverse','han-combine','han-idiom'].includes(x.id)&&(E.examSpec(x.id,1).leaves||[]).length>=2);// v56f（用户 2026-11-27 同意）：只有 1 个学习点的考试在卡牌挑战里没有取舍，不收；v59（用户 2026-12-09 要求解决「记忆类认真打和乱打差不多」）：汉字组合、成语补字全是纯记忆学习点、出题顺序固定，压题量 / 加重教法惩罚 / 加遗忘都只能拉开 3–5 分（模拟见 tmp/balance2），同样移出卡牌挑战，普通模式照常
function card(kind,leaf=null){const d=defs[kind];return {id:kind+(leaf?':'+leaf:''),kind,leaf,name:d[0],cost:d[1],text:d[2],reality:d[3],count:d[4]||0,mode:d[5]||null,rarity:rarity(kind),draw:drawKinds.includes(kind)};}
function pool(examId){const spec=E.examSpec(examId,1),out=[];for(const k of materialKinds)out.push(card(k));const foreign=E.catalog.leaves.find(l=>!spec.leaves.includes(l.id)&&l.category!==spec.categories[0]);for(const k of ['answer','process'])out.push(card(k,foreign.id));for(const k of Object.keys(defs).filter(k=>!materialKinds.includes(k)))out.push(card(k));const v=volOf(examId);return out.map(c=>({...c,count:c.count?scaleN(c.count,v):0,text:spec.custom?scaleText(c.text,v).replace(/10 题/g,spec.quizCount+' 题').replace(/30 题/g,Math.min(30,spec.questionCount)+' 题'):scaleText(c.text,v),scaled:true}));}
function validate(deck,examId){const p=new Map(pool(examId).map(c=>[c.id,c])),counts={},need=deckSize(examId);if(deck.length!==need)return '本场卡组需要 '+need+' 张';for(const id of deck){const c=p.get(typeof id==='string'?id:id.id);if(!c)return '卡组含本场不可用的牌';counts[c.id]=(counts[c.id]||0)+1;if(counts[c.id]>maxCopy(c,examId))return c.name+'超过数量限制';}return null;}
function deckStats(deck,examId){const p=new Map(pool(examId).map(c=>[c.id,c])),cards=deck.map(id=>p.get(typeof id==='string'?id:id.id)).filter(Boolean),curve=Array(10).fill(0),coverage={};for(const c of cards){curve[c.kind==='allin'?9:c.cost]++;if(material(c))coverage[c.leaf]=(coverage[c.leaf]||0)+1;}return {curve,coverage,draw:cards.filter(c=>c.draw).length,total:cards.length,limit:deckSize(examId)};}
function recommended(examId,style='balanced',drawCount=6){
 const p=pool(examId),spec=E.examSpec(examId,1),out=[],used={},need=deckSize(examId),scale=need/30,quota=[10,7,5,3,2,2,1].map(x=>Math.max(1,Math.round(x*scale)));
 const group=c=>c.kind==='allin'?6:c.cost>=6?5:Math.max(1,c.cost)-1;
 const add=c=>{if(!c||out.length>=need||(used[c.id]||0)>=maxCopy(c,examId))return false;out.push(c.id);used[c.id]=(used[c.id]||0)+1;quota[group(c)]--;return true;};
 const take=(k,l)=>add(p.find(c=>c.kind===k&&(!l||c.leaf===l)));
 const drawOrder=['prepare','look','representative','tutor','testdraw','draw','prepare','apply','look','draw','swap','testdraw','apply','tutor','swap'];
 for(const k of drawOrder.slice(0,Math.max(4,Math.round(drawCount*scale))))take(k);
 take('quiz');take('quiz');take('quiz2');take('mock');take('sea');take('mentor');take('allin');
 take('master');take('answer');take('answer');take('process');take('process');take('practice');take('guided');
 const extraMat=Math.max(0,spec.leaves.length-3);
 const procNeed=spec.leaves.filter(l=>E.modeHint(l).includes('过程')).length;
 for(let i=0;i<extraMat;i++){take(procNeed>=spec.leaves.length/2?(i%2?'guided':'process'):(i%2?'practice':'answer'));take(procNeed>=spec.leaves.length/2?'process':'answer');}
 if(style==='ramp'){take('ramp');take('overtime');take('pack');}
 if(style==='precision'){take('quiz');take('focus');take('detail');}
 // Fill each cost bucket with relevant material first, then genuine tools.
 for(let g=0;g<7;g++){let guard=0;while(quota[g]>0&&guard++<80){const choices=p.filter(c=>group(c)===g&&!c.draw&&(!material(c)||!c.leaf||spec.leaves.includes(c.leaf))&&(used[c.id]||0)<maxCopy(c,examId));choices.sort((a,b)=>{
  const value=c=>{let v=material(c)?20:0;if(material(c)){v-=out.filter(id=>p.find(x=>x.id===id)?.leaf===c.leaf).length*2;const wants=c.leaf?E.modeHint(c.leaf).includes('过程'):c.mode==='process';if((c.mode==='process')===wants)v+=6;if(style==='answer'&&c.mode==='answer')v+=14;}if(c.kind==='overtime')v+=8;if(c.kind==='focus')v+=4;return v;};return value(b)-value(a)||a.id.localeCompare(b.id);});if(!choices.length)break;add(choices[0]);}}
 while(out.length<need){const c=p.find(c=>!c.draw&&(used[c.id]||0)<maxCopy(c,examId));if(!c)break;add(c);}return out;
}
const events=[['quiet','', ''],['closed','老师不讲过程','本回合过程改为答案'],['sale','教材打折','本回合教材少花 1 点'],['scope','考纲变了','增加一个学习点和教材'],['tired','小模型状态差','本回合题量减半'],['spark','灵光一闪','首张教材不花行动值'],['mistake','老师出错','首张教材含一个错答案']];
class Game{
 constructor(seed=1,{examId='han-radical',deck=null,daily=false,date=dateKey(),eventsEnabled=true}={}){
  this.seed=(daily?dailySeed(date):seed)>>>0;this.date=date;this.daily=daily;this.eventsEnabled=eventsEnabled;
  if(daily)examId=challengeExams(true)[Math.floor(E.rng(this.seed)()*challengeExams(true).length)].id;
  this.examId=examId;this.s=new E.Session(this.seed,examId);this.s.headless=true;this.s.budget=1e9;this.s.spec.deadline=1e9;
  const originalProbability=this.s.notebook.probability.bind(this.s.notebook);this.s.notebook.probability=(type,id)=>.90*originalProbability(type,id);
  this.spec=this.s.spec;this.initialScope=[...this.spec.leaves];this.roster=(deck||recommended(examId)).slice();const error=validate(this.roster,examId);if(error)throw Error(error);
  this.serial=0;this.random=E.rng(this.seed^0x7ab15);const p=new Map(pool(examId).map(c=>[c.id,c]));this.draw=shuffle(this.roster.map(id=>this.instance(p.get(id))),this.random);
  this.hand=[];this.discard=[];this.exhausted=[];this.round=0;this.totalRounds=10;this.ap=0;this.cap=0;this.ramp=0;this.nextAP=0;this.skipAP=false;this.representative=false;
  this.phase='mulligan';this.log=[];this.notices=[];this.played=[];this.plays=0;this.taught={};this.taughtModes={};this.skillUsed=false;this.focus=false;this.detail=false;this.pack=false;this.insured=false;this.discount=0;this.lastMaterial=null;this.report=null;this.testIndex=0;this.poisoned=[];this.lastTest=null;this.pending=null;this.forecast=null;this.event={id:'quiet',name:'',text:''};this.eventUsed=false;
  this.eventPlan=Array.from({length:12},(_,i)=>{const r=E.rng(E.hash(this.seed+'event'+i))();return i===0||r<.35?events[0]:events[1+Math.floor((r-.35)/.65*6)];});
  this.toolDrought=0;this.drawCards(4,'起手');
 }
 instance(c){const v=volOf(this.spec?.id),x={...c,uid:'c'+(++this.serial)};if(!x.scaled){if(x.count)x.count=scaleN(x.count,v);x.text=scaleText(x.text,v);x.scaled=true;}return x;}
 notice(text){this.notices.push(text);this.log.push({type:'notice',round:this.round,text});}
 refill(){if(!this.draw.length&&this.discard.length){this.draw=shuffle(this.discard,this.random);this.discard=[];this.notice('重新洗牌');}}
 receive(c){this.hand.push(c);}
 checkOverflow(){if(!this.pending&&this.hand.length>10)this.pending={kind:'discard',take:this.hand.length-10,options:this.hand.slice()};}
 drawCards(n,reason='摸牌'){const drawn=[];for(let i=0;i<n;i++){this.refill();if(!this.draw.length)break;const c=this.draw.shift();drawn.push(c);this.receive(c);}this.log.push({type:'draw',round:this.round,reason,cards:drawn.map(c=>c.id)});return drawn;}
 mulligan(uids=[]){if(this.phase!=='mulligan')return {ok:false,reason:'只能换牌一次'};const ids=new Set(uids);if([...ids].some(id=>!this.hand.some(c=>c.uid===id)))return {ok:false,reason:'请选择起手牌'};const replaced=this.hand.filter(c=>ids.has(c.uid));this.hand=this.hand.filter(c=>!ids.has(c.uid));this.draw=shuffle([...this.draw,...replaced],this.random);this.drawCards(replaced.length,'换起手');this.log.push({type:'mulligan',cards:replaced.map(c=>c.id)});this.startTurn();return {ok:true};}
 startTurn(){this.round++;this.phase='play';this.played=[];this.discount=0;this.eventUsed=false;this.skillUsed=false;this.cap=Math.min(10,this.round+1)+this.ramp;this.ap=this.skipAP?0:this.cap+this.nextAP;this.skipAP=false;this.nextAP=0;this.focus=false;this.detail=false;this.pack=false;
  let ev=this.eventsEnabled?this.eventPlan[this.round-1]||events[0]:events[0];if(this.insured&&['closed','scope','tired','mistake'].includes(ev[0])){this.insured=false;this.notice('保险抵消了坏事件');ev=events[0];}this.event={id:ev[0],name:ev[1],text:ev[2]};
  if(ev[0]==='scope'&&this.spec.custom){ev=events[0];this.event={id:ev[0],name:ev[1],text:ev[2]};}if(ev[0]==='scope'){const extra=E.catalog.leaves.find(l=>l.category===this.spec.categories[0]&&!this.spec.leaves.includes(l.id));if(extra){this.spec.leaves.push(extra.id);for(const k of ['answer','process'])this.draw.push(this.instance(card(k,extra.id)));this.draw=shuffle(this.draw,this.random);this.event.text='新增：'+leafName(extra.id);}else this.event={id:'quiet',name:'',text:''};}
  this.offerTurn();this.log.push({type:'turn',round:this.round,ap:this.ap,cap:this.cap,event:this.event.id,hand:this.hand.map(c=>c.id)});
 }
 offerTurn(){const options=[];for(let i=0;i<4;i++){this.refill();if(!this.draw.length)break;options.push(this.draw.shift());}let guaranteed=false;if(this.toolDrought>=3&&!options.some(c=>!material(c)&&true)){const i=this.draw.findIndex(c=>!material(c)&&true);if(i>=0&&options.length){const tool=this.draw.splice(i,1)[0];this.draw.push(options.pop());options.push(tool);guaranteed=true;}}if(this.hand.filter(material).length<=1&&options.length&&!options.some(material)){const i=this.draw.findIndex(c=>material(c)&&(!c.leaf||this.spec.leaves.includes(c.leaf)));if(i>=0){const m=this.draw.splice(i,1)[0];this.draw.push(options.pop());options.push(m);}}const seen=options.filter(c=>!material(c)&&true).length;this.toolDrought=seen?0:this.toolDrought+1;this.pending={kind:'turn',options,take:Math.min(this.representative?3:2,options.length)};this.log.push({type:'offer',round:this.round,cards:options.map(c=>c.id),tools:seen,guaranteed});this.mission={count:0,target:12,done:false};}
 bestLeaf(c){const proc=c.mode==='process';return this.spec.leaves.slice().sort((a,b)=>{const s=l=>{const w=E.modeHint(l).includes('过程');return (1-(this.taught[l]||0)/65)*(w===proc?1:.35);};return s(b)-s(a);})[0];}
 weakest(){return this.spec.leaves.slice().sort((a,b)=>{const score=l=>{const t=this.s.testResults[l];return t?t.correct/t.total:(this.taught[l]||0)/100;};return score(a)-score(b)||(this.taught[a]||0)-(this.taught[b]||0);})[0];}
 quote(c){if(this.phase!=='play'||this.pending)return {ok:false,cost:c.cost,reason:'先完成当前选择'};let cost=c.kind==='allin'?this.ap:c.cost;if(c.kind==='allin'&&this.ap===0)return {ok:false,cost:0,reason:'行动值不足'};if(material(c))cost=Math.max(0,cost-this.discount-(this.event.id==='sale'?1:0));if(material(c)&&this.event.id==='spark'&&!this.eventUsed)cost=0;let reason=cost>this.ap?'行动值不足':'';if(c.kind==='representative'&&this.representative)reason='课代表已经生效';if(c.kind==='ramp'&&this.ramp>=2)reason='上限已增加 2 点';if(c.kind==='review'&&!this.lastMaterial)reason='先教一张教材';if(['upgrade','copy'].includes(c.kind)&&!this.hand.some(x=>x.uid!==c.uid&&material(x)&&(c.kind!=='upgrade'||x.mode==='answer')))reason='手里没有合适教材';return {ok:!reason,cost,reason};}
 teach(c,leaf=c.leaf){let n=c.scaled?c.count:scaleN(c.count,volOf(this.spec.id)),mode=c.mode;const focused=this.focus;if(this.pack){n*=2;this.pack=false;}if(this.event.id==='tired')n=Math.ceil(n/2);if(this.event.id==='closed')mode='answer';const n0=n,wantsP=E.modeHint(leaf).includes('过程');if(mode==='answer'&&wantsP){n=Math.max(1,Math.ceil(n*.5));this.notice('教了 '+n0+' 道 · 规律类只给答案，效果减半 → 记住约 '+n+' 道')};if(mode==='process'&&!wantsP){n=Math.max(1,Math.ceil(n*.6));this.notice('教了 '+n0+' 道 · 记忆类讲过程，多半白讲 → 记住约 '+n+' 道')};let repeats=(c.kind==='mentor'?1.5:1)*(mode==='process'&&this.detail?2:1);if(mode==='process')this.detail=false;this.focus=false;const lessons=[];
  for(let i=0;i<n;i++){const pos=this.s.positions[leaf]||0;let target=null;if(focused&&this.lastTest){const missing=this.lastTest.questions.filter(q=>q.leaf===leaf&&!q.correct).flatMap(q=>q.missing||[]);if(missing.length)target=missing[i%missing.length];}
   let q;try{q=this.s._question(leaf,pos,this.s.notebook,target, 'common','all',mode);}catch{q=this.s._question(leaf,pos,this.s.notebook,null,'common','all',mode);}
   this.s.positions[leaf]=pos+1;const eventWrong=this.event.id==='mistake'&&!this.eventUsed&&i===0,bad=eventWrong||q.teacherWrong;const taught=eventWrong?{...q,answer:q.answer+'？'}:q;let updates=this.s.notebook.teach(taught,mode);if(repeats>=2||repeats>1&&i%2===0)updates.push(...this.s.notebook.teach(taught,mode));if(bad){if(q.single)this.s.notebook.factAnswers[q.fact]=taught.answer;else{this.s.notebook.cards[q.id]=Math.max(3,this.s.notebook.cards[q.id]||0);this.s.notebook.cardAnswers[q.id]=taught.answer;}this.poisoned.push(q.id);this.notice('老师的错，也被学走了');}
   const l={leaf,mode,q:taught,updates,wrong:bad,round:this.round};lessons.push(l);this.s.history.push(l);
  }
  if(this.mission&&!this.mission.done){this.mission.count+=n;if(this.mission.count>=this.mission.target){this.mission.done=true;this.ap++;this.notice('小任务完成：+1 行动值');}}this.taught[leaf]=(this.taught[leaf]||0)+n0;this.effective=this.effective||{};this.effective[leaf]=(this.effective[leaf]||0)+n;this.lastTeach={leaf,mode,raw:n0,effective:n,penalty:n0!==n?(mode==='answer'?'规律类只给答案，效果减半':'记忆类讲过程，多半白讲'):''};this.taughtModes[leaf]||={answer:0,process:0};this.taughtModes[leaf][mode]+=n;this.eventUsed=true;this.lastMaterial={...c,leaf,count:n};this.log.push({type:'teach',round:this.round,leaf,mode,count:n,questions:lessons.map(l=>({prompt:l.q.prompt,answer:l.q.answer,wrong:l.wrong}))});return lessons;
 }
 test(kind,leaf){const index=kind==='final'?0:this.testIndex++,raw=this.s._paper(kind,index,leaf),paper=kind==='mock'?raw.slice(0,30):raw;
  const questions=paper.map(q=>{const recall=E.sampleNotebook(this.s.notebook,this.seed+'|v15|'+kind+'|'+index+'|'+q.id),a=E.execute(q,recall),correct=!!a&&a.answer===q.answer;return {...q,correct,truth:q.answer,studentAnswer:a?.answer||'这次没想起来',missing:correct?[]:q.dependencies.filter(d=>!recall.knows(d.type,d.id))};});
  const leafScores=[...new Set(paper.map(q=>q.leaf))].map(id=>{const rows=questions.filter(q=>q.leaf===id);return {id,name:leafName(id),correct:rows.filter(q=>q.correct).length,total:rows.length};});
  const correct=questions.filter(q=>q.correct).length,r={ok:true,source:this.spec.custom?'custom':'builtin',fixedBank:!!this.spec.custom,kind,correct,total:questions.length,score:Math.round(correct/questions.length*100),questions,leafScores,round:this.round,index:index+1,plays:this.plays,seed:this.seed,examId:this.examId};for(const row of leafScores)this.s.testResults[row.id]={...row,historyAtTest:this.s.history.length};this.s.lastReport=r;this.s.attempts.push(r);this.lastTest=r;this.log.push({type:'test',round:this.round,kind,score:r.score,correct,total:r.total,leaves:leafScores});return r;
 }
 play(uid,args={}){const c=this.hand.find(x=>x.uid===uid);if(!c)return {ok:false,reason:'这张牌不在手里'};const q=this.quote(c);if(!q.ok)return q;
  const leaf=args.leaf||c.leaf||this.weakest();if(!this.spec.leaves.includes(leaf)&&(!material(c)||!c.leaf))return {ok:false,reason:'请选择本场学习点'};
  if(['upgrade','copy'].includes(c.kind)){const t=this.hand.find(x=>x.uid===args.target&&x.uid!==uid&&material(x));if(!t||c.kind==='upgrade'&&t.mode!=='answer')return {ok:false,reason:'请选择手中教材'};}
  this.hand=this.hand.filter(x=>x.uid!==uid);this.ap-=q.cost;this.plays++;this.played.push(c);this.log.push({type:'play',round:this.round,id:c.id,name:c.name,cost:q.cost,ap:this.ap,leaf});let result={ok:true,card:c,cost:q.cost};let exhausted=['clean','hourglass','representative'].includes(c.kind);
  if(material(c))result.lessons=this.teach(c,c.leaf||leaf);
  else switch(c.kind){
   case 'draw':this.drawCards(1);break;case 'prepare':{let got=0;for(let k=0;k<2;k++){this.refill();const i=this.draw.findIndex(x=>material(x)&&(!x.leaf||this.spec.leaves.includes(x.leaf)));if(i<0)break;this.receive(this.draw.splice(i,1)[0]);got++;}if(got<2)this.notice(got?'牌库里只找到 1 张教材':'牌库里没有能用的教材');break;}
   case 'look':{this.refill();const options=this.draw.splice(0,3);if(options.length)this.pending={kind:'look',options};else this.notice('牌库暂时没有牌');break;}
   case 'tutor':{const weak=this.weakest(),i=this.draw.findIndex(x=>material(x)&&(x.leaf===weak||!x.leaf&&(x.mode==='process')===E.modeHint(weak).includes('过程')));if(i>=0)this.receive(this.draw.splice(i,1)[0]);else this.notice('牌库没有'+leafName(weak)+'教材');break;}
   case 'apply':result.lessons=this.teach({...card('answer',leaf),kind:'apply',count:4});this.drawCards(1);break;
   case 'testdraw':result.report=this.test('quiz',leaf);this.drawCards(1);break;
   case 'quiz':case 'quiz2':result.report=this.test('quiz',leaf);break;case 'mock':result.report=this.test('mock');break;
   case 'representative':this.representative=true;break;
   case 'swap':this.pending={kind:'swap',options:this.hand.slice()};break;
   case 'focus':this.focus=true;break;case 'detail':this.detail=true;break;case 'pack':this.pack=true;break;
   case 'clean':{const removed=[];for(const zone of ['hand','draw','discard']){removed.push(...this[zone].filter(x=>material(x)&&!this.spec.leaves.includes(x.leaf)));this[zone]=this[zone].filter(x=>!removed.includes(x));}this.exhausted.push(...removed);this.notice('移除了 '+removed.length+' 张无关教材');break;}
   case 'review':result.lessons=this.teach({...this.lastMaterial});break;
   case 'overtime':this.ap+=2;break;case 'ramp':this.ramp++;break;case 'save':this.nextAP+=3;break;
   case 'sprint':this.ap*=2;this.skipAP=true;break;case 'discount':this.discount++;break;
   case 'upgrade':{const t=this.hand.find(x=>x.uid===args.target);Object.assign(t,card('process',t.leaf),{cost:t.cost});break;}
   case 'copy':this.receive(this.instance(this.hand.find(x=>x.uid===args.target)));break;
   case 'weather':this.forecast=this.eventPlan.slice(this.round,this.round+2);break;case 'insurance':this.insured=true;break;
   case 'hourglass':this.totalRounds++;break;
   case 'sea':{result.lessons=[];for(let i=0;i<16;i++){const l=this.spec.leaves[i%this.spec.leaves.length];result.lessons.push(...this.teach({...card('answer',l),count:1},l));}break;}
   case 'mentor':result.lessons=this.teach({...card('process',this.weakest()),kind:'mentor',count:6});break;
   case 'allin':result.lessons=this.teach({...card('answer',leaf),count:q.cost*4},leaf);break;
   case 'midterm':{const reports=this.spec.leaves.map(l=>this.test('quiz',l));result.report=reports.sort((a,b)=>a.score-b.score)[0];result.lessons=this.teach({...card('process',result.report.leafScores[0].id),count:5});break;}
  }
  (exhausted?this.exhausted:this.discard).push(c);this.checkOverflow();this.log.push({type:'after',round:this.round,ap:this.ap,hand:this.hand.length});return result;
 }
 resolve(uids=[]){if(!this.pending)return {ok:false,reason:'没有待选卡牌'};const p=this.pending,ids=new Set(uids);if([...ids].some(id=>!p.options.some(c=>c.uid===id)))return {ok:false,reason:'请选择显示的牌'};
  if(p.kind==='turn'){if(ids.size!==p.take)return {ok:false,reason:'请挑 '+p.take+' 张'};for(const c of p.options)if(ids.has(c.uid))this.receive(c);else this.draw.push(c);}
  else if(p.kind==='look'){if(ids.size!==1)return {ok:false,reason:'挑一张带走'};this.receive(p.options.find(c=>ids.has(c.uid)));this.draw.push(...p.options.filter(c=>!ids.has(c.uid)));}
  else if(p.kind==='discard'){if(ids.size!==p.take)return {ok:false,reason:'请选 '+p.take+' 张放进弃牌堆'};const dropped=this.hand.filter(c=>ids.has(c.uid));this.hand=this.hand.filter(c=>!ids.has(c.uid));this.discard.push(...dropped);}
  else{const removed=this.hand.filter(c=>ids.has(c.uid));this.hand=this.hand.filter(c=>!ids.has(c.uid));this.discard.push(...removed);this.drawCards(removed.length,'换一手');}
  this.log.push({type:'choose',round:this.round,kind:p.kind,cards:p.options.filter(c=>ids.has(c.uid)).map(c=>c.id)});this.pending=null;if(p.kind!=='discard')this.checkOverflow();return {ok:true};
 }
 skill(leaf){if(this.phase!=='play'||this.pending||this.skillUsed||this.ap<2||!this.spec.leaves.includes(leaf))return {ok:false,reason:'本回合无法小测'};this.ap-=2;this.skillUsed=true;return {ok:true,report:this.test('quiz',leaf)};}
 drop(uid){if(this.phase!=='play'||this.pending)return {ok:false};const i=this.hand.findIndex(c=>c.uid===uid);if(i<0)return {ok:false};const c=this.hand.splice(i,1)[0];this.discard.push(c);this.log.push({type:'discard',round:this.round,id:c.id});return {ok:true};}
 endTurn(){if(this.phase!=='play'||this.pending)return {ok:false,reason:'先完成当前选择'};if(this.round>=this.totalRounds){this.report=this.test('final');this.phase='finished';return {ok:true,report:this.report};}this.startTurn();return {ok:true};}
}
function value(g,c){const round=g.round,bl=material(c)&&!c.leaf?g.bestLeaf(c):c.leaf,need=bl?Math.max(.08,1-(g.taught[bl]||0)/65):1,wants=bl?E.modeHint(bl).includes('过程'):false;
 if(c.kind==='sea')return 7;if(c.kind==='mentor')return 8;if(c.kind==='allin')return g.ap>=5?7:0;if(c.kind==='midterm')return 6;if(material(c))return c.count/volOf(g.spec.id)*need*(c.mode==='process'?(wants?2.4:.85):(wants?.45:1.3))/(Math.max(1,g.quote(c).cost)*.45+.7);
 const hasMat=g.hand.some(material);switch(c.kind){case 'representative':return (10-round)*1.9;case 'draw':return 5;case 'prepare':return g.draw.some(material)?9:-1;case 'look':return 7;case 'tutor':return g.draw.some(material)?8:-1;case 'apply':return 8;case 'testdraw':return 7;case 'swap':return g.hand.filter(x=>material(x)&&value(g,x)<4).length*2-1;case 'overtime':return hasMat?9:1;case 'ramp':return round<6?7:0;case 'save':return round<g.totalRounds?4:-1;case 'sprint':return round===g.totalRounds&&hasMat?12:-1;case 'discount':return g.hand.filter(material).length>=2?9:-1;case 'pack':return hasMat&&!g.pack?10:-1;case 'detail':return g.hand.some(x=>x.mode==='process')&&!g.detail?8:-1;case 'focus':return hasMat&&g.lastTest&&!g.focus?7:-1;case 'review':return g.lastMaterial?8:-1;case 'copy':return hasMat?6:-1;case 'upgrade':return g.hand.some(x=>x.mode==='answer'&&material(x))?8:-1;case 'quiz':case 'mock':return round>=3&&!g.played.some(x=>['quiz','mock','testdraw'].includes(x.kind))?2:0;case 'weather':return round<9?1:-1;case 'insurance':return g.insured?-1:2;case 'hourglass':return 10;default:return -1;}
}
function run(seed,{examId='han-radical',style='balanced',policy='expert',deck,drawCount=6,eventsEnabled=true,daily=false,masked=null}={}){const g=new Game(seed,{examId,deck:deck||recommended(examId,style,drawCount),eventsEnabled,daily});g.mulligan(g.hand.filter(c=>policy==='random'?g.random()<.5:c.cost>2||(!material(c)&&!c.draw)).map(c=>c.uid));let guard=0;
 while(g.phase!=='finished'&&guard++<20){for(let n=0;n<50;n++){while(g.pending){const p=g.pending;g.resolve(p.kind==='discard'?(policy==='random'?shuffle(p.options,g.random):p.options.slice().sort((a,b)=>value(g,a)-value(g,b))).slice(0,p.take).map(c=>c.uid):['look','turn'].includes(p.kind)?(policy==='random'?shuffle(p.options,g.random):p.options.slice().sort((a,b)=>value(g,b)-value(g,a))).slice(0,p.kind==='turn'?p.take:1).map(c=>c.uid):p.options.filter(c=>value(g,c)<3).map(c=>c.uid));}let opts=g.hand.filter(c=>c.kind!==masked&&g.quote(c).ok);if(!opts.length)break;let c=policy==='random'?opts[Math.floor(g.random()*opts.length)]:opts.sort((a,b)=>value(g,b)-value(g,a))[0];if(policy!=='random'&&value(g,c)<=0)break;const target=g.hand.filter(x=>material(x)&&x.uid!==c.uid&&(c.kind!=='upgrade'||x.mode==='answer')).sort((a,b)=>value(g,b)-value(g,a))[0];const result=g.play(c.uid,{leaf:policy==='random'?g.spec.leaves[Math.floor(g.random()*g.spec.leaves.length)]:(material(c)&&!c.leaf?g.bestLeaf(c):g.weakest()),target:target?.uid});if(!result.ok)break;}while(g.pending)g.resolve(['look','turn','discard'].includes(g.pending.kind)?g.pending.options.slice(0,g.pending.take||1).map(c=>c.uid):[]);g.endTurn();}return g;}
const references=[['balanced','均衡派','balanced',5],['answer','教材派','answer',4],['precision','补弱派','precision',5],['ramp','加速派','ramp',5],['random','随手派','balanced',5]];
root.Challenge15={Game,defs,card,pool,validate,deckSize,maxCopy,deckStats,recommended,run,value,material,leafName,rarity,drawKinds,events,challengeExams,dateKey,dailySeed,references,shuffle};
})(globalThis);
