/* 每种考试"全部学会"要占小模型多少记忆。数字来自 tmp\capacity 的实验（2026-11-02，Claude）：
   - items：模拟 24 局收集到的不同题目数（含讲解过程题），四舍五入；只对"要背的"考试有意义。
   - rule：题目靠规律生成、几乎无限，学会的是规律（专用网络），不按条数占记忆。
   - 标准小模型（隐藏层 96）练够后能记住至少 4700 条（4689 条混合死记题 100% 记住，还没到顶）；小号（64）约 2000 条开始掉。 */
(function(root){'use strict';
const CAPACITY={standard:4700,small:2000};
const NEEDS={
 'han-combine':{items:320},'han-opposite':{items:270},'han-measure':{items:280},'han-idiom':{items:570},'han-radical':{items:340},
 'english-plural':{items:1230},'english-past':{items:1240},'english-antonyms':{items:1200},
 'memory-capital':{items:370},'memory-province':{items:370},'memory-element':{items:370},'memory-flag':{items:330},
 'english-number':{rule:true},
 'code-shift':{rule:true},'code-number':{rule:true},'code-binary':{rule:true},'code-substitute':{rule:true},
 'life-time':{rule:true},'life-units':{rule:true},'life-money':{rule:true},'life-date':{rule:true},'life-temperature':{rule:true},
 'logic-sequence':{rule:true},'logic-symbol':{rule:true},'logic-sort':{rule:true},'logic-turn':{rule:true},'logic-inference':{rule:true}
};
// 选中的考试一共要占多少；未知考试（如玩家自建题库）按传入的条数算
function need(examIds,extraItems=0){let items=extraItems,rule=0,unknown=0;for(const id of examIds||[]){const n=NEEDS[id];if(!n)unknown++;else if(n.rule)rule++;else items+=n.items;}
 const capacity=CAPACITY.standard;return {items,rule,unknown,capacity,percent:Math.round(100*items/capacity),fits:items<=capacity};}
root.DistillMemory={CAPACITY,NEEDS,need};
})(globalThis);
