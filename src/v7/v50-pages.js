/* v50 其余页面：给 body 打上 v50p，开始页加小团子和标题副标，挑战模式把被挡的"熟悉度"标签提上来。 */
(()=>{'use strict';
document.body.classList.add('v50p');
const BK=['deepseek','gpt','claude','gemini','grok','kimi','glm','qwen'],BN={deepseek:'小鲸鱼',gpt:'小龙蛋',claude:'小橙块',gemini:'小猫',grok:'小蝙蝠',kimi:'小月兔',glm:'小狐狸',qwen:'小孔雀'},BT={deepseek:'DeepSeek',gpt:'GPT',claude:'Claude',gemini:'Gemini',grok:'Grok',kimi:'Kimi',glm:'GLM',qwen:'Qwen'};
window.V50Baby={names:BN,
 choice(){try{const c=localStorage.getItem('v50-baby')||'';return BK.includes(c)?c:'auto'}catch{return 'auto'}},
 get(teacher){const c=this.choice();return c!=='auto'?c:(BK.includes(teacher)?teacher:'deepseek')},
 set(v){try{if(v==='auto')localStorage.removeItem('v50-baby');else localStorage.setItem('v50-baby',v)}catch{}},
 open(){document.querySelector('.v50-babypick')?.remove();const cur=this.choice(),box=document.createElement('div');box.className='v50-babypick';
  box.innerHTML='<div class="panel"><button type="button" class="x" data-x>×</button><h3>选一个小模型</h3><p>默认跟着你选的老师走，也可以自己挑一个喜欢的。</p><div class="v50-bgrid"><button type="button" data-b="auto" class="'+(cur==='auto'?'on':'')+'"><span class="auto">✦</span><b>跟着老师</b><i>默认</i></button>'+BK.map(k=>'<button type="button" data-b="'+k+'" class="'+(cur===k?'on':'')+'"><img src="../../assets/chars/babies/'+k+'.png" alt=""><b>'+BN[k]+'</b><i>'+BT[k]+'</i></button>').join('')+'</div></div>';
  box.onclick=e=>{const t=e.target.closest('button');if(e.target===box||(t&&t.dataset.x!==undefined)){box.remove();return}if(t&&t.dataset.b){this.set(t.dataset.b);box.remove()}};document.body.append(box)}};
const PET='<img class="v50-landpet" id="v50LandPet" alt="">';
if(document.body.classList.contains('mode-landing')){const stage=document.getElementById('stage'),h1=stage?.querySelector('h1');
 if(h1&&!h1.querySelector('.v50-h1sub')){const t=h1.textContent.split('·');if(t.length>1){h1.innerHTML='';h1.append(t[0].trim());const s=document.createElement('span');s.className='v50-h1sub';s.textContent=t.slice(1).join('·').trim();h1.append(s)}}
 if(stage&&!stage.querySelector('.v50-landpet')){stage.style.position=stage.style.position||'relative';stage.insertAdjacentHTML('beforeend',PET+'<span class="v50-landsay">一起来教我吧！<small>点我换形象</small></span>');document.getElementById('v50LandPet').onclick=()=>window.V50Baby.open();const sync=()=>{const src=(stage.querySelector('.cast-preview figure.selected img')||stage.querySelector('.cast-preview img'))?.getAttribute('src')||'',k=window.V50Baby.get(['deepseek','gpt','claude','gemini','grok','kimi','glm','qwen'].find(x=>src.toLowerCase().includes(x))||'deepseek'),im=document.getElementById('v50LandPet');if(im&&im.dataset.k!==k){im.dataset.k=k;im.src='../../assets/chars/babies/'+k+'.png'}};sync();setInterval(sync,500)}}
if(document.body.classList.contains('challenge15')){const fix=()=>{for(const e of document.querySelectorAll('#stage *')){if(e.children.length===0&&e.textContent.trim()==='熟悉度'&&!e.classList.contains('v50-famlabel'))e.classList.add('v50-famlabel')}};fix();setInterval(fix,1500)}
if(!document.body.classList.contains('challenge15'))document.documentElement.classList.remove('v-boot');
})();
