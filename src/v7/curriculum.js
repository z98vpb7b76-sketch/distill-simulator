/* Public learning-point definitions and author-written semantic exercises. */
(function(root){'use strict';
const C={
 mixed:[['mix-order','先乘除','mix-order'],['mix-bracket-small','括号内小和','mix-bracket',{sumMax:5}],['mix-bracket-large','括号内进位','mix-bracket',{sumMin:6}]],
 'code-shift':[['shift-facts','字母序号基础','shift-facts',{basis:true}],['shift-small','移1–3位','shift-rule',{shift:'small'}],['shift-large','移4位以上','shift-rule',{shift:'large'}],['shift-wrap','过Z回A','shift-rule',{shift:'wrap'}]],
 'code-reverse':[['reverse-two','两字母倒序','reverse-rule',{length:2}],['reverse-four','四字母倒序','reverse-rule',{length:4}],['reverse-six','六字母倒序','reverse-rule',{length:6}]],
 'code-number':[['number-facts','字母序号基础','number-facts',{basis:true}],['number-one','单字母序号','number-rule',{length:1}],['number-two','双字母序号','number-rule',{length:2}],['number-four','四字母序号','number-rule',{length:4}]],
 'code-binary':[['binary-facts','字母序号基础','binary-facts',{basis:true}],['binary-low','0–7','binary-rule',{range:[0,7]}],['binary-mid','8–15','binary-rule',{range:[8,15]}],['binary-high','16–26','binary-rule',{range:[16,26]}]],
 'code-substitute':[['substitute-facts','替换表基础','substitute-facts',{basis:true}],['substitute-one','单字母替换','substitute-rule',{length:1}],['substitute-two','双字母替换','substitute-rule',{length:2}],['substitute-four','四字母替换','substitute-rule',{length:4}]],
 'han-combine':[['han-combine-side','左右结构'],['han-combine-stack','上下结构'],['han-combine-parts','叠字与组合']],
 'han-idiom':[['han-idiom-first','首字补全'],['han-idiom-middle','中间补全'],['han-idiom-last','末字补全']],
 'han-opposite':[['han-opposite-direction','方向'],['han-opposite-size','大小长短'],['han-opposite-temperature','冷热明暗'],['han-opposite-action','动作'],['han-opposite-except','特例']],
 'han-measure':[['han-measure-long','条'],['han-measure-flat','张'],['han-measure-book','本'],['han-measure-animal','头'],['han-measure-except','特例（匹、尾等）']],
 'han-radical':[['han-radical-water','三点水'],['han-radical-hand','提手旁'],['han-radical-tree','木字旁'],['han-radical-mouth','口字旁'],['han-radical-except','字义不明显的特例']]
};
// 新词库是独立的事实学习点，不改变原有语义规则题。
{const W=root.DistillWordbanks;if(W){
 if(W.measure?.length)C['han-measure'].push(['han-measure-more','更多量词']);
 if(W.antonymZh?.length)C['han-opposite'].push(['han-opposite-more','更多反义词']);
 if(Object.keys(W.radicals||{}).length)C['han-radical'].push(['han-radical-more','更多偏旁']);
 }}
C['code-binary'].push(['binary-wide','27–255 数值','binary-rule',{range:[27,255]}]);
// 开源词库（wordbanks.js）扩充：成语、汉字结构各加一批常用的。游戏里每个学习点最多一两百条，完整词库留给"真训练"用。
{const W=root.DistillWordbanks;if(W){const D=root.DirectionalChinese,haveAns=new Set(D.filter(f=>f.kind==='han-combine').map(f=>f.answer)),haveIdiom=new Set(D.filter(f=>f.kind==='han-idiom').map(f=>(f.explanation.match(/「([^」]+)」/)||[])[1]));
 const ODD=new Set('看表食紫卑凭帮暴春秦奉泰奏寒舞美羡差着养盖善'); // 按字源拆、和现代字形对不上的，不出题
 let i=0;for(const w of W.idioms||[]){if(i>=300)break;if(haveIdiom.has(w))continue;i++;D.push({id:'han-idiom-wb-'+i,kind:'han-idiom',prompt:'补全成语：'+w+'。',answer:w[0],explanation:'完整成语是「'+w+'」。'});}
 const side=(W.structures?.['左右']||[]).filter(([a,b,c])=>!ODD.has(c)&&!haveAns.has(c)).slice(0,150),stack=(W.structures?.['上下']||[]).filter(([a,b,c])=>!ODD.has(c)&&!haveAns.has(c)).slice(0,80);
 side.forEach(([a,b,c],k)=>D.push({id:'han-combine-wb-l'+k,kind:'han-combine',prompt:'左边是「'+a+'」，右边是「'+b+'」，组成哪个字？',answer:c,explanation:'按现代字形，'+c+'是左右结构，左边为'+a+'，右边为'+b+'。'}));
 stack.forEach(([a,b,c],k)=>D.push({id:'han-combine-wb-t'+k,kind:'han-combine',prompt:'上面是「'+a+'」，下面是「'+b+'」，组成哪个字？',answer:c,explanation:'按现代字形，'+c+'是上下结构，上面为'+a+'，下面为'+b+'。'}));}}
for(const f of root.DirectionalChinese){if(f.kind==='han-combine')f.lessonGroup=f.prompt.startsWith('左边')?'han-combine-side':f.prompt.startsWith('上面')?'han-combine-stack':'han-combine-parts';if(f.kind==='han-idiom'){const full=f.explanation.match(/「([^」]+)」/)?.[1];if(!full||Array.from(full).length!==4)throw Error('Missing authored idiom '+f.id);const i=Number(f.id.match(/\d+$/)[0])%3,at=[0,1,3][i],chars=Array.from(full);f.answer=chars[at];chars[at]='（　）';f.prompt='补全成语：'+chars.join('')+'。'+f.prompt.split('。').slice(1).join('。');f.lessonGroup=['han-idiom-first','han-idiom-middle','han-idiom-last'][i];}}
const upper=[['宀','子','字'],['宀','女','安'],['艹','田','苗'],['艹','早','草'],['日','十','早'],['宀','玉','宝'],['竹','合','答'],['雨','田','雷'],['雨','相','霜'],['雨','路','露'],['立','日','音'],['日','生','星'],['小','大','尖'],['今','心','念']];for(const [i,[a,b,answer]]of upper.entries())root.DirectionalChinese.push({id:'combine-upper-v4-'+i,kind:'han-combine',lessonGroup:'han-combine-stack',prompt:'按常见字形，上面是「'+a+'」，下面是「'+b+'」，组成哪个字？',answer,explanation:'这里按常见现代字形记「'+answer+'」的上下部件。'});
const triples=[['金','鑫'],['水','淼'],['火','焱'],['土','垚'],['日','晶'],['石','磊'],['人','众'],['木','森']];for(const [i,[a,answer]]of triples.entries())root.DirectionalChinese.push({id:'combine-triple-v4-'+i,kind:'han-combine',lessonGroup:'han-combine-parts',prompt:'三个「'+a+'」按上面一个、下面两个排列，组成哪个字？',answer,explanation:'记住这组叠字形状：「'+answer+'」。'});
const exceptions=root.DirectionalChinese.filter(f=>f.kind==='han-opposite'&&!f.ruleId).map(f=>({...f,lessonGroup:'han-opposite-except'}));
root.DirectionalChinese=root.DirectionalChinese.filter(f=>f.kind!=='han-opposite');
const pairs=[['direction','方向反过来',{上:'下',下:'上',左:'右',右:'左',前:'后',后:'前'},['朝','向','走到','站在','移到']],['size','大小长短反过来',{大:'小',小:'大',长:'短',短:'长',宽:'窄',窄:'宽'},['很','比较','显得','有点','太']],['temperature','冷热明暗反过来',{冷:'热',热:'冷',明:'暗',暗:'明'},['很','比较','显得','有点','太']],['action','动作反过来',{进:'出',出:'进',开:'关',关:'开',升:'降',降:'升'},['请','先','再','慢慢','准备']]];
for(const [suffix,label,outputs,prefixes]of pairs){const id='lang-opposite-'+suffix;root.DirectionalLanguageRules[id]={label,outputs};let i=0;for(const [key,value]of Object.entries(outputs))for(const prefix of prefixes.slice(0,3)){i++;root.DirectionalChinese.push({id:'opposite-v4-'+suffix+'-'+i,kind:'han-opposite',lessonGroup:'han-opposite-'+suffix,prompt:'把“'+prefix+key+'”改成相反的表达，保留前面的词',answer:prefix+value,explanation:key+'与'+value+'相反，保留“'+prefix+'”。',ruleId:id,ruleText:label+'：'+Object.entries(outputs).filter((_,i)=>i%2===0).map(([a,b])=>a+'↔'+b).join('，')+'，保留前缀。',semanticKey:prefix+'|'+key});}}
root.DirectionalChinese.push(...exceptions);
{const W=root.DistillWordbanks;if(W){const D=root.DirectionalChinese;
 const seenMeasure=new Set();for(const [noun,measure] of W.measure||[]){if(!noun||!measure||seenMeasure.has(noun))continue;seenMeasure.add(noun);D.push({id:'v30-measure-'+noun,kind:'han-measure',lessonGroup:'han-measure-more',prompt:'按本课固定搭配填量词：一（　）'+noun,answer:measure,explanation:'本课记住「一'+measure+noun+'」这个搭配。'});}
 const seenOpposite=new Set();for(const [word,opposite] of W.antonymZh||[]){if(!word||!opposite||seenOpposite.has(word))continue;seenOpposite.add(word);D.push({id:'v30-opposite-'+word,kind:'han-opposite',lessonGroup:'han-opposite-more',prompt:'按本课词对，'+word+'的反义词是？',answer:opposite,explanation:'本课记住「'+word+'」与「'+opposite+'」这一组反义词。'});}
 const groups=Object.entries(W.radicals||{}),seenChars=new Set();for(let i=0;i<Math.max(0,...groups.map(([,chars])=>chars.length))&&seenChars.size<240;i++)for(const [radical,chars] of groups){const char=chars[i];if(!char||seenChars.has(char)||seenChars.size>=240)continue;seenChars.add(char);D.push({id:'v30-radical-'+char.codePointAt(0).toString(16),kind:'han-radical',lessonGroup:'han-radical-more',prompt:'按本课字典，「'+char+'」的部首是？',answer:radical,explanation:'本课按字典记住「'+char+'」的部首是「'+radical+'」。'});}
 }}
for(const group of new Set(root.DirectionalChinese.map(f=>f.lessonGroup))){const rows=root.DirectionalChinese.filter(f=>f.lessonGroup===group),hi=Math.max(1,Math.round(rows.length*.2)),mid=Math.max(1,Math.round(rows.length*.4));rows.forEach((f,i)=>{f.frequency=i<hi?'高':i<hi+mid?'中':'低';f.holdout=false;});if(rows[0]?.ruleId)for(const frequency of ['高','中','低']){const pool=rows.filter(f=>f.frequency===frequency);if(pool.length>1)pool.at(-1).holdout=true;}}
root.DirectionalCurriculum=C;
})(globalThis);
