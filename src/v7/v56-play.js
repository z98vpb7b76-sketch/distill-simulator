/* v56 挑战模式的牌桌表现：只改展示，不改规则（challenge15.js 不动）
 * 第 5 项：打出的牌留在牌桌上直到回合结束；新摸的牌发光；回合切换有横幅；两张过牌的说明改成「从牌库摸 N 张」
 * 第 6 项：选学习点的卡片和顶部熟悉度条用同一种写法；「教法不对」的提示说清楚哪里不对
 * 第 7 项：结束页只留「再来一局 / 看错题 / 返回主菜单」，其余收进「更多」
 */
(function () {
  'use strict';
  if (!document.body.classList.contains('challenge15')) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const C = window.Challenge15;
  const game = () => window.ChallengeUI && window.ChallengeUI.game;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || ($('skipAnimations') && $('skipAnimations').textContent.trim() === '恢复动画');

  /* ---------- 过牌说明：原来写「翻 1 张并拿走」，其实就是从牌库摸牌 ---------- */
  if (C && C.defs) {
    if (C.defs.draw) C.defs.draw[2] = '从牌库摸 1 张';
    if (C.defs.prepare) C.defs.prepare[2] = '从牌库找 2 张教材';   // v57：备课重做
  }

  const typeOf = c => c.draw ? '摸牌' : C.material(c) ? '教材' : ['quiz', 'quiz2', 'mock', 'midterm'].includes(c.kind) ? '小测' : '道具';
  const TYPE_CLASS = { '教材': 'm', '摸牌': 'd', '小测': 't', '道具': 'p' };

  /* =================== 牌桌：本回合打出的牌 =================== */
  let tableUids = [];
  function tableEl() {
    let t = $('v56Table');
    const zone = $('playZone');
    if (!t && zone) {
      t = document.createElement('div');
      t.id = 'v56Table';
      t.innerHTML = '<span class="v56-table-label">本回合已出</span><div class="v56-table-cards"></div>';
      zone.appendChild(t);
    }
    return t;
  }
  function miniHTML(c) {
    const ty = typeOf(c);
    return `<div class="v56-mini v56-${TYPE_CLASS[ty]}" data-uid="${esc(c.uid)}" title="${esc(c.name + '：' + c.text)}">` +
      `<i>${esc(c.cost)}</i><b>${esc(c.name)}</b><small>${esc(ty)}</small></div>`;
  }
  // 回合结束：牌桌上的牌收进弃牌堆
  function sweep(els) {
    const pile = $('discardPile');
    if (!pile || still()) { els.forEach(e => e.remove()); return; }
    const to = pile.getBoundingClientRect();
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
      Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, zIndex: 9999, pointerEvents: 'none' });
      ghost.classList.add('v56-ghost');
      document.body.appendChild(ghost);
      el.remove();
      ghost.animate([
        { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
        { transform: `translate(${to.left + to.width / 2 - r.left - r.width / 2}px, ${to.top + to.height / 2 - r.top - r.height / 2}px) rotate(${12 + i * 4}deg) scale(.55)`, opacity: .2 }
      ], { duration: 520, delay: i * 70, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
    });
  }
  function syncTable() {
    const g = game(), t = tableEl();
    if (!g || !t) return;
    const box = t.querySelector('.v56-table-cards');
    const now = (g.played || []).map(c => c.uid);
    // 牌桌被清空（新回合 / 新的一局）：旧牌飞进弃牌堆
    if (tableUids.length && !now.length) sweep([...box.children]);
    else if (now.length < tableUids.length || now.some((u, i) => tableUids[i] && tableUids[i] !== u)) box.innerHTML = '';
    const have = new Set([...box.children].map(e => e.dataset.uid));
    (g.played || []).forEach(c => { if (!have.has(c.uid)) box.insertAdjacentHTML('beforeend', miniHTML(c)); });
    tableUids = now;
    t.classList.toggle('empty', !now.length);
    // 牌多了往左叠，不会超出牌桌
    const kids = [...box.children], w = 112, room = Math.max(200, t.clientWidth - 60);
    const gap = kids.length > 1 ? Math.min(10, (room - kids.length * w) / (kids.length - 1)) : 0;
    kids.forEach((k, i) => { k.style.marginLeft = i ? gap + 'px' : '0'; k.style.zIndex = i + 1; });
  }
  // 出牌那一刻（规则里已经记下这张牌，但牌桌还没画）：先把位置留好，让手里那张飞过来
  window.V56Table = {
    slot(c) {
      syncTable();
      const el = document.querySelector(`#v56Table [data-uid="${CSS.escape(c.uid)}"]`);
      return el && el.offsetWidth ? el : null;
    }
  };

  /* =================== 新摸到的牌：发光几秒，看得出是哪张 =================== */
  let handSeen = null;
  function markNew() {
    const g = game(), hand = $('hand');
    if (!g || !hand) return;
    const uids = g.hand.map(c => c.uid);
    if (handSeen) {
      for (const el of hand.querySelectorAll('.card.in-hand')) {
        if (!handSeen.has(el.dataset.uid) && !el.classList.contains('v56-new')) {
          el.classList.add('v56-new');
          setTimeout(() => el.classList.remove('v56-new'), 2400);
        }
      }
    }
    handSeen = new Set(uids);
  }

  /* =================== 回合横幅 =================== */
  let lastRound = null;
  function banner(main, sub) {
    if (still()) return;
    const old = $('v56Banner'); if (old) old.remove();
    const b = document.createElement('div');
    b.id = 'v56Banner';
    b.innerHTML = `<b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    ($('stage') || document.body).appendChild(b);
    b.animate([
      { opacity: 0, transform: 'translate(-50%,-50%) scaleX(.2)' },
      { opacity: 1, transform: 'translate(-50%,-50%) scaleX(1)', offset: .18 },
      { opacity: 1, transform: 'translate(-50%,-50%) scaleX(1)', offset: .78 },
      { opacity: 0, transform: 'translate(-50%,-50%) scaleX(1.06)' }
    ], { duration: 1500, easing: 'ease-out', fill: 'forwards' }).finished.then(() => b.remove(), () => b.remove());
  }
  function watchRound() {
    const g = game();
    if (!g) return;
    if (lastRound !== null && g.round > lastRound && g.phase !== 'done') {
      const last = g.round >= g.totalRounds;
      banner(last ? '最后一回合' : '第 ' + g.round + ' 回合', '行动值 ' + g.cap + (last ? ' · 打完就期末考' : ''));
    }
    if (lastRound === null || g.round !== lastRound) { lastRound = g.round; handSeen = null; }
  }

  /* =================== 第 6 项：选学习点的卡片 =================== */
  const WARN = {
    '规律类': '⚠ 规律题光给答案效果只剩一半',
    '记忆类': '⚠ 记忆题靠背就行，讲过程有点浪费'
  };
  function rewriteTargets() {
    const grid = document.querySelector('#centerContent .v24-target-grid');
    if (!grid || grid.dataset.v56) return;
    const g = game(); if (!g) return;
    grid.dataset.v56 = '1';
    for (const card of grid.querySelectorAll('.v24-target-card')) {
      const id = card.dataset.target;
      if (!g.spec.leaves.includes(id)) continue;            // 「复印 / 追问过程」选的是手牌，不动
      const spans = card.querySelectorAll('span');
      const detail = spans[0] ? spans[0].textContent : '', fam = spans[1] ? spans[1].textContent : '';
      const kind = detail.includes('规律类') ? '规律类' : detail.includes('记忆类') ? '记忆类' : '';
      const warn = fam.includes('⚠');
      // 和顶部熟悉度条用同一段文字：右上角百分比，下面「教过 N 道（过程 M）」
      const note = document.querySelector(`#notes .note[data-leaf="${CSS.escape(id)}"]`);
      const pct = note && note.querySelector('strong') ? note.querySelector('strong').textContent : '？';
      const taught = note && note.querySelector('small') ? note.querySelector('small').textContent : '';
      const name = card.querySelector('b') ? card.querySelector('b').textContent : id;
      card.innerHTML =
        `<span class="v56-tc-head"><b>${esc(name)}</b><strong>${esc(pct)}</strong></span>` +
        `<span class="v56-tc-taught">${esc(taught)}` +
        (kind ? `<span class="v56-tc-kind">${kind === '规律类' ? '规律类 · 要讲过程' : '记忆类 · 给答案就行'}</span>` : '') + '</span>' +
        (warn && kind ? `<em class="v56-tc-warn">${WARN[kind]}</em>` : '') +
        '<i aria-hidden="true">✓</i>';
      card.classList.toggle('v56-warned', warn);
    }
  }
  // 出牌后的提示：说清楚哪里不对
  function rewriteToast() {
    const t = $('toast'); if (!t || t.hidden) return;
    if (t.textContent.trim() === '老师提醒：教法不对，只记住了一部分') {
      const p = game() && game().lastTeach && game().lastTeach.penalty;
      t.textContent = p ? '教法没对上：' + p : '教法没对上，只记住了一部分';
    }
  }

  /* =================== 第 7 项：结束页按钮 =================== */
  function setupResult() {
    const res = $('result'); if (!res || res.hidden) return;
    const head = res.querySelector('.overlay-head');
    if (!head) return;
    let bar = $('v56ResultBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'v56ResultBar';
      bar.innerHTML =
        '<button type="button" id="v56Again" class="primary">🔁 再来一局</button>' +
        '<button type="button" id="v56Wrong">📝 看错题</button>' +
        '<a id="v56Home" href="modes.html">🏠 返回主菜单</a>' +
        '<details id="v56More"><summary>更多 ▾</summary><div class="v56-more-menu"></div></details>';
      head.appendChild(bar);
      $('v56Again').onclick = () => $('again') && $('again').click();
      $('v56Wrong').onclick = showWrong;
      const back = document.querySelector('a[href="modes.html"]:not(#v56Home)');
      if (back) $('v56Home').href = back.getAttribute('href');
      document.addEventListener('click', e => { const m = $('v56More'); if (m && m.open && !m.contains(e.target)) m.open = false; });
    }
    // 次要的三个：导出记录、隐藏参考 AI、清空玩家成绩 → 收进「更多」
    const menu = bar.querySelector('.v56-more-menu');
    for (const id of ['v30ExportTraining', 'challengeV20Filter', 'clearBoard']) {
      const el = $(id);
      if (el && el.parentElement !== menu) { el.removeAttribute('style'); menu.appendChild(el); }
    }
    const wrongCount = res.querySelectorAll('#finalReport .question-list > .wrong').length;
    const label = wrongCount ? '📝 看错题（' + wrongCount + '）' : '📝 看试卷';
    if ($('v56Wrong').textContent !== label) $('v56Wrong').textContent = label;   // 只在变了时写，免得自己触发自己
  }
  function showWrong() {
    const d = document.querySelector('#finalReport details');
    if (!d) return;
    const hasWrong = !!d.querySelector('.question-list > .wrong');
    d.open = true;
    d.classList.toggle('v56-wrong-only', hasWrong);
    let sw = d.querySelector('.v56-show-all');
    if (hasWrong && !sw) {
      sw = document.createElement('button');
      sw.type = 'button'; sw.className = 'v56-show-all';
      sw.textContent = '也显示答对的题';
      sw.onclick = () => { const only = d.classList.toggle('v56-wrong-only'); sw.textContent = only ? '也显示答对的题' : '只看错题'; };
      d.querySelector('summary').after(sw);
    }
    d.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
  }

  /* =================== 每日挑战：同一场考试、同一套卡组，不能换考试、不能编辑卡组 =================== */
  function syncDaily() {
    const btn = $('daily'); if (!btn) return;
    const on = /退出/.test(btn.textContent);
    document.body.classList.toggle('v56-daily', on);
    const src = $('deckSource'); if (!src) return;
    let note = $('v56DailyDeck');
    if (on && !note) {
      note = document.createElement('span');
      note.id = 'v56DailyDeck';
      note.textContent = '今日统一卡组（所有人一样，不能编辑）';
      src.insertAdjacentElement('afterend', note);
    } else if (!on && note) note.remove();
  }

  /* =================== 牌面右上角的类型条：去掉多余的图标，「普通」不写，只写稀有度 =================== */
  function tidyTypes(root) {
    for (const el of (root || document).querySelectorAll('.card .type:not([data-v56])')) {
      el.dataset.v56 = '1';
      const t = el.textContent.replace(/^▱↗\s*/, '').trim();          // 「▱↗ 过牌 / 稀有」→「过牌 / 稀有」
      const [type, rare] = t.split('/').map(x => x.trim());
      el.textContent = rare && rare !== '普通' ? type + ' · ' + rare : type;
      if (rare && rare !== '普通') el.closest('.card').title = (el.closest('.card').title || '') + (rare === '罕见' ? '罕见牌：卡组里最多 1 张' : '稀有牌（右下角的星星就是稀有标记）');
    }
  }

  /* =================== 挑牌阶段：手牌可以看（鼠标指着会抬起），点了提示先挑牌 =================== */
  function softToast(text) {
    const t = $('toast'); if (!t) return;
    t.textContent = text; t.hidden = false;
    clearTimeout(softToast.timer); softToast.timer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  // 挑牌的那排牌和手牌同样大小、同样间距，并且左右对齐到手牌的中线，上下两排看起来是一列一列的
  function alignPicker() {
    const pk = document.querySelector('#centerContent .inline-picker'), hand = $('hand');
    if (!pk || !hand) return;
    pk.style.translate = '0 0';
    const stage = $('stage'), k = stage ? stage.getBoundingClientRect().width / 1920 : 1;
    const cards = [...hand.querySelectorAll('.card.in-hand')];
    if (!cards.length || !k) return;
    const a = cards[0].getBoundingClientRect(), b = cards[cards.length - 1].getBoundingClientRect();
    const handMid = (a.left + b.right) / 2;
    const r = pk.getBoundingClientRect(), pkMid = r.left + r.width / 2;
    pk.style.translate = ((handMid - pkMid) / k) + 'px 0';
  }

  /* =================== 挂上去 =================== */
  /* v56f：老师的提示气泡和「小测」按钮挂在老师立绘上，戴高帽子的老师会把它们挡住。
     改成固定放在牌桌左边、和牌桌顶边对齐（仍然挂在老师元素里，样式不变，只改上下位置） */
  function placeTeacherUI() {
    const person = document.querySelector('.person.teacher'), pz = $('playZone');
    const sp = $('teacherSpeech'), sk = $('teacherSkill'), label = $('handLabel');
    if (!person || !pz || !sp || !sk || !person.offsetWidth) return;
    const set = (el, prop, v) => { if (el.style.getPropertyValue(prop) !== v) el.style.setProperty(prop, v, 'important'); };
    // v56h：老师整个抬到「小测」按钮和「手牌 N/10」之间，脚底刚好在牌库上方，不再被牌库和行动值压住
    let pr = person.getBoundingClientRect();
    const sc = pr.width / person.offsetWidth * (1 / (placeTeacherUI.k || 1)) || 1;   // 舞台缩放（去掉我们自己加的缩小）
    const pzTop = pz.getBoundingClientRect().top;
    const skillBottom = pzTop + (sp.offsetHeight + 12 + sk.offsetHeight) * sc + 10 * sc;
    if (label) {
      const off = placeTeacherUI.off || 0, k0 = placeTeacherUI.k || 1;
      const baseBottom = pr.bottom - off * sc;                      // 没挪之前老师脚底在屏幕上的位置
      const baseH = pr.height / k0;
      const room = label.getBoundingClientRect().top - 6 * sc - skillBottom;
      const k = Math.max(.6, Math.min(1, room / baseH));
      const target = label.getBoundingClientRect().top - 6 * sc;
      const off2 = Math.round((target - baseBottom) / sc);
      placeTeacherUI.off = off2; placeTeacherUI.k = k;
      set(person, 'translate', '0 ' + off2 + 'px');
      set(person, 'scale', String(+k.toFixed(3)));
      set(person, 'transform-origin', '50% 100%');
      pr = person.getBoundingClientRect();
    }
    // 提示气泡和小测按钮：仍挂在老师元素里，只改上下位置，和牌桌顶边对齐（坐标换回老师自己的比例）
    const own = pr.height / person.offsetHeight || 1;
    const top = (pzTop - pr.top) / own;
    set(sp, 'top', Math.round(top) + 'px'); set(sp, 'bottom', 'auto');
    set(sk, 'top', Math.round(top + sp.offsetHeight + 12) + 'px'); set(sk, 'bottom', 'auto');
  }

  function attach() {
    const hist = $('turnHistory'), hand = $('hand'), center = $('centerContent'), toast = $('toast'), res = $('result');
    if (!hist || !hand || !center || !toast || !res) return false;
    // render() 每次都会重写 #turnHistory，借它知道「画面刚刷新过」
    new MutationObserver(() => { watchRound(); syncTable(); }).observe(hist, { childList: true });
    new MutationObserver(markNew).observe(hand, { childList: true });
    new MutationObserver(rewriteTargets).observe(center, { childList: true, subtree: true });
    new MutationObserver(rewriteToast).observe(toast, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(setupResult).observe(res, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
    const daily = $('daily');
    if (daily) { new MutationObserver(syncDaily).observe(daily, { childList: true, characterData: true, subtree: true }); syncDaily(); }
    for (const host of [hand, center, $('viewerBody'), $('openingCards')].filter(Boolean)) {
      new MutationObserver(() => tidyTypes(host)).observe(host, { childList: true, subtree: true });
    }
    tidyTypes();
    // 挑牌阶段点手牌：不出牌，提示先挑
    hand.addEventListener('click', e => {
      if (!($('stage') && $('stage').classList.contains('v24-picking'))) return;
      if (!e.target.closest('[data-uid]')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const g = game(), n = g && g.pending ? g.pending.take : 2;
      softToast('先从上面挑 ' + n + ' 张带走，再出手牌');
    }, true);
    // 挑牌区出现、手牌重排、窗口大小变化时，重新对齐
    const realign = () => requestAnimationFrame(() => requestAnimationFrame(alignPicker));
    new MutationObserver(realign).observe(center, { childList: true });
    new MutationObserver(realign).observe(hand, { childList: true });
    addEventListener('resize', realign);
    const placeT = () => requestAnimationFrame(placeTeacherUI);
    addEventListener('resize', placeT); setInterval(placeTeacherUI, 1000); placeT();
    if ($('teacherSpeech')) new MutationObserver(placeT).observe($('teacherSpeech'), { childList: true, characterData: true, subtree: true });
    return true;
  }
  let n = 0;
  const t = setInterval(() => { if (attach() || ++n > 40) clearInterval(t); }, 250);
})();

/* v59：挑战模式的小鲸鱼（#v51Pet）只能换小模型，v51 用它替换光球后「问小模型」入口丢了。
 * 在小鲸鱼下面补一个「✦ 问问它」，和普通模式一样打开 #v20Chat（看看按笔记会怎么答）。 */
(function () {
  'use strict';
  if (!document.body.classList.contains('challenge15')) return;
  let tries = 0;
  const t = setInterval(() => {
    const pet = document.getElementById('v51Pet');
    if (!pet && ++tries < 60) return;
    clearInterval(t);
    if (!pet || document.getElementById('v59Ask')) return;
    const b = document.createElement('button');
    b.id = 'v59Ask'; b.type = 'button'; b.textContent = '✦ 问问它';
    b.title = '问小模型一道题，看它按笔记会怎么答';
    b.onclick = e => {
      e.stopPropagation();
      const orb = document.querySelector('.particle-model:not(.intro-model)');
      if (orb) orb.click();
    };
    pet.after(b);
  }, 250);
})();
