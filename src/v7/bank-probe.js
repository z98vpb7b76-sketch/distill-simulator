/* 题库难度试练：有公式的题库保存后，后台用一个小模型试练约 1 分钟，测出每个学习点的难易，用来算预估分。
   结果存在玩家浏览器里，按题库保存；试练没做完时预估分用默认曲线。 */
(function(root){'use strict';
 const KEY='distill-bank-probe-v1',queue=[];let running=false;
 function all(){try{return JSON.parse(root.localStorage?.getItem(KEY)||'{}')}catch{return {}}}
 function get(id){return all()[id]||null;}
 function store(id,map){try{const data=all();data[id]=map;root.localStorage.setItem(KEY,JSON.stringify(data));}catch{}}
 function next(){if(running||!queue.length)return;const {bank,id}=queue.shift();running=true;const url=URL.createObjectURL(new Blob([root.LiveTrainingWorkerSource],{type:'text/javascript'})),w=new Worker(url),done=()=>{w.terminate();URL.revokeObjectURL(url);running=false;next();};w.onerror=done;w.onmessage=e=>{const m=e.data;if(m.type==='probe'){store(id,m.scores);root.DirectionalEngine?.setProbe?.(id,bank,m.scores);done();}else if(m.type==='error')done();};w.postMessage({type:'probe',bank});}
 function run(bank,id){if(typeof Worker==='undefined'||!root.LiveTrainingWorkerSource||get(id)||!bank.learningPoints?.some(p=>p.generators?.length)||queue.some(x=>x.id===id))return;queue.push({bank,id});next();}
 root.BankProbe={run,get};
})(globalThis);
