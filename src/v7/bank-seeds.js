/* 游戏自带的示范题库：第一次打开时放进“我的题库”，以后玩家删掉也不再自动加回来。 */
(function(){'use strict';
 const KEY='distill-bank-seed-crypto-1';
 async function install(){try{if(!window.CustomExams||localStorage.getItem(KEY))return;const r=await fetch('../../banks/crypto.json');if(!r.ok)return;const bank=await r.json();CustomExams.save(localStorage,bank);localStorage.setItem(KEY,'1');try{CustomExams.register(CustomExams.read(localStorage).at(-1))}catch{}document.dispatchEvent(new CustomEvent('distill-banks-changed'));}catch(e){console.warn('示范题库没有放进去：',e.message)}}
 install();
})();
