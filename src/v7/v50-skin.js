/* v50 普通模式对局页新皮。
   旧的工具条、学习记录表格都还在页面里（被 CSS 藏起来），这里只读它们的内容、替玩家按它们的按钮，
   所以金币、时间、熟悉度、考试的规则和计算完全不变。 */
(()=>{'use strict';
const $=id=>document.getElementById(id),stage=$('stage');if(!stage||!$('studyRows')||!$('toolbar'))return;
document.body.classList.add('v50');
const escx=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const exLine=id=>{const e=window.CourseRules&&window.CourseRules.cards&&window.CourseRules.cards[id]&&window.CourseRules.cards[id].example;if(!e||!e.prompt)return '';let q=String(e.prompt).replace(/\s+/g,' ');if(q.length>15)q=q.slice(0,14)+'…';let a=String(e.answer);if(a.length>9)a=a.slice(0,8)+'…';return '<div class="ex">例：'+escx(q)+' → <b>'+escx(a)+'</b></div>'};
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const press=id=>{const b=typeof id==='string'?$(id):id;if(b&&!b.disabled)b.click();return !!b&&!b.disabled};
const BABY={deepseek:'小鲸鱼',gpt:'小龙蛋',claude:'小橙块',gemini:'小猫',grok:'小蝙蝠',kimi:'小月兔',glm:'小狐狸',qwen:'小孔雀'};const PET='<img class="v50-babyimg" id="v50Baby" alt=""><span class="v50-moodmark" id="v50MoodMark"></span>';
// —— 搭新层 ——
const L=el('div','v50-layer');
L.innerHTML=`<div class="v50-exam stk"><i>考</i><b id="v50Exam">考试</b><button id="v50ChangeExam" type="button">换考试</button></div>
<div class="v50-track stk"><div class="line"><b id="v50Line" style="width:0"></b></div>
 <div class="v50-st on" style="left:46px" data-st="start">✿<u>开学</u></div><div class="v50-st" style="left:calc(46px + (100% - 92px) / 3)" data-st="quiz">✎<u>小测</u></div><div class="v50-st" style="left:calc(46px + (100% - 92px) * 2 / 3)" data-st="mock">☆<u>模拟考</u></div><div class="v50-st" style="left:calc(100% - 46px)" data-st="final">♛<u>期末</u></div></div>
<div class="v50-res"><div class="v50-pill stk" id="v50CoinBox"><span>已花</span><b id="v50Coins">0</b><span>币</span></div><div class="v50-pill t stk"><i>时</i><b id="v50Time">0</b><small id="v50TimeUnit">分钟</small></div>
 <button class="v50-round stk" id="v50Board" type="button" title="排行榜">♛</button><button class="v50-round stk" id="v50Menu" type="button" title="更多">≡</button></div>
<div class="v50-advice stk" id="v50Advice" hidden><span class="who" id="v50Who">老师</span><div id="v50AdviceText"></div><div class="v50-quick"><button class="go" id="v50Follow" type="button">听老师的 ♪</button><button id="v50Self" type="button">我自己选</button></div><span class="tail"></span></div>
<div class="v50-pet" id="v50Pet">${PET}<br><span class="v50-tag stk"><span id="v50BabyName">小模型</span><button type="button" id="v50BabySwap" title="换一个小模型">换</button> <em id="v50Lv">Lv.1</em><small id="v50Count">还没开始学</small></span><br><button type="button" class="v50-ask stk" id="v50Ask">✦ 问问它</button></div>
<div class="v50-skills" id="v50Skills"></div>
<div class="v50-tip stk" id="v50Tip">点一张牌，老师马上开始教 ♪</div>
<button class="v50-skip stk" id="v50Skip" type="button">⏩ 跳过动画</button>
<div class="v50-hand" id="v50Hand"></div>
<div class="v50-deck"><button class="v50-mini stk" id="v50Back" type="button">← 选模式</button><button class="v50-mini stk" id="v50Notes" type="button">📖 学习记录</button><button class="v50-mini stk" id="v50Speed" type="button">⏩ 1× 速度</button><button class="v50-mini stk" id="v50Shuffle" type="button">🔄 换一批牌</button></div>
<div class="v50-tests"><button class="v50-seal stk" id="v50Quiz" type="button"><i>测</i><span>小测<small>随时摸底</small></span></button><button class="v50-seal stk" id="v50Mock" type="button"><i>模</i><span>模拟考<small>按期末出题</small></span></button><button class="v50-seal final stk" id="v50Final" type="button"><i>末</i><span>期末考试<small>成绩上榜</small></span></button></div>
<button class="v50-notes-close stk" id="v50NotesClose" type="button">×</button>`;
stage.append(L);
// —— 按钮：都转给旧按钮 ——
$('v50BabySwap').onclick=()=>window.V50Baby?.open();$('v50ChangeExam').onclick=()=>press('chooseExamMenu');$('v50Board').onclick=()=>press('boardToggle');$('v50Menu').onclick=()=>press('menuToggle');
$('v50Back').onclick=()=>{location.href='modes.html'};$('v50Ask').onclick=e=>{e.stopPropagation();setTimeout(()=>{const m=document.querySelector('.particle-model:not(.intro-model)');if(m)m.click();setTimeout(()=>{const c=$('v20Chat'),b=$('v50Baby');if(c&&!c.hidden&&b){const r=b.getBoundingClientRect(),w=c.offsetWidth||420;c.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left-w-16))+'px';c.style.top=Math.max(10,r.top)+'px'}},60)},30)};$('v50Skip').onclick=()=>press('skipAnim');
$('repairReport')?.addEventListener('click',()=>setTimeout(()=>press('learnPlan'),0));/* v56f：成绩单上的「马上补」也直接开始教 */
{/* v56h：小模型的名牌和「问问它」平时收起，点一下小模型才弹出来，8 秒后或点别处自动收起 */const pet=$('v50Pet'),img=$('v50Baby');let tm=0;const close=()=>pet.classList.remove('v56-pet-open');if(img){img.title='点我：看它学了多少、换小模型、问问它';img.addEventListener('click',e=>{e.stopPropagation();pet.classList.toggle('v56-pet-open');clearTimeout(tm);if(pet.classList.contains('v56-pet-open'))tm=setTimeout(close,8000)})}document.addEventListener('click',e=>{if(!pet.contains(e.target))close()})}
$('v50Notes').onclick=()=>document.body.classList.toggle('v50-notes');$('v50NotesClose').onclick=()=>document.body.classList.remove('v50-notes');
const skipOn=()=>/恢复/.test($('skipAnim')?.textContent||'');
$('v50Speed').onclick=()=>{const bs=[...document.querySelectorAll('#speeds [data-speed]')];if(!bs.length)return;const i=bs.findIndex(b=>b.classList.contains('sel'));/* v56f：1× → 2× → 4× → 跳过动画 → 1× */if(skipOn()){$('skipAnim')?.click();bs[0].click()}else if(i===bs.length-1)$('skipAnim')?.click();else bs[i+1].click();tick(true)};
const done=new Set();const mark=k=>{done.add(k);tick(true)};
$('v50Quiz').onclick=()=>openQuiz();$('v50Mock').onclick=()=>{if(press('mockExam'))mark('mock')};$('v50Final').onclick=()=>{if(press('finalExam'))mark('final')};
for(const [id,k] of [['quizExam','quiz'],['mockExam','mock'],['finalExam','final']])$(id)?.addEventListener('click',()=>done.add(k));
let shuffle=0,dealing=false;$('v50Shuffle').onclick=()=>{if(dealing||busy())return;dealing=true;const old=[...$('v50Hand').children];old.forEach((c,i)=>{c.style.animationDelay=(i*40)+'ms';c.classList.add('leave')});setTimeout(()=>{shuffle++;sig='';dealing=false;tick('deal');const t=el('div','v50-dealt','🔄 换了一批牌');L.append(t);setTimeout(()=>t.remove(),1700)},old.length?320:0)};
let adviceOff='';$('v50Self').onclick=()=>{adviceOff=adviceKey;$('v50Advice').hidden=true;openPicker()};
// —— 读旧页面的状态 ——
function leaves(){const ids=window.NormalChatBridge?.session?.spec?.leaves;return [...document.querySelectorAll('#studyRows .study-row[data-leaf-row]')].filter(r=>ids?ids.includes(r.dataset.leafRow):!r.closest('.other-content')&&r.closest('details.direction-group[open]')).map(r=>{const fam=r.querySelector('.familiarity')?.textContent||'',m=fam.match(/(\d+)%/),taught=+(r.querySelector('small')?.textContent.match(/教过\s*(\d+)/)?.[1]||0);return {id:r.dataset.leafRow,row:r,name:r.querySelector('.rule-name')?.textContent.trim()||r.dataset.leafRow,fam:m?+m[1]:null,stale:/重测/.test(fam),taught}})}
const busy=()=>!!$('addPlan')?.disabled&&!!$('quizExam')?.disabled&&!!$('finalExam')?.disabled;
const num=t=>Number(String(t||'').replace(/[^\d.]/g,''))||0;
function quote(leaf,count,mode){ // 选好学习点/题数/教法后读旧页面算出的花费
 if(!pick(leaf,count,mode))return null;const t=$('addPlan')?.querySelector('small')?.textContent||'';const c=t.match(/(\d+)\s*币/),mi=t.replace(/^.*币\s*·\s*/,'');return c?{coins:+c[1],time:mi.trim()}:null}
function pick(leaf,count,mode){const row=leaf&&document.querySelector('#studyRows [data-leaf-row="'+leaf.id+'"]');if(!row||$('addPlan')?.disabled)return false;row.click();const q=document.querySelector('#quantities [data-count="'+count+'"]');if(q)q.click();else{const i=$('countInput');if(i){i.value=count;i.dispatchEvent(new Event('input'))}}document.querySelector('#modes [data-mode="'+mode+'"]')?.click();return true}
let building=false;
function runTeach(id,count,mode){building=true;try{if(!pick({id},count,mode))return;const n=+($('cartToggle')?.querySelector('b')?.textContent||0);if(n>0)$('clearCart')?.click();press('addPlan');press('learnPlan')}finally{building=false}}
function teach(card,opt){if(busy()||building)return;if(card.kind==='custom'){openPicker();return}if(card.kind==='repair'){fly(card.el,()=>{if(press('repairMenu'))press('learnPlan')});return}/* v56f：补基础原来只放进待教清单，看起来没反应；现在点了就马上教 */if(!opt)return;fly(card.el,()=>runTeach(card.leaf,opt.count,opt.mode))}
function fly(cardEl,then){if(!cardEl){then();return}const pet=$('v50Pet').getBoundingClientRect(),r=cardEl.getBoundingClientRect(),sc=stage.getBoundingClientRect().width/1920||1;cardEl.style.setProperty('--gx',((pet.left+pet.width/2)-(r.left+r.width/2))/sc+'px');cardEl.style.setProperty('--gy',((pet.top+pet.height/2)-(r.top+r.height/2))/sc+'px');{/* v56f：原牌不动，飞过去的是一张复制品 */const host=cardEl.offsetParent||cardEl.parentElement,g=cardEl.cloneNode(true);g.removeAttribute('id');g.classList.remove('deal','pick');g.style.cssText+=';position:absolute;margin:0;left:'+cardEl.offsetLeft+'px;top:'+cardEl.offsetTop+'px;width:'+cardEl.offsetWidth+'px;height:'+cardEl.offsetHeight+'px;pointer-events:none';g.style.setProperty('--gx',cardEl.style.getPropertyValue('--gx'));g.style.setProperty('--gy',cardEl.style.getPropertyValue('--gy'));host.append(g);g.classList.add('go');cardEl.classList.add('v56-sent');setTimeout(()=>{g.remove();cardEl.classList.remove('v56-sent')},reduced()?0:700)}setTimeout(then,reduced()?0:450)}
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches||document.querySelector('#speeds [data-speed="4"].sel');
// —— 生成手牌：每个学习点一张牌，牌上两种教法；老师建议补的基础单独一张；最后一张是"自己选" ——
let lastCards=[];const PER=4;
function repairText(){const b=$('repairReport');if(!b||b.hidden||$('repairMenu')?.disabled)return '';const t=(b.textContent||'').replace(/^[^补]*补[:：]\s*/,'').trim();return /×\s*\d+/.test(t)?t:''}
function makeCards(ls){const cards=[];if(!ls.length)return cards;const order=[...ls]/* v56f：顺序固定，教完不重排 */,pages=Math.max(1,Math.ceil(order.length/PER)),pg=shuffle%pages;$('v50Shuffle').hidden=pages<2;
 for(const leaf of order.slice(pg*PER,pg*PER+PER))cards.push({kind:'leaf',leaf:leaf.id,name:leaf.name,fam:leaf.fam,taught:leaf.taught,opts:[{mode:'process',count:5,label:'讲透 ×5',icon:'✿'},{mode:'answer',count:10,label:'刷题 ×10',icon:'✎'}]});
 const rt=repairText();if(rt)cards.push({kind:'repair',name:rt});cards.push({kind:'custom'});
 building=true;try{for(const c of cards)if(c.kind==='leaf')for(const o of c.opts){const q=quote({id:c.leaf},o.count,o.mode);o.cost=q?q.coins:'?'}}finally{building=false}
 return cards}
function advice(ls){if(!ls.length)return null;
 {const tn=document.body.classList.contains('v50-tutorial')&&document.querySelector('.next')?.id;
  if(tn==='learnPlan')return {key:'tutL',text:'老师把第一课排好啦～<br>点「听老师的」，让小模型学起来！',learn:true};
  if(tn==='quizExam')return {key:'tutQ',text:'学完要<b>小测</b>一下，<br>看它学会没有～',exam:'v50Quiz'};
  if(tn==='mockExam')return {key:'tutM',text:'再来一次<b>模拟考</b>，<br>看整场的真实进步！',exam:'v50Mock'};
  if(tn==='finalExam')return {key:'tutF',text:'准备好了，就去<b>期末考试</b>吧！',exam:'v50Final'}}const taught=ls.reduce((n,x)=>n+x.taught,0),tested=ls.filter(x=>x.fam!=null),weak=[...tested].sort((a,b)=>a.fam-b.fam)[0];
 if(!taught)return {key:'start',text:'先从「<b>'+esc(ls[0].name)+'</b>」开始吧！<br>讲透方法，它学得最快～',leaf:ls[0].id,kind:'process'};
 if(!tested.length||tested.every(x=>x.stale))return {key:'test'+taught,text:'已经教了 <b>'+taught+'</b> 道啦～<br>先小测一下，看看它学会没有？',exam:'v50Quiz'};
 if(weak&&weak.fam<70)return {key:'weak'+weak.id+weak.fam,text:'「'+esc(weak.name)+'」才 <b>'+weak.fam+'%</b>，<br>先补补它吧！',leaf:weak.id,kind:weak.fam<40?'process':'answer'};
 const untested=ls.find(x=>x.fam==null);if(untested)return {key:'un'+untested.id,text:'「'+esc(untested.name)+'」还没教呢，<br>补上它，期末更稳～',leaf:untested.id,kind:'process'};
 return {key:'final'+tested.map(x=>x.fam).join(),text:'都挺熟了 <b>✓</b><br>去考期末，冲排行榜吧！',exam:'v50Final'}}
let dealMode=true,sig='',adviceKey='',rec=null,lastTaught=null,lastFam=new Map();
function render(ls){const cards=makeCards(ls),a=advice(ls);{const tgt=(a&&a.leaf&&ls.find(x=>x.id===a.leaf))||[...ls].sort((x,y)=>y.taught-x.taught)[0];if(tgt){building=true;try{document.querySelector('#studyRows [data-leaf-row="'+tgt.id+'"]')?.click()}finally{building=false}tgtId=tgt.id;$('v50Quiz').querySelector('span').innerHTML='小测<small>考：'+esc(tgt.name)+' · 可换题</small>'}}document.querySelectorAll('.v50-seal').forEach(x=>x.classList.toggle('pulse',!!(a&&a.exam&&x.id===a.exam)));rec=a;adviceKey=a?.key||'';const H=$('v50Hand');H.innerHTML='';lastCards=cards;
 H.dataset.cards=cards.length;
 cards.forEach((c,i)=>{const cls=c.kind==='leaf'?(c.fam==null?'a':c.fam<60?'q':'t'):c.kind==='repair'?'q':'c',b=el('div','v50-card '+cls);
  if(c.kind==='leaf'){const isRec=!!(a&&!a.exam&&c.leaf===a.leaf);if(isRec)b.classList.add('pick');
   b.innerHTML=(isRec?'<span class="rec">老师推荐</span>':'')+'<div class="top">'+'<span>'+(c.fam==null?'？':c.fam+'<small>%</small>')+'</span>'+'</div><div class="ti" data-rule="'+esc(c.leaf)+'">'+esc(c.name)+'</div>'+exLine(c.leaf)+'<div class="tm">'+(c.fam==null?(c.taught?'教过 '+c.taught+' 道 · 还没测':'还没教'):'教过 '+c.taught+' 道')+'</div><div class="ops">'+c.opts.map((o,k)=>'<button type="button" data-k="'+k+'" class="'+(isRec&&o.mode===a.kind?'hot':'')+'"><span>'+o.icon+' '+o.label+'</span><i>'+esc(o.cost)+' 币</i></button>').join('')+'</div>';
   b.querySelectorAll('.ops button').forEach(x=>x.onclick=()=>teach(c,c.opts[+x.dataset.k]))}
  else if(c.kind==='repair'){b.innerHTML='<span class="rec">小测建议</span><div class="top">♥</div><div class="ti">补基础</div><div class="tx" title="按最近一次小测的错题推荐；再测一次，推荐会跟着变"><b>'+esc(c.name).replace(/\s*×\s*(\d+)\s*/,'</b><br>教 $1 道 · ')+'</div><div class="ops"><button type="button" class="hot" title="按最近一次小测的错题推荐；再测一次，推荐会跟着变"><span>马上教这批</span></button></div>';b.querySelector('.ops button').onclick=()=>teach(c)}
  else{b.innerHTML='<div class="top">＋</div><div class="ti">自己选</div><div class="tx">任选学习点<br>题数、教法自己定</div><div class="ops"><button type="button"><span>打开</span></button></div>';b.querySelector('.ops button').onclick=()=>teach(c)}
  c.el=b;if(dealMode){b.classList.add('deal');b.style.animationDelay=(i*80)+'ms';b.addEventListener('animationend',()=>{b.classList.remove('deal');b.style.animationDelay=''},{once:true})}H.append(b)});dealMode=false;
 const S=$('v50Skills');S.dataset.count=ls.length;S.setAttribute('aria-label','本场 '+ls.length+' 个学习点的掌握度');S.innerHTML=[...ls].sort((x,y)=>(x.fam??101)-(y.fam??101)) .map(x=>'<div class="v50-sk stk '+(x.fam==null?'none':x.fam<60?'low':'')+'"><em>'+esc(x.name)+'</em><div class="bar"><b style="width:'+(x.fam??(x.taught?8:0))+'%"></b></div><u>'+(x.fam==null?'没测':x.fam+'%')+'</u></div>').join('');
 const adv=$('v50Advice');if(a&&a.key!==adviceOff){$('v50AdviceText').innerHTML=a.text;adv.hidden=false}else adv.hidden=true;
 $('v50Follow').onclick=()=>{if(!rec)return;if(rec.learn){press('learnPlan');return}if(rec.exam){if(rec.exam==='v50Quiz'&&tgtId)runQuiz(tgtId);else $(rec.exam).click();return}const c=lastCards.find(x=>x.kind==='leaf'&&x.leaf===rec.leaf);if(c)teach(c,c.opts.find(o=>o.mode===rec.kind)||c.opts[0]);else runTeach(rec.leaf,rec.kind==='answer'?10:5,rec.kind)}}
let mood='';
const MOODIMG={great:'-happy',bad:'-sad',think:'-think',ok:''};function babyImg(){const img=$('v50Baby');if(!img||!img.dataset.k)return;const u='../../assets/chars/babies/'+img.dataset.k+(MOODIMG[mood]||'')+'.png';if(img.getAttribute('src')!==u){img.onerror=()=>{img.onerror=null;img.src='../../assets/chars/babies/'+img.dataset.k+'.png'};img.src=u}}
function setMood(m){if(m===mood){babyImg();return}mood=m;const p=$('v50Pet');p.classList.remove('mood-ok','mood-great','mood-bad','mood-think');p.classList.add('mood-'+m);$('v50MoodMark').textContent={great:'✦',bad:'💧',think:'…',ok:''}[m]||'';babyImg()}
function pet(ls){{const t=ls.filter(x=>x.fam!=null&&!x.stale),avg=t.length?t.reduce((n,x)=>n+x.fam,0)/t.length:null;setMood(busy()?'think':avg==null?'ok':avg>=80?'great':avg<40?'bad':'ok')}const taught=[...document.querySelectorAll('#studyRows .study-row[data-leaf-row] small')].reduce((n,x)=>n+(+(x.textContent.match(/教过\s*(\d+)/)?.[1]||0)),0);document.body.classList.toggle('v50-fresh',!taught);$('v50Lv').textContent='';$('v50Count').textContent=taught?'已经学了 '+taught+' 道':'还没开始学';
 if(lastTaught>0&&taught===0){done.clear();lastFam.clear();adviceOff='';shuffle=0;dealMode=true;sig=''}
 if(lastTaught!=null&&taught>lastTaught)pop('+'+(taught-lastTaught)+' 道','',145,100);for(const x of ls){const f=lastFam.get(x.id);if(x.fam!=null&&f!=null&&x.fam!==f)pop(x.name.slice(0,6)+' '+(x.fam>f?'+':'')+(x.fam-f)+'%',x.fam>f?'g':'r',290,160);lastFam.set(x.id,x.fam)}
 if(lastTaught!=null&&taught>lastTaught){const p=$('v50Pet');p.classList.remove('yay');void p.offsetWidth;p.classList.add('yay')}lastTaught=taught}
function pop(text,cls,x,y){const f=el('span','v50-fly '+cls,esc(text));f.style.left=x+'px';f.style.top=y+'px';$('v50Pet').append(f);setTimeout(()=>f.remove(),2300)}
// —— 镜像金币、时间、考试名、按钮可用状态 ——
let lastCoins=null;
function mirror(){$('v50Exam').textContent=($('examName')?.textContent||'').replace(/^.*?·\s*/,'')||'考试';const coins=num($('spent')?.textContent);if(lastCoins!=null&&coins!==lastCoins){const b=$('v50CoinBox');b.classList.remove('bump');void b.offsetWidth;b.classList.add('bump')}lastCoins=coins;$('v50Coins').textContent=coins;
 const tt=($('remaining')?.textContent||'').replace(/^已用\s*/,''),m=tt.match(/^([\d.]+)\s*(\D*)$/);if(m){$('v50Time').textContent=m[1];$('v50TimeUnit').textContent=m[2]||'分钟'}else{$('v50Time').textContent=tt||'0';$('v50TimeUnit').textContent=''}
 for(const [a,b] of [['v50Quiz','quizExam'],['v50Mock','mockExam'],['v50Final','finalExam']]){const o=$(b);if(!o)continue;$(a).disabled=o.disabled;if(a==='v50Quiz')continue;$(a).querySelector('small').textContent=(o.textContent.match(/(\d+)\s*币/)?.[1]||(b==='quizExam'?o.textContent.match(/\d+/)?.[0]:''))?(o.textContent.match(/(\d+)\s*币/)?(o.textContent.match(/(\d+)\s*币/)[1]+' 币 · '):'')+(b==='quizExam'?'随时摸底':b==='mockExam'?'按期末出题':'成绩上榜'):''}
 {const tt=$('v50Tip'),g=($('guide')?.textContent||'').trim();if(tt)tt.textContent=document.body.classList.contains('v50-tutorial')&&g?'教学 · '+g:'点一张牌，老师马上开始教 ♪'}const sel=document.querySelector('#speeds [data-speed].sel');{const sk=/恢复/.test($('skipAnim')?.textContent||'');$('v50Speed').textContent=sk?'⏭ 跳过动画':'⏩ '+(sel?sel.dataset.speed:'1')+'× 速度';$('v50Speed').title='点一下换：1× → 2× → 4× → 跳过动画';$('v50Skip').textContent=sk?'▶ 恢复动画':'⏩ 跳过动画'}
 const order=['start','quiz','mock','final'];let hi=0;order.forEach((k,i)=>{const on=k==='start'||done.has(k);L.querySelector('[data-st="'+k+'"]').classList.toggle('on',on);if(on)hi=i});$('v50Line').style.width=(hi/3*100)+'%';
 const src=($('teacherImage')?.getAttribute('src')||'').toLowerCase(),NM={deepseek:'DeepSeek',gpt:'GPT',claude:'Claude',grok:'Grok',gemini:'Gemini',kimi:'Kimi',glm:'GLM',qwen:'Qwen'},k=Object.keys(NM).find(x=>src.includes(x));$('v50Who').textContent=(k?NM[k]+' ':'')+'老师';const bk=window.V50Baby?window.V50Baby.get(k||'deepseek'):(k||'deepseek'),img=$('v50Baby');if(img&&img.dataset.k!==bk){img.dataset.k=bk;babyImg();$('v50BabyName').textContent=BABY[bk]||'小模型'}}
// —— 自己选：任选学习点（包括不在考试范围里的基础）、题数、教法 ——
const Q=el('div','v50-picker v50-quizpick stk');Q.hidden=true;L.append(Q);let qsel='',tgtId='';
function rowInfo(id){const r=document.querySelector('#studyRows [data-leaf-row="'+id+'"]');if(!r)return {fam:null,taught:0};const m=(r.querySelector('.familiarity')?.textContent||'').match(/(\d+)%/);return {fam:m?+m[1]:null,taught:+(r.querySelector('small')?.textContent.match(/教过\s*(\d+)/)?.[1]||0)}}
function runQuiz(id){building=true;try{document.querySelector('#studyRows [data-leaf-row="'+id+'"]')?.click()}finally{building=false}Q.hidden=true;if(press('quizExam'))mark('quiz')}
function openQuiz(){if(busy())return;const all=allLeaves(),chip=x=>{const i=rowInfo(x.id);return '<button type="button" class="chip" data-rule="'+esc(x.id)+'" data-q="'+esc(x.id)+'">'+esc(x.name)+' <i>'+(i.fam!=null?i.fam+'%':(i.taught?'没测':'没教'))+'</i></button>'},mine=all.filter(x=>!x.other),oth=all.filter(x=>x.other&&rowInfo(x.id).taught>0);if(!all.some(x=>x.id===qsel))qsel=tgtId||mine[0]?.id||'';
 Q.innerHTML='<button type="button" class="x" data-x>×</button><h3>想测哪一项？</h3><p class="hint">小测只考你点的这一项（几道题），测完它的熟悉度会更新。</p><h4>本场考试</h4><div class="row">'+mine.map(chip).join('')+'</div>'+(oth.length?'<h4>教过的其他基础</h4><div class="row">'+oth.map(chip).join('')+'</div>':'')+'<div class="foot"><span></span><button type="button" class="go" data-go>开始小测 ✎</button></div>';Q.hidden=false;P.hidden=true;for(const b of Q.querySelectorAll('[data-q]'))b.classList.toggle('on',b.dataset.q===qsel)}
Q.onclick=e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.x!==undefined){Q.hidden=true;return}if(t.dataset.q){qsel=t.dataset.q;for(const b of Q.querySelectorAll('[data-q]'))b.classList.toggle('on',b.dataset.q===qsel);return}if(t.dataset.go!==undefined&&qsel)runQuiz(qsel)};
const P=el('div','v50-picker stk');P.hidden=true;L.append(P);let psel={id:'',mode:'process',count:5};
function allLeaves(){return [...document.querySelectorAll('#studyRows .study-row[data-leaf-row]')].map(r=>({id:r.dataset.leafRow,name:r.querySelector('.rule-name')?.textContent.trim()||r.dataset.leafRow,other:!!r.closest('.other-content'),group:(r.closest('details.direction-group')?.querySelector('summary')?.childNodes[0]?.textContent||'').trim(),cat:(((window.DirectionalEngine||{}).catalog||{}).leaves||[]).find(l=>l.id===r.dataset.leafRow)?.category||''}))}
function openPicker(){if(busy())return;const all=allLeaves(),mine=all.filter(x=>!x.other),others=all.filter(x=>x.other),groups=new Map();for(const x of others){if(!groups.has(x.group))groups.set(x.group,[]);groups.get(x.group).push(x)}
 if(!all.some(x=>x.id===psel.id))psel.id=(rec&&rec.leaf)||mine[0]?.id||all[0]?.id||'';const chip=x=>'<button type="button" class="chip" data-rule="'+esc(x.id)+'" data-leaf="'+esc(x.id)+'">'+esc(x.name)+'</button>';const cats=new Set(mine.map(x=>x.cat)),basics=others.filter(x=>/-(facts|table|one|basis)$/.test(x.id)).slice(0,8),gl=[...groups].map(([g,xs])=>({g,xs,rel:xs.some(x=>cats.has(x.cat))})).sort((a,b)=>b.rel-a.rel);
 P.innerHTML='<button type="button" class="x" data-x>×</button><h3>自己选：教什么、怎么教</h3><h4>本场考试</h4><div class="row">'+mine.map(chip).join('')+'</div>'+(basics.length?'<h4>先打底：记住这些，什么题都更稳</h4><div class="row">'+basics.map(x=>chip({...x,name:(x.group?x.group+'·':'')+x.name})).join('')+'</div>':'')+(groups.size?'<h4>其他基础（这场不考，但能给它打底）</h4><div class="others">'+gl.map(o=>'<div class="row"><em>'+(o.rel?'★ ':'')+esc(o.g)+'</em>'+o.xs.map(chip).join('')+'</div>').join('')+'</div>':'')+
  '<div class="opts"><div><h4>怎么教</h4><button type="button" class="chip" data-mode="process">✿ 讲解题过程</button><button type="button" class="chip" data-mode="answer">✎ 只给答案</button></div><div><h4>教几道</h4>'+[5,10,20].map(n=>'<button type="button" class="chip" data-count="'+n+'">'+n+' 道</button>').join('')+'<label class="cnt">自己定 <input id="v50Cnt" type="number" min="1" max="100" placeholder="1–100"> 道</label></div></div><div class="foot"><span id="v50PQ"></span><button type="button" class="go" data-go>开始教 ♪</button></div>';
 P.hidden=false;paintPicker()}
function paintPicker(){for(const b of P.querySelectorAll('[data-leaf]'))b.classList.toggle('on',b.dataset.leaf===psel.id);for(const b of P.querySelectorAll('[data-mode]'))b.classList.toggle('on',b.dataset.mode===psel.mode);for(const b of P.querySelectorAll('[data-count]'))b.classList.toggle('on',+b.dataset.count===psel.count);{const ci=P.querySelector('#v50Cnt');if(ci&&document.activeElement!==ci)ci.value=[5,10,20].includes(psel.count)?'':psel.count}
 let q=null;building=true;try{q=quote({id:psel.id},psel.count,psel.mode)}finally{building=false}const o=P.querySelector('#v50PQ');if(o)o.textContent=q?'要花 '+q.coins+' 币 · '+q.time:'';}
P.oninput=e=>{if(e.target.id==='v50Cnt'){const n=Math.max(1,Math.min(100,Math.floor(+e.target.value)||0));if(n){psel.count=n;paintPicker()}}};
P.onclick=e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.x!==undefined){P.hidden=true;return}if(t.dataset.leaf){psel.id=t.dataset.leaf;paintPicker();return}if(t.dataset.mode){psel.mode=t.dataset.mode;paintPicker();return}if(t.dataset.count){psel.count=+t.dataset.count;paintPicker();return}if(t.dataset.go!==undefined){P.hidden=true;runTeach(psel.id,psel.count,psel.mode)}};
// —— 主循环 ——
function tick(force){{const nb=$('v45NativeBar');if(nb&&nb.parentElement!==L)L.append(nb)}const off=false;document.body.classList.toggle('v50-off',off);document.body.classList.toggle('v50-tutorial',!!$('trainingBanner')&&!$('trainingBanner').hidden);
 const covered=['intro','examChooser','testReport','leaderboard','concept','tutorialComplete','confirm'].some(id=>$(id)&&!$(id).hidden);document.body.classList.toggle('v50-covered',covered);
 const b=busy();if(b||covered){P.hidden=true;Q.hidden=true}document.body.classList.toggle('v50-busy',b);document.body.classList.toggle('v50-lesson',!!$('lesson')&&!$('lesson').hidden);
 mirror();if(building)return;const ls=leaves(),s=ls.map(x=>x.id+':'+x.fam+':'+x.taught+':'+x.stale).join('|')+'#'+b+'#'+shuffle+'#'+(document.querySelector('.next')?.id||'')+'#'+($('examName')?.textContent||'')+'#'+repairText();pet(ls);
 if(force==='deal')dealMode=true;if(force===true||force==='deal'||s!==sig){sig=s;if(b){for(const c of $('v50Hand').children)c.disabled=true}else render(ls)}}
{const img=$('teacherImage');const fix=()=>{const v=img?.getAttribute('src')||'';if(v.includes('-portrait.png'))img.setAttribute('src',v.split('-portrait.png')[0]+'-smile.png')};if(img){new MutationObserver(fix).observe(img,{attributes:true,attributeFilter:['src']});fix()}}
setInterval(tick,500);tick(true);
// 老师名字：teachers.js 选中的老师写在立绘 alt 里时取出来
})();
