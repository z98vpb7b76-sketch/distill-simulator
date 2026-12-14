(()=>{'use strict';
const params=new URLSearchParams(location.search),active=params.get('tutorial')==='1';
const link=document.createElement('a');link.className='demo-link';link.href='challenge.html?tutorial=1&seed=41001&exam=han-radical';link.textContent='带我玩一局';document.getElementById('begin').after(link);
if(!active)return;
const panel=document.createElement('aside');panel.id='challengeTutorial';panel.setAttribute('aria-live','polite');panel.innerHTML='<strong>新手练习</strong><p></p><button type="button">收起提示</button> <a href="modes.html" style="color:inherit">返回模式页</a>';document.body.append(panel);
const style=document.createElement('style');style.textContent='#challengeTutorial{position:fixed;z-index:230;left:14px;top:68px;width:min(250px,calc(100vw - 28px));padding:14px;border-radius:10px;background:#fff6e6;color:#443326;border:1px solid #b38c56;box-shadow:0 6px 25px #0004;font:14px/1.6 system-ui}#challengeTutorial strong{font-size:16px}#challengeTutorial p{margin:8px 0}#challengeTutorial button{font:inherit;font-size:12px;padding:3px 8px;background:transparent;color:inherit;border:1px solid #ad9474;border-radius:5px}#challengeTutorial[data-folded=true] p{display:none}@media(max-width:700px){#challengeTutorial{top:58px;width:190px;font-size:12px}}';document.head.append(style);
panel.querySelector('button').onclick=()=>{const fold=panel.dataset.folded!=='true';panel.dataset.folded=String(fold);panel.querySelector('button').textContent=fold?'展开提示':'收起提示';};
const daily=document.getElementById('daily');daily.disabled=true;daily.title='练习局不参加每日挑战';
function update(){const g=window.ChallengeUI?.game;let step=0,text='先看本场学习点，再点“开始挑战”。本次是练习，成绩与正式比赛分开。';if(g){if(g.phase==='finished'){step=6;text='练习完成！展开期末试卷查看真实错题，再看排行榜里的教学记录。返回模式页开始正式比赛；本页换考试仍是练习。';}else if(!g.s.history.length&&g.pending){step=1;text='第 1 步：从中央翻出的 4 张牌里挑 2 张，再点“确认”。优先留一张费用不超过行动值的答案教材。';}else if(!g.s.history.length){step=2;text='第 2 步：点击或拖出教材，选择本场学习点并确认。部首特例适合记答案；规则学习点适合讲过程。';}else if(!g.s.attempts.length){step=3;text='第 3 步：已教过 '+g.s.history.length+' 道。点左侧笔记看记录，再打“小测”或“模拟考”看看效果。没摸到测试牌就结束回合，继续挑牌。';}else if(g.round<3){step=4;text='第 4 步：已有真实测试结果。补最弱的学习点；方式不匹配会打折。行动值用不完也不会结转，安排好后点“结束回合”。';}else{step=5;text='第 5 步：继续选牌、教学、测试，完成 10 回合。老师技能也会消耗行动值；期末根据实际作答计分，教过不等于记住。';}}
 if(panel.dataset.step!==String(step))panel.dataset.step=String(step);if(panel.querySelector('p').textContent!==text)panel.querySelector('p').textContent=text;}
new MutationObserver(update).observe(document.getElementById('stage'),{subtree:true,childList:true});update();
})();

