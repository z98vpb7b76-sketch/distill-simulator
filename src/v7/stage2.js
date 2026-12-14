/* Authored curricula. Teachers and students use the same explicit programs;
   student execution remains gated by the notebook's sampled facts and rules. */
(()=>{'use strict';const E=globalThis.DirectionalEngine;
const pairs=s=>s.split('|').map(x=>x.split(':'));
const pluralRegular=pairs('cat:cats|dog:dogs|book:books|cup:cups|pen:pens|tree:trees|car:cars|bird:birds|desk:desks|chair:chairs|apple:apples|banana:bananas|orange:oranges|flower:flowers|window:windows|door:doors|school:schools|teacher:teachers|student:students|friend:friends|river:rivers|mountain:mountains|garden:gardens|picture:pictures|computer:computers|phone:phones|table:tables|bed:beds|bag:bags|hat:hats|coat:coats|shoe:shoes|sock:socks|ball:balls|bottle:bottles|bus:buses|box:boxes|fox:foxes|dish:dishes|brush:brushes|watch:watches|class:classes|glass:glasses|wish:wishes|bench:benches|city:cities|baby:babies|story:stories|family:families|country:countries|party:parties|library:libraries|cherry:cherries|lady:ladies|puppy:puppies');
const pluralSpecial=pairs('child:children|man:men|woman:women|person:people|tooth:teeth|foot:feet|mouse:mice|goose:geese|ox:oxen|sheep:sheep|deer:deer|fish:fish|species:species|series:series|aircraft:aircraft|knife:knives|wife:wives|life:lives|leaf:leaves|wolf:wolves|shelf:shelves|loaf:loaves|half:halves|calf:calves|thief:thieves|elf:elves|self:selves|scarf:scarves|potato:potatoes|tomato:tomatoes|hero:heroes|echo:echoes|analysis:analyses|crisis:crises|thesis:theses|basis:bases|diagnosis:diagnoses|axis:axes|parenthesis:parentheses|criterion:criteria|phenomenon:phenomena|alumnus:alumni|cactus:cacti|fungus:fungi|nucleus:nuclei|syllabus:syllabi|stimulus:stimuli|bacterium:bacteria|datum:data|medium:media');
const pastRegular=pairs('walk:walked|talk:talked|look:looked|work:worked|play:played|stay:stayed|enjoy:enjoyed|help:helped|jump:jumped|wash:washed|watch:watched|finish:finished|open:opened|close:closed|live:lived|love:loved|like:liked|dance:danced|smile:smiled|hope:hoped|move:moved|use:used|change:changed|arrive:arrived|call:called|clean:cleaned|cook:cooked|paint:painted|visit:visited|listen:listened|need:needed|want:wanted|start:started|end:ended|ask:asked|answer:answered|climb:climbed|rain:rained|snow:snowed|wait:waited|study:studied|carry:carried|try:tried|cry:cried|copy:copied|worry:worried|hurry:hurried|stop:stopped|plan:planned|shop:shopped|drop:dropped|prefer:preferred|travel:traveled|cancel:canceled|label:labeled');
const pastSpecial=pairs('be:was/were|go:went|come:came|see:saw|eat:ate|drink:drank|take:took|give:gave|write:wrote|read:read|speak:spoke|run:ran|swim:swam|sing:sang|begin:began|buy:bought|bring:brought|think:thought|teach:taught|catch:caught|find:found|feel:felt|keep:kept|sleep:slept|leave:left|meet:met|send:sent|spend:spent|build:built|make:made|have:had|do:did|say:said|tell:told|hear:heard|know:knew|grow:grew|throw:threw|fly:flew|draw:drew|break:broke|choose:chose|drive:drove|ride:rode|rise:rose|fall:fell|forget:forgot|get:got|hold:held|lose:lost|win:won|wear:wore|sell:sold|stand:stood|understand:understood');
const opposites=pairs('hot:cold|big:small|long:short|tall:short|fast:slow|old:new|young:old|happy:sad|easy:difficult|early:late|full:empty|clean:dirty|rich:poor|strong:weak|heavy:light|high:low|wide:narrow|deep:shallow|thick:thin|soft:hard|wet:dry|dark:light|loud:quiet|open:closed|alive:dead|safe:dangerous|true:false|right:wrong|good:bad|kind:cruel|near:far|inside:outside|above:below|before:after|up:down|left:right|front:back|in:out|always:never|all:none|many:few|more:less|first:last|start:finish|buy:sell|give:take|push:pull|win:lose|love:hate|remember:forget|accept:refuse|arrive:leave');
const capitals=pairs('中国:北京|日本:东京|韩国:首尔|蒙古:乌兰巴托|泰国:曼谷|越南:河内|老挝:万象|柬埔寨:金边|新加坡:新加坡|菲律宾:马尼拉|马来西亚:吉隆坡|印度:新德里|巴基斯坦:伊斯兰堡|尼泊尔:加德满都|不丹:廷布|孟加拉国:达卡|马尔代夫:马累|英国:伦敦|法国:巴黎|德国:柏林|意大利:罗马|西班牙:马德里|葡萄牙:里斯本|爱尔兰:都柏林|比利时:布鲁塞尔|卢森堡:卢森堡|瑞典:斯德哥尔摩|挪威:奥斯陆|丹麦:哥本哈根|芬兰:赫尔辛基|冰岛:雷克雅未克|波兰:华沙|捷克:布拉格|奥地利:维也纳|匈牙利:布达佩斯|希腊:雅典|罗马尼亚:布加勒斯特|保加利亚:索非亚|澳大利亚:堪培拉|新西兰:惠灵顿|加拿大:渥太华|美国:华盛顿|墨西哥:墨西哥城|巴西:巴西利亚|阿根廷:布宜诺斯艾利斯|智利:圣地亚哥|秘鲁:利马|哥伦比亚:波哥大|肯尼亚:内罗毕|摩洛哥:拉巴特|阿尔及利亚:阿尔及尔');
const provinces=pairs('北京市:京|天津市:津|河北省:冀|山西省:晋|内蒙古自治区:内蒙古|辽宁省:辽|吉林省:吉|黑龙江省:黑|上海市:沪|江苏省:苏|浙江省:浙|安徽省:皖|福建省:闽|江西省:赣|山东省:鲁|河南省:豫|湖北省:鄂|湖南省:湘|广东省:粤|广西壮族自治区:桂|海南省:琼|重庆市:渝|四川省:川|贵州省:贵|云南省:云|西藏自治区:藏|陕西省:陕|甘肃省:甘|青海省:青|宁夏回族自治区:宁|新疆维吾尔自治区:新|台湾省:台|香港特别行政区:港|澳门特别行政区:澳');
const elements=pairs('氢:H|氦:He|锂:Li|铍:Be|硼:B|碳:C|氮:N|氧:O|氟:F|氖:Ne|钠:Na|镁:Mg|铝:Al|硅:Si|磷:P|硫:S|氯:Cl|氩:Ar|钾:K|钙:Ca|钪:Sc|钛:Ti|钒:V|铬:Cr|锰:Mn|铁:Fe|钴:Co|镍:Ni|铜:Cu|锌:Zn|镓:Ga|锗:Ge|砷:As|硒:Se|溴:Br|氪:Kr|铷:Rb|锶:Sr|钇:Y|锆:Zr|铌:Nb|钼:Mo|锝:Tc|钌:Ru|铑:Rh|钯:Pd|银:Ag|镉:Cd|铟:In|锡:Sn|锑:Sb|碲:Te|碘:I|氙:Xe|铯:Cs|钡:Ba|金:Au|汞:Hg|铅:Pb|铂:Pt');
// Major flag colours, not minute coat-of-arms details. Canonical ordering is stated in each prompt.
const flags=pairs('中国:红、黄|日本:红、白|韩国:红、蓝、黑、白|法国:红、蓝、白|德国:红、黄、黑|意大利:红、绿、白|英国:红、蓝、白|爱尔兰:橙、绿、白|比利时:红、黄、黑|荷兰:红、蓝、白|卢森堡:红、蓝、白|瑞典:黄、蓝|芬兰:蓝、白|丹麦:红、白|挪威:红、蓝、白|冰岛:红、蓝、白|奥地利:红、白|波兰:红、白|捷克:红、蓝、白|匈牙利:红、绿、白|罗马尼亚:红、黄、蓝|保加利亚:红、绿、白|希腊:蓝、白|瑞士:红、白|土耳其:红、白|乌克兰:黄、蓝|爱沙尼亚:蓝、黑、白|拉脱维亚:红、白|立陶宛:红、黄、绿|马耳他:红、白|加拿大:红、白|美国:红、蓝、白|智利:红、蓝、白|哥伦比亚:红、黄、蓝|秘鲁:红、白|印度尼西亚:红、白|摩纳哥:红、白|新加坡:红、白|越南:红、黄|孟加拉国:红、绿|巴基斯坦:绿、白|沙特阿拉伯:绿、白|泰国:红、蓝、白|老挝:红、蓝、白|以色列:蓝、白|尼日利亚:绿、白|科特迪瓦:橙、绿、白|几内亚:红、黄、绿|塞内加尔:红、黄、绿|马里:红、黄、绿');
// 开源词库（wordbanks.js）扩充：只加不减，已有的条目保持原样
{const W=globalThis.DistillWordbanks;if(W){const add=(arr,rows,keyOf=r=>r[0])=>{const seen=new Set(arr.map(keyOf)),vals=new Set(arr.map(r=>r[1]));for(const r of rows){if(!r||!r[0]||!r[1]||seen.has(keyOf(r))||vals.has(r[1]))continue;seen.add(keyOf(r));vals.add(r[1]);arr.push([r[0],r[1]]);}};
 const plural=w=>/[^aeiou]y$/.test(w)?w.slice(0,-1)+'ies':/(s|x|ch|sh)$/.test(w)?w+'es':w+'s';
 const past=w=>(w==='prefer'||/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w))?w+w.at(-1)+'ed':/[^aeiou]y$/.test(w)?w.slice(0,-1)+'ied':w.endsWith('e')?w+'d':w+'ed';
 const special=new Set([...pluralSpecial.map(r=>r[0]),...Object.keys(W.pluralIrregular||{})]);
 for(const w of W.pluralRegular||[])if(!special.has(w)&&!/z$/.test(w)&&!pluralRegular.some(r=>r[0]===w))pluralRegular.push([w,plural(w)]);
 add(pluralSpecial,Object.entries(W.pluralIrregular||{}),r=>r[0]);
 const irr=new Set([...pastSpecial.map(r=>r[0]),...Object.keys(W.pastIrregular||{})]);
 for(const [w,pw] of W.pastRegular||[])if(!irr.has(w)&&past(w)===pw&&!pastRegular.some(r=>r[0]===w))pastRegular.push([w,pw]);
 for(const [w,pw] of Object.entries(W.pastIrregular||{}))if(!pastSpecial.some(r=>r[0]===w))pastSpecial.push([w,pw]);
 add(opposites,W.antonymEn||[]);add(capitals,(W.countries||[]).map(c=>[c[0],c[1]]));add(elements,W.elements||[]);}}
const tables={'english-plural-exceptions':pluralSpecial,'english-past-exceptions':pastSpecial,'english-opposite':opposites,'memory-capitals':capitals,'memory-provinces':provinces,'memory-elements':elements,'memory-flags':flags};
const leaf=(id,name,rule)=>({id,name,rule}),dir=(id,name,leaves)=>({id,name,leaves});
const categories=[{id:'life',name:'生活计算',directions:[
 dir('life-time','时间',[leaf('time-minutes','分钟进位','60 分钟是 1 小时。'),leaf('time-hour','跨小时','分钟满 60 向小时进 1。'),leaf('time-noon','跨中午','用 24 小时制计算，中午以后接着从 12 点向后数。')]),
 dir('life-units','单位换算',[leaf('unit-length','长度','1 米 = 100 厘米；1 千米 = 1000 米。'),leaf('unit-weight','重量','1 千克 = 1000 克。'),leaf('unit-volume','容量','1 升 = 1000 毫升。')]),
 dir('life-money','找零钱',[leaf('money-yuan','整元','找零 = 付款 − 价格。'),leaf('money-cent','元角分','统一成分计算，再换回元；1 元 = 100 分。')]),
 dir('life-date','日期星期',[leaf('date-week','几天后周几','每 7 天循环一次，用经过天数除以 7 的余数。'),leaf('date-month','跨月','超过本月天数就进入下月；二月要区分平年和闰年。')]),
 dir('life-temperature','温度变化',[leaf('temperature-positive','零上','升温相加，降温相减。'),leaf('temperature-negative','零下','零下温度用负数表示，升温仍是加，降温仍是减。')])]},
 {id:'logic',name:'逻辑规律',directions:[
 dir('logic-sequence','数列',[leaf('sequence-add','加几','相邻两项加固定数。'),leaf('sequence-multiply','乘几','相邻两项乘固定数。'),leaf('sequence-alternate','隔项','奇数位置和偶数位置分别看规律。'),leaf('sequence-square','平方','连续整数的平方：n × n。')]),
 dir('logic-symbol','符号规律',[leaf('symbol-alternate','交替','两个符号交替出现。'),leaf('symbol-cycle','循环','按给定的循环块重复。'),leaf('symbol-growth','增长','每组比前一组增加固定个数。')]),
 dir('logic-sort','排序',[leaf('sort-size','比大小','比较数字，按从小到大排列。'),leaf('sort-condition','按条件排','按题目给出的顺序要求排列；只输出名字。')]),
 dir('logic-turn','方向转向',[leaf('turn-once','左右转','北→东→南→西是右转顺序；左转反过来。'),leaf('turn-many','转多次','按每一步依次转向。'),leaf('turn-back','掉头','掉头是转 180 度，相当于右转两次。')]),
 dir('logic-inference','简单推理',[leaf('infer-height','谁比谁高','把高矮关系串起来，找出最高者。'),leaf('infer-truth','谁说了真话','逐一假设，只有符合“恰好一句真话”的位置才成立。')])]},
 {id:'english',name:'英语',directions:[
 dir('english-plural','变复数',[leaf('english-plural-regular','规则复数','一般加 s；s、x、ch、sh 结尾加 es；辅音加 y 结尾改 ies。'),leaf('english-plural-exceptions','复数特例','特例要单独记；本题库要求指定的常用形式。')]),
 dir('english-past','过去式',[leaf('english-past-regular','规则过去式','一般加 ed；e 结尾加 d；辅音加 y 改 ied；指定的重读闭音节双写。采用美式拼写。'),leaf('english-past-exceptions','过去式特例','不规则过去式逐个记。be 的答案写 was/were。')]),
 dir('english-number','数字读法',[leaf('english-number','数字读法','采用美式英语，百位后不加 and；两位非整十数用连字符。')]),
 dir('english-antonyms','英语反义词',[leaf('english-opposite','反义词','按题库给出的词义，记住常用反义词。')])]},
 {id:'memory',name:'常识记忆',directions:[dir('memory-capital','首都',[leaf('memory-capitals','首都','国家与首都对应记忆。')]),dir('memory-province','省份简称',[leaf('memory-provinces','省级行政区简称','按本题库约定记简称：川、贵、云、陕、甘；存在别称时不混用。')]),dir('memory-element','化学符号',[leaf('memory-elements','元素符号','首字母大写，第二个字母小写。')]),dir('memory-flag','国旗颜色',[leaf('memory-flags','主要配色','不计国徽细节；依次按红、橙、黄、绿、蓝、黑、白排列。')])]}];
const composites=[{id:'combined-math',name:'数学综合',categories:['arithmetic','life']},{id:'combined-thinking',name:'思维综合',categories:['logic','coding']},{id:'combined-language',name:'语言综合',categories:['chinese','english']},{id:'combined-primary',name:'小学综合',categories:['arithmetic','chinese','memory']},{id:'combined-all',name:'七类全科综合',categories:['arithmetic','life','logic','coding','chinese','english','memory']}];
const small=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'],tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const bases={
 'time-basis':[['unit:hour','1 小时等于多少分钟？',60]],
 'unit-basis':[['unit:metre','1 米等于多少厘米？',100],['unit:kilometre','1 千米等于多少米？',1000],['unit:kg','1 千克等于多少克？',1000],['unit:litre','1 升等于多少毫升？',1000]],
 'money-basis':[['unit:yuan','1 元等于多少分？',100]],
 'date-basis':[['unit:week','1 星期有多少天？',7],...[2024,2025,2026].flatMap(y=>Array.from({length:12},(_,i)=>['calendar:'+y+':'+(i+1),y+'年'+(i+1)+'月有多少天？',new Date(Date.UTC(y,i+1,0)).getUTCDate()]))],
 'english-number-basis':[...small.map((x,i)=>['en-number:'+i,i+' 的英语单词是什么？',x]),...tens.slice(2).map((x,i)=>['en-ten:'+(i+2),(i+2)*10+' 的英语单词是什么？',x])]
};
for(const [direction,id]of [['life-time','time-basis'],['life-units','unit-basis'],['life-money','money-basis'],['life-date','date-basis'],['english-number','english-number-basis']])categories.flatMap(c=>c.directions).find(d=>d.id===direction).leaves.unshift(leaf(id,'基础知识','先记住这个方向需要的基本单位、日期或单词。'));
function englishNumber(n,get){if(n<20)return get('en-number:'+n);if(n<100)return get('en-ten:'+Math.floor(n/10))+(n%10?'-'+get('en-number:'+n%10):'');return get('en-number:'+Math.floor(n/100))+' hundred'+(n%100?' '+englishNumber(n%100,get):'');}
function solve(p,get){const a=p.args;switch(p.op){
 case 'duration':return Math.floor(a[0]/Number(get('unit:hour')))+'小时'+a[0]%Number(get('unit:hour'))+'分钟';
 case 'clock':{const v=a[0]*Number(get('unit:hour'))+a[1]+a[2];return String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');}
 case 'convert':return a[0]*Number(get(a[1]));
 case 'money':return a[0]-a[1];case 'cents':return ((a[0]-a[1])/Number(get('unit:yuan'))).toFixed(2)+'元';
 case 'week':return ['一','二','三','四','五','六','日'][(a[0]+a[1])%Number(get('unit:week'))];
 case 'date':{let [year,month,day,plus,days]=a;days=Number(get(days));day+=plus;if(day>days){day-=days;month++;if(month>12){month=1;year++;}}return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');}
 case 'temperature':return a[0]+a[1];case 'add-sequence':return a[0]+a[1]*4;case 'mul-sequence':return a[0]*a[1]**4;case 'alt-sequence':return a[0]+a[2]*2;case 'square-sequence':return (a[0]+4)**2;
 case 'symbol-cycle':return a[0][a[1]%a[0].length];case 'growth':return a[0].repeat(a[1]+a[2]*3);
 case 'sort':return a[0].slice().sort((a,b)=>a-b).join('、');case 'condition':return a[0].slice().sort((x,y)=>(x[1]-y[1])*a[1]).map(x=>x[0]).join('、');
 case 'turn':return ['北','东','南','西'][((a[0]+a[1].reduce((s,x)=>s+x,0))%4+4)%4];case 'height':{const below=new Set(a[0].map(x=>x[1]));return a[0].map(x=>x[0]).find(x=>!below.has(x));}case 'truth':{return a.find(box=>[box===a[0],box!==a[1],box!==a[0]].filter(Boolean).length===1);}
 case 'plural':return /[^aeiou]y$/.test(a[0])?a[0].slice(0,-1)+'ies':/(s|x|ch|sh)$/.test(a[0])?a[0]+'es':a[0]+'s';
 case 'past':return (a[0]==='prefer'||(/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(a[0])))?a[0]+a[0].at(-1)+'ed':/[^aeiou]y$/.test(a[0])?a[0].slice(0,-1)+'ied':a[0].endsWith('e')?a[0]+'d':a[0]+'ed';
 case 'number':return englishNumber(a[0],get);default:throw Error('Unknown curriculum program '+p.op);
}}
function question(l,n,H){const r=H.rng(H.hash(l.id)^Math.imul(n+1,2654435761)),ri=(a,b)=>H.int(r,a,b),pick=a=>H.pick(r,a),steps=[],deps=[];let prompt,program;
 const use=(id,label,value)=>{const f=H.fact(id,label,value);steps.push(H.step(f));deps.push(f.id);return f.id;};
 if(bases[l.id]){const table=bases[l.id],[id,prompt,value]=table[n%table.length];use(id,prompt+' → '+value,value);return H.qmake(l.id,prompt,value,steps,{single:true,answerFact:id});}
 if(tables[l.id]){const table=tables[l.id],[key,value]=table[((n%table.length)+table.length)%table.length];prompt=l.id==='english-plural-exceptions'?key+' 的复数是什么？（按题库指定形式）':l.id==='english-past-exceptions'?key+' 的过去式是什么？（be 写 was/were）':l.id==='english-opposite'?'英语 '+key+' 的常用反义词是什么？（按题库指定词对）':l.id==='memory-capitals'?key+'的首都是什么？':l.id==='memory-provinces'?key+'的简称是什么？（按本题库约定）':l.id==='memory-elements'?key+'的元素符号是什么？':key+'国旗的主要配色是什么？（不计国徽细节，按红橙黄绿蓝黑白排序，用顿号分隔）';const id=use('stage2:'+l.id+':'+n%table.length,prompt+' → '+value,value);return H.qmake(l.id,prompt,value,steps,{single:true,answerFact:id});}
 const method=H.rule('method:'+l.id,l.rule);steps.push(H.step(method));const p=(op,...args)=>program={op,args};
 switch(l.id){
 case 'time-minutes':{const v=ri(60,1259);use('unit:hour','1 小时 = 60 分钟',60);prompt=v+' 分钟是几小时几分钟？（如 1小时5分钟）';p('duration',v);break;}
 case 'time-hour':case 'time-noon':{const h=l.id==='time-noon'?11:ri(1,20),m=ri(30,59),extra=ri(31,90);use('unit:hour','1 小时 = 60 分钟',60);steps.push(H.step(H.rule('carry','满位向前进位')));prompt=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+' 过 '+extra+' 分钟是几点？（24小时制 HH:MM）';p('clock',h,m,extra);break;}
 case 'unit-length':case 'unit-weight':case 'unit-volume':{const [from,to,factor,id]=l.id==='unit-length'?pick([['米','厘米',100,'unit:metre'],['千米','米',1000,'unit:kilometre']]):l.id==='unit-weight'?['千克','克',1000,'unit:kg']:['升','毫升',1000,'unit:litre'];const a=ri(1,900);use(id,'1 '+from+' = '+factor+' '+to,factor);prompt=a+' '+from+' = ? '+to+'（只写数字）';p('convert',a,id);break;}
 case 'money-yuan':{const cost=ri(1,200),paid=cost+ri(1,100);prompt='商品 '+cost+' 元，付 '+paid+' 元，应找多少元？（只写数字）';p('money',paid,cost);break;}
 case 'money-cent':{const cost=ri(1,20000),paid=Math.ceil(cost/100)*100+ri(1,10)*100;use('unit:yuan','1 元 = 100 分',100);prompt='商品 '+(cost/100).toFixed(2)+' 元，付 '+(paid/100).toFixed(2)+' 元，应找多少？（如 3.05元）';p('cents',paid,cost);break;}
 case 'date-week':{const day=ri(0,6),plus=ri(1,300);use('unit:week','1 星期 = 7 天',7);prompt='今天星期'+['一','二','三','四','五','六','日'][day]+'，'+plus+' 天后星期几？（只填一至日）';p('week',day,plus);break;}
 case 'date-month':{const year=pick([2024,2025,2026]),month=ri(1,12),days=new Date(Date.UTC(year,month,0)).getUTCDate(),day=ri(Math.max(1,days-8),days),plus=ri(9,27),id='calendar:'+year+':'+month;use(id,year+'年'+month+'月有'+days+'天',days);prompt=year+'-'+String(month).padStart(2,'0')+'-'+day+' 过 '+plus+' 天是哪天？（YYYY-MM-DD）';p('date',year,month,day,plus,id);break;}
 case 'temperature-positive':case 'temperature-negative':{const a=l.id==='temperature-positive'?ri(1,40):-ri(1,40),delta=ri(1,35)*pick([-1,1]);prompt='气温 '+a+'℃，'+(delta>0?'升高':'降低')+Math.abs(delta)+'℃ 后是多少℃？（只写带符号的数）';p('temperature',a,delta);break;}
 case 'sequence-add':{const a=ri(0,100),d=ri(1,20);prompt=Array.from({length:4},(_,i)=>a+d*i).join('、')+'、?（每次加同一个数）';p('add-sequence',a,d);break;}
 case 'sequence-multiply':{const a=ri(1,30),d=ri(2,6);prompt=Array.from({length:4},(_,i)=>a*d**i).join('、')+'、?（每次乘同一个数）';p('mul-sequence',a,d);break;}
 case 'sequence-alternate':{const a=ri(1,50),b=ri(51,100),d=ri(1,10),e=ri(1,10);prompt=[a,b,a+d,b+e].join('、')+'、?（奇偶位置分别等差）';p('alt-sequence',a,b,d,e);break;}
 case 'sequence-square':{const a=ri(1,80);prompt=Array.from({length:4},(_,i)=>(a+i)**2).join('、')+'、?（连续整数平方）';p('square-sequence',a);break;}
 case 'symbol-alternate':case 'symbol-cycle':{const symbols=['○','●','△','□','☆','◇','▲','■'],count=l.id==='symbol-alternate'?2:ri(3,5),pool=symbols.slice().sort(()=>r()-.5).slice(0,count),length=ri(4,40);prompt='循环块 '+pool.join('')+'，从第一个开始重复，第 '+(length+1)+' 个符号是什么？';p('symbol-cycle',pool,length);break;}
 case 'symbol-growth':{const symbol=pick(['○','●','△','□','☆']),start=ri(1,5),d=ri(1,4);prompt=[start,start+d,start+d*2].map(k=>symbol.repeat(k)).join(' / ')+' / ?（每组增加相同个数）';p('growth',symbol,start,d);break;}
 case 'sort-size':{const a=[...new Set(Array.from({length:8},()=>ri(-100,100)))].slice(0,4);prompt='从小到大排列 '+a.join('、')+'（用顿号分隔）';p('sort',a);break;}
 case 'sort-condition':{const heights=[1,2,3,4].map((x,i)=>['同学'+['甲','乙','丙','丁'][i],120+i*10+ri(0,9)]),order=pick([-1,1]);prompt=heights.map(x=>x[0]+' '+x[1]+'厘米').join('，')+'。按'+(order===1?'从矮到高':'从高到矮')+'排，只写名字，用顿号分隔。';p('condition',heights,order);break;}
 case 'turn-once':case 'turn-many':case 'turn-back':{const start=ri(0,3),turns=Array.from({length:l.id==='turn-once'?1:l.id==='turn-back'?ri(2,6):ri(3,9)},()=>pick(l.id==='turn-back'?[-1,1,2]:[-1,1]));prompt='开始朝'+['北','东','南','西'][start]+'，依次'+turns.map(x=>x===2?'掉头':x===1?'右转90度':'左转90度').join('、')+'，最后朝哪？（填北东南西）';p('turn',start,turns);break;}
 case 'infer-height':{const labels=['甲','乙','丙'].map(x=>x+ri(1,999)),order=pick([0,1,2]),a=labels[order],b=labels[(order+1)%3],c=labels[(order+2)%3];prompt=a+'比'+b+'高，'+b+'比'+c+'高。谁最高？';p('height',[[a,b],[b,c]]);break;}
 case 'infer-truth':{const a='甲'+ri(1,999),b='乙'+ri(1,999),c='丙'+ri(1,999);prompt='礼物只在 '+a+'、'+b+'、'+c+' 三盒之一。三句话：在'+a+'；不在'+b+'；不在'+a+'。恰好一句真话，礼物在哪盒？';p('truth',a,b,c);break;}
 case 'english-plural-regular':{const [word]=pluralRegular[n%pluralRegular.length];prompt=word+' 的规则复数是什么？';p('plural',word);break;}
 case 'english-past-regular':{const [word]=pastRegular[n%pastRegular.length];prompt=word+' 的规则过去式是什么？（美式拼写）';p('past',word);break;}
 case 'english-number':{const value=ri(0,999);const needed=new Set();function collect(x){if(x<20)needed.add('en-number:'+x);else if(x<100){needed.add('en-ten:'+Math.floor(x/10));if(x%10)needed.add('en-number:'+x%10);}else{needed.add('en-number:'+Math.floor(x/100));if(x%100)collect(x%100);}}collect(value);for(const id of needed){const v=+id.split(':')[1];use(id,v+' 的英语组成词',id.startsWith('en-ten')?tens[v]:small[v]);}prompt='把 '+value+' 写成美式英语（百位后不加 and）';p('number',value);break;}
 default:throw Error('Missing learning point '+l.id);
 }
 const answer=solve(program,id=>E.facts.get(id).value),shown=work(program);steps[0]={...steps[0],text:l.rule+' '+(shown?shown+' 本题结果：'+answer:'本题结果：'+answer)};return {...H.qmake(l.id,prompt,answer,steps),program};
}
/* 讲解过程里写出具体算式（像好老师那样一步一步算给你看），小模型照着这些步骤学，比只听一句规则更容易学会 */
function work(p){const a=p.args,D=['北','东','南','西'],W=['一','二','三','四','五','六','日'];switch(p.op){
 case 'add-sequence':{const t=[0,1,2,3].map(i=>a[0]+a[1]*i);return t[1]+'−'+t[0]+'='+a[1]+'，'+t[3]+'+'+a[1]+'='+(t[3]+a[1]);}
 case 'mul-sequence':{const t=[0,1,2,3].map(i=>a[0]*a[1]**i);return t[1]+'÷'+t[0]+'='+a[1]+'，'+t[3]+'×'+a[1]+'='+(t[3]*a[1]);}
 case 'alt-sequence':return '第1、3项：'+(a[0]+a[2])+'−'+a[0]+'='+a[2]+'，'+(a[0]+a[2])+'+'+a[2]+'='+(a[0]+a[2]*2);
 case 'square-sequence':return (a[0]+3)**2+'='+(a[0]+3)+'×'+(a[0]+3)+'，'+(a[0]+4)+'×'+(a[0]+4)+'='+(a[0]+4)**2;
 case 'symbol-cycle':{const k=a[0].length,n=a[1]+1,r=n%k||k;return '每组'+k+'个，前'+(n-r)+'个是'+(n-r)/k+'组，再数'+r+'个是'+a[0][r-1];}
 case 'growth':return (a[1]+a[2])+'−'+a[1]+'='+a[2]+'，'+(a[1]+a[2]*2)+'+'+a[2]+'='+(a[1]+a[2]*3)+'个';
 case 'turn':{let h=a[0];const out=[D[h]];for(const x of a[1]){h=((h+x)%4+4)%4;out.push(D[h]);}return out.join('→');}
 case 'week':return a[1]+'÷7='+Math.floor(a[1]/7)+'余'+a[1]%7+'，'+W[a[0]]+'+'+a[1]%7+'='+W[(a[0]+a[1])%7];
 case 'duration':return a[0]+'÷60='+Math.floor(a[0]/60)+'余'+a[0]%60;
 case 'clock':{const t=a[1]+a[2];return a[1]+'+'+a[2]+'='+t+'='+Math.floor(t/60)+'小时'+t%60+'分，'+a[0]+'+'+Math.floor(t/60)+'='+(a[0]+Math.floor(t/60))%24;}
 default:return '';}}
const provider={categories,composites,question,execute:(q,get)=>solve(q.program,get)};E.registerCurriculum(provider);const legacyAll=E.exams.find(x=>x.id==='all');if(legacyAll)legacyAll.name='三类综合（原版）';
globalThis.Stage2Curriculum={categories,composites,tables,bases,pluralRegular,pastRegular,solve};
})();


