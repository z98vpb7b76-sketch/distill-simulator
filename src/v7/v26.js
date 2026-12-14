/* V26：白天 / 黑夜模式、开始页的大模型状态小标签。 */
(()=>{'use strict';
const KEY='distill-theme-v26';
const read=()=>{try{return localStorage.getItem(KEY)||'auto'}catch{return 'auto'}};
function apply(v){const dark=v==='dark'||(v==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'night':'day';}
apply(read());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>apply(read()));
function addSetting(){const panel=document.getElementById('settingsDisplay');if(!panel||document.getElementById('settingTheme'))return;
 const p=document.createElement('p');p.innerHTML='画面 <select id="settingTheme"><option value="auto">跟随系统</option><option value="day">白天</option><option value="night">黑夜</option></select>';
 const card=panel.querySelector('.v53-display-card')||panel;
 const first=card.querySelector('p');first?first.before(p):card.append(p);
 const sel=p.querySelector('select');sel.value=read()==='dark'?'night':read();
 sel.onchange=e=>{const v=e.target.value==='night'?'dark':e.target.value;try{localStorage.setItem(KEY,v)}catch{}apply(v);};}
function provider(){let c={};try{c=window.TeacherLLM?.config()||{}}catch{}const u=(c.url||'').toLowerCase(),t=c.type||'';
 const map=[['deepseek','DeepSeek'],['openai','OpenAI'],['anthropic','Claude'],['googleapis','Gemini'],['generativelanguage','Gemini'],['x.ai','Grok'],['moonshot','Kimi'],['bigmodel','智谱 GLM'],['dashscope','通义千问'],['aliyun','通义千问'],['siliconflow','硅基流动'],['openrouter','OpenRouter'],['localhost','本地模型'],['127.0.0.1','本地模型']];
 for(const[k,v]of map)if(u.includes(k))return v;if(t==='anthropic')return 'Claude';if(t==='gemini')return 'Gemini';if(t==='ollama')return '本地模型';return c.model||'大模型';}
function landing(){const btn=document.getElementById('openModelSettings'),st=document.getElementById('modelStatus');if(!btn||!st||btn.dataset.v26)return;btn.dataset.v26='1';btn.classList.add('v26-model-pill');
 const sync=()=>{const on=/已连接/.test(st.textContent);const name=provider();btn.innerHTML=on?'<i class="dot on"></i>已接入 '+(name||'大模型'):'<i class="dot"></i>接入大模型';btn.title=on?'点击打开大模型设置':'接入后可以和老师对话';};
 sync();new MutationObserver(sync).observe(st,{childList:true,characterData:true,subtree:true});}
const tick=()=>{addSetting();landing();};
document.addEventListener('DOMContentLoaded',tick);new MutationObserver(tick).observe(document.documentElement,{childList:true,subtree:true});
})();
