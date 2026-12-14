/* 由 v10-ui.js + v12-ui.js 合并（普通模式界面小功能），顺序不变 */
(()=>{'use strict';const stage=document.getElementById('stage'),values=new Map();if(!stage)return;const syncMotion=()=>{const off=stage.classList.contains('motion-off');document.body.classList.toggle('ui-motion-off',off);if(off)for(const a of document.getAnimations())a.cancel();};new MutationObserver(syncMotion).observe(stage,{attributes:true,attributeFilter:['class']});syncMotion();const update=()=>{for(const el of document.querySelectorAll('#coins,#spent,#remaining,#round,#apMeter')){const text=el.textContent,old=values.get(el.id);if(old!==undefined&&old!==text&&!stage.classList.contains('motion-off')&&!matchMedia('(prefers-reduced-motion:reduce)').matches)el.animate([{opacity:.35,transform:'translateY(-4px)'},{opacity:1,transform:'translateY(0)'}],{duration:200,easing:'ease-out'});values.set(el.id,text);}};new MutationObserver(update).observe(document.querySelector('header'),{subtree:true,childList:true,characterData:true});update();})();
;
(()=>{'use strict';
const defs={action:['行动值','每回合 3 点，出牌要花，最多攒 5 点。'],familiarity:['熟悉度','来自最近一次测试。教过不等于会了，学完再测。'],hand:['手牌','没出的牌留到下回合。最多留 7 张，多了先拖到弃牌区。'],specialty:['专精','这一类教满 30 道，之后每张多教两成。']};
for(const [id,[name,how]]of Object.entries(defs))CourseRules.cards[id]={id,name,tip:how,what:how,how,example:{prompt:'查看提示',answer:'继续比赛'}};
for(const [kind,d]of Object.entries(window.DirectionalChallenge?.definitions||{}))CourseRules.cards['reality-'+kind]={id:'reality-'+kind,name:'现实里',tip:d[3].replaceAll('数据质量','讲题质量'),what:d[3],how:kind==='detail'?'让老师讲得更细。':d[2].replaceAll('学习次数','讲解'),example:{prompt:'这张牌做什么',answer:d[0]}};
const band=text=>{if(!text||text.includes('？')||text.includes('未测'))return 'unknown';const m=text.match(/(\d+)%/);return !m?'unknown':+m[1]<40?'low':+m[1]<70?'mid':+m[1]<90?'high':'bright';};
let queued=false;function update(){queued=false;for(const [sel,id]of [['#apMeter','action'],['#handCount','hand'],['.specialty','specialty'],['#familiarBar h2','familiarity'],['#notebook .panel-head h1','familiarity']])for(const el of document.querySelectorAll(sel))el.dataset.rule=id;
for(const el of document.querySelectorAll('.note,.study-row,.card-familiarity'))el.dataset.familiarity=band(el.matches('.note')?el.querySelector('b')?.textContent:el.matches('.study-row')?el.querySelector('.familiarity')?.textContent:el.textContent);
const event=document.getElementById('event');if(event){const a=document.getElementById('auditRecord');try{const g=JSON.parse(a.textContent);event.classList.toggle('bad',['mistake','tired','scope','silent'].includes(g.log.filter(x=>x.type==='round').at(-1)?.event?.id));}catch{}}
}
new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(update);}}).observe(document.getElementById('stage'),{childList:true,subtree:true});update();
})();

