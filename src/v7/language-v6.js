/* Author-written, explicit semantic cues; no inferred etymology or dictionary claims. */
(function(root){'use strict';
const tables={
 'lang-measure':{label:'按形状和用途选量词：细长用条，平展用张，装订成册用本，大牲口用头',outputs:{细长:'条',平展:'张',成册:'本',大牲口:'头'}},
 'lang-radical':{label:'按明确字义线索找部首：水用氵，手的动作用扌，树木用木，嘴的动作用口',outputs:{水:'氵',手:'扌',树木:'木',嘴:'口'}},
 'lang-opposite':{label:'方向反过来：上↔下、左↔右、前↔后；保留动作，不随意加“不”',outputs:{上:'下',下:'上',左:'右',右:'左',前:'后',后:'前'}}
};root.DirectionalLanguageRules=tables;
function replace(kind,rows,exceptions){let i=0;const data=[];for(const [key,words] of rows)for(const word of words.split(' ')){const id=kind+'-v6-'+(++i),ruleId=kind==='han-measure'?'lang-measure':kind==='han-radical'?'lang-radical':'lang-opposite',t=tables[ruleId];let prompt,answer=t.outputs[key];if(kind==='han-measure')prompt=`按题给特征选量词：一__${word}（${key==='成册'?'装订成册':key}）`;else if(kind==='han-radical')prompt=`「${word}」在这里表示${key==='手'?'手的动作':key==='嘴'?'嘴的动作':key==='水'?'与水有关':'树木'}，部首是什么？`;else{prompt=`把“${word}${key}”改成反方向，保留动作`;answer=word+answer;}data.push({id,kind,prompt,answer,ruleId,ruleText:t.label,semanticKey:kind==='han-opposite'?word+'|'+key:key,explanation:t.label});}

for(const [prompt,answer] of exceptions)data.push({id:kind+'-v6-'+(++i),kind,prompt,answer,explanation:'这是约定俗成的搭配或字词，需要单独记忆。'});
if(data.length!==50)throw Error(kind+' needs 35 regular + 15 exceptional entries, got '+data.length);
root.DirectionalChinese=root.DirectionalChinese.filter(f=>f.kind!==kind).concat(data);}
replace('han-measure',[
 ['细长','河 路 裤子 绳子 围巾 毛巾 皮带 面条 蛇 小溪'],['平展','纸 桌子 床 地图 照片 报纸 试卷 贺卡 海报'],['成册','书 杂志 字典 词典 画册 相册 笔记本 教科书'],['大牲口','牛 猪 公牛 奶牛 水牛 黄牛 肥猪 小牛']
],[['一__马（填常用量词）','匹'],['一__鱼（填书面量词，不用“条”）','尾'],['一__鸟','只'],['一__狗','只'],['一__猫','只'],['一__鸡','只'],['一__鸭','只'],['一__船','艘'],['一__车','辆'],['一__飞机','架'],['一__花','朵'],['一__树','棵'],['一__山','座'],['一__门','扇'],['一__信','封']]);
replace('han-radical',[
 ['水','江 河 湖 海 洋 洗 流 波 浪 泳'],['手','打 拍 推 拉 抱 提 抬 扫 抓 拾'],['树木','松 柏 桃 柳 榆 桐 杨 梅'],['嘴','吃 喝 吹 唱 吐 咬 叫']
],[['「去」的部首是什么？','厶'],['「乐」的部首是什么？','丿'],['「年」的部首是什么？','干'],['「母」的部首是什么？','母'],['「民」的部首是什么？','氏'],['「皮」的部首是什么？','皮'],['「衣」的部首是什么？','衣'],['「鸟」的部首是什么？','鸟'],['「鱼」的部首是什么？','鱼'],['「马」的部首是什么？','马'],['「雨」的部首是什么？','雨'],['「足」的部首是什么？','足'],['「身」的部首是什么？','身'],['「牙」的部首是什么？','牙'],['「齿」的部首是什么？','齿']]);
replace('han-opposite',[
 ['上','向 往 朝 移到 走到'],['下','向 往 朝 移到 走到'],['左','向 往 朝 移到 走到 站到'],['右','向 往 朝 移到 走到 站到'],['前','向 往 朝 移到 走到 站到'],['后','向 往 朝 移到 走到 站到 退到']
],[['“勇敢”的反义词是？','胆怯'],['“诚实”的反义词是？','虚伪'],['“谦虚”的反义词是？','骄傲'],['“勤劳”的反义词是？','懒惰'],['“热闹”的反义词是？','冷清'],['“宽敞”的反义词是？','狭窄'],['“清楚”的反义词是？','模糊'],['“安静”的反义词是？','吵闹'],['“节约”的反义词是？','浪费'],['“成功”的反义词是？','失败'],['“接受”的反义词是？','拒绝'],['“开始”的反义词是？','结束'],['“增加”的反义词是？','减少'],['“认真”的反义词是？','马虎'],['“温暖”的反义词是？','寒冷']]);
// Editorial teaching priorities, not measured corpus frequencies. Each leaf: 10 high,20 medium,20 low.
for(const kind of new Set(root.DirectionalChinese.map(f=>f.kind))){const list=root.DirectionalChinese.filter(f=>f.kind===kind);list.forEach((f,i)=>f.frequency=i<10?'高':i<30?'中':'低');}
})(globalThis);
