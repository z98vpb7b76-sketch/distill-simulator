(function(root){'use strict';const VERSION=5,compare=(a,b)=>b.score-a.score||a.spent-b.spent||a.minutes-b.minutes||a.createdAt-b.createdAt||a.id.localeCompare(b.id);
class LeaderboardStore{constructor(storage,key='directional-leaderboard-v5'){this.storage=storage;this.key=key;this.data={version:VERSION,exams:{}};this.error='';try{const raw=storage.getItem(key);if(raw){const parsed=JSON.parse(raw);if(parsed.version===VERSION&&parsed.exams)this.data=parsed;else this.error='旧格式成绩未覆盖，已使用新版榜单。';}}catch(e){this.error='本机成绩暂时读不了，请先导出记录后重试。';}}
 board(exam){if(!this.data.exams[exam])this.data.exams[exam]={players:[],computers:[],paper:[],anchorSeed:null};return this.data.exams[exam];}
 save(){try{this.storage.setItem(this.key,JSON.stringify(this.data));this.error='';return true;}catch(e){this.error='本机存储不可用或已满，本次成绩暂未保存。请导出记录后清理空间。';return false;}}
 sorted(exam){const b=this.board(exam);return [...b.players,...b.computers].sort(compare);}
 setComputers(exam,rows,paper,seed){const b=this.board(exam);if(b.computers.length)return false;if(rows.length!==5||new Set(rows.map(r=>r.strategy)).size!==5)throw Error('Five real reference strategies required');b.computers=rows;b.paper=paper;b.anchorSeed=seed;return this.save();}
 add(exam,row){const b=this.board(exam),oldBest=b.players.length?[...b.players].sort(compare)[0]:null;if(!b.players.some(x=>x.id===row.id))b.players.push(row);const saved=this.save();return{saved,newRecord:!oldBest||compare(row,oldBest)<0,rank:this.sorted(exam).findIndex(x=>x.id===row.id)+1};}
 clearPlayers(exam){this.board(exam).players=[];return this.save();}
}
root.DirectionalLeaderboard={LeaderboardStore,compare};if(typeof module==='object'&&module.exports)module.exports=root.DirectionalLeaderboard;
})(typeof globalThis!=='undefined'?globalThis:this);
