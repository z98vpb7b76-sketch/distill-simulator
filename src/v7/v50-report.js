/* v50 成绩页 + 排行榜：分数从 0 跳到最终分、盖章、小团子按成绩换表情、考得好撒彩带。内容仍由旧逻辑填。 */
(()=>{'use strict';
const $=id=>document.getElementById(id);if(!$('testReport'))return;
const pet=mood=>{const src=(document.getElementById('teacherImage')?.getAttribute('src')||'').toLowerCase();let k=['deepseek','gpt','claude','gemini','grok','kimi','glm','qwen'].find(x=>src.includes(x))||'deepseek';if(window.V50Baby)k=window.V50Baby.get(k);return '<span class="v50-rpet mood-'+mood+'"><img src="../../assets/chars/babies/'+k+({great:'-happy',bad:'-sad'}[mood]||'')+'.png" onerror="this.onerror=null;this.src=\'../../assets/chars/babies/'+k+'.png\'" alt=""><i>'+({great:'✦',bad:'💧',ok:''}[mood]||'')+'</i></span>'};
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches||!!document.querySelector('#speeds [data-speed="4"].sel');
function ratio(text){const t=String(text||''),m=t.match(/(\d+)\s*\/\s*(\d+)/);if(m)return +m[2]?+m[1]/+m[2]:0;const n=t.match(/(\d+(?:\.\d+)?)\s*分/);return n?Math.min(1,+n[1]/100):null}
function moodOf(r){return r==null?'ok':r>=.8?'great':r<.5?'bad':'ok'}
function setPet(box,mood){if(!box)return;box.querySelector('.v50-rpet')?.remove();box.insertAdjacentHTML('afterbegin',pet(mood))}
function countUp(el,finalText){const m=finalText.match(/^(\d+)(.*)$/s);if(!m||reduced()){el.textContent=finalText;return}const target=+m[1],rest=m[2],t0=performance.now()+250,dur=Math.min(1200,300+target*25);el.textContent='0'+rest;
 const step=now=>{const k=Math.max(0,Math.min(1,(now-t0)/dur)),v=Math.round(target*(1-Math.pow(1-k,3)));el.textContent=v+rest;if(k<1)requestAnimationFrame(step);else el.textContent=finalText};requestAnimationFrame(step)}
function confetti(host){if(reduced())return;const c=document.createElement('div');c.className='v50-confetti';const colors=['#ff9a8b','#ffd76b','#8fd9a0','#8fc4ff','#c7a8ff'];for(let i=0;i<60;i++){const p=document.createElement('i');p.style.left=(Math.random()*100)+'%';p.style.background=colors[i%colors.length];p.style.animationDuration=(1.8+Math.random()*1.6)+'s';p.style.animationDelay=(.4+Math.random()*.8)+'s';p.style.transform='rotate('+(Math.random()*90)+'deg)';c.append(p)}host.append(c);setTimeout(()=>c.remove(),4200)}
let shownReport=false;
function onReport(){const R=$('testReport'),vis=!R.hidden&&!document.body.classList.contains('v50-off');if(vis&&!shownReport){shownReport=true;
  const sc=$('testScore'),text=sc?.textContent.trim()||'',r=ratio(text),mood=moodOf(r);R.classList.remove('mood-great','mood-ok','mood-bad');R.classList.add('mood-'+mood);
  setPet(R.querySelector('.report-student'),mood);if(sc)countUp(sc,text);
  R.querySelectorAll('#testQuestions>details,#testQuestions .result-group').forEach((d,i)=>{d.style.animationDelay=(.5+i*.08)+'s'});
  // 重新触发卡片和印章动画
  for(const x of [R,sc]){if(!x)continue;x.style.animation='none';void x.offsetWidth;x.style.animation=''}
  if(mood==='great')confetti(R)}else if(!vis)shownReport=false}
let shownBoard=false;
function onBoard(){const B=$('leaderboard'),vis=!!B&&!B.hidden&&!document.body.classList.contains('v50-off');if(vis&&!shownBoard){shownBoard=true;const best=$('roundBest')?.textContent||'',r=ratio(best);setPet(B.querySelector('.report-student'),moodOf(r==null?.6:r));B.querySelectorAll('.rank-row').forEach((x,i)=>{x.style.animationDelay=(i*.05)+'s'})}else if(!vis)shownBoard=false}
// Expose the existing save prompt directly on the final score sheet.
const board=$('leaderboard');
if(board){
 const actions=board.querySelector('.board-actions');
 const save=document.createElement('button');
 save.id='v53SaveModel';
 save.type='button';
 save.textContent='保存这个小模型';
 save.hidden=true;
 actions.prepend(save);
 const status=document.createElement('p');
 status.className='v53-training-status';
 status.setAttribute('role','status');
 status.hidden=true;
 actions.before(status);
 function syncSave(){
  const live=window.LiveTraining;
  const state=live?.state;
  const pct=state?.training?Math.min(99,Math.floor(100*(state.epoch||0)/Math.max(1,state.epochTotal||state.settings?.epochs||20))):null;
  // 同步刷新期末/模拟考卡片里原本静态的「学到第 N / M 条」提示，避免后台训练时看起来像卡死
  if(state&&(!board.hidden||($('testReport')&&!$('testReport').hidden))){
   const progText=state.training?(pct>0?' · 本轮进度 '+pct+'%':' · 正在准备本轮训练…'):'';
   for(const sp of document.querySelectorAll('#leaderboard .v30-live-report > span, #testReport .v30-live-report > span')){
    if(!sp.textContent.includes('学到第')&&!sp.dataset.v55LiveNote)continue;
    sp.dataset.v55LiveNote='1';
    const next=' 这次按预估成绩算。小模型正在后台学（已练 '+state.trained+' / '+state.s.history.length+' 条'+progText+'），下次考试它可能就能自己上了。';
    if(sp.textContent!==next)sp.textContent=next;
   }
  }
  if(board.hidden)return;
  const session=window.NormalChatBridge?.session;
  const finalCount=session?.attempts.filter(r=>r.kind==='final').length||0;
  const available=state?.s===session&&finalCount>0&&live.settings().enabled&&session.history.length>0&&!document.body.classList.contains('v50-tutorial');
  const saved=available&&state.v42SavedHistory>=session.history.length;
  save.hidden=!available;
  save.disabled=!!saved||!!(available&&state.v42Offered===finalCount);
  save.textContent=saved?'已保存或排队保存':'保存这个小模型';
  const pending=available&&state.trained<session.history.length;
  status.hidden=!pending;
  if(pending){
   const pctPart=state.training?(pct>0?' · 本轮进度 '+pct+'%':' · 正在启动训练…'):'';
   const copy=state.error?('后台训练暂时停下：'+state.error):'小模型正在后台训练（已练 '+state.trained+' / '+session.history.length+' 条'+pctPart+'）。可稍后看实考分，也可以继续教学。';
   if(status.textContent!==copy)status.textContent=copy;
  }
 }
 save.onclick=()=>window.LiveTraining?.offerAfterFinal(syncSave);
 new MutationObserver(syncSave).observe(board,{attributes:true,attributeFilter:['hidden']});
 setInterval(syncSave,500);
}
new MutationObserver(onReport).observe($('testReport'),{attributes:true,attributeFilter:['hidden']});
if($('leaderboard'))new MutationObserver(onBoard).observe($('leaderboard'),{attributes:true,attributeFilter:['hidden']});
})();
