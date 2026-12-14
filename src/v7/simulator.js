(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let state = null;
  let activeSession = '';
  let userPicked = false;   // 房主自己点了某段对话后，不再自动跳走，直到下一条新提问进来
  let knownPendingIds = new Set();
  const drafts = new Map(); // 保留玩家正在打一半的冒充回复，不被轮询刷新清空
  let cfgTimer = null;
  let toastTimer = null;
  let configPatch = {};
  let configQueue = Promise.resolve();
  let configBusy = 0, revision = 0, polling = false;
  const modelLink = new URLSearchParams(location.search);

  const QUICK_REPLIES = [
    '这个我没学过，但我偷偷猜你是在故意考我。',
    '让我翻翻笔记……这题还真见过。',
    '让我翻一下笔记本……嗯，这道题超纲了，但我可以破例陪你聊两句。',
    '刚才那题是我自己算的，这句算我自由发挥。',
  ];

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(740, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.11);
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      o.connect(g); g.connect(ctx.destination);
      o.onended = () => ctx.close().catch(() => {});
      o.start(); o.stop(ctx.currentTime + 0.26);
    } catch {}
  }

  /* v60：直接双击 .html 打开时（file://）没有游戏服务器，分享功能用不了，要明确告诉玩家改用 bat */
  function showServerWarn() {
    const el = $('serverWarn');
    if (location.protocol === 'file:') el.innerHTML = '现在是直接双击网页打开的游戏，<b>分享功能用不了</b>。请关掉这个网页，到游戏文件夹里双击 <b>启动游戏.bat</b>（会出现一个黑色窗口，玩的时候别关），游戏会自动重新打开，再进「大模型模拟器」就能分享了。';
    el.hidden = false;
  }

  async function api(path, body) {
    const opt = body === undefined
      ? { method: 'GET' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const r = await fetch(path, opt);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    return data;
  }

  async function copyText(val, label) {
    try {
      await navigator.clipboard.writeText(val);
      toast('已复制' + (label || '内容'));
    } catch {
      const ta = document.createElement('textarea');
      ta.value = val; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      toast(ok ? '已复制' + (label || '内容') : '浏览器未允许复制');
    }
  }

  function bestBase(st) {
    return st.public_base || st.lan_base || st.local_base || '';
  }

  function renderModels(st) {
    const sel = $('modelSelect');
    const prev = st.model || '';
    const linked = (modelLink.get('model') || '').replace(/^tiny:/, '');
    const opts = [{ stem: '', label: '仅人工回答（不选小模型）' }]
      .concat((st.models || []).map(m => {
        const name = (m.stem === linked && modelLink.get('name')) || m.label || m.id;
        return { stem: m.stem, label: `${name}（${m.size_kb} KB）` };
      }));
    const sig = opts.map(o => o.stem + ':' + o.label).join('|');
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig;
      sel.innerHTML = opts.map(o => `<option value="${esc(o.stem)}">${esc(o.label)}</option>`).join('');
    }
    sel.value = prev;
  }

  /* v63：房主后台改成聊天软件的样子——左边是对话列表，点开一段只看这一段；右边按气泡排，底下是回复框 */
  const SOURCE_LABEL = { model: '🤖 小模型答', human: '🎭 你冒充的', 'timeout-model': '⏱ 超时 · 小模型答', 'timeout-message': '⏱ 超时' };

  function pickSession(st) {
    const sessions = st.sessions || [];
    const pend = st.pending || [];
    const curHasPending = pend.some(p => p.session_id === activeSession);
    const typing = [...drafts.values()].some(v => String(v || '').trim());
    if (!sessions.some(s => s.id === activeSession)) activeSession = sessions.length ? sessions[0].id : '';
    else if (!curHasPending && !typing && pend.length && !userPicked) activeSession = pend[0].session_id;   // 有新提问就自动切过去（你正在打字时不切）
  }

  function renderChatList(st) {
    const sessions = st.sessions || [];
    const box = $('chatList');
    const sig = activeSession + '|' + sessions.map(s => `${s.id}:${s.name}:${s.turns}:${s.pending_count}:${s.app}`).join(';');
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    if (!sessions.length) {
      box.innerHTML = '<div class="chat-list-empty">还没有人来聊天</div>';
      return;
    }
    box.innerHTML = sessions.map(s => {
      const badge = s.pending_count ? `<span class="cl-badge">${s.pending_count}</span>` : '';
      const meta = [s.app || '访客', s.turns ? s.turns + ' 轮' : '新对话'].join(' · ');
      return `<button type="button" class="cl-item ${activeSession === s.id ? 'active' : ''} ${s.pending_count ? 'waiting' : ''}" data-sid="${esc(s.id)}">
        <span class="cl-title">${esc(s.name || '访客')}</span>${badge}
        <span class="cl-meta">${esc(meta)}</span></button>`;
    }).join('');
  }

  function bubble(role, text, extra = '') {
    return `<div class="msg ${role === 'user' ? 'msg-u' : 'msg-a'} ${extra}"><div class="msg-body">${esc(text)}</div></div>`;
  }

  function renderThread(st) {
    const sess = (st.sessions || []).find(s => s.id === activeSession);
    const pend = (st.pending || []).filter(p => p.session_id === activeSession).sort((a, b) => a.created_at - b.created_at);
    const head = $('chatHead'), thread = $('chatThread');
    if (!sess) {
      head.innerHTML = '';
      const msg = !st.running ? ['分享还没开启', '选好模型和回复方式，再点「开启对外分享」。']
        : st.mode === 'auto' ? ['小模型正在值班', '朋友的提问会自动回答，对话会出现在左边。']
        : ['等待朋友的第一句话', '也可以点「本机打开朋友视角自测」，给自己出一道题。'];
      const sig = 'empty|' + msg[0];
      if (thread.dataset.sig !== sig) { thread.dataset.sig = sig; thread.innerHTML = `<div class="queue-empty"><strong>${msg[0]}</strong>${msg[1]}</div>`; }
      return;
    }
    const headSig = sess.id + sess.name + sess.app + sess.turns + (sess.bg_count || 0);
    if (head.dataset.sig !== headSig) {
      head.dataset.sig = headSig;
      head.innerHTML = `<b>${esc(sess.name || '访客')}</b><span>${esc(sess.app || '访客')} · ${sess.turns || 0} 轮${sess.bg_count ? ` · 已自动处理 ${sess.bg_count} 次后台请求（起标题等）` : ''}</span>`;
    }
    const msgs = sess.messages || [];
    const sig = sess.id + '|' + msgs.length + '|' + pend.map(p => p.id).join(',');
    if (thread.dataset.sig === sig) return;
    const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
    thread.dataset.sig = sig;
    let html = '';
    // 服务器重启后第一次见到这段对话时，用请求里带的上下文补出前面的内容（淡色显示）
    if (!msgs.length && pend.length && (pend[0].context || []).length) {
      html += '<div class="msg-divider">之前的对话</div>' + pend[0].context.map(m => bubble(m.role, m.content, 'msg-old')).join('');
    }
    for (const m of msgs) {
      if (m.role === 'user') html += bubble('user', m.content);
      else html += `<div class="msg msg-a"><div class="msg-body">${esc(m.content)}</div><div class="msg-src ${esc(m.source)}">${SOURCE_LABEL[m.source] || ''}</div></div>`;
    }
    pend.forEach((p, i) => {
      html += bubble('user', p.question, i === 0 ? 'msg-waiting' : 'msg-queued');
      if (i === 0 && p.mode === 'intercept') {
        html += `<div class="msg msg-a msg-draft"><div class="msg-draft-tag">${p.draft_known ? '✓ 小模型算出的答案（还没发出去）' : p.draft ? '小模型没学过这道题，草稿可能不对' : '小模型暂时没有草稿'}</div><div class="msg-body">${esc(p.draft || '（无草稿）')}</div></div>`;
      }
    });
    if (!msgs.length && !pend.length) html = '<div class="queue-empty"><strong>这段对话还没有内容</strong></div>';
    thread.innerHTML = html;
    if (nearBottom || pend.length) thread.scrollTop = thread.scrollHeight;
  }

  function renderComposer(st) {
    const box = $('chatComposer');
    const pend = (st.pending || []).filter(p => p.session_id === activeSession).sort((a, b) => a.created_at - b.created_at);
    const cur = pend[0];
    if (!cur) {
      const hint = !st.running ? '' : st.mode === 'auto' ? '小模型正在值班，Ta 的提问会自动回答。想亲自上场，在左边把回答方式换成「拦截代打」或「纯人工冒充」。' : '等 Ta 说下一句…';
      if (box.dataset.id !== 'none|' + hint) { box.dataset.id = 'none|' + hint; box.innerHTML = hint ? `<div class="composer-idle">${esc(hint)}</div>` : ''; }
      return;
    }
    const left = Math.max(0, Math.round((cur.timeout_s || 90) - (cur.age_s || 0)));
    const expiry = cur.has_model ? '超时由小模型回答' : '超时请朋友稍后再问';
    const queued = pend.length > 1 ? ` · 这段对话还有 ${pend.length - 1} 条排队` : '';
    if (box.dataset.id === cur.id) {
      const tm = box.querySelector('.composer-timer');
      if (tm) tm.textContent = `剩 ${left} 秒 · ${expiry}${queued}`;
      return;
    }
    box.dataset.id = cur.id;
    delete box.dataset.sending;
    box.innerHTML = `
      <div class="composer-top"><span class="composer-who">轮到你回答</span><span class="composer-timer">剩 ${left} 秒 · ${expiry}${queued}</span></div>
      <textarea rows="3" maxlength="2000" aria-label="写给朋友的回复" placeholder="以 AI 的口吻回复…（Ctrl+Enter 发送）"></textarea>
      <div class="composer-bottom">
        <div class="quick-chips">${QUICK_REPLIES.map((q, i) => `<button type="button" class="chip" data-chip="${i}" title="${esc(q)}">${['俏皮回应','翻翻笔记','遇到超纲题','自由发挥'][i]}</button>`).join('')}</div>
        <div class="btn-row">
          <button type="button" class="primary" data-act="pass" ${cur.mode === 'human' || !cur.draft ? 'hidden' : ''}>🤖 放行小模型答案</button>
          <button type="button" class="green" data-act="custom">🎭 冒充 AI 发送</button>
        </div>
      </div>`;
    const ta = box.querySelector('textarea');
    ta.value = drafts.get(cur.id) || '';
    ta.addEventListener('input', () => drafts.set(cur.id, ta.value));
    ta.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); sendReply(cur.id, 'custom', ta.value, box); }
    });
    box.querySelectorAll('[data-chip]').forEach(btn => {
      btn.onclick = () => { const q = QUICK_REPLIES[+btn.dataset.chip]; ta.value = q; drafts.set(cur.id, q); ta.focus(); };
    });
    box.querySelector('[data-act="custom"]').onclick = () => sendReply(cur.id, 'custom', ta.value, box);
    box.querySelector('[data-act="pass"]').onclick = () => sendReply(cur.id, 'pass', '', box);
    if (document.activeElement === document.body || !document.activeElement) ta.focus({ preventScroll: true });
  }

  function renderChat(st) {
    const allPending = st.pending || [];
    const curIds = new Set(allPending.map(x => x.id));
    for (const id of curIds) { if (!knownPendingIds.has(id)) { beep(); userPicked = false; break; } }
    knownPendingIds = curIds;
    for (const k of [...drafts.keys()]) if (!curIds.has(k)) drafts.delete(k);
    pickSession(st);
    const here = allPending.filter(p => p.session_id === activeSession).length;
    $('pendingCount').textContent = allPending.length
      ? `${allPending.length} 条等你回答` + (allPending.length > here ? `（其他对话 ${allPending.length - here} 条）` : '')
      : `${(st.sessions || []).length} 段对话`;
    renderChatList(st);
    renderThread(st);
    renderComposer(st);
  }

  async function sendReply(id, action, text, card) {
    if (action === 'custom' && !String(text || '').trim()) {
      toast('先写一句，或选一条快捷话术');
      return;
    }
    if (card.dataset.sending) return;
    card.dataset.sending = '1'; revision++;
    card.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const res = await api('/api/share/reply', { id, action, text });
      drafts.delete(id);
      toast(action === 'pass' ? '已放行真小模型回答' : '已按大模型流式节奏发出冒充回复 🎭');
      if (res.status) render(res.status);
    } catch (e) {
      toast('发送失败：' + e.message);
      delete card.dataset.sending;
      card.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }

  function render(st) {
    state = st;
    $('serverWarn').hidden = true;
    renderModels(st);
    if (document.activeElement !== $('displayName')) $('displayName').value = st.display_name || '';
    $('cpsRange').value = st.cps; $('cpsLabel').textContent = st.cps;
    $('thinkRange').value = st.think_ms; $('thinkLabel').textContent = (st.think_ms / 1000).toFixed(2);

    document.querySelectorAll('#modeBtns .mode-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === st.mode);
      b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode));
      b.disabled = !st.model && b.dataset.mode !== 'human';
    });

    const pill = $('statusPill'), btn = $('toggleShare');
    pill.classList.toggle('on', !!st.running);
    $('statusText').textContent = st.running ? `分享运行中 · 端口 ${st.port}` : '未开启分享';
    btn.textContent = st.running ? '停止分享' : '开启对外分享';
    btn.className = st.running ? 'danger' : 'green';

    $('rotateToken').hidden = !st.running;
    $('shareOffTip').hidden = !!st.running;
    $('shareInfo').hidden = !st.running;

    if (st.running) {
      const base = bestBase(st);
      $('chatUrl').textContent = base + '/';
      $('apiBase').textContent = base + '/v1';
      $('agentOpenai').textContent = base + '/v1';   /* v62：智能体 / harness 接入说明 */
      $('agentAnthropic').textContent = base;
      $('agentKeyUrl').textContent = base + '/k/••••••';
      $('apiToken').textContent = '•••• •••• ••••';
      $('apiModel').textContent = st.public_model_id;

      const tBtn = $('tunnelBtn'), tTip = $('tunnelTip');
      const tErr = $('tunnelErr');
      tErr.hidden = !(st.tunnel_error && !st.tunnel_running);
      if (!tErr.hidden) tErr.textContent = st.tunnel_error;
      if (st.tunnel_running && st.public_base) {
        tBtn.textContent = '关闭临时公网链接';
        tBtn.className = 'sm danger';
        tTip.textContent = st.tunnel_provider === 'localhost.run' ? '已开启跨网链接（Cloudflare 没连上，这次走的是备用通道 localhost.run，已自动填入上方地址）' : '已开启跨网链接（已自动填入上方地址）';
      } else if (st.tunnel_running) {   /* v60：正在连接时也给出状态，可以取消 */
        tBtn.textContent = '正在开启公网链接…（点这里取消）';
        tBtn.className = 'sm';
        tTip.textContent = st.tunnel_note || '正在连接 Cloudflare…';
      } else {
        tBtn.textContent = st.tunnel_available ? '开启临时公网链接（跨网给外地朋友）' : '跨网公网链接（需 cloudflared）';
        tBtn.className = 'sm';
        tTip.textContent = st.tunnel_available ? '公网链接用的是 Cloudflare 免费服务，国内网络偶尔要多等一会儿（失败会自动再试）；同一 WiFi 的朋友用局域网地址更稳。' : '同一 WiFi 可直接用局域网地址；跨网需要 cloudflared.exe（点按钮看说明）。';   /* v61：失败原因只放红框，这里固定放说明 */
      }
      if (!st.lan_open && !(st.tunnel_running && st.public_base)) tTip.textContent = '局域网直连已关闭：朋友请用公网链接';
      $('lanOpen').checked = st.lan_open !== false;
      $('rateNote').textContent = `防刷：每人每分钟最多 ${st.rate_per_ip || 24} 次，所有人合计最多 ${st.rate_global || 60} 次`;
    }

    renderChat(st);
  }

  function pushConfig(patch) {
    Object.assign(configPatch, patch);
    revision++;
    clearTimeout(cfgTimer);
    cfgTimer = setTimeout(() => flushConfig().catch(e => toast('保存设置失败：' + e.message)), 120);
  }

  function flushConfig() {
    clearTimeout(cfgTimer);
    if (!Object.keys(configPatch).length) return configQueue;
    const patch = configPatch, version = revision;
    configPatch = {};
    configBusy++;
    const write = configQueue.then(async () => {
      try {
        const updated = await api('/api/share/config', patch);
        if (version === revision) render(updated);
      } finally { configBusy--; }
    });
    configQueue = write.catch(() => {});
    return write;
  }

  $('toggleShare').onclick = async () => {
    if (!state) return;
    $('toggleShare').disabled = true;
    try {
      if (state.running) await flushConfig().catch(() => {});
      else await flushConfig();
      revision++;
      const st = await api(state.running ? '/api/share/stop' : '/api/share/start', {});
      render(st);
      toast(st.running ? '分享已开启，现在可以邀请朋友' : '分享已停止，原口令已失效');
    } catch (e) {
      toast('操作失败：' + e.message);
    } finally {
      $('toggleShare').disabled = false;
    }
  };

  $('modeBtns').addEventListener('click', e => {
    const b = e.target.closest('.mode-btn');
    if (!b) return;
    pushConfig({ mode: b.dataset.mode });
  });
  $('modelSelect').onchange = () => {
    const model = $('modelSelect').value;
    if (modelLink.has('model')) history.replaceState(null, '', location.pathname);
    pushConfig(model ? { model } : { model: '', mode: 'human' });
  };
  $('displayName').oninput = () => pushConfig({ display_name: $('displayName').value });
  $('lanOpen').onchange = async () => { try { await flushConfig(); revision++; render(await api('/api/share/config', { lan_open: $('lanOpen').checked })); toast($('lanOpen').checked ? '已允许同一 WiFi 的设备直接连' : '已关闭局域网直连，只能用本机或公网链接'); } catch (e) { toast('切换失败：' + e.message); } };
  $('cpsRange').oninput = () => { $('cpsLabel').textContent = $('cpsRange').value; pushConfig({ cps: +$('cpsRange').value }); };
  $('thinkRange').oninput = () => { $('thinkLabel').textContent = (+$('thinkRange').value / 1000).toFixed(2); pushConfig({ think_ms: +$('thinkRange').value }); };

  $('rotateToken').onclick = async () => {
    try { await flushConfig(); revision++; render(await api('/api/share/config', { rotate_token: true })); toast('已更换新口令，旧口令立刻失效'); }
    catch (e) { toast(e.message); }
  };

  document.querySelectorAll('[data-copy]').forEach(btn => {
    btn.onclick = () => copyText(btn.dataset.copy === 'apiToken' ? state.token
      : btn.dataset.copy === 'agentKeyUrl' ? $('agentAnthropic').textContent + '/k/' + state.token
      : $(btn.dataset.copy).textContent, '');
  });
  $('copyMagicUrl').onclick = () => {
    if (!state || !state.running) return;
    const url = bestBase(state) + '/#token=' + encodeURIComponent(state.token);
    copyText(url, '免输口令直达链接');
  };
  $('openSelfPreview').onclick = () => {
    if (!state || !state.running) return;
    window.open(state.local_base + '/#token=' + encodeURIComponent(state.token), '_blank', 'noopener');
  };
  $('tunnelBtn').onclick = async () => {
    if (!state) return;
    $('tunnelBtn').disabled = true;
    try {
      const st = await api('/api/share/tunnel', { enable: !state.tunnel_running });
      render(st);
      if (st.public_base) toast('公网临时链接已就绪！');
      else if (st.tunnel_error) toast('公网链接没开起来，原因和办法见按钮下方');
    } catch (e) {
      toast('隧道操作失败：' + e.message);
    } finally {
      $('tunnelBtn').disabled = false;
    }
  };

  // 支持从「我的小模型」跳转并自动预选指定模型：simulator.html?model=tiny:xxx
  $('chatList').addEventListener('click', e => {
    const b = e.target.closest('[data-sid]');
    if (!b) return;
    activeSession = b.dataset.sid; userPicked = true;
    if (state) renderChat(state);
  });

  async function init() {
    try {
      let st = await api('/api/share/status');
      const want = modelLink.get('model');
      if (want) {
        const stem = want.replace(/^tiny:/, '');
        if ((st.models || []).some(m => m.stem === stem) && st.model !== stem) {
          st = await api('/api/share/config', { model: stem });
        }
      }
      render(st);
      setInterval(async () => {
        if (polling || configBusy || Object.keys(configPatch).length) return;
        const version = revision;
        polling = true;
        try {
          const current = await api('/api/share/status');
          if (version === revision) render(current);
        } catch { showServerWarn(); }
        finally { polling = false; }
      }, 900);
    } catch {
      showServerWarn();
      $('toggleShare').disabled = true;
    }
  }
  init();
})();
