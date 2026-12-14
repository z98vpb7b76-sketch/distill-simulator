/* v56：动画默认一直播放，不再跟着系统的「减少动画」走。
 * 原因：远程桌面、Hyper-V 虚拟机、部分笔记本的省电模式，都会让浏览器报告「系统要求减少动画」，
 * 游戏以前看到这个就把出牌、摸牌等所有动画关掉，玩家只看到牌「闪一下就没了」。
 * 想关动画：牌桌上的「跳过动画」按钮，或 ⚙ 设置 → 显示 → 跳过动画。
 * 真的需要跟随系统（比如晕动症）：⚙ 设置 → 显示 → 勾「跟随系统的减少动画设置」。
 * 这个文件要在其他脚本之前加载。
 */
/* v56f：省电画面。没有显卡（虚拟机、远程桌面、老电脑）时浏览器用 CPU 画画面，
 * 一直在动的东西（老师呼吸、小模型漂浮）、模糊背景、飞行中的牌的阴影都会拖慢所有动画。
 * 自动检测到「软件渲染」就开启：停掉一直循环的待机动画、去掉模糊和飞牌阴影；出牌摸牌动画照常播放。
 * ⚙ 设置 → 显示 里可以手动开关（存在 localStorage 的 v56-lowfx：'1' 开 / '0' 关 / 不存 = 自动）。 */
(function () {
  'use strict';
  let pref = null; try { pref = localStorage.getItem('v56-lowfx'); } catch (e) {}
  let renderer = '', soft = false;
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) soft = true;
    else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      soft = /swiftshader|basic render|llvmpipe|softpipe|software|microsoft basic/i.test(renderer);
    }
  } catch (e) {}
  const on = pref === '1' || (pref !== '0' && soft);
  window.V56LowFx = { on, auto: pref == null, soft, renderer,
    set(v) { try { if (v == null) localStorage.removeItem('v56-lowfx'); else localStorage.setItem('v56-lowfx', v ? '1' : '0'); } catch (e) {} location.reload(); } };
  if (!on) return;
  document.documentElement.classList.add('v56-lowfx');
  // 一直循环的 CSS 动画（呼吸、漂浮、闪光）暂停在当前帧
  const pauseLoops = () => { try { for (const a of document.getAnimations()) { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && t.iterations === Infinity && a.playState === 'running') a.pause(); } } catch (e) {} };
  setInterval(pauseLoops, 1500); addEventListener('load', pauseLoops);
})();
(function () {
  'use strict';
  const KEY = 'v56-follow-system-motion';
  let follow = false;
  try { follow = localStorage.getItem(KEY) === '1'; } catch (e) {}
  const real = window.matchMedia ? window.matchMedia.bind(window) : null;
  const systemReduce = real ? real('(prefers-reduced-motion: reduce)').matches : false;
  window.V56Motion = {
    systemReduce,
    get follow() { return follow; },
    setFollow(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} location.reload(); }
  };
  if (follow || !real || !systemReduce) return;   // 系统没要求减少动画，或玩家选了跟随系统：什么都不改

  // 1) 脚本里的判断：问「要不要减少动画」一律回答「不要」
  window.matchMedia = function (q) {
    const s = String(q).replace(/\s+/g, '');
    if (s.includes('prefers-reduced-motion:reduce')) return real('not all');
    if (s.includes('prefers-reduced-motion:no-preference')) return real('all');
    return real(q);
  };
  // 2) 样式表里的 @media (prefers-reduced-motion: reduce) 规则：停用；no-preference 的规则：改成总是生效
  function patch(rules) {
    for (const r of rules) {
      if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) {
        const t = r.media.mediaText.replace(/\s+/g, '');
        // 注意「prefers-reduced-motion」本身就含 reduce 这几个字母，要看冒号后面
        if (t.includes('motion:reduce')) r.media.mediaText = 'not all';
        else if (t.includes('motion:no-preference')) r.media.mediaText = 'all';
      }
      if (r.cssRules) { try { patch(r.cssRules); } catch (e) {} }
    }
  }
  const done = new WeakSet();
  function patchAll() {
    for (const sh of document.styleSheets) {
      if (done.has(sh)) continue;
      try { patch(sh.cssRules); done.add(sh); } catch (e) { /* 还没加载完，下次再试 */ }
    }
  }
  patchAll();
  document.addEventListener('DOMContentLoaded', patchAll);
  window.addEventListener('load', patchAll);
  new MutationObserver(patchAll).observe(document.documentElement, { childList: true, subtree: true });
  // 样式表异步加载完时不一定有 DOM 变化，前几秒再补几次
  let n = 0; const t = setInterval(() => { patchAll(); if (++n > 20) clearInterval(t); }, 250);
})();
