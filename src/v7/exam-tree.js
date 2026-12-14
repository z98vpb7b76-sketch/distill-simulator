/* 选考试：像文件夹一样一层层点进去（大类 → 小类 → …… → 考试）。
   内置考试按学科归类；自定义题库按玩家起的分类路径归类，层数不限。
   普通模式另有“组合考试”：自选或随机 2–3 个方向，金币和时间按方向数增加。 */
(()=>{'use strict';
const E=window.DirectionalEngine;if(!E)return;
const TOP={arithmetic:'数学',chinese:'语文',english:'英语',logic:'逻辑',coding:'密码',life:'生活',memory:'常识'};
const ORDER=['数学','语文','英语','逻辑','生活','常识','密码','我的题库'];
const ICON={'数学':'➗','语文':'📖','英语':'🔤','逻辑':'🧩','生活':'🏠','常识':'💡','密码':'🔐','我的题库':'⭐','组合':'🎯','生物':'🧬','物理':'🧲','化学':'⚗️','地理':'🌏','历史':'📜'};
const TINT={'数学':'#6c8fb8','语文':'#b8735a','英语':'#5f9c8a','逻辑':'#8a74b0','生活':'#c39a4c','常识':'#c58a3e','密码':'#6f7f8f','我的题库':'#b8893e'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>ICON[n]||'📁',tint=n=>TINT[n]||'#9c7853';
// 挑战模式难度：1 个方向普通，2 个困难，3 个特别困难
const LEVEL=n=>n>=3?['特别困难','#c0473a']:n===2?['困难','#d08a2e']:['普通难度','#5f9c6a'];
const levelChip=n=>'<i class="et-level" style="--lv:'+LEVEL(n)[1]+'">'+LEVEL(n)[0]+'</i>';
function customPaths(){const m=new Map();try{for(const b of window.CustomExams?.read(localStorage)||[])m.set(CustomExams.identifier(b),b.path||[]);}catch{}return m;}
// Only the normal-mode picker displays model memory estimates.
function memoryFor(ids){const known=[],banks=new Map();let extra=0,extraRules=0,unknown=0;try{for(const bank of window.CustomExams?.read(localStorage)||[])banks.set(window.CustomExams.identifier(bank),bank);}catch{}for(const id of ids){const spec=E.exams.find(x=>x.id===id),bank=banks.get(id);if(spec?.custom){if(!bank){unknown++;continue;}const rows=window.CustomExams.memoryRows(bank);extra+=rows;if(!rows&&window.CustomExams.bankType(bank))extraRules++;}else if(window.DistillMemory?.NEEDS[id])known.push(id);else if(spec?.categories?.includes('arithmetic')||id==='code-reverse')extraRules++;else unknown++;}const result=window.DistillMemory.need(known,extra);return {...result,rule:result.rule+extraRules,unknown:result.unknown+unknown};}
function memoryLabel(id){const x=memoryFor([id]);return x.unknown?'暂无法估算':x.rule&&!x.items?'靠规律':'约 '+x.items.toLocaleString()+' 条';}
function memoryBar(ids){const x=memoryFor(ids),percent=Math.min(100,Math.max(0,x.percent)),shown=x.fits?x.percent:Math.max(100.1,Math.ceil(1000*x.items/x.capacity)/10),warning=!x.fits?(ids.some(id=>E.exams.find(e=>e.id===id)?.custom)?'记不下了 · 题太多，小模型记不全，可以拆成几份':'记不下了'):'';return '<div class="et-memory '+(!x.fits?'over':'')+'" role="status"><div class="et-memory-caption">小模型记忆：已选约 '+x.items.toLocaleString()+' / '+x.capacity.toLocaleString()+' 条（'+shown+'%）'+(warning?' · '+warning:'')+'</div><div class="et-memory-track" role="progressbar" aria-label="小模型记忆" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><i style="width:'+percent+'%"></i></div>'+(x.rule?'<small>另有 '+x.rule+' 项靠规律，不占条数</small>':'')+(x.unknown?'<small>另有 '+x.unknown+' 项暂无法估算</small>':'')+'</div>';}
function pathOf(x,cp){if(x.custom){const p=cp.get(x.id);return p&&p.length?p:['我的题库'];}const c=(x.categories||[])[0],cat=E.catalog.categories.find(k=>k.id===c);return[TOP[c]||cat?.name||'其他'];}
function build(ids){const cp=customPaths(),types=new Map(),root={name:'',kids:new Map(),exams:[]},allow=ids?new Set(ids):null;try{for(const b of window.CustomExams?.read(localStorage)||[])types.set(window.CustomExams.identifier(b),window.CustomExams.bankType(b))}catch{}
 for(const x of E.exams){if(allow&&!allow.has(x.id))continue;if(x.level==='all'||x.level==='category'||x.mix)continue;let node=root;
  for(const name of pathOf(x,cp)){if(!node.kids.has(name))node.kids.set(name,{name,kids:new Map(),exams:[]});node=node.kids.get(name);}node.exams.push({id:x.id,name:x.name,custom:!!x.custom,bankType:types.get(x.id)||''});}
 return root;}
function sortedKids(node){return[...node.kids.values()].sort((a,b)=>{const i=ORDER.indexOf(a.name),j=ORDER.indexOf(b.name);return(i<0?50:i)-(j<0?50:j)||a.name.localeCompare(b.name,'zh');});}
function count(node){return node.exams.length+[...node.kids.values()].reduce((s,k)=>s+count(k),0);}
function allExams(node,trail=[]){return[...node.exams.map(e=>({...e,trail})),...sortedKids(node).flatMap(k=>allExams(k,[...trail,k.name]))];}
function findPath(node,id,trail=[]){if(node.exams.some(e=>e.id===id))return trail;for(const k of node.kids.values()){const r=findPath(k,id,[...trail,k.name]);if(r)return r;}return null;}
const style=document.createElement('style');style.textContent=`
.et{--ink:#4a3826;--sub:#8a7458;--paper:#fffaf0;--line:#d9c3a0;color:var(--ink)}
html[data-theme=night] .et{--ink:#efe3cc;--sub:#bba98a;--paper:#2a2430;--line:#5c4a35}
.et-crumbs{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 16px;font-size:16px;color:var(--sub)}
.et-crumbs button{all:unset;cursor:pointer;padding:3px 10px;border-radius:14px;color:var(--ink)}.et-crumbs button:hover{background:#b8893e22}.et-crumbs button:last-child{font-weight:700}
.et-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}
.et-tile{all:unset;box-sizing:border-box;cursor:pointer;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-height:104px;padding:14px 14px 12px 18px;border-radius:14px;background:var(--paper);border:1px solid var(--line);box-shadow:0 2px 0 #00000010,0 6px 16px #3a26160f;transition:transform .15s,box-shadow .15s;overflow:hidden;color:var(--ink)}
.et-tile::before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--t,#b8893e)}
.et-tile:hover{transform:translateY(-3px);box-shadow:0 10px 24px #3a261622}
.et-tile .ic{font-size:30px;line-height:1}.et-tile b{font-size:18px;font-weight:600}.et-tile small{font-size:12px;color:var(--sub)}
.et-tile.exam{min-height:70px;justify-content:center}.et-tile.exam b{font-size:16px}
.et-tile.on{outline:3px solid #b8893e;background:#fff3d6}html[data-theme=night] .et-tile.on{background:#3a3020}
.et-tile .tick{position:absolute;right:10px;top:8px;font-size:18px;color:#b8893e}
.et h3{margin:20px 0 10px;font-size:14px;font-weight:400;color:var(--sub);letter-spacing:.1em}
.et-mix{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 18px;padding:14px 16px;border-radius:14px;border:1px dashed #b8893e99;background:#b8893e12}
.et-mix span{flex:1;min-width:200px;font-size:15px}.et-mix span small{display:block;color:var(--sub);font-size:12px}
.et-btn{all:unset;cursor:pointer;padding:8px 16px;border-radius:999px;border:1px solid #b8893e;color:var(--ink,#4a3826);background:var(--paper,#fffaf0);font-size:14px}.et-btn:hover{background:#b8893e22}
.et-btn.primary{background:#75443f;color:#fff8e8;border-color:#75443f}.et-btn[disabled]{opacity:.45;pointer-events:none}
.et-bar{position:sticky;bottom:0;margin-top:18px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 16px;border-radius:14px;background:var(--paper);border:1px solid #b8893e;box-shadow:0 -6px 20px #3a261622}
.et-bar span{flex:1;font-size:15px}
.et-pick{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:12px;min-width:300px;padding:10px 18px 10px 12px;border-radius:14px;background:#fffaf0;border:1px solid #c9ad84;box-shadow:0 2px 0 #00000010,0 6px 16px #3a26160f;vertical-align:middle;transition:transform .15s,box-shadow .15s;color:#4a3826}
.et-pick:hover{transform:translateY(-2px);box-shadow:0 10px 22px #3a261622}
.et-pick .ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-size:24px;background:color-mix(in srgb,var(--t,#b8893e) 18%,transparent)}
.et-pick .tx{display:flex;flex-direction:column;line-height:1.25;text-align:left}.et-pick .tx small{font-size:12px;color:#8a7458}.et-pick .tx b{font-size:20px;font-weight:600}
.et-pick .chg{margin-left:auto;font-size:13px;color:#8a5b2e;border-left:1px solid #e3d3b8;padding-left:12px}
html[data-theme=night] .et-pick{background:#2a2430;border-color:#6d5536;color:#efe3cc}html[data-theme=night] .et-pick .tx small{color:#bba98a}
.et-dice{all:unset;cursor:pointer;margin-left:8px;width:44px;height:44px;border-radius:12px;display:inline-grid;place-items:center;font-size:22px;border:1px solid #c9ad84;background:#fffaf0;vertical-align:middle}
html[data-theme=night] .et-dice{background:#2a2430;border-color:#6d5536}
.et-modal{position:fixed;inset:0;z-index:500;display:flex;align-items:flex-start;justify-content:center;padding:6vh 16px;background:#1a1410aa;backdrop-filter:blur(3px);overflow:auto}
.et-modal .panel{width:min(880px,100%);padding:22px 24px 26px;border-radius:18px;background:#f7efe0;border:1px solid #b8893e;box-shadow:0 30px 80px #000a;color:#4a3826}
html[data-theme=night] .et-modal .panel{background:#1d1922;color:#efe3cc}
.et-modal header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;background:none!important;border:0!important;padding:0!important;position:static!important}.et-modal header h2{margin:0;font-size:24px;color:inherit}
/* 页面里有很多带 !important 的通用按钮样式，这里再压一层 */
html body .et .et-tile{padding:14px 14px 12px 18px!important;font-size:15px!important;background:var(--paper)!important;border:1px solid var(--line)!important;border-radius:14px!important;min-height:104px!important;height:auto!important;width:auto!important;color:var(--ink)!important;margin:0!important;text-align:left!important}
html body .et .et-tile.exam{min-height:72px!important}html body .et .et-tile.on{background:#fff3d6!important;outline:3px solid #b8893e!important}html[data-theme=night] body .et .et-tile.on{background:#3a3020!important}
html body .et .et-btn,html body .et-modal .et-btn{padding:8px 16px!important;font-size:14px!important;background:var(--paper,#fffaf0)!important;border:1px solid #b8893e!important;border-radius:999px!important;color:var(--ink,#4a3826)!important;height:auto!important;width:auto!important;margin:0!important;min-height:0!important}
html body .et .et-btn.primary{background:#75443f!important;color:#fff8e8!important;border-color:#75443f!important}
html body .et .et-crumbs button{padding:3px 10px!important;font-size:16px!important;background:none!important;border:0!important;height:auto!important;width:auto!important;margin:0!important;min-height:0!important;color:var(--ink)!important}
html body .et-pick{padding:10px 18px 10px 12px!important;font-size:16px!important;background:#fffaf0!important;border:1px solid #c9ad84!important;border-radius:14px!important;height:auto!important;width:auto!important;margin:0!important}
html[data-theme=night] body .et-pick{background:#2a2430!important;border-color:#6d5536!important}
html body .et-dice{padding:0!important;width:44px!important;height:44px!important;font-size:22px!important;background:#fffaf0!important;border:1px solid #c9ad84!important;border-radius:12px!important;margin:0 0 0 8px!important}
html[data-theme=night] body .et-dice{background:#2a2430!important;border-color:#6d5536!important}
#examGroups .et{max-width:1100px;margin:0 auto}
html body .et-modal .panel{background:#f7efe0!important;color:#4a3826!important}html[data-theme=night] body .et-modal .panel{background:#1d1922!important;color:#efe3cc!important}
html body .et-modal header{background:none!important;border:0!important;box-shadow:none!important;padding:0 0 6px!important;height:auto!important;margin:0 0 12px!important}
html body .et-modal header h2{color:inherit!important;background:none!important;font-size:24px!important}
html body .et .et-bar{position:sticky;bottom:-26px}

.et-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid var(--line)}
html body .et .et-tab{all:unset;cursor:pointer;position:relative;display:inline-flex!important;align-items:center;gap:6px;height:40px!important;padding:0 16px!important;border-radius:999px!important;background:var(--paper)!important;border:1px solid var(--line)!important;color:var(--ink)!important;font-size:15px!important}
html body .et .et-tab i{font-style:normal;font-size:18px}
html body .et .et-tab.on{background:color-mix(in srgb,var(--t) 22%,var(--paper))!important;border-color:var(--t)!important;font-weight:600}
html body .et .et-tab em{font-style:normal;min-width:20px;height:20px;border-radius:10px;background:#d4a24c;color:#2e2010;font-size:12px;display:inline-grid;place-items:center;padding:0 5px}

html body .et-level{display:inline-flex!important;align-items:center;height:20px;padding:0 9px;margin-left:6px;border-radius:999px;font-style:normal;font-size:12px!important;font-weight:600;color:#fff!important;-webkit-text-fill-color:#fff!important;background:var(--lv)!important;vertical-align:middle;letter-spacing:.04em}
`;
document.head.append(style);
/* 文件夹浏览：onPick(id) 选中一场考试；没有 onPick 时沿用页面原来的 data-exam 点击处理。mix=true 时可以组合 2–3 个方向 */
function browser(container,ids,{onPick=null,mix=false,current=null,maxPick=3}={}){const root=build(ids);let trail=[],chosen=[];const picking=mix,showMemory=!!mix&&!document.body.classList.contains('challenge15')&&!!window.DistillMemory;
 const tile=(cls,attrs,ic,title,sub,t)=>'<button class="et-tile '+cls+'" '+attrs+' style="--t:'+t+'">'+(ic?'<span class="ic">'+ic+'</span>':'')+'<b>'+esc(title)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</button>';
 function render(){let node=root;for(const n of trail)node=node.kids.get(n)||node;const top=trail[0]||'';
  let h='<div class="et">';
  if(mix)h+='<div class="et-mix"><span>点考试来选，'+(maxPick===Infinity?'想选几个都行':'可以选 1–'+maxPick+' 个')+'<small>选 2 个以上就是组合考试'+(maxPick===Infinity?'，要学的内容会相应变多。':'。难度：1 个普通，2 个困难，3 个特别困难。')+'</small></span><button class="et-btn" data-rand="1">🎲 随机 1 个</button><button class="et-btn" data-rand="2">🎲 随机 2 个</button><button class="et-btn" data-rand="3">🎲 随机 3 个</button>'+(maxPick>3?'<button class="et-btn" data-rand="5">🎲 随机 5 个</button>':'')+'</div>';
  {const tops=sortedKids(root),cnt=n=>chosen.filter(id=>(findPath(root,id)||[])[0]===n).length;if(!trail.length&&tops.length){trail=[tops[0].name];node=root.kids.get(trail[0]);}h+='<div class="et-tabs">'+tops.map(k=>'<button class="et-tab'+(trail[0]===k.name?' on':'')+'" data-tab="'+esc(k.name)+'" style="--t:'+tint(k.name)+'"><i>'+icon(k.name)+'</i>'+esc(k.name)+(cnt(k.name)?'<em>'+cnt(k.name)+'</em>':'')+'</button>').join('')+'</div>';if(trail.length>1)h+='<div class="et-crumbs">'+trail.map((n,i)=>(i?'›':'')+'<button data-crumb="'+(i+1)+'">'+esc(n)+'</button>').join('')+'</div>';}
  const kids=sortedKids(node);if(kids.length)h+='<div class="et-grid">'+kids.map(k=>tile('folder','data-folder="'+esc(k.name)+'"',icon(k.name),k.name,count(k)+' 场考试',tint(trail.length?top:k.name))).join('')+'</div>';
  if(node.exams.length)h+=(kids.length?'<h3>这一层的考试</h3>':'')+'<div class="et-grid">'+node.exams.map(e=>{const on=chosen.includes(e.id);if(picking&&e.custom&&chosen.length&&!chosen.includes(e.id))return '<button class="et-tile exam" disabled style="opacity:.45;--t:'+tint(top)+'"><b>'+esc(e.name)+'</b><small>老师题库只能单独考</small></button>';return '<button class="et-tile exam'+(on?' on':'')+'" '+(picking?'data-toggle="'+esc(e.id)+'"':'data-exam="'+esc(e.id)+'"')+' style="--t:'+tint(top)+'"><b>'+esc(e.name)+'</b>'+(e.custom?'<small>老师题库</small>':'')+(e.bankType?'<small class="v37-bank-tag" role="button" tabindex="0" title="'+({memory:'这类知识只能背下来：小模型只会答练过的原题；没练过的、或者换了问法的，它答不上来。',mixed:'一部分要背，一部分靠规律。要背的只会答教过的，靠规律的多练才能做新题。'}[e.bankType]||'学会规律才能应对新题')+'">'+({memory:'需要死记 ⓘ',mixed:'要背也靠规律 ⓘ'}[e.bankType]||'靠规律')+'</small>':'')+(showMemory?'<small class="et-memory-label">'+esc(memoryLabel(e.id))+'</small>':'')+(on?'<span class="tick">✓</span>':'')+'</button>';}).join('')+'</div>';
  if(picking&&chosen.length){const names=chosen.map(id=>E.examSpec(id).name);h+='<div class="et-bar"><span>已选：'+esc(names.join(' + '))+(chosen.length>1?'（组合考试）':'')+(maxPick!==Infinity?' '+levelChip(chosen.length):'')+'</span><button class="et-btn" data-mixcancel>清空</button><button class="et-btn primary" data-mixgo>确认</button></div>';}
  if(showMemory)h+=memoryBar(chosen);container.innerHTML=h+'</div>';}
 function pick(id,e){if(onPick){e?.stopPropagation();onPick(id);}else{const b=document.createElement('button');b.dataset.exam=id;b.hidden=true;container.append(b);b.click();b.remove();}}
 container._et=(t,e)=>{const d=t.dataset;
  if(d.tab){trail=[d.tab];render();}
  else if(d.folder){trail=[...trail,d.folder];render();}
  else if(d.crumb!==undefined){trail=trail.slice(0,+d.crumb);render();}
  else if(d.exam&&onPick&&t.isConnected){pick(d.exam,e);}
  else if(d.toggle){const i=chosen.indexOf(d.toggle),isCustom=E.examSpec(d.toggle).custom;if(i>=0)chosen.splice(i,1);else if(isCustom||chosen.some(x=>E.examSpec(x).custom))chosen=[d.toggle];else if(chosen.length<maxPick)chosen.push(d.toggle);render();}
  else if(d.mixcancel!==undefined){chosen=[];render();}
  else if(d.mixgo!==undefined){if(chosen.length===1)pick(chosen[0],e);else if(chosen.length>1)pick(E.mixId(chosen),e);}
  else if(d.rand){const pool=allExams(root).filter(x=>!x.custom),n=+d.rand,r=[];let tries=0;while(r.length<n&&tries++<200){const x=pool[Math.floor(Math.random()*pool.length)];if(r.some(y=>y.id===x.id)||(tries<120&&r.some(y=>y.trail[0]===x.trail[0])))continue;r.push(x);}pick(r.length===1?r[0].id:E.mixId(r.map(x=>x.id)),e);}};
 if(!container._etBound){container._etBound=true;container.addEventListener('click',e=>{const t=e.target.closest('button');if(t&&container._et)container._et(t,e);});}
 render();}
/* 挑战页：原下拉框隐藏，换成一张“当前考试”卡片 + 骰子；点卡片打开文件夹选择 */
function cascade(select){if(!select)return;let box=select.previousElementSibling?.classList?.contains('et-entry')?select.previousElementSibling:null;
 if(!box){box=document.createElement('span');box.className='et-entry';select.before(box);select.hidden=true;select.style.display='none';}
 const ids=[...select.options].map(o=>o.value).filter(v=>!v.startsWith('mix-')),root=build(ids),isMix=select.value.startsWith('mix-'),trail=isMix?['组合考试']:findPath(root,select.value)||[],top=isMix?'组合':trail[0]||'',spec=select.value?E.examSpec(select.value):null;
 box.innerHTML='<button class="et-pick" type="button" style="--t:'+tint(top)+'"><span class="ic">'+icon(top)+'</span><span class="tx"><small>'+esc(trail.join(' › ')||'考试')+' '+levelChip(isMix?select.value.slice(4).split('+').length:1)+'</small><b>'+esc(spec?.name||'选择考试')+'</b></span><span class="chg">换考试</span></button><button class="et-dice" type="button" title="随机换一场" aria-label="随机换一场">🎲</button>';
 const set=id=>{if(select.value===id)return;if(![...select.options].some(o=>o.value===id))select.add(new Option(E.examSpec(id).name+'（组合）',id));select.value=id;select.dispatchEvent(new Event('change',{bubbles:true}));};
 box.querySelector('.et-dice').onclick=()=>{const pool=ids.filter(id=>id!==select.value);if(pool.length)set(pool[Math.floor(Math.random()*pool.length)]);};
 box.querySelector('.et-pick').onclick=()=>modal(ids,set,select.value,true);}
function modal(ids,onPick,current,mix=false){const m=document.createElement('div');m.className='et-modal';m.innerHTML='<div class="panel"><header><h2>选一场考试</h2><button class="et-btn" data-close>返回</button></header><div class="et-body"></div></div>';document.body.append(m);
 const close=()=>m.remove();m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]'))close();});
 browser(m.querySelector('.et-body'),ids,{current,mix,onPick:id=>{close();onPick(id);}});}
window.ExamTree={build,cascade,browser,modal};
})();
