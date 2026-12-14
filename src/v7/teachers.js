/* Portrait preferences are presentation only; the learning engine never reads them. */
(()=>{'use strict';
const asset='../../assets/chars/community/',key='distill-community-teacher-v1';
const list=[
 ['deepseek','DeepSeek','蓝发鲸鱼娘','#83b5ed','嗯……让我想想。'],
 ['gpt','GPT','白发龙娘','#d4c4f0','这个问题可以分三步。'],
 ['claude','Claude','橙发与花朵发饰','#e9a17b','我们一步一步来。'],
 ['grok','Grok','金发与黑色礼服','#caa28b','来，把问题拆开看看。'],
 ['gemini','Gemini','异色瞳与蓝紫猫耳','#bca1f3','换个角度看看。'],
 ['kimi','Kimi','银紫长发与非对称女仆装','#c7c4eb','先把这一页读明白。'],
 ['glm','GLM','黑发狐耳与女仆装','#b3bdcc','举个例子。'],
 ['qwen','Qwen','圆形发饰与蓝紫衣裙','#9caee5','从眼前这一题开始。']
].map(([id,name,description,color,line])=>({id,name,description,color,line,image:asset+id+'-portrait.png?v=2',source:'https://genderswapai.com/zh-CN/ai-gijinka/'+id}));
const orb='data:image/svg+xml;charset=utf-8,'+encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 240 240\"><defs><radialGradient id=\"g\"><stop stop-color=\"#ffe7a4\" stop-opacity=\".5\"/><stop offset=\".5\" stop-color=\"#b68a32\" stop-opacity=\".16\"/><stop offset=\"1\" stop-color=\"#daa640\" stop-opacity=\"0\"/></radialGradient></defs><circle cx=\"120\" cy=\"120\" r=\"110\" fill=\"url(#g)\"/><g fill=\"none\" stroke=\"#d9b75f\" stroke-opacity=\".42\"><ellipse cx=\"120\" cy=\"120\" rx=\"70\" ry=\"70\"/><ellipse cx=\"120\" cy=\"120\" rx=\"70\" ry=\"23\"/><ellipse cx=\"120\" cy=\"120\" rx=\"25\" ry=\"70\" transform=\"rotate(25 120 120)\"/></g><g fill=\"#ffe1a0\"><circle cx=\"120\" cy=\"49\" r=\"3\"/><circle cx=\"162\" cy=\"64\" r=\"2\"/><circle cx=\"185\" cy=\"92\" r=\"3\"/><circle cx=\"189\" cy=\"130\" r=\"2\"/><circle cx=\"175\" cy=\"158\" r=\"3\"/><circle cx=\"146\" cy=\"183\" r=\"2\"/><circle cx=\"110\" cy=\"188\" r=\"3\"/><circle cx=\"77\" cy=\"173\" r=\"2\"/><circle cx=\"53\" cy=\"140\" r=\"3\"/><circle cx=\"52\" cy=\"105\" r=\"2\"/><circle cx=\"74\" cy=\"67\" r=\"3\"/><circle cx=\"120\" cy=\"120\" r=\"5\"/><circle cx=\"93\" cy=\"99\" r=\"3\"/><circle cx=\"147\" cy=\"88\" r=\"3\"/><circle cx=\"161\" cy=\"130\" r=\"3\"/><circle cx=\"142\" cy=\"152\" r=\"4\"/><circle cx=\"91\" cy=\"148\" r=\"3\"/><circle cx=\"80\" cy=\"121\" r=\"3\"/><circle cx=\"115\" cy=\"159\" r=\"2\"/><circle cx=\"120\" cy=\"79\" r=\"2\"/><circle cx=\"141\" cy=\"113\" r=\"2\"/><circle cx=\"104\" cy=\"132\" r=\"2\"/><circle cx=\"37\" cy=\"75\" r=\"2\"/><circle cx=\"200\" cy=\"171\" r=\"2\"/></g></svg>\n");
let selected='deepseek';try{selected=localStorage.getItem(key)||selected;}catch{}if(!list.some(x=>x.id===selected))selected='deepseek';
const current=()=>list.find(x=>x.id===selected),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function card(t,compact=false){return `<button type="button" class="teacher-option ${compact?'compact':''}" data-teacher="${t.id}" aria-pressed="${t.id===selected}" style="--teacher-accent:${t.color}"><img src="${t.image}" alt="${t.description}"><b>${t.name}</b><small>${t.description}</small><span class="teacher-check" aria-hidden="true">✓</span></button>`;}
const restoreTimers=new WeakMap();
function setImage(el){if(!el)return;clearTimeout(restoreTimers.get(el));if(el.parentElement?.classList.contains('expression-frame')){const frame=el.parentElement;frame.before(el);frame.remove();}el.src=current().image;el.alt=current().name+' 老师';el.dataset.expression='base';el.classList.add('community-portrait');}
function motionOff(){return matchMedia('(prefers-reduced-motion:reduce)').matches||document.getElementById('stage').classList.contains('motion-off');}
function apply(){const t=current();document.documentElement.style.setProperty('--teacher-accent',t.color);document.documentElement.dataset.teacher=selected;
 for(const id of ['teacherImage','teacher','testStudent','boardStudent','resultFace'])setImage(document.getElementById(id));
 for(const el of document.querySelectorAll('.intro-person.left'))setImage(el);
 for(const el of document.querySelectorAll('.person.teacher h2'))el.textContent=t.name+' 老师';
 for(const el of document.querySelectorAll('[data-teacher]'))el.setAttribute('aria-pressed',String(el.dataset.teacher===selected));
 for(const el of document.querySelectorAll('[data-current-teacher]'))el.textContent=t.name;
 document.getElementById('teacherChoiceLine').textContent=t.line+' 八位老师教学能力相同。';
}
function choose(id){if(!list.some(x=>x.id===id))return;selected=id;try{localStorage.setItem(key,id);}catch{}apply();document.dispatchEvent(new CustomEvent('teacherchange',{detail:{id}}));}
function pulse(kind='learn'){window.ModelOrb?.pulse(kind);}
function emotion(el,state){if(!el)return;clearTimeout(restoreTimers.get(el));state=['explain','smile','think','proud','worried','surprised'].includes(state)?state:'explain';el.src=asset+current().id+'-'+state+'.png';el.dataset.expression=state;el.alt=current().name+' · '+({think:'思考',proud:'得意',smile:'微笑',explain:'讲解',worried:'担心',surprised:'惊讶'}[state]);if(!motionOff())el.animate([{opacity:.35},{opacity:1}],{duration:150,easing:'ease-out'});}
function face(who,state){if(who==='student'){pulse(state);return;}const el=document.getElementById('teacherImage')||document.getElementById('teacher');if(!el)return;if(state==='teacher_base'){setImage(el);return;}emotion(el,state.includes('think')?'think':state.includes('proud')?'proud':state.includes('smile')?'smile':state.includes('worried')?'worried':state.includes('surprised')?'surprised':'explain');restoreTimers.set(el,setTimeout(()=>{setImage(el);if(!motionOff())el.animate([{opacity:.4},{opacity:1}],{duration:150});},2500));}
function progress(report){window.ModelOrb?.progress(report);}
function avatar(id){const t=list.find(x=>x.id===id);return t?`<img class="teacher-avatar" src="${t.image}" alt="${t.name}" title="老师：${t.name}">`:'';}
const stage=document.getElementById('stage'),modal=document.createElement('section');modal.id='teacherChooser';modal.className='overlay teacher-chooser';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','teacherChooserTitle');
modal.innerHTML='<div class="teacher-modal-head"><div><p>选择你的老师</p><h1 id="teacherChooserTitle">一起把小模型教会</h1></div><button id="teacherChooserClose">确定，返回游戏</button></div><p class="teacher-equality">八位老师的教学能力完全相同。换老师只改变形象和说话风格，学习熟悉度继续保留。</p><div class="teacher-gallery">'+list.map(t=>card(t)).join('')+'</div><p id="teacherChoiceLine" aria-live="polite"></p><details class="teacher-credits"><summary>角色来源与署名</summary><p>社区非官方形象 · 立绘：ZipZipPipe；DeepSeek 原角色：上善无形。图片表情参考：CrossPet（许可信息以原作者页面为准）；整理：GenderSwapAI。</p><p>使用条件见各图原帖与来源说明。</p><div>'+list.map(t=>`<a href="${t.source}" target="_blank" rel="noopener noreferrer">${t.name} 来源 ↗</a>`).join('')+'</div></details>';
stage.append(modal);let returnFocus;
function open(){returnFocus=document.activeElement;modal.hidden=false;modal.querySelector('[aria-pressed="true"]')?.focus();}
function close(){modal.hidden=true;returnFocus?.focus();}
document.getElementById('teacherChooserClose').onclick=close;
modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}if(e.key==='Tab'){const a=[...modal.querySelectorAll('button,a,summary')].filter(x=>x.getClientRects().length),first=a[0],last=a.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
document.addEventListener('click',e=>{const button=e.target.closest('[data-teacher]');if(button)choose(button.dataset.teacher);});
const intro=document.querySelector('#intro .intro-center')||document.querySelector('#rules .rules');
if(intro){const strip=document.createElement('section');strip.className='teacher-start';strip.innerHTML='<div class="teacher-start-heading"><b>先选老师</b><span>形象随你选 · 教学能力相同</span></div><div class="teacher-strip">'+list.map(t=>card(t,true)).join('')+'</div>';const before=intro.querySelector('.actions.equal')||intro.querySelector('#legend');intro.insertBefore(strip,before||null);}
const menu=document.getElementById('menu')||document.getElementById('gameMenu');if(menu){const b=document.createElement('button');b.textContent='换老师 · 8 位可选';b.onclick=()=>{menu.hidden=true;open();};menu.prepend(b);}
for(const t of list)for(const state of ['explain','smile','think','proud']){const preload=new Image();preload.src=asset+t.id+'-'+state+'.png';}
for(const id of ['studentImage','student']){const el=document.getElementById(id);if(el){el.src=orb;el.alt='正在训练的小模型光团';el.classList.add('model-orb');}}
const introStudent=document.querySelector('.intro-person.right');if(introStudent){introStudent.src=orb;introStudent.alt='小模型光团';introStudent.classList.add('intro-orb');}
for(const el of document.querySelectorAll('.person.student h2'))el.textContent='你的小模型';
function line(text){return Array.from(String(text)).slice(0,40).join('');}
window.DistillTeachers={line,list,current,choose,face,pulse,avatar,open,emotion,progress,asset};apply();
for(const img of document.querySelectorAll('.model-orb,.intro-orb'))window.ModelOrb?.mount(img);
const about=document.createElement('section');about.id='materialCredits';about.className='overlay material-credits';about.hidden=true;about.setAttribute('role','dialog');about.setAttribute('aria-modal','true');about.innerHTML='<div class="overlay-head"><h1>关于 · 素材署名</h1><button id="closeCredits">返回比赛</button></div><p class="v56-thanks">特别鸣谢：贫道不懂AI、无情的迁移机器人</p><p>以下均为非官方社区形象，仅用于本地非商业原型。各图许可与署名以原作者原帖为准；部分社区版本标注 CC BY-NC-SA 4.0，不代表所有图片均采用同一许可。以后开源或放进片子前，请先确认相应素材许可。</p><div class="credits-list">'+list.map(t=>'<article><img src="'+t.image+'" alt=""><div><h2>'+t.name+'</h2><p>角色二创：ZipZipPipe'+(t.id==='deepseek'?'；原角色：上善无形':'')+'。表情参考：CrossPet（许可信息以原作者页面为准）；整理：GenderSwapAI。</p><a href="'+t.source+'" target="_blank" rel="noopener">逐图来源 ↗</a> · <a href="https://www.bilibili.com/opus/1233069202138464289" target="_blank" rel="noopener">作者成套发布页 ↗</a></div></article>').join('')+'</div><p>本版仅作独立表情切片、透明边缘清理及上半身展示；原图与编辑记录保留在 assets/chars/community。</p><p>界面字体：思源黑体同源的“资源圆体 / Resource Han Rounded”，SIL Open Font License 1.1，许可文件随字体一起放在 assets/fonts/ResourceHanRounded。</p><p>小模型“幼年体”（小鲸鱼、小龙蛋、小橙块、小猫、小蝙蝠、小月兔、小狐狸、小孔雀）：由本项目依据社区老师人设，用本机 AI 绘图工具生成并去底；人设与立绘来源同上，按 CC BY-NC-SA 4.0 非商业共享，演绎作品沿用相同条款。小橙块为本项目原创形象，并非 Anthropic 官方形象。</p><p>公网分享工具：Cloudflare 官方 cloudflared 2026.11.2（未做修改），Apache License 2.0；许可文件见 tools/cloudflared-LICENSE.txt。</p>';stage.append(about);
let creditsFocus;const closeCredits=()=>{about.hidden=true;creditsFocus?.focus();};document.getElementById('closeCredits').onclick=closeCredits;about.onkeydown=e=>{if(e.key==='Escape')closeCredits();};if(menu){const b=document.createElement('button');b.textContent='关于 · 素材署名';b.onclick=()=>{menu.hidden=true;creditsFocus=b;about.hidden=false;document.getElementById('closeCredits').focus();};menu.append(b);}

})();
