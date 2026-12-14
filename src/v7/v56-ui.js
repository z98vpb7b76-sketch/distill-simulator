/* v56 界面整理：只改展示，不改规则（challenge15.js 不动） */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);

  /* 首页：把「本地训练」状态胶囊挪进齿轮面板（按钮本身和它的点击功能不变） */
  function moveTorchPill() {
    const pill = $('v47TorchPill'), home = $('settingsHome');
    if (!pill || !home || pill.parentElement === home) return !!(pill && home);
    pill.classList.remove('v47-pill');
    pill.classList.add('v56-in-settings');
    const train = home.querySelector('.v30-live-settings-entry');
    home.insertBefore(pill, train || null);
    return true;
  }

  /* 普通模式：保留轻快暖色贴纸风，仅收好悬空的「换老师」和宠物点击提问 */
  function addSwitchButton() {
    const deck = document.querySelector('.v50-deck');
    if (deck && !$('v56Switch')) {
      const src = document.querySelector('.person.teacher > .v46-switch');
      if (src) {
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'v56Switch'; b.className = 'v50-mini';
        b.textContent = '👩 换老师';
        b.onclick = () => src.click();
        deck.appendChild(b);
      }
    }
    const baby = $('v50Baby'), ask = $('v50Ask');
    if (baby && !baby.dataset.v56Click) {
      baby.dataset.v56Click = '1';
      baby.style.cursor = 'pointer';
      // v56h：点小模型改成弹出名牌和「问问它」（见 v50-skin.js），不再直接打开对话
    }
    return !!($('v56Switch') || !deck);
  }


  /* ---------- 第 4 项：挑战模式手牌——固定大小、叠成扇形、可排序 ---------- */
  const SORTS = [
    { id: 'draw', label: '抽牌顺序' },
    { id: 'cost', label: '按费用' },
    { id: 'type', label: '按类型' },
  ];
  let sortMode = localStorage.getItem('v56HandSort') || 'draw';
  if (!SORTS.some(s => s.id === sortMode)) sortMode = 'draw';
  const TYPE_ORDER = { '教材': 0, '摸牌': 1, '小测': 2, '道具': 3 };
  function cardType(c) {
    const C = window.Challenge15;
    if (c.draw) return '摸牌';
    if (C && C.material && C.material(c)) return '教材';
    if (['quiz', 'quiz2', 'mock', 'midterm'].includes(c.kind)) return '小测';
    return '道具';
  }
  function cardCost(g, c) { try { return g.quote(c).cost; } catch (e) { return c.cost || 0; } }

  let reordering = false;
  function sortHand() {
    const hand = $('hand'), g = window.ChallengeUI && window.ChallengeUI.game;
    if (!hand || !g || !g.hand) return;
    const order = g.hand.map(c => c.uid);   // 抽牌顺序 = 规则里手牌的原顺序
    const byUid = new Map(g.hand.map(c => [c.uid, c]));
    let want = order.slice();
    if (sortMode === 'cost') want.sort((a, b) => cardCost(g, byUid.get(a)) - cardCost(g, byUid.get(b)) || order.indexOf(a) - order.indexOf(b));
    if (sortMode === 'type') want.sort((a, b) => (TYPE_ORDER[cardType(byUid.get(a))] - TYPE_ORDER[cardType(byUid.get(b))]) || cardCost(g, byUid.get(a)) - cardCost(g, byUid.get(b)) || order.indexOf(a) - order.indexOf(b));
    const els = [...hand.children], now = els.map(el => el.dataset.uid);
    if (now.join() === want.join()) return;
    const map = new Map(els.map(el => [el.dataset.uid, el]));
    reordering = true;
    want.forEach(uid => { const el = map.get(uid); if (el) hand.appendChild(el); });
    reordering = false;
  }

  /* 牌的宽度不变：放得下就并排（间距 10），放不下就往左叠，叠多少刚好铺满手牌区 */
  function layoutHand() {
    const hand = $('hand'); if (!hand) return;
    const items = [...hand.children].filter(el => el.classList.contains('in-hand')), n = items.length;
    if (!n) return;
    // 鼠标指着某张牌时，两边的牌各让开 SPREAD；两头先留出这段空，让开时也不会压到牌库和「结束回合」
    const SPREAD = 48, w = items[0].offsetWidth;
    let ov = n > 1 ? Math.min(10, (hand.clientWidth - 20 - n * w) / (n - 1)) : 0;
    const tight = ov < 0;
    if (tight) ov = (hand.clientWidth - 20 - 2 * SPREAD - n * w) / (n - 1);
    hand.classList.toggle('v56-tight', tight);
    hand.style.setProperty('--v56-spread', SPREAD + 'px');
    items.forEach((el, i) => {
      const d = i - (n - 1) / 2;
      el.style.setProperty('--v56-ov', ov + 'px');
      // 中间的牌高一点、两边低一点，但两边最低也只回到原位，不会掉出屏幕
      const k = tight ? 1.4 : 1.0, top = ((n - 1) / 2) ** 2;
      // 挑牌阶段手牌摆平，和上面挑牌那排一列一列对齐
      const flat = !tight && $('stage') && $('stage').classList.contains('v24-picking');
      el.style.setProperty('--v56-rot', (flat ? 0 : tight ? d * 1.1 : d * 0.6) + 'deg');
      el.style.setProperty('--v56-rise', (flat ? 0 : (d * d - top) * k) + 'px');
      el.style.zIndex = String(i + 1);
    });
  }

  function placeSortButton() {
    const label = $('handLabel'), btn = $('v56Sort');
    if (!label || !btn) return;
    btn.style.left = (label.offsetLeft + label.offsetWidth + 10) + 'px';
    btn.style.top = (label.offsetTop + (label.offsetHeight - btn.offsetHeight) / 2) + 'px';
  }

  function setupHand() {
    const hand = $('hand'), label = $('handLabel');
    if (!hand || !label || !document.body.classList.contains('challenge15')) return false;
    if (hand.dataset.v56) return true;
    hand.dataset.v56 = '1';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'v56Sort';
    const show = () => { btn.textContent = '⇅ ' + SORTS.find(s => s.id === sortMode).label; btn.title = '点一下换一种手牌排列方式（只改摆放，不影响出牌）'; };
    show();
    btn.onclick = () => {
      const i = SORTS.findIndex(s => s.id === sortMode);
      sortMode = SORTS[(i + 1) % SORTS.length].id;
      localStorage.setItem('v56HandSort', sortMode);
      show(); sortHand(); layoutHand(); placeSortButton();
    };
    label.insertAdjacentElement('afterend', btn);
    const refresh = () => { if (reordering) return; sortHand(); layoutHand(); placeSortButton(); };
    // v56f：渲染完立刻排好序、摆好扇形，飞牌动画才能直接飞到最终位置（以前要等观察器回调，牌先落旧位置再跳）
    window.V56Hand = { sync: refresh };
    new MutationObserver(refresh).observe(hand, { childList: true });
    new MutationObserver(placeSortButton).observe(label, { childList: true, characterData: true, subtree: true });
    if ($('stage')) new MutationObserver(() => requestAnimationFrame(refresh)).observe($('stage'), { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', () => requestAnimationFrame(refresh));
    new ResizeObserver(() => requestAnimationFrame(refresh)).observe(hand);
    refresh();
    return true;
  }

  /* 这些元素由别的脚本晚一点才生成，最多等 10 秒 */
  let tries = 0;
  const timer = setInterval(() => {
    const a = moveTorchPill(), b = addSwitchButton(), c = setupHand();
    if ((a || !document.body.classList.contains('mode-landing')) && (b || !document.querySelector('.v50-deck')) && (c || !document.body.classList.contains('challenge15')) && tries > 6) clearInterval(timer);
    if (++tries > 40) clearInterval(timer);
  }, 250);

  /* ---------- 第 8 项：「我的小模型」里还没练完的那一条，显示真实状态，不再永远是「待续」 ---------- */
  const track = new WeakMap();   // 每个训练任务：本轮开始的时间和进度，用来估算剩余时间
  function progressOf(st) {
    // 本机显卡（PyTorch）那条路 epoch 是 0–1 的比例；浏览器里训练 epoch 是第几轮
    if (st.settings && st.settings.native) return Math.max(0, Math.min(1, st.epoch || 0));
    return Math.max(0, Math.min(1, (st.epoch || 0) / Math.max(1, st.epochTotal || (st.settings && st.settings.epochs) || 20)));
  }
  function minutes(sec) {
    if (!isFinite(sec) || sec < 0) return '';
    if (sec < 60) return '不到 1 分钟';
    return '约 ' + Math.ceil(sec / 60) + ' 分钟';
  }
  function jobText(st) {
    const live = window.LiveTraining;
    if (!st) {
      if (live && live.settings && !live.settings().enabled) return { text: '没在训练：自动训练已关闭（⚙ 设置 → 真训练设置 里打开）', cls: 'off' };
      return { text: '等待开始训练…（这个页面开着就会自动接着练）', cls: 'wait' };
    }
    if (st.error) return { text: '训练中断了，已经练好的部分还在。' + String(st.error).replace(/^后台训练中断了/, '').slice(0, 60), cls: 'err' };
    const dev = st.settings && st.settings.native ? '显卡（本机 PyTorch）' : st.engine === '显卡' ? '显卡（浏览器）' : st.engine === 'CPU' ? 'CPU' : '浏览器';
    const total = st.s && st.s.history ? st.s.history.length : 0;
    const learned = total ? ' · 已学 ' + Math.min(st.trained || 0, total) + ' / ' + total + ' 条' : '';
    if (st.training) {
      const p = progressOf(st), now = Date.now();
      let t = track.get(st);
      if (!t || p + 0.001 < t.p) { t = { t0: now, p0: p, p: p }; track.set(st, t); }
      t.p = p;
      let eta = '';
      if (st.settings && st.settings.native && isFinite(st.nativeEta)) eta = minutes(st.nativeEta);
      else if (p - t.p0 > 0.02) eta = minutes((now - t.t0) / 1000 / (p - t.p0) * (1 - p));
      const pct = Math.min(99, Math.floor(p * 100));
      if (st.buildingExperts || pct >= 98) {
        return { text: '正在整理小模型并自测（' + dev + ' 最后一步较慢，请稍候或点停止）' + learned, cls: 'run', pct: 99 };
      }
      return { text: '正在用' + dev + '训练 · ' + pct + '%' + (eta ? ' · 还要' + eta : ' · 正在估算时间') + learned, cls: 'run', pct };
    }
    if (st.worker) return { text: '正在准备训练（' + dev + '）…' + learned, cls: 'wait' };
    return { text: '排队中，前一个练完就开始' + learned, cls: 'wait' };
  }
  function refreshJobs() {
    const cards = document.querySelectorAll('.v30-model-list .v56-pending-job[data-job-id]');
    if (!cards.length) return;
    const live = window.LiveTraining;
    const all = live ? [live.state, ...(live.backgroundJobs || [])].filter(Boolean) : [];
    for (const card of cards) {
      const jobId = card.dataset.jobId;
      const st = all.find(x => x.id === jobId);
      const info = jobText(st), small = card.querySelector('small');
      if (small && small.textContent !== info.text) small.textContent = info.text;
      card.dataset.v56State = info.cls;
      let stopBtn = card.querySelector('.v56-stop-job');
      if (!stopBtn && live && live.cancelJob) {
        stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'v56-stop-job';
        stopBtn.textContent = '停止训练';
        stopBtn.onclick = async () => {
          stopBtn.disabled = true;
          stopBtn.textContent = '正在停止…';
          await live.cancelJob(jobId);
          card.remove();
        };
        card.appendChild(stopBtn);
      }
      let bar = card.querySelector('.v56-job-bar');
      if (info.cls === 'run') {
        if (!bar) { bar = document.createElement('div'); bar.className = 'v56-job-bar'; bar.innerHTML = '<i></i>'; card.appendChild(bar); }
        bar.firstChild.style.width = info.pct + '%';
      } else if (bar) bar.remove();
    }
  }
  /* ⚙ 设置 → 显示：加一个「跟随系统的减少动画设置」（默认不跟随，见 v56-motion.js） */
  function addMotionSetting() {
    const card = document.querySelector('.v53-display-card');
    if (!card || $('v56FollowMotion') || !window.V56Motion) return;
    const p = document.createElement('p');
    p.innerHTML = '<label><input type="checkbox" id="v56FollowMotion"> 跟随系统的「减少动画」设置</label>' +
      '<small style="display:block;opacity:.75;margin-top:4px">' + (window.V56Motion.systemReduce ? '你的系统现在要求减少动画（远程桌面、虚拟机常见）。不勾：照常播放动画。' : '你的系统没有要求减少动画，勾不勾都一样。') + '</small>';
    const skip = card.querySelector('label:has(#settingSkip)');
    (skip ? skip.closest('p') : card.lastElementChild).insertAdjacentElement('afterend', p);
    const box = $('v56FollowMotion');
    box.checked = window.V56Motion.follow;
    box.onchange = () => window.V56Motion.setFollow(box.checked);
    // v56f：省电画面开关
    if (window.V56LowFx && !$('v56LowFx')) {
      const q = document.createElement('p'), L = window.V56LowFx;
      q.innerHTML = '<label><input type="checkbox" id="v56LowFx"> 省电画面（动画更流畅）</label>' +
        '<small style="display:block;opacity:.75;margin-top:4px">' + (L.soft ? '检测到这台电脑没有用显卡画画面（虚拟机、远程桌面常见），已自动开启。' : '这台电脑在用显卡画画面，一般不用开。') + '停掉老师呼吸、小模型漂浮这类一直在动的装饰，去掉模糊效果；出牌、摸牌动画照常。</small>';
      p.insertAdjacentElement('afterend', q);
      const b2 = $('v56LowFx'); b2.checked = L.on; b2.onchange = () => L.set(b2.checked);
    }
  }
  new MutationObserver(addMotionSetting).observe(document.body, { childList: true, subtree: true });
  setInterval(refreshJobs, 1000);
  new MutationObserver(refreshJobs).observe(document.body, { childList: true, subtree: true });
})();
