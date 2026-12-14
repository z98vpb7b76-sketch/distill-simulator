/* A self-contained recording mode using the actual challenge UI and game engine. */
(()=>{'use strict';
 const params=new URLSearchParams(location.search);
 if(params.get('demo')!=='1')return;
 const C=window.Challenge15, ui=window.ChallengeUI, $=id=>document.getElementById(id);
 const delay=params.get('demoSpeed')==='test'?30:650;
 let stopped=false;
 const badge=document.createElement('div'); badge.id='demo-status'; badge.setAttribute('role','status');
 badge.style.cssText='position:fixed;top:58px;right:16px;z-index:300;padding:8px 12px;border-radius:8px;background:#211c18ee;color:#f6e3ba;border:1px solid #bd9d5f;font-size:14px';
 const label=document.createElement('span'); label.textContent='录屏演示 · 自动操作 · 成绩单独保存';
 const stop=document.createElement('button');stop.textContent='停止演示';stop.style.marginLeft='12px';
 stop.onclick=()=>{stopped=true;stop.disabled=true;label.textContent='演示已停止，可继续手动操作（成绩单独保存）';};
 badge.append(label,stop);document.body.append(badge);
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function run(){
  await wait(delay);if(stopped)return;
  $('begin').click(); if(!$('skipAnimations').textContent.includes('恢复'))$('skipAnimations').click();
  let actions=0,guard=0;
  while(!stopped && ui.game && ui.game.phase!=='finished' && guard++<400){
   const game=ui.game;
   if(game.pending){
    const pending=game.pending;
    const ranked=pending.options.slice().sort((a,b)=>C.value(game,b)-C.value(game,a));
    const selected=pending.kind==='turn'?ranked.slice(0,pending.take):pending.kind==='look'?ranked.slice(0,1):pending.kind==='discard'?ranked.slice().reverse().slice(0,pending.take):[];
    for(const card of selected){const el=$('centerContent').querySelector('[data-uid="'+CSS.escape(card.uid)+'"]');if(el)el.click();}
    const confirm=$(pending.kind==='turn'?'confirmTurn':'resolveChoice');
    if(!confirm||confirm.disabled)throw Error('无法完成挑牌，请停止演示后手动操作');
    confirm.click();await wait(delay);continue;
   }
   const choices=game.hand.filter(c=>game.quote(c).ok).sort((a,b)=>C.value(game,b)-C.value(game,a));
   const card=choices[0];
   if(!card || C.value(game,card)<=0){await ui.endTurn();await wait(delay);continue;}
   const target=game.hand.filter(x=>C.material(x)&&x.uid!==card.uid&&(card.kind!=='upgrade'||x.mode==='answer')).sort((a,b)=>C.value(game,b)-C.value(game,a))[0];
   await ui.play(card.uid,{leaf:C.material(card)&&!card.leaf?game.bestLeaf(card):game.weakest(),target:target?.uid});
   actions++;
   await wait(params.get('demoSpeed')==='test'?20:actions<=3?1100:350);
  }
  if(stopped)return;
  if(!ui.game||ui.game.phase!=='finished')throw Error('演示未能正常结束');
  label.textContent='演示完成 · 真实游戏结算 · 成绩单独保存';stop.disabled=true;
 }
 run().catch(e=>{label.textContent='演示暂停：'+e.message;stop.disabled=true;console.error('Demo:',e);});
})();
