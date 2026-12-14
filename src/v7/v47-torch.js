/* 本地训练组件（PyTorch）：自动查找电脑上装了 PyTorch 的 Python，或者让玩家自己粘贴路径。
   入口：开始页右上角"本地训练"按钮；真训练设置里也有一栏。 */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})}).then(r=>r.json());
const timers=new WeakMap();
let lastState=null;

function describe(info){
 if(!info||!info.path)return '还没有找到训练组件。';
 const gpu=info.cuda?('显卡：'+(info.gpu||'N 卡')):'没检测到可用的 N 卡';
 return '正在用：'+info.path+(info.torch?('（PyTorch '+info.torch+'，'+gpu+'）'):'');
}

// 真训练设置里"本地大模型"按钮：没有组件时不能选
function syncNativeButton(available){
 const d=$('v30LiveSettings');if(!d)return;
 const on=d.querySelector('[data-choice="native"] [data-value="true"]'),off=d.querySelector('[data-choice="native"] [data-value="false"]');
 if(!on)return;
 on.disabled=!available;on.title=available?'':'这台电脑还没有本地训练组件';
 if(!available&&on.getAttribute('aria-pressed')==='true'){on.setAttribute('aria-pressed','false');off?.setAttribute('aria-pressed','true');}
}

function panelHTML(){
 return '<b>训练组件（PyTorch）</b><p class="v47-status">正在查看……</p>'
  +'<div class="v47-row"><button type="button" class="v47-search">自动查找</button></div>'
  +'<ul class="v47-found"></ul>'
  +'<label class="v47-label">或者粘贴 python.exe 的位置：</label>'
  +'<div class="v47-row"><input class="v47-path" type="text" spellcheck="false" placeholder="例如 D:\\ComfyUI_windows_portable\\python_embeded\\python.exe"><button type="button" class="v47-use">使用</button></div>'
  +'<p class="v47-hint">真训练要用 NVIDIA 显卡和 PyTorch。装过 ComfyUI、秋叶整合包、Stable Diffusion WebUI 的电脑，里面一般就带着；也可以填它所在的文件夹。找不到也没关系，游戏会用浏览器训练，只是慢一些、成绩低一些。</p>';
}

function render(box,state,check){
 const st=box.querySelector('.v47-status'),list=box.querySelector('.v47-found'),btn=box.querySelector('.v47-search');
 st.textContent=describe(state.current);st.classList.toggle('v47-ok',!!state.available);
 if(check&&!check.ok){st.textContent='这个路径不能用：'+check.error;st.classList.remove('v47-ok');}
 else if(check&&check.warning)st.textContent=describe(check)+' —— '+check.warning;
 const s=state.search||{};
 btn.disabled=!!s.running;btn.textContent=s.running?'正在查找……':'自动查找';
 list.replaceChildren();
 if(s.running)list.append(Object.assign(document.createElement('li'),{textContent:'正在翻找电脑里的 Python，可能要一两分钟……'}));
 for(const f of s.found||[]){
  const li=document.createElement('li'),use=document.createElement('button'),cur=state.current?.path===f.path;
  li.textContent=f.path+'（PyTorch '+f.torch+(f.cuda?'，'+(f.gpu||'N 卡'):'，没有 N 卡')+'）';
  use.type='button';use.className='v34-text-button';use.textContent=cur?'正在用':'用这个';use.disabled=cur;
  use.onclick=()=>apply(box,f.path);li.append(' ',use);list.append(li);
 }
 if(s.done&&!s.running&&!(s.found||[]).length)list.append(Object.assign(document.createElement('li'),{textContent:'没有找到。可以把装了 PyTorch 的 python.exe 路径粘贴到下面的框里。'}));
}

async function fetchState(){
 const state=await fetch('/api/native/python').then(r=>r.json()).catch(()=>null);
 lastState=state;syncNativeButton(!!state?.available);updatePill(state);return state;
}

async function refresh(box,check){
 const state=await fetchState();
 if(!state){box.querySelector('.v47-status').textContent='需要双击"启动游戏"打开，才能使用本地训练。';box.querySelector('.v47-search').disabled=true;return;}
 render(box,state,check);
 clearTimeout(timers.get(box));
 if(state.search?.running)timers.set(box,setTimeout(()=>refresh(box),1500));
}

async function apply(box,path){
 const st=box.querySelector('.v47-status');st.textContent='正在检查，最多要半分钟……';st.classList.remove('v47-ok');
 const r=await post('/api/native/python/set',{path}).catch(()=>null);
 if(!r){st.textContent='检查失败，请确认游戏服务器还开着。';return;}
 await refresh(box,r.check);
}

function makePanel(){
 const box=document.createElement('div');box.className='v47-torch';box.innerHTML=panelHTML();
 box.querySelector('.v47-search').onclick=async()=>{await post('/api/native/python/search').catch(()=>null);refresh(box);};
 box.querySelector('.v47-use').onclick=()=>{const v=box.querySelector('.v47-path').value.trim();if(v)apply(box,v);};
 box.querySelector('.v47-path').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();box.querySelector('.v47-use').click();}};
 return box;
}

// 单独的窗口：开始页按钮打开它
function open(){
 let d=$('v47TorchDialog');
 if(!d){
  d=document.createElement('dialog');d.id='v47TorchDialog';d.className='v30-dialog v47-dialog';
  d.innerHTML='<div class="v30-dialog-head"><h2>本地训练</h2><button class="v30-close" aria-label="关闭" type="button">×</button></div><p class="v34-settings-intro">用你自己的显卡真的训练小模型。先在这里找到电脑上的训练组件，开始学习后在"真训练设置"里选"本地大模型"。</p>';
  const box=makePanel();box.id='v47TorchPanel';d.append(box);
  d.querySelector('.v30-close').onclick=()=>d.close();
  d.addEventListener('click',e=>{if(e.target===d)d.close();});
  document.body.append(d);
 }
 if(!d.open)d.showModal();
 refresh(d.querySelector('.v47-torch'));
}

// 开始页右上角的入口按钮，放在"接入大模型"左边
function updatePill(state){
 const pill=$('v47TorchPill');if(!pill)return;
 if(!state){pill.innerHTML='<i class="dot"></i>本地训练';pill.title='需要双击"启动游戏"打开才能用';return;}
 const busy=state.search?.running&&!state.available;
 pill.innerHTML=state.available?'<i class="dot on"></i>本地训练已就绪':busy?'<i class="dot"></i>正在检测训练组件…':'<i class="dot"></i>开启本地训练';
 pill.title=state.available?describe(state.current):'点这里查找电脑上的 PyTorch，或者自己填路径';
 if(busy){clearTimeout(timers.get(pill));timers.set(pill,setTimeout(fetchState,2000));}
}
function addPill(){
 if($('v47TorchPill')||!document.body.classList.contains('mode-landing')||!$('openModelSettings'))return;
 const pill=document.createElement('button');pill.type='button';pill.id='v47TorchPill';pill.className='v47-pill';pill.innerHTML='<i class="dot"></i>本地训练';
 pill.onclick=open;
 $('openModelSettings').after(pill);
 fetchState();
}

// 真训练设置窗口是点开时才建的：等它出现，把一栏放进"训练方式"下面，每次打开刷新
function hookSettings(){
 const d=$('v30LiveSettings');if(!d||d.dataset.v47)return;
 d.dataset.v47='1';
 const section=d.querySelector('[data-choice="native"]')?.closest('section');if(!section)return;
 const box=makePanel();box.id='v47Torch';section.append(box);refresh(box);
 new MutationObserver(()=>{if(d.open)refresh(box);}).observe(d,{attributes:true,attributeFilter:['open']});
}
new MutationObserver(()=>{hookSettings();addPill();}).observe(document.body,{childList:true});
if(document.readyState==='loading')addEventListener('DOMContentLoaded',addPill);else addPill();

window.V47Torch={open,state:()=>lastState};
})();
