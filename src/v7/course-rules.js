(function(root){'use strict';const E=root.DirectionalEngine;
const how={addition:'相同数位对齐，从个位加起。满十向左进1；不满十直接写本位。',subtraction:'相同数位对齐，从个位减起。不够减时向左借1，把它当作本位的10。',multiplication:'先记乘法口诀。多位数按位相乘，进位后将各行部分积按数位相加。',division:'用乘法反过来想商。除不尽时写余数，余数必须比除数小。',mixed:'先算括号，再算乘除，最后加减；同级运算从左到右。',fraction:'同分母加减只动分子；约分时分子分母同除一个非零数；比大小可以交叉相乘。','code-shift':'A到Z按顺序排列。每个字母向后数题目指定的格数，超过Z就从A继续。','code-reverse':'把最后一个字母放最前面，再往前读；每个字母本身不变。','code-number':'A=1、B=2，一直到Z=26。逐字查序号，保持字母的原顺序。','code-binary':'先查字母序号A=1到Z=26，再把序号写成二进制：不断除2记余数，最后倒着读；0写作0。','code-substitute':'使用本游戏固定替换表逐字查找，顺序不变；不是按字母表顺移。比如A→H、B→M。','han-combine':'按题目给出的左右、上下或叠放位置合成字。字形组合需要逐个记，不是部件随便拼。','han-opposite':'根据题目线索换成相反意思，题目要求保留的前缀不变；约定词对需要单独背。','han-measure':'给名词配合适的量词。题目明确提示时，细长用条、平展用张、成册用本、大牲口用头；特例单独记。','han-idiom':'按词义和语境，把常见四字成语缺少的字填回去；这类题需要背词。','han-radical':'按题意和字形认部首：氵常和水有关，扌常和手的动作有关，木常和树木有关，口常和嘴的动作有关；特例单独记。'};
const overrides={
 'add-one':'把两个一位数相加，记住具体的加法基础。','add-no-carry':'相同数位对齐，各位分别相加；本学习点每一位都不满十。','add-carry':'从个位相加，满十写个位并向十位进1；十位还要加上进位。','add-three':'个位、十位、百位对齐，从右往左相加，进位也一起加。','add-chain':'从左到右，先求前两个数的和，再加下一个数。',
 'sub-one':'求两个一位数的差；本题库也会出现负数，不能把减法交换顺序。','sub-no-borrow':'各位对齐，从个位减起；本学习点不需要借位。','sub-borrow':'个位不够减时，向十位借1，当作个位的10，再继续减。','sub-three':'相同数位对齐，从右往左减；某位借走的1要记得扣掉。',
 'mul-table':'把两个一位数的乘积记作口诀；交换两个因数，乘积相同。','mul-two-one':'先乘个位，再乘十位，别漏掉进位；按数位把结果合起来。','mul-two-two':'先乘第二个数的个位，再乘它的十位；第二行向左错一位，最后相加。',
 'div-table':'从乘法口诀反推：除数乘几等于被除数，商就是几。','div-exact':'从高位开始试商，乘回去再相减，余下的数和下一位一起继续除。','div-remainder':'先求整数商，再用被除数减去商乘除数；剩下的数小于除数。',
 'mix-order':'没有括号时，先乘除后加减；例如2+3×4先算3×4。','mix-bracket-small':'先算小括号里的加法，再用括号的结果乘外面的数。','mix-bracket-large':'先算括号，括号里的加法满十要进位，再乘外面的数。','frac-same':'分母相同，只把分子相加，分母不变；本题不必约分。','frac-reduce':'找分子和分母的公因数，同时相除，直到不能再约。','frac-compare':'比较a/b和c/d时，比较a×d和c×b，按结果填<、=或>。',
 'shift-facts':'A=1、B=2，按字母表数到Z=26；这里先记字母的序号。','number-facts':'逐个记住字母序号，A=1，Z=26。','binary-facts':'先记字母序号，A=1，Z=26；这个基础点还没有要求转换二进制。','substitute-facts':'记本游戏给出的固定替换表；字母D替换成W，不是序号加一。',
 'han-combine-side':'把题给左边部件放在左边、右边部件放在右边，记住合成后的常见字。','han-combine-stack':'把题给上面部件放上面、下面部件放下面，记住对应的常见字。','han-combine-parts':'按指定的叠放位置认字，例如三个木按上一个、下两个排列是森。',
 'han-opposite-except':'这类反义词没有本游戏可套用的通用变换规则，须记住具体词对。','han-measure-long':'题目明确提示细长时选条，例如一条面条；约定特例另记。','han-measure-flat':'题目明确提示平展时选张，例如一张纸；不是所有扁平物都用张。','han-measure-book':'题目提示装订成册时选本，例如一本书。','han-measure-animal':'题目提示大牲口时选头，例如一头牛；马用匹等特例须另记。','han-measure-except':'具体搭配单独记，例如一匹马、一尾鱼，不能仅凭形状推断。','han-radical-water':'看见题目明确的水义线索，联想氵（三点水），再核对字形。','han-radical-hand':'看见题目明确的手部动作线索，联想扌（提手旁），再核对字形。','han-radical-tree':'看见题目明确的树木线索，联想木字旁，再核对字形。','han-radical-mouth':'看见题目明确的嘴部动作线索，联想口字旁，再核对字形。','han-radical-except':'这些字的部首不能按本游戏的语义规律推出，须逐字记忆。'
};

const what={addition:'让模型学会把几个数相加，算出一共是多少。',subtraction:'让模型学会从一个数里减去另一个数，算出还剩多少。',multiplication:'让模型学会算几个相同数合在一起是多少。',division:'让模型学会平均分，算每份多少，以及是否有余数。',mixed:'让模型学会按先后顺序计算含有多种运算的算式。',fraction:'让模型学会分数加减、约分和比较大小。','code-shift':'让模型学会按指定格数，把字母换成字母表后面的字母。','code-reverse':'让模型学会把一串字母从后往前重写。','code-number':'让模型学会把字母写成它在字母表中的序号。','code-binary':'让模型学会把字母序号写成只含0和1的二进制数。','code-substitute':'让模型学会查固定对照表，把每个字母换成指定的另一个字母。','han-combine':'让模型学会按左右、上下等位置，把部件合成一个汉字。','han-opposite':'让模型学会把词换成意思相反的词。','han-measure':'让模型学会给名词选量词，比如一本书、一条鱼。','han-idiom':'让模型学会根据词义补全四字成语中缺少的字。','han-radical':'让模型学会看一个字的意思和字形，判断它属于哪个部首。'};
how['code-reverse']='从最后一个字母开始，依次往前抄，每个字母本身不变。';
const cards={};for(const d of E.catalog.directions){const q=E.question((d.leaves.find(l=>!l.id.endsWith('-facts'))||d.leaves[0]).id,17);cards[d.id]={id:d.id,name:d.name,what:d.leaves[0].native?'学习'+d.name+'的规则或知识。':d.custom?(d.leaves[0].customVersion===2?'用学到的知识单元模拟答题；学习题和考试题分开。':'按固定题库记忆；未验证的答案以题库为准。'):what[d.id],how:(d.custom||d.leaves[0].native)?d.leaves.map(l=>l.rule).join('；'):how[d.id],example:q};for(const l of d.leaves){const q=E.question(l.id,17);cards[l.id]={id:l.id,name:d.name+' · '+l.name,what:l.native?'学习'+l.name+'，方法与基础要配合。':l.custom?(l.customVersion===2?'学习题里的事实和方法，用于模拟回答新题。':'学习并记忆这份题库中的答案。'):overrides[l.id]?'让模型学会：'+overrides[l.id].split('；')[0]:what[d.id]+'这一课练'+l.name+'。',how:l.rule||overrides[l.id]||q.steps.find(s=>s.type==='rule')?.label||how[d.id],example:q};}}
for(const id of ['code-reverse','reverse-two','reverse-four','reverse-six']){cards[id].how=how['code-reverse'];cards[id].extraExample='CAT → TAC　·　HELLO → OLLEH';}
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const questionMarkup=prompt=>{const text=esc(prompt),blank='<mark class="answer-slot">□</mark>';return /__|（　）|\?|？/.test(prompt)?text.replace(/__|（　）|\?|？/g,blank):text+' → '+blank;};
const markup=id=>{const c=cards[id];if(!c)return '';if(c.tip)return '<article class="rule-card"><h2>'+esc(c.name)+'</h2><p style="display:block">'+esc(c.tip)+'</p></article>';return '<article class="rule-card"><h2>'+esc(c.name)+'</h2><p><b>考什么</b><span>'+esc(c.what)+'</span></p><p><b>怎么做</b><span>'+esc(c.how)+'</span></p><p><b>例题</b><span>'+(c.extraExample?esc(c.extraExample).replace(/TAC|OLLEH/g,x=>'<mark>'+x+'</mark>'):questionMarkup(c.example.prompt)+' → <mark>'+esc(c.example.answer)+'</mark>')+'</span></p></article>';};
const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 8.7a2.8 2.8 0 0 1 5.4 1c0 2-2.7 2.1-2.7 4"/><path d="M12 17h.01"/></svg>';
function info(id){return cards[id]?'<span tabindex="0" class="rule-info" data-rule="'+id+'" aria-label="看规则：'+esc(cards[id].name)+'">'+icon+'</span>':'';}
function scope(spec){return [...new Set(spec.leaves.map(id=>E.catalog.leaves.find(l=>l.id===id).direction))];}
let tip,active,longPress,suppressClick=false,lastPointer='mouse',hinted=false;
function hide(){clearTimeout(longPress);if(tip){tip.dataset.open='false';tip.setAttribute('aria-hidden','true');}if(active){active.removeAttribute('aria-describedby');active=null;}}
function show(id,anchor){if(!anchor||!cards[id])return;hide();if(!tip){tip=document.createElement('div');tip.id='courseRuleTooltip';tip.className='rule-tooltip';tip.setAttribute('role','tooltip');document.body.append(tip);}active=anchor;tip.innerHTML=markup(id);tip.dataset.open='true';tip.setAttribute('aria-hidden','false');anchor.setAttribute('aria-describedby',tip.id);
 const a=anchor.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,gap=12,pad=10;
 const clamp=(v,max)=>Math.max(pad,Math.min(v,max-pad));
 const candidates=[{x:a.right+gap,y:a.top},{x:a.left-w-gap,y:a.top},{x:a.left,y:a.bottom+gap},{x:a.left,y:a.top-h-gap}];
 const buttons=[...document.querySelectorAll('button,a,input,select')].filter(x=>x!==anchor&&!x.contains(anchor)&&x.getClientRects().length).map(x=>x.getBoundingClientRect());
 const area=(a,b)=>Math.max(0,Math.min(a.x+w,b.right)-Math.max(a.x,b.left))*Math.max(0,Math.min(a.y+h,b.bottom)-Math.max(a.y,b.top));
 for(const c of candidates){c.penalty=Math.max(0,pad-c.x)+Math.max(0,c.x+w+pad-innerWidth)+Math.max(0,pad-c.y)+Math.max(0,c.y+h+pad-innerHeight);c.x=clamp(c.x,innerWidth-w);c.y=clamp(c.y,innerHeight-h);c.score=c.penalty*10000+buttons.reduce((n,b)=>n+area(c,b),0);}
 const best=candidates.sort((a,b)=>a.score-b.score)[0];tip.style.left=best.x+'px';tip.style.top=best.y+'px';
}
function annotate(){const exam=document.getElementById("examName"),source=document.querySelector("#introExam .rule-info");if(exam&&source&&!exam.querySelector(".rule-info"))exam.insertAdjacentHTML("beforeend",info(source.dataset.rule));for(const el of document.querySelectorAll('.point,.point-label,.direction-group>summary,.course-card>b,#introExam,#examName,#exam,#startExam')){const first=el.querySelector('[data-rule]');if(first)el.dataset.rule=first.dataset.rule;}if(hinted)return;const el=[...document.querySelectorAll('#introExam .rule-info,#startExam .rule-info,#exam .rule-info,#examName .rule-info')].find(x=>x.getClientRects().length);if(!el)return;hinted=true;let seen=false;try{seen=localStorage.getItem('distill-rule-hover-hint-v10')==='yes';localStorage.setItem('distill-rule-hover-hint-v10','yes');}catch{}if(!seen){el.classList.add('rule-hint');setTimeout(()=>el.classList.remove('rule-hint'),3000);}}
function encounter(){annotate();}
function bind(){document.addEventListener('pointerover',e=>{lastPointer=e.pointerType||'mouse';if(lastPointer==='touch')return;const el=e.target.closest('[data-rule]');if(el&&el!==active)show(el.dataset.rule,el);});document.addEventListener('pointerout',e=>{if(active&&!active.contains(e.relatedTarget))hide();});
 document.addEventListener('focusin',e=>{const el=e.target.closest('.rule-info');if(el&&lastPointer!=='touch')show(el.dataset.rule,el);});document.addEventListener('focusout',hide);
 document.addEventListener('pointerdown',e=>{lastPointer=e.pointerType||'mouse';if(lastPointer!=='touch')return;hide();const el=e.target.closest('[data-rule]');if(!el)return;const x=e.clientX,y=e.clientY;longPress=setTimeout(()=>{suppressClick=el;show(el.dataset.rule,el);},420);const move=ev=>{if(Math.abs(ev.clientX-x)+Math.abs(ev.clientY-y)>12){hide();document.removeEventListener('pointermove',move);}};document.addEventListener('pointermove',move);const done=()=>{hide();setTimeout(()=>suppressClick=false,400);document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',done);document.removeEventListener('pointercancel',done);};document.addEventListener('pointerup',done);document.addEventListener('pointercancel',done);},true);
 document.addEventListener('click',e=>{if(e.target.closest('.rule-info')||(suppressClick&&suppressClick.contains(e.target))){e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}hide();},true);
 document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-rule]'))e.preventDefault();});document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if(e.target.closest('.rule-info')&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();}},true);
 addEventListener('scroll',hide,true);addEventListener('resize',hide);const observer=new MutationObserver(()=>{if(active&&!active.isConnected)hide();annotate();});observer.observe(document.getElementById('stage'),{childList:true,subtree:true});annotate();
}

// 新加 18 个方向的说明改成大白话：考什么 = 一句话说清题目长什么样；怎么做 = 像给小学生讲一样的做法。
const PLAIN={
'time-basis':['记住时间单位之间的换算。','1 小时 = 60 分钟，1 分钟 = 60 秒，1 天 = 24 小时。'],
'time-minutes':['把一大堆分钟换成"几小时几分钟"。','每 60 分钟凑成 1 小时，剩下不到 60 的就是分钟。比如 130 分钟 = 2 小时 10 分钟。'],
'time-hour':['某个时间再过几分钟，是几点？','先把分钟加起来；满 60 就给小时加 1，分钟减 60。'],
'time-noon':['过了中午 12 点的时间计算。','用 24 小时制：中午 12 点之后接着数 13、14 点……不要回到 1 点。'],
'unit-basis':['记住常用单位的换算关系。','1 千米 = 1000 米，1 千克 = 1000 克，1 升 = 1000 毫升，1 元 = 100 分。'],
'unit-length':['长度单位互相换算。','千米变米：乘 1000；米变厘米：乘 100。大单位变小单位，数字变大。'],
'unit-weight':['重量单位互相换算。','千克变克：乘 1000。'],
'unit-volume':['容量单位互相换算。','升变毫升：乘 1000。'],
'money-basis':['记住钱的单位。','1 元 = 10 角 = 100 分。'],
'money-yuan':['买东西付了钱，该找回多少？','找零 = 付的钱 − 东西的价格。'],
'money-cent':['带角和分的找零。','先都换成"分"来减，减完再换回元。比如 95.00 − 92.71 = 2.29 元。'],
'date-basis':['记住每个月有多少天。','大月 31 天（1、3、5、7、8、10、12 月），小月 30 天，二月平年 28 天、闰年 29 天。'],
'date-week':['今天星期几，过几天是星期几？','星期 7 天一轮：把天数除以 7，只看余数，往后数余数那么多天。'],
'date-month':['某天再过几天，是几月几号？','先数到本月最后一天，剩下的天数从下个月 1 号接着数。'],
'temperature-positive':['零上的气温升高或降低。','升高就加，降低就减。'],
'temperature-negative':['零下的气温升高或降低。','零下几度就是负几。降低就再往下减，升高就往上加，可以越过 0 度。'],
'sequence-add':['一串数每次加同一个数，下一个是几？','看相邻两个数差多少，最后一个数再加上这个差。'],
'sequence-multiply':['一串数每次乘同一个数，下一个是几？','用后一个数除以前一个数找出倍数，再乘上去。'],
'sequence-alternate':['两串数交叉排在一起，下一个是几？','把第 1、3、5…个数看成一串，第 2、4、6…个数看成另一串，分别找规律。'],
'sequence-square':['一串数是 1×1、2×2、3×3…这样的平方数。','认出最后一个是几乘几，下一个就是再大 1 的数自己乘自己。'],
'symbol-alternate':['两个符号轮流出现，第几个是什么？','位置是单数就是第一个符号，双数就是第二个。'],
'symbol-cycle':['一组符号反复出现，第几个是什么？','用位置除以一组的个数，看余数：余 1 就是第一个，余 0 就是最后一个。'],
'symbol-growth':['每组符号越来越多，下一组有几个？','看每组比上一组多几个，下一组再多这么多。'],
'sort-size':['把几个数从小到大排好。','负数比 0 小，负号后面数越大反而越小；再排正数。'],
'sort-condition':['按身高、分数等条件给人排队。','先比较数字排好顺序，最后只写名字。'],
'turn-once':['朝某个方向站，转一次后朝哪？','右转就是顺时针：北→东→南→西→北；左转反过来。'],
'turn-many':['连续转好几次，最后朝哪？','一步一步跟着转；也可以数：右转算 +1、左转算 −1，最后看净转了几次。'],
'turn-back':['转身里有"掉头"，最后朝哪？','掉头就是转半圈，等于右转两次：北变南、东变西。'],
'infer-height':['给几句"谁比谁高"，找出最高的人。','把人排成一队：甲比乙高、乙比丙高，那么甲站最前面，甲最高。'],
'infer-truth':['三句话里只有一句是真的，礼物在哪个盒子？','挨个假设"礼物在甲盒"，数一数三句话里有几句对；刚好只有一句对的那个盒子就是答案。'],
'english-plural-regular':['英语名词变复数（有规律的）。','一般加 s；以 s、x、ch、sh 结尾加 es；辅音字母 + y 结尾，把 y 改成 ies。'],
'english-plural-exceptions':['英语复数的特殊词。','没有规律，要一个个背：life→lives，child→children，man→men。'],
'english-past-regular':['英语动词变过去式（有规律的）。','一般加 ed；e 结尾只加 d；辅音 + y 改成 ied；stop 这类要双写最后一个字母。'],
'english-past-exceptions':['英语过去式的特殊词。','没有规律，要一个个背：think→thought，go→went，see→saw。'],
'english-number-basis':['记住 1–19 和整十的英语单词。','比如 17 = seventeen，40 = forty。'],
'english-number':['把一个数写成英语单词。','先读几百（hundred），再读后两位；两位数中间加短横，比如 47 = forty-seven。'],
'english-opposite':['英语单词的反义词。','成对背：deep↔shallow，hot↔cold。'],
'memory-capitals':['国家的首都是哪里。','一对一背：英国→伦敦，法国→巴黎。'],
'memory-provinces':['省份的简称。','一对一背：湖南→湘，四川→川，广东→粤。'],
'memory-elements':['化学元素的符号。','第一个字母大写，第二个小写：氩→Ar，铁→Fe。'],
'memory-flags':['国旗主要有哪几种颜色。','只看大色块，不看图案细节，按红、橙、黄、绿、蓝、黑、白的顺序写。']};
for(const [id,[what,how]] of Object.entries(PLAIN))if(cards[id])Object.assign(cards[id],{what,how});
for(const d of E.catalog.directions){const c=cards[d.id];if(!c||!d.leaves.some(l=>PLAIN[l.id]))continue;const ls=d.leaves.filter(l=>PLAIN[l.id]);c.what='这场考 '+ls.length+' 种题：'+ls.map(l=>l.name).join('、')+'。';c.how=ls.map(l=>l.name+'：'+PLAIN[l.id][1]).join('\n');}
root.CourseRules={cards,info,markup,show,hide,encounter,scope,questionMarkup};if(typeof document!=='undefined')bind();})(globalThis);
