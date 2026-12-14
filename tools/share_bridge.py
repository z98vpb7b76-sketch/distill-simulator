"""独立对外分享服务与「大模型模拟器（后台冒充代打）」引擎。

安全设计（遵循 5.2 / 5.3 规范）：
1. 默认完全关闭，只有在主机控制室主动点击“开启分享”后才启动独立端口监听。
2. 独立只读 HTTP 服务：不提供本地目录静态文件，不暴露 models/ 原始文件，不转发玩家付费大模型 Key。
3. 强制口令校验（Bearer Token / X-Share-Token），随机生成高强度口令，支持一键重置。
4. 严格限长（单条消息 <= 600 字，请求体 <= 32KB）与限流（单 IP 每分钟最多 24 次，最大挂起 6 条）。
5. 支持三种后台模式：
   - auto: 纯真实小模型自动回答
   - intercept: 拦截代打（先算出真小模型草稿，挂起等待玩家放行或手动冒充流式回复）
   - human: 纯人工冒充（所有提问由玩家在后台扮演大模型，按逼真速度流式吐字）
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import collections, hashlib, json, os, pathlib, re, secrets, shutil, socket, subprocess, threading, time, urllib.parse

def _bind_child_to_this_process(proc):
    """v56i：Windows 上把子进程放进一个「随本进程关闭而全部结束」的作业对象。
    这样直接关掉游戏窗口时，公网隧道（cloudflared）也会跟着结束，不会留在后台。其他系统什么都不做。"""
    if os.name != 'nt':
        return
    try:
        import ctypes
        from ctypes import wintypes
        k32 = ctypes.WinDLL('kernel32', use_last_error=True)
        k32.CreateJobObjectW.restype = wintypes.HANDLE
        k32.OpenProcess.restype = wintypes.HANDLE

        class IO_COUNTERS(ctypes.Structure):
            _fields_ = [(n, ctypes.c_ulonglong) for n in ('r', 'w', 'o', 'rb', 'wb', 'ob')]

        class BASIC(ctypes.Structure):
            _fields_ = [('PerProcessUserTimeLimit', ctypes.c_longlong), ('PerJobUserTimeLimit', ctypes.c_longlong),
                        ('LimitFlags', wintypes.DWORD), ('MinimumWorkingSetSize', ctypes.c_size_t),
                        ('MaximumWorkingSetSize', ctypes.c_size_t), ('ActiveProcessLimit', wintypes.DWORD),
                        ('Affinity', ctypes.c_size_t), ('PriorityClass', wintypes.DWORD), ('SchedulingClass', wintypes.DWORD)]

        class EXT(ctypes.Structure):
            _fields_ = [('Basic', BASIC), ('Io', IO_COUNTERS), ('ProcessMemoryLimit', ctypes.c_size_t),
                        ('JobMemoryLimit', ctypes.c_size_t), ('PeakProcessMemoryUsed', ctypes.c_size_t),
                        ('PeakJobMemoryUsed', ctypes.c_size_t)]

        global _KILL_JOB
        if not _KILL_JOB:
            job = k32.CreateJobObjectW(None, None)
            info = EXT()
            info.Basic.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            k32.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info))  # 9 = ExtendedLimitInformation
            _KILL_JOB = job      # 句柄一直留着，本进程一结束系统就关掉它，作业里的子进程随之结束
        h = k32.OpenProcess(0x0001 | 0x0100, False, proc.pid)  # PROCESS_TERMINATE | PROCESS_SET_QUOTA
        if h:
            k32.AssignProcessToJobObject(_KILL_JOB, h)
            k32.CloseHandle(h)
    except Exception:
        pass


_KILL_JOB = None

MAX_BODY = 32768
MAX_MSG_LEN = 600
RATE_WINDOW = 60.0
RATE_MAX = 24
GLOBAL_RATE_MAX = 60      # v57：所有人合计每分钟最多 60 次（链接被转发、多人同时刷也压不垮本机）
MAX_PENDING = 6
WAIT_TIMEOUT = 90.0

FRIEND_CHAT_HTML = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>小模型在线试玩</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;min-height:100dvh;background:#0b0f17;color:#eef2f7;font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;display:flex;flex-direction:column}
  header{height:60px;padding:0 20px;background:#111724;border-bottom:1px solid #1f2a3d;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .brand{min-width:0;display:flex;align-items:center;gap:10px;font-weight:700;font-size:16px}
  .dot{flex:none;width:9px;height:9px;border-radius:50%;background:#2ee88a;box-shadow:0 0 10px #2ee88a}
  .brand span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .badge{white-space:nowrap;font-size:12px;color:#94a3b8;background:#182132;border:1px solid #26344d;padding:4px 10px;border-radius:999px}
  .lock{max-width:420px;width:90%;margin:auto;background:#121927;border:1px solid #24324a;border-radius:18px;padding:28px;box-shadow:0 20px 60px #0008}
  .lock h1{font-size:22px;margin-bottom:8px}
  .lock p{font-size:14px;color:#94a3b8;line-height:1.6;margin-bottom:18px}
  .lock input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #30415f;background:#0a0e16;color:#f8fafc;font-size:15px;outline:none}
  .lock input:focus{border-color:#2ee88a}
  .lock button{width:100%;margin-top:12px;padding:12px;border:none;border-radius:10px;background:#2ee88a;color:#06120c;font-weight:800;font-size:15px;cursor:pointer}
  .lock .err{margin-top:10px;color:#f87171;font-size:13px;min-height:18px}
  main{flex:1;max-width:820px;width:100%;margin:0 auto;padding:20px 16px 110px;display:flex;flex-direction:column;gap:14px}
  .empty{margin:auto;text-align:center;color:#94a3b8;padding:30px 10px}
  .empty h2{color:#f8fafc;font-size:22px;margin-bottom:10px}
  .empty p{font-size:14px;line-height:1.7}
  .msg{display:flex;flex-direction:column;max-width:84%}
  .msg.user{align-self:flex-end;align-items:flex-end}
  .msg.bot{align-self:flex-start;align-items:flex-start}
  .bubble{padding:12px 16px;border-radius:16px;font-size:15px;line-height:1.65;white-space:pre-wrap;word-break:break-word}
  .msg.user .bubble{background:#2563eb;color:#fff;border-bottom-right-radius:4px}
  .msg.bot .bubble{background:#151d2c;border:1px solid #24324a;color:#eef2f7;border-bottom-left-radius:4px}
  .thinking{color:#6ee7b7;font-size:13px;display:inline-flex;align-items:center;gap:6px}
  .thinking i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#2ee88a;animation:blink 1s infinite}
  @keyframes blink{0%,100%{opacity:.25}50%{opacity:1}}
  .composer{position:fixed;left:0;right:0;bottom:0;background:linear-gradient(transparent,#0b0f17 26%);padding:18px 16px 20px}
  .bar{max-width:820px;margin:0 auto;display:flex;gap:10px;background:#131b29;border:1px solid #26344d;border-radius:14px;padding:8px}
  .bar input{min-width:0;flex:1;background:transparent;border:none;color:#f8fafc;font-size:15px;padding:8px 10px;outline:none}
  .bar button{padding:10px 20px;border:none;border-radius:10px;background:#2ee88a;color:#06120c;font-weight:800;font-size:14px;cursor:pointer}
  .bar button:disabled{opacity:.45;cursor:not-allowed}
  header{flex:none}.bar:focus-within{border-color:#549283}
  .composer{padding-bottom:max(14px,env(safe-area-inset-bottom))}.bar input{font-size:16px}
  @media(max-width:420px){header{padding:0 14px;height:54px}.composer{padding-inline:10px}.msg{max-width:93%}.lock{padding:22px}.bar button{padding:9px 14px;min-height:44px}}
  @media(prefers-reduced-motion:reduce){.thinking i{animation:none}}
  .hdr-right{display:flex;align-items:center;gap:8px}
  .mini-btn{padding:4px 10px;border-radius:999px;border:1px solid #2c3c59;background:#182132;color:#cbd5e1;font-size:12px;cursor:pointer}
  .mini-btn:hover{border-color:#2ee88a;color:#fff}
  .lock input+input{margin-top:10px}
  [hidden]{display:none!important}
</style>
</head>
<body>
<header>
  <div class="brand"><i class="dot"></i><span id="modelName">小模型试玩</span></div>
  <div class="hdr-right">
    <button class="mini-btn" id="nickBtn" type="button" hidden title="修改你的称呼">访客</button>
    <button class="mini-btn" id="resetBtn" type="button" hidden title="开启一段新对话">新对话</button>
    <span class="badge" id="statusBadge" role="status">等待连接</span>
  </div>
</header>

<section class="lock" id="lockBox">
  <h1>输入朋友发给你的口令</h1>
  <p>输入口令就能开聊。支持连续上下文对话，朋友也可能会亲自代答哦～</p>
  <input id="nickInput" aria-label="你的称呼（可选）" type="text" maxlength="20" placeholder="你的称呼（可选，方便朋友认出你）" autocomplete="nickname">
  <input id="tokenInput" aria-label="分享口令" type="password" placeholder="分享口令，例如：sk-tiny-xxxx" autocomplete="off">
  <button id="unlockBtn" type="button">进入对话</button>
  <div class="err" role="status" id="lockErr"></div>
</section>

<main id="chatBox" hidden>
  <div class="empty" id="emptyTip">
    <h2 id="welcomeTitle">开始考考这个小模型吧</h2>
    <p>发一道它练过的题，再接着聊几句试试（已开启上下文记忆）。</p>
  </div>
</main>

<div class="composer" id="composer" hidden>
  <form class="bar" id="sendForm">
    <input id="msgInput" aria-label="给小模型发消息" maxlength="600" placeholder="输入问题或消息，按回车发送…" autocomplete="off">
    <button id="sendBtn" type="submit">发送</button>
  </form>
</div>

<script>
const $=id=>document.getElementById(id);
let TOKEN='', MODEL='', BUSY=false;
let HISTORY=[];
let SID=sessionStorage.getItem('tiny_share_sid')||('web-'+Math.random().toString(36).slice(2,10));
sessionStorage.setItem('tiny_share_sid', SID);
let NICK=sessionStorage.getItem('tiny_share_nick')||'';
$('nickInput').value=NICK;

function syncNickUI(){
  $('nickBtn').textContent=NICK?('我：'+NICK):'改称呼';
}

function addMsg(role, text, thinking){
  $('emptyTip').hidden=true;
  const wrap=document.createElement('div');
  wrap.className='msg '+role;
  const b=document.createElement('div');
  b.className='bubble';
  if(thinking){
    b.innerHTML='<span class="thinking"><i></i>正在思考…</span>';
  }else{
    b.textContent=text;
  }
  wrap.appendChild(b);
  $('chatBox').appendChild(wrap);
  window.scrollTo(0, document.body.scrollHeight);
  return b;
}

async function verifyToken(tk){
  const r=await fetch('/v1/models', {headers:{'Authorization':'Bearer '+tk}});
  if(!r.ok) throw new Error(r.status===401?'口令不正确，请向朋友确认':'连接失败（HTTP '+r.status+'）');
  const d=await r.json();
  const m=(d.data&&d.data[0]&&d.data[0].id)||'tiny-model';
  TOKEN=tk; MODEL=m;
  $('modelName').textContent=m;
  $('statusBadge').textContent='已连接';
  $('tokenInput').value='';
  $('welcomeTitle').textContent='已连接：'+m;
  $('lockBox').hidden=true;
  $('chatBox').hidden=false;
  $('composer').hidden=false;
  $('nickBtn').hidden=false;
  $('resetBtn').hidden=false;
  syncNickUI();
  $('msgInput').focus();
}

$('nickBtn').onclick=()=>{
  const v=prompt('输入你的称呼（最多 20 字，方便朋友区分不同访客）：', NICK);
  if(v===null) return;
  NICK=v.trim().slice(0,20);
  sessionStorage.setItem('tiny_share_nick', NICK);
  syncNickUI();
};
$('resetBtn').onclick=()=>{
  if(BUSY) return;
  HISTORY=[];
  SID='web-'+Math.random().toString(36).slice(2,10);
  sessionStorage.setItem('tiny_share_sid', SID);
  $('chatBox').querySelectorAll('.msg').forEach(x=>x.remove());
  $('emptyTip').hidden=false;
};

$('unlockBtn').onclick=async()=>{
  const tk=$('tokenInput').value.trim();
  const nk=$('nickInput').value.trim().slice(0,20);
  if(nk){ NICK=nk; sessionStorage.setItem('tiny_share_nick', NICK); }
  if(!tk){$('lockErr').textContent='请先输入口令';return;}
  $('lockErr').textContent='连接中…';
  try{ await verifyToken(tk); }catch(e){ $('lockErr').textContent=e.message; }
};
$('tokenInput').addEventListener('keydown', e=>{ if(e.key==='Enter') $('unlockBtn').click(); });

// 支持链接自带 #token=xxx（放 hash 里不进服务器日志）
const hash=new URLSearchParams(location.hash.replace(/^#/,''));
if(hash.get('token')){
  history.replaceState(null,'',location.pathname+location.search);
  verifyToken(hash.get('token')).catch(e=>{$('lockErr').textContent=e.message;});
}

function showError(bubble,status,message,question){
  bubble.textContent=message;
  if(status===401){
    TOKEN='';
    $('statusBadge').textContent='需要新口令';
    $('lockErr').textContent='房主已更换口令。重新连接后可以再发刚才的问题。';
    $('lockBox').hidden=false; $('chatBox').hidden=true; $('composer').hidden=true;
    $('tokenInput').focus();
  }else if(status===503 || status===0){
    $('statusBadge').textContent='连接已中断';
  }
  if(!$('msgInput').value) $('msgInput').value=question;
}

$('sendForm').onsubmit=async(e)=>{
  e.preventDefault();
  if(BUSY) return;
  const q=$('msgInput').value.trim();
  if(!q) return;
  $('msgInput').value='';
  addMsg('user', q);
  const botBubble=addMsg('bot', '', true);
  BUSY=true; $('sendBtn').disabled=true;
  const payloadMsgs=HISTORY.slice(-10).concat([{role:'user',content:q}]);
  const hdrs={'Content-Type':'application/json','Authorization':'Bearer '+TOKEN,'X-Session-Id':SID};
  if(NICK) hdrs['X-Session-Name']=encodeURIComponent(NICK);
  try{
    const r=await fetch('/v1/chat/completions',{
      method:'POST',
      headers:hdrs,
      body:JSON.stringify({model:MODEL, stream:true, messages:payloadMsgs})
    });
    if(!r.ok){
      let err='请求失败（HTTP '+r.status+'）';
      try{ const j=await r.json(); err=(j.error&&j.error.message)||err; }catch{}
      if(r.status===404){
        await verifyToken(TOKEN);
        err='朋友换了模型，现已连到 '+MODEL+'。可以把刚才的问题再发一次。';
      }
      showError(botBubble,r.status,err,q); return;
    }
    $('statusBadge').textContent='已连接';
    const reader=r.body.getReader(), dec=new TextDecoder();
    let buf='', out='', started=false, finished=false;
    while(true){
      const {value, done}=await reader.read();
      if(done) break;
      buf+=dec.decode(value, {stream:true});
      const parts=buf.split('\n\n');
      buf=parts.pop()||'';
      for(const part of parts){
        const line=part.trim();
        if(!line.startsWith('data:')) continue;
        const payload=line.slice(5).trim();
        if(payload==='[DONE]'){finished=true;continue;}
        try{
          const obj=JSON.parse(payload);
          if(obj.error){
            const message=out ? out+'\n（'+obj.error.message+'）' : obj.error.message;
            showError(botBubble,obj.error.code,message,q);return;
          }
          const delta=obj.choices&&obj.choices[0]&&obj.choices[0].delta;
          if(delta&&delta.content){
            if(!started){ botBubble.textContent=''; started=true; }
            out+=delta.content;
            botBubble.textContent=out;
            window.scrollTo(0, document.body.scrollHeight);
          }
        }catch{}
      }
    }
    if(!finished) showError(botBubble,0,out ? out+'（连接中断）' : '连接中断，请稍后重试。',q);
    else if(!started) botBubble.textContent='（模型没有返回内容）';
    else { HISTORY.push({role:'user',content:q},{role:'assistant',content:out}); if(HISTORY.length>24) HISTORY=HISTORY.slice(-24); }
  }catch(err){
    showError(botBubble,0,'连接中断，请让朋友确认分享仍然开启，再发送一次。',q);
  }finally{
    BUSY=false; $('sendBtn').disabled=false; if(TOKEN && !$('composer').hidden) $('msgInput').focus();
  }
};
</script>
</body>
</html>
"""


def _lan_ip():
    """优先选真实局域网 IPv4（避开 198.18.x.x 这类代理虚拟网卡与 169.254.x.x）。"""
    cands = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip.startswith(('127.', '169.254.', '198.18.', '198.19.')):
                continue
            if ip not in cands:
                cands.append(ip)
    except Exception:
        pass
    for pref in ('192.168.', '10.', '172.'):
        for ip in cands:
            if ip.startswith(pref):
                return ip
    if cands:
        return cands[0]
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        if not ip.startswith(('198.18.', '198.19.')):
            return ip
    except Exception:
        pass
    return '127.0.0.1'


def _find_cloudflared(root: pathlib.Path):
    for cand in (
        root / 'tools' / 'cloudflared.exe',
        root / 'tools' / 'cloudflared',
        shutil.which('cloudflared'),
    ):
        if cand and pathlib.Path(cand).is_file():
            return str(pathlib.Path(cand))
    return None


# ===== v62：兼容各类智能体 / harness 的请求格式 =====
# 支持 OpenAI 聊天（/v1/chat/completions）、OpenAI Responses（/v1/responses）、Anthropic（/v1/messages）、
# Ollama（/api/chat、/api/generate）、Gemini（/v1beta/models/<模型>:generateContent）。
# 智能体每次请求都会附带很长的说明书、工具定义和文件内容；这里统统忽略，只取最后一句真正的提问交给小模型或房主。
AGENT_MAX_BODY = 2 * 1024 * 1024
_WRAP_TAGS = ('user_query', 'user_message', 'user_input', 'user_request', 'query', 'question', 'task')
_SKIP_PART_TYPES = {'image', 'image_url', 'input_image', 'input_audio', 'input_file', 'file', 'document', 'tool_use',
                    'tool_result', 'function_call', 'function_call_output', 'thinking', 'redacted_thinking',
                    'reasoning', 'server_tool_use', 'web_search_tool_result', 'refusal'}


def _plain_text(content):
    """把各家格式的 content 拼成纯文字，只要文字部分，图片、工具调用、工具结果都不要。"""
    if content is None:
        return ''
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        out = []
        for part in content:
            if isinstance(part, str):
                out.append(part)
            elif isinstance(part, dict) and part.get('type') not in _SKIP_PART_TYPES \
                    and not any(k in part for k in ('functionCall', 'functionResponse', 'inlineData', 'inline_data')):
                if isinstance(part.get('text'), str):
                    out.append(part['text'])
        return '\n'.join(x for x in out if x)
    if isinstance(content, dict) and isinstance(content.get('text'), str):
        return content['text']
    return ''


def _agent_messages(fmt, data):
    """按格式取出对话：[(role, 文字)]，role 只有 user / assistant；系统说明、工具定义、工具结果都跳过。"""
    msgs = []
    if fmt == 'openai':
        for m in data.get('messages') or []:
            if isinstance(m, dict) and m.get('role') in ('user', 'assistant'):
                msgs.append((m['role'], _plain_text(m.get('content'))))
    elif fmt == 'anthropic':
        for m in data.get('messages') or []:
            if isinstance(m, dict) and m.get('role') in ('user', 'assistant'):
                msgs.append((m['role'], _plain_text(m.get('content'))))
    elif fmt == 'responses':
        inp = data.get('input')
        if isinstance(inp, str):
            msgs.append(('user', inp))
        for item in inp if isinstance(inp, list) else []:
            if not isinstance(item, dict) or item.get('type') not in (None, 'message'):
                continue
            if item.get('role', 'user') in ('user', 'assistant'):
                msgs.append((item.get('role', 'user'), _plain_text(item.get('content'))))
    elif fmt == 'ollama':
        for m in data.get('messages') or []:
            if isinstance(m, dict) and m.get('role') in ('user', 'assistant'):
                msgs.append((m['role'], _plain_text(m.get('content'))))
        if isinstance(data.get('prompt'), str):
            msgs.append(('user', data['prompt']))
    elif fmt == 'gemini':
        for c in data.get('contents') or []:
            if isinstance(c, dict):
                role = 'assistant' if c.get('role') == 'model' else 'user'
                msgs.append((role, _plain_text(c.get('parts'))))
    return msgs


def _clean_question(text):
    """从一条（可能很长的）用户消息里挑出真正的提问：优先取 <user_query> 这类包裹里的话，
    否则去掉 <system-reminder> 之类的附加块；还太长就保留最后 600 字。"""
    t = (text or '').strip()
    picked = ''
    for tag in _WRAP_TAGS:
        m = re.search(r'<%s(?:\s[^>]*)?>([\s\S]*?)</%s>' % (tag, tag), t)
        if m and m.group(1).strip():
            picked = m.group(1).strip()
            break
    if not picked:
        s = t
        for _ in range(3):
            s2 = re.sub(r'<([A-Za-z_][\w-]*)(?:\s[^>]*)?>[\s\S]*?</\1>', '', s)
            if s2 == s:
                break
            s = s2
        picked = s.strip()
        if not picked:
            # v63：整句都包在标签里（如 WorkBuddy 的 <session>您好</session>），取最后一个标签块里面的文字再清一遍
            blocks = re.findall(r'<([A-Za-z_][\w-]*)(?:\s[^>]*)?>([\s\S]*?)</\1>', t)
            inner = blocks[-1][1].strip() if blocks else ''
            picked = _clean_question(inner) if inner and len(inner) < len(t) else t
    picked = re.sub(r'[ \t]+\n', '\n', picked)
    picked = re.sub(r'\n{3,}', '\n\n', picked)
    if len(picked) > MAX_MSG_LEN:
        picked = '…' + picked[-(MAX_MSG_LEN - 1):]
    return picked


def _agent_question(msgs):
    """返回 (提问, 之前的上下文)。提问取最后一条有文字的用户消息。"""
    idx = None
    for i in range(len(msgs) - 1, -1, -1):
        if msgs[i][0] == 'user' and _clean_question(msgs[i][1]):
            idx = i
            break
    if idx is None:
        return '', []
    question = _clean_question(msgs[idx][1])
    ctx = []
    for role, text in msgs[:idx]:
        c = _clean_question(text) if role == 'user' else (text or '').strip()[:MAX_MSG_LEN]
        if c:
            ctx.append({'role': role, 'content': c})
    return question, ctx[-10:]


def _route(path):
    """把请求路径归到格式。返回 (格式, 动作, gemini 模型名)。"""
    p = path.rstrip('/') or '/'
    for pre in ('/v1', ''):
        if p == pre + '/chat/completions':
            return 'openai', 'chat', ''
        if p == pre + '/responses':
            return 'responses', 'chat', ''
        if p == pre + '/messages':
            return 'anthropic', 'chat', ''
        if p == pre + '/messages/count_tokens':
            return 'anthropic', 'count', ''
    if p in ('/api/chat', '/api/generate'):
        return 'ollama', ('chat' if p == '/api/chat' else 'generate'), ''
    if p == '/api/show':
        return 'ollama', 'show', ''
    m = re.fullmatch(r'/v1(?:beta|alpha)?/models/([^/:]+):(generateContent|streamGenerateContent|countTokens)', p)
    if m:
        act = {'generateContent': 'chat', 'streamGenerateContent': 'stream', 'countTokens': 'count'}[m.group(2)]
        return 'gemini', act, urllib.parse.unquote(m.group(1))
    return '', '', ''


_APP_PATTERNS = (('workbuddy', 'WorkBuddy'), ('claude-cli', 'Claude Code'), ('claude-code', 'Claude Code'), ('codex', 'Codex'),
                 ('cherry', 'Cherry Studio'), ('chatbox', 'Chatbox'), ('cline', 'Cline'), ('roo', 'Roo Code'), ('kilo', 'Kilo Code'),
                 ('openclaw', 'OpenClaw'), ('opencode', 'OpenCode'), ('cursor', 'Cursor'), ('continue', 'Continue'),
                 ('deepseek', 'DeepSeek Harness'), ('lobe', 'LobeChat'), ('openwebui', 'Open WebUI'), ('open-webui', 'Open WebUI'),
                 ('dify', 'Dify'), ('n8n', 'n8n'), ('ollama', 'Ollama 客户端'), ('python', 'Python 程序'), ('curl', 'curl'))


def _guess_app(ua, fmt):
    """v63：从 User-Agent 猜是哪个软件发来的，房主后台显示用；猜不出就写接口格式。"""
    low = (ua or '').lower()
    for key, name in _APP_PATTERNS:
        if key in low:
            return name
    return {'openai': 'OpenAI 接口', 'anthropic': 'Anthropic 接口', 'responses': 'Responses 接口',
            'ollama': 'Ollama 接口', 'gemini': 'Gemini 接口'}.get(fmt, '接口')


def _system_text(fmt, data):
    """取出系统说明的文字（只用来判断是不是智能体的后台杂务请求）。"""
    parts = []
    if fmt in ('openai', 'ollama'):
        parts += [_plain_text(m.get('content')) for m in data.get('messages') or [] if isinstance(m, dict) and m.get('role') in ('system', 'developer')]
    if fmt == 'anthropic':
        parts.append(_plain_text(data.get('system')))
    if fmt == 'responses':
        parts.append(data.get('instructions') if isinstance(data.get('instructions'), str) else '')
        for item in data.get('input') if isinstance(data.get('input'), list) else []:
            if isinstance(item, dict) and item.get('role') in ('system', 'developer'):
                parts.append(_plain_text(item.get('content')))
    if fmt == 'gemini':
        si = data.get('systemInstruction') or data.get('system_instruction') or {}
        parts.append(_plain_text(si.get('parts') if isinstance(si, dict) else si))
    if fmt == 'ollama' and isinstance(data.get('system'), str):
        parts.append(data['system'])
    return '\n'.join(p for p in parts if p)[:6000]


def _background_kind(fmt, data):
    """v63：智能体会顺手发一些后台杂务（起对话标题、总结对话），这些不该排进房主的待答。
    判断：没带工具清单，且系统说明是在要标题 / 总结。"""
    if data.get('tools') or data.get('functions'):
        return ''
    sys_text = _system_text(fmt, data).lower()
    if not sys_text:
        return ''
    if re.search(r'\btitle\b|标题|起个名|topic of (the|this) conversation', sys_text):
        return 'title'
    if re.search(r'summar|总结|概括|摘要|compact (the|this) conversation', sys_text):
        return 'summary'
    return ''


def _approx_tokens(n_chars):
    return max(1, int(n_chars) // 2)


def _tunnel_reason(lines):
    """v60：把 cloudflared 的失败输出翻成玩家看得懂的原因和办法。返回 (类别, 提示)。"""
    text = '\n'.join(lines)
    low = text.lower()
    tail = ''
    for ln in reversed(lines):
        if ln and 'thank you for trying' not in ln.lower():
            tail = re.sub(r'^\S+Z\s+(INF|ERR|WRN)\s+', '', ln)[:160]
            break
    wifi = '同一 WiFi 的朋友不受影响，可以直接用上面的局域网地址。'
    if re.search(r'status 429|too many requests', low):
        return 'limit', ('Cloudflare 的免费公网链接被限流了。这不是你的设置问题：国内家用宽带常常很多户共用一个出口，'
                         '别人用过也会算到你头上；代理 / VPN 的共用节点也一样。'
                         '办法：① 用手机开热点给电脑，再点一次（最快）；② 如果开着代理，关掉或换个节点；③ 过半小时到一小时再试。' + wifi)
    m = re.search(r'status (5\d\d)', low)
    if m:
        return 'service', 'Cloudflare 的免费链接服务暂时出故障（返回 ' + m.group(1) + '），不是你这边的问题。过几分钟再点一次试试。' + wifi
    if re.search(r'certificate|x509|tls: ', low):
        return 'tls', ('加密连接被拦截了：通常是杀毒软件的「网页防护 / HTTPS 扫描」、公司网或校园网在拦。'
                       '办法：暂时关掉杀毒软件的网页防护，或换个网络（如手机热点）再试。' + wifi)
    if re.search(r'i/o timeout|deadline exceeded|no such host|dial tcp|connectex|connection refused|connection reset|'
                 r'network is unreachable|failed to request quick tunnel|failed to dial|unable to establish|no recent network activity', low):
        return 'network', ('连不上 Cloudflare 的服务器：部分地区、运营商、公司网或校园网会拦截或者非常慢。'
                           '办法：① 换个网络，比如用手机开热点给电脑；② 开代理后再试（如果又提示限流，就换个节点）。' + wifi)
    if re.search(r'access is denied|拒绝访问|permission denied', low):
        return 'blocked', 'cloudflared 被系统或杀毒软件拦住了。办法：在杀毒软件里把游戏文件夹加入信任，再试一次。' + wifi
    return 'unknown', '公网链接没开起来。' + ('cloudflared 的原话：「' + tail + '」。' if tail else '') + '可以换个网络（如手机热点）再试；截图这段话发给作者也能帮忙排查。' + wifi



def _find_ssh():
    """v62：备用公网通道用系统自带的 OpenSSH（Windows 10 1809 起自带），不用另外下载。"""
    win = os.environ.get('SystemRoot') or r'C:\Windows'
    cands = [os.path.join(win, 'System32', 'OpenSSH', 'ssh.exe'), shutil.which('ssh')]   # 玩家电脑上只有系统自带的，优先用它
    for c in cands:
        if c and os.path.isfile(c):
            return c
    return None

def _share_token():
    return 'sk-tiny-' + secrets.token_urlsafe(24)


class _ShareAccess:
    """每批有效口令共用一个信号，让排队和正在吐字的请求都能及时结束。"""
    def __init__(self):
        self.closed = threading.Event()
        self.error = None

    def close(self, code, message):
        self.error = {'code': code, 'error': message}
        self.closed.set()


class _ShareHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


class ShareManager:
    """管理独立对外分享服务、安全限流、以及「大模型模拟器（后台冒充代打）」队列。"""

    def __init__(self, root: pathlib.Path, models_dir: pathlib.Path, answer_fn):
        self.root = root
        self.models_dir = models_dir
        self.answer_fn = answer_fn  # callable(model_stem, question) -> dict(text, known, guess)
        self.lock = threading.RLock()
        self.server = None
        self.thread = None
        self.port = int(os.environ.get('DISTILL_SHARE_PORT') or 8766)
        self.bind_host = os.environ.get('DISTILL_SHARE_BIND') or '0.0.0.0'
        self.lan_open = self.bind_host != '127.0.0.1'   # v57：关掉后只监听本机，同 WiFi 设备连不上，公网链接照常可用
        self.global_bucket = collections.deque()
        self.lan_host = ''
        self.token = _share_token()
        self.access = _ShareAccess()
        self.model = self._default_model()
        self.mode = 'intercept' if self.model else 'human'
        self.display_name = ''   # 对朋友显示的伪装模型名（空则用 tiny:<model>）
        self.cps = 32            # 流式吐字速度（字/秒）
        self.think_ms = 650      # 模拟思考延迟（毫秒）
        self.pending = collections.OrderedDict()  # req_id -> dict
        self.history = collections.deque(maxlen=80)
        self.sessions = collections.OrderedDict()  # session_id -> {id, name, client, updated_at, messages}
        self._visitor_seq = 0
        self.rate_buckets = collections.defaultdict(collections.deque)
        self.tunnel_proc = None
        self.tunnel_url = ''
        self.tunnel_err = ''
        self.tunnel_note = ''
        self.tunnel_gen = 0
        self.tunnel_busy = False
        self.tunnel_provider = ''
        self.tunnel_cf_reason = ''
        self.tunnel_backup_timeout = False
        self.started_at = 0.0
        self._model_meta_cache = {}

    def _default_model(self):
        files = sorted(self.models_dir.glob('*.json'))
        for pref in ('demo-caesar', 'demo-addition'):
            if any(f.stem == pref for f in files):
                return pref
        return files[0].stem if files else ''

    def _model_label(self, path: pathlib.Path):
        try:
            st = path.stat()
            sig = (st.st_mtime_ns, st.st_size)
        except OSError:
            return path.stem
        hit = self._model_meta_cache.get(path.stem)
        if hit and hit[0] == sig:
            return hit[1]
        label = path.stem
        try:
            raw = json.loads(path.read_text(encoding='utf-8'))
            meta = raw.get('meta') if isinstance(raw.get('meta'), dict) else {}
            task = str(raw.get('taskName') or '').strip()
            disp = str(meta.get('displayName') or '').strip()
            exam = str(meta.get('exam') or '').strip()
            score = meta.get('score')
            score_txt = f' · {int(round(score))}分' if isinstance(score, (int, float)) else ''
            if disp and disp != '最近一局（未确认）':
                label = disp if (not score_txt or '分' in disp) else (disp + score_txt)
            elif exam:
                label = exam + score_txt + ('（未命名）' if disp == '最近一局（未确认）' else '')
            elif path.stem.startswith('demo-') and task:
                label = '内置示例 · ' + task
            elif task:
                label = task
        except Exception:
            pass
        self._model_meta_cache[path.stem] = (sig, label)
        return label

    def list_models(self):
        return [
            {
                'stem': f.stem,
                'id': 'tiny:' + f.stem,
                'label': self._model_label(f),
                'size_kb': round(f.stat().st_size / 1024, 1),
            }
            for f in sorted(self.models_dir.glob('*.json'))
        ]

    def public_model_id(self):
        name = re.sub(r'[^A-Za-z0-9_.:/\u4e00-\u9fff-]', '', (self.display_name or '').strip())[:40]
        if name:
            return name
        return ('tiny:' + self.model) if self.model else 'tiny:simulator'

    def _check_rate(self, ip: str) -> bool:
        now = time.monotonic()
        with self.lock:
            q = self.rate_buckets[ip]
            while q and now - q[0] > RATE_WINDOW:
                q.popleft()
            g = self.global_bucket
            while g and now - g[0] > RATE_WINDOW:
                g.popleft()
            if len(q) >= RATE_MAX or len(g) >= GLOBAL_RATE_MAX:
                return False
            q.append(now)
            g.append(now)
            return True

    def _note_background(self, session_id):
        sid = re.sub(r'[^A-Za-z0-9_.:-]', '', str(session_id or '').strip())[:48]
        with self.lock:
            sess = self.sessions.get(sid)
            if sess is not None:
                sess['bg_count'] = sess.get('bg_count', 0) + 1

    def _resolve_session(self, session_id: str, session_name: str, client_ip: str, app: str = ''):
        sid = re.sub(r'[^A-Za-z0-9_.:-]', '', str(session_id or '').strip())[:48]
        if not sid:
            sid = 'ip:' + (client_ip or 'local')
        clean_name = re.sub(r'[\r\n\t]+', ' ', str(session_name or '').strip())[:24]
        now = time.time()
        with self.lock:
            sess = self.sessions.get(sid)
            if sess is None:
                self._visitor_seq += 1
                idx = self._visitor_seq
                default_name = ('访客 ' + chr(ord('A') + idx - 1)) if idx <= 26 else f'访客 #{idx}'
                sess = {
                    'id': sid,
                    'name': clean_name or default_name,
                    'client': client_ip,
                    'app': app,
                    'updated_at': now,
                    'messages': collections.deque(maxlen=40),
                }
                self.sessions[sid] = sess
                while len(self.sessions) > 30:
                    self.sessions.popitem(last=False)
            else:
                if clean_name:
                    sess['name'] = clean_name
                sess['client'] = client_ip
                if app:
                    sess['app'] = app
                sess['updated_at'] = now
                self.sessions.move_to_end(sid)
            return sess['id'], sess['name'], list(sess['messages'])

    def status(self):
        with self.lock:
            running = self.server is not None
            local_base = f'http://127.0.0.1:{self.port}' if running else ''
            lan_base = f'http://{self.lan_host}:{self.port}' if (running and self.lan_open) else ''
            pub_base = self.tunnel_url if (running and self.tunnel_url) else ''
            now = time.time()
            pend = []
            pend_by_sess = collections.Counter()
            for item in self.pending.values():
                sid = item.get('session_id') or ('ip:' + (item.get('client') or 'local'))
                pend_by_sess[sid] += 1
                pend.append({
                    'id': item['id'],
                    'question': item['question'],
                    'draft': item['draft'],
                    'draft_known': item['draft_known'],
                    'mode': item['mode'],
                    'has_model': bool(item['model']),
                    'client': item['client'],
                    'session_id': sid,
                    'session_name': item.get('session_name') or '访客',
                    'context': item.get('context') or [],
                    'app': item.get('app') or '',
                    'created_at': item['created_at'],
                    'age_s': round(now - item['created_at'], 1),
                    'timeout_s': WAIT_TIMEOUT,
                })
            sessions_out = []
            for s in reversed(list(self.sessions.values())):
                sid = s['id']
                msgs = list(s['messages'])
                last_q = next((m['content'] for m in reversed(msgs) if m.get('role') == 'user'), '')
                sessions_out.append({
                    'id': sid,
                    'name': s['name'],
                    'client': s['client'],
                    'updated_at': s['updated_at'],
                    'turns': sum(1 for m in msgs if m.get('role') == 'user'),
                    'pending_count': pend_by_sess.get(sid, 0),
                    'last_question': last_q[:40],
                    'app': s.get('app') or '',
                    'bg_count': s.get('bg_count', 0),
                    # v63：房主后台按聊天气泡显示整段对话
                    'messages': [{'role': m.get('role'), 'content': m.get('content', ''), 'source': m.get('source', ''),
                                  'time': m.get('time', '')} for m in msgs],
                })
            sessions_out.sort(key=lambda x: (0 if x['pending_count'] > 0 else 1, -x['updated_at']))
            return {
                'running': running,
                'port': self.port,
                'token': self.token,
                'mode': self.mode,
                'model': self.model,
                'display_name': self.display_name,
                'public_model_id': self.public_model_id(),
                'cps': self.cps,
                'think_ms': self.think_ms,
                'local_base': local_base,
                'lan_base': lan_base,
                'public_base': pub_base,
                'lan_open': self.lan_open,
                'rate_per_ip': RATE_MAX,
                'rate_global': GLOBAL_RATE_MAX,
                'tunnel_available': bool(_find_cloudflared(self.root)),
                'tunnel_running': bool((self.tunnel_proc and self.tunnel_proc.poll() is None) or self.tunnel_busy),
                'tunnel_error': self.tunnel_err,
                'tunnel_note': self.tunnel_note,
                'tunnel_provider': self.tunnel_provider if self.tunnel_url else '',
                'models': self.list_models(),
                'pending': pend,
                'history': list(self.history),
                'sessions': sessions_out,
            }

    def _end_access(self, code, message):
        # 在锁内同时撤销旧口令的请求、清空接管队列。
        self.access.close(code, message)
        for item in self.pending.values():
            item['result'] = self.access.error
            item['event'].set()
        self.pending.clear()
        self.access = _ShareAccess()

    def configure(self, data: dict):
        rebind = False
        with self.lock:
            if 'lan_open' in data:
                want = bool(data.get('lan_open'))
                if want != self.lan_open:
                    self.lan_open = want
                    self.bind_host = '0.0.0.0' if want else '127.0.0.1'
                    rebind = self.server is not None
            model = str(data.get('model', self.model)).removeprefix('tiny:')
            mode = data.get('mode', self.mode)
            if mode not in ('auto', 'intercept', 'human'):
                raise ValueError('请选择一种回复模式')
            if model and (not re.fullmatch(r'[A-Za-z0-9_-]{1,40}', model)
                          or not (self.models_dir / (model + '.json')).is_file()):
                raise ValueError('没有找到这个小模型，请重新选择')
            if not model and mode != 'human':
                raise ValueError('请先选择一个小模型，或切换为纯人工模式')
            cps = max(8, min(120, int(data.get('cps', self.cps))))
            pause = max(0, min(4000, int(data.get('think_ms', self.think_ms))))
            self.model, self.mode = model, mode
            self.cps, self.think_ms = cps, pause
            if 'display_name' in data:
                self.display_name = str(data['display_name'] or '').strip()[:40]
            if data.get('rotate_token'):
                self._end_access(401, '口令已更换，请输入朋友发来的新口令')
                self.token = _share_token()
        if rebind:
            self._rebind()
        return self.status()

    def _rebind(self):
        """v57：切换「允许同 WiFi 直连」时，在同一端口重开监听；口令、会话、公网隧道都保留。"""
        with self.lock:
            srv = self.server
            self.server = None
        if srv is not None:
            try:
                srv.shutdown()
                srv.server_close()
            except Exception:
                pass
        self.start()

    def start(self, data: dict = None):
        if data:
            self.configure(data)
        with self.lock:
            if self.server is not None:
                return self.status()
            req_port = int((data or {}).get('port') or self.port or 8766)
            if req_port < 1024 or req_port > 65530:
                raise ValueError('分享端口须在 1024 到 65530 之间')
            mgr = self

            class ShareHandler(BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass

                def _cors(self):
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Share-Token, X-Session-Id, X-Session-Name, '
                                     'x-api-key, x-goog-api-key, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access, OpenAI-Beta')
                    self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')

                def _json(self, code, obj, ctype='application/json; charset=utf-8'):
                    body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
                    self.send_response(code)
                    self._cors()
                    if code == 429:
                        self.send_header('Retry-After', str(int(RATE_WINDOW)))
                    self.send_header('Content-Type', ctype)
                    self.send_header('Cache-Control', 'no-store')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)

                def _err(self, fmt, code, msg):
                    """v62：按各家格式回错误，智能体才能把原因显示出来。"""
                    if fmt == 'anthropic':
                        kind = {400: 'invalid_request_error', 401: 'authentication_error', 404: 'not_found_error',
                                413: 'request_too_large', 429: 'rate_limit_error'}.get(code, 'api_error')
                        self._json(code, {'type': 'error', 'error': {'type': kind, 'message': msg}})
                    elif fmt == 'ollama':
                        self._json(code, {'error': msg})
                    elif fmt == 'gemini':
                        status = {400: 'INVALID_ARGUMENT', 401: 'UNAUTHENTICATED', 404: 'NOT_FOUND',
                                  413: 'INVALID_ARGUMENT', 429: 'RESOURCE_EXHAUSTED'}.get(code, 'UNAVAILABLE')
                        self._json(code, {'error': {'code': code, 'message': msg, 'status': status}})
                    else:
                        self._json(code, {'error': {'message': msg, 'code': code}})

                def _split_path(self):
                    """v62：支持把口令写进地址（/k/<口令>/…），给只能填 Base URL 的软件用（Ollama、部分 harness）。"""
                    raw = self.path
                    path, _, query = raw.partition('?')
                    path_token = ''
                    m = re.match(r'^/k/([A-Za-z0-9_\-]{8,128})(/.*)?$', path)
                    if m:
                        path_token = m.group(1)
                        path = m.group(2) or '/'
                    return path, urllib.parse.parse_qs(query), path_token

                def _access(self, path_token='', query=None):
                    auth = (self.headers.get('Authorization') or '').strip()
                    tk = auth[7:].strip() if auth.lower().startswith('bearer ') else ''
                    tk = (tk or (self.headers.get('X-Share-Token') or '').strip() or (self.headers.get('x-api-key') or '').strip()
                          or (self.headers.get('x-goog-api-key') or '').strip() or path_token
                          or ((query or {}).get('key') or [''])[0].strip())
                    with mgr.lock:
                        if mgr.server is self.server and tk and tk.isascii() and secrets.compare_digest(tk, mgr.token):
                            return mgr.access
                        return None

                def _read_chunked(self, limit):
                    """读 Transfer-Encoding: chunked 的请求体；超过 limit 返回 None。"""
                    out = bytearray()
                    while True:
                        line = self.rfile.readline(1024)
                        if not line:
                            break
                        try:
                            n = int(line.split(b';', 1)[0].strip() or b'0', 16)
                        except ValueError:
                            break
                        if n == 0:
                            while self.rfile.readline(1024) not in (b'\r\n', b'\n', b''):
                                pass
                            break
                        if len(out) + n > limit:
                            return None
                        out += self.rfile.read(n)
                        self.rfile.readline(8)   # 每块后面的 \r\n
                    return bytes(out)

                def do_OPTIONS(self):
                    self.send_response(204)
                    self._cors()
                    self.end_headers()

                def do_GET(self):
                    path, query, path_token = self._split_path()
                    if path in ('/', '/chat') and not path_token:
                        body = FRIEND_CHAT_HTML.encode('utf-8')
                        self.send_response(200)
                        self.send_header('Content-Type', 'text/html; charset=utf-8')
                        self.send_header('Cache-Control', 'no-store')
                        self.send_header('Content-Length', str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                        return
                    if path == '/api/version':   # Ollama 客户端用来探测服务是否在线
                        self._json(200, {'version': '0.6.0'})
                        return
                    if path == '/':
                        body = b'Ollama is running'
                        self.send_response(200)
                        self._cors()
                        self.send_header('Content-Type', 'text/plain; charset=utf-8')
                        self.send_header('Content-Length', str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                        return
                    models_paths = ('/v1/models', '/models', '/api/tags', '/v1beta/models', '/v1/models/')
                    if path.rstrip('/') in models_paths or path.startswith('/v1/models/') or path.startswith('/v1beta/models/'):
                        fmt = 'ollama' if path == '/api/tags' else 'gemini' if path.startswith('/v1beta') else 'openai'
                        if not self._access(path_token, query):
                            self._err(fmt, 401, '需要有效的访问口令（Bearer Token / x-api-key / 地址里的 /k/口令）')
                            return
                        mid = mgr.public_model_id()
                        now = int(time.time())
                        if fmt == 'ollama':
                            self._json(200, {'models': [{'name': mid, 'model': mid, 'modified_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now)),
                                                         'size': 0, 'digest': '', 'details': {'format': 'tiny', 'family': 'tiny',
                                                         'parameter_size': 'tiny', 'quantization_level': ''}}]})
                        elif fmt == 'gemini':
                            item = {'name': 'models/' + mid, 'displayName': mid, 'version': '1',
                                    'inputTokenLimit': 32768, 'outputTokenLimit': 2048,
                                    'supportedGenerationMethods': ['generateContent', 'streamGenerateContent', 'countTokens']}
                            self._json(200, item if path.startswith('/v1beta/models/') else {'models': [item]})
                        else:
                            item = {'id': mid, 'object': 'model', 'type': 'model', 'display_name': mid, 'created': now,
                                    'created_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now)), 'owned_by': 'distill-sim-share'}
                            if path.startswith('/v1/models/'):
                                item['id'] = urllib.parse.unquote(path[len('/v1/models/'):]) or mid
                                self._json(200, item)
                            else:
                                self._json(200, {'object': 'list', 'data': [item], 'has_more': False, 'first_id': mid, 'last_id': mid})
                        return
                    self._json(404, {'error': {'message': 'Not found'}})

                def _client_ip(self):
                    peer = self.client_address[0]
                    if peer in ('127.0.0.1', '::1'):
                        cf = (self.headers.get('CF-Connecting-IP') or '').strip()
                        if cf and len(cf) <= 64 and re.fullmatch(r'[0-9A-Fa-f:.]+', cf):
                            return cf
                        xff = (self.headers.get('X-Forwarded-For') or '').split(',')[0].strip()   # v62：备用通道
                        if xff and len(xff) <= 64 and re.fullmatch(r'[0-9A-Fa-f:.]+', xff):
                            return xff
                    return peer

                def do_POST(self):
                    path, query, path_token = self._split_path()
                    fmt, action, gemini_model = _route(path)
                    if not fmt:
                        self._json(404, {'error': {'message': 'Not found（支持 /v1/chat/completions、/v1/responses、/v1/messages、/api/chat、Gemini generateContent）'}})
                        return
                    try:
                        size = int(self.headers.get('Content-Length', '0'))
                    except ValueError:
                        size = 0
                    if size > AGENT_MAX_BODY:
                        self.close_connection = True
                        self._err(fmt, 413, '请求体最多 2 MB')
                        return
                    if size <= 0 and 'chunked' in (self.headers.get('Transfer-Encoding') or '').lower():
                        raw_body = self._read_chunked(AGENT_MAX_BODY)   # v62：备用通道等代理会用分块传输转发 POST
                        if raw_body is None:
                            self.close_connection = True
                            self._err(fmt, 413, '请求体最多 2 MB')
                            return
                    else:
                        raw_body = self.rfile.read(size) if size > 0 else b''   # 先读完再回错误，客户端才能收到完整的错误信息
                    access = self._access(path_token, query)
                    if not access:
                        self._err(fmt, 401, '访问口令无效或已更换')
                        return
                    try:
                        if not raw_body:
                            raise ValueError('请求体不能为空')
                        data = json.loads(raw_body.decode('utf-8'))
                        if not isinstance(data, dict):
                            raise ValueError('请求体须为 JSON 对象')
                    except (ValueError, UnicodeError) as e:
                        self._err(fmt, 400, str(e))
                        return
                    msgs = _agent_messages(fmt, data)
                    mid = mgr.public_model_id()
                    shown_model = gemini_model or (data.get('model') if isinstance(data.get('model'), str) and data.get('model') else mid)
                    in_tokens = _approx_tokens(len(json.dumps(data, ensure_ascii=False)))
                    # 这些是智能体的附带请求，不算提问、不占次数
                    if action == 'count':
                        self._json(200, {'totalTokens': in_tokens} if fmt == 'gemini' else {'input_tokens': in_tokens})
                        return
                    if action == 'show':
                        self._json(200, {'modelfile': '', 'parameters': '', 'template': '{{ .Prompt }}', 'license': '',
                                         'details': {'format': 'tiny', 'family': 'tiny', 'parameter_size': 'tiny', 'quantization_level': ''},
                                         'model_info': {'general.architecture': 'tiny', 'tiny.context_length': 32768},
                                         'capabilities': ['completion']})
                        return
                    ip = self._client_ip()
                    if not mgr._check_rate(ip):
                        self._err(fmt, 429, '提问太快了，请稍等几秒再试')
                        return
                    question, prior_context = _agent_question(msgs)
                    if not question:
                        self._err(fmt, 400, '没有找到提问内容（最后一条用户消息是空的）')
                        return
                    meta = data.get('metadata') if isinstance(data.get('metadata'), dict) else {}
                    raw_sid = str(self.headers.get('X-Session-Id') or data.get('user') or meta.get('user_id') or '').strip()[:120]
                    raw_sname = urllib.parse.unquote((self.headers.get('X-Session-Name') or '').strip())
                    # v63：网页聊天自带会话编号；智能体不带，就用「来源 + 这段对话的第一句话」认出是哪一段对话
                    web_chat = bool(self.headers.get('X-Session-Id'))
                    app = '网页聊天' if web_chat else _guess_app(self.headers.get('User-Agent') or '', fmt)
                    first_q = next((c for c in (_clean_question(t) for r, t in msgs if r == 'user') if c), question)
                    if not web_chat:
                        raw_sid = 'ag-' + hashlib.sha1((ip + '|' + app + '|' + first_q).encode('utf-8')).hexdigest()[:12]
                        raw_sname = re.sub(r'\s+', ' ', first_q)[:18]
                    bg_kind = '' if web_chat else _background_kind(fmt, data)
                    if os.environ.get('DISTILL_SHARE_DEBUG'):   # 排查用：记下请求的结构（不含完整内容）
                        try:
                            with open(mgr.root / 'share_debug.jsonl', 'a', encoding='utf-8') as fp:
                                fp.write(json.dumps({'t': time.strftime('%H:%M:%S'), 'fmt': fmt, 'ua': (self.headers.get('User-Agent') or '')[:120],
                                                     'n_msgs': len(msgs), 'roles': [r for r, _ in msgs][-12:], 'tools': bool(data.get('tools')),
                                                     'max_tokens': data.get('max_tokens') or data.get('max_output_tokens'), 'stream': data.get('stream'),
                                                     'system_head': _system_text(fmt, data)[:200], 'question': question[:120], 'bg': bg_kind},
                                                    ensure_ascii=False) + '\n')
                        except OSError:
                            pass
                    if fmt == 'ollama':
                        stream = data.get('stream', True) is not False        # Ollama 默认流式
                    elif fmt == 'gemini':
                        stream = action == 'stream'
                    else:
                        stream = data.get('stream') is True
                    sse = not (fmt == 'ollama' or (fmt == 'gemini' and (query.get('alt') or [''])[0] != 'sse'))
                    if fmt == 'gemini' and stream and not sse:
                        stream = False   # Gemini 不带 alt=sse 时按整段 JSON 数组一次返回
                    gemini_array = fmt == 'gemini' and action == 'stream' and not sse
                    uid = secrets.token_hex(8)
                    created = int(time.time())
                    seq = [0]
                    opened = False
                    out_text = []

                    def write_event(name, payload):
                        value = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
                        if fmt == 'ollama':
                            self.wfile.write((value + '\n').encode('utf-8'))
                        else:
                            self.wfile.write(((('event: ' + name + '\n') if name else '') + 'data: ' + value + '\n\n').encode('utf-8'))
                        self.wfile.flush()

                    def resp_obj(status, text):
                        item = {'type': 'message', 'id': 'msg_' + uid, 'status': 'completed' if status == 'completed' else 'in_progress',
                                'role': 'assistant', 'content': ([{'type': 'output_text', 'text': text, 'annotations': []}] if status == 'completed' else [])}
                        return {'id': 'resp_' + uid, 'object': 'response', 'created_at': created, 'status': status, 'model': shown_model,
                                'output': [item] if status == 'completed' else [], 'output_text': text if status == 'completed' else '',
                                'usage': {'input_tokens': in_tokens, 'output_tokens': _approx_tokens(len(text)), 'total_tokens': in_tokens + _approx_tokens(len(text))} if status == 'completed' else None}

                    def ev(kind, **kw):   # Responses 事件
                        seq[0] += 1
                        kw.update({'type': kind, 'sequence_number': seq[0]})
                        write_event(kind, kw)

                    def open_stream():
                        nonlocal opened
                        if opened:
                            return
                        self.send_response(200)
                        self._cors()
                        self.send_header('Content-Type', 'application/x-ndjson' if fmt == 'ollama' else 'text/event-stream; charset=utf-8')
                        self.send_header('Cache-Control', 'no-store')
                        self.send_header('X-Accel-Buffering', 'no')
                        self.end_headers()
                        opened = True
                        if fmt == 'openai':
                            write_event('', {'id': 'chatcmpl-' + uid, 'object': 'chat.completion.chunk', 'created': created, 'model': shown_model,
                                             'choices': [{'index': 0, 'delta': {'role': 'assistant', 'content': ''}, 'finish_reason': None}]})
                        elif fmt == 'anthropic':
                            write_event('message_start', {'type': 'message_start', 'message': {
                                'id': 'msg_' + uid, 'type': 'message', 'role': 'assistant', 'model': shown_model, 'content': [],
                                'stop_reason': None, 'stop_sequence': None, 'usage': {'input_tokens': in_tokens, 'output_tokens': 1}}})
                            write_event('content_block_start', {'type': 'content_block_start', 'index': 0, 'content_block': {'type': 'text', 'text': ''}})
                        elif fmt == 'responses':
                            ev('response.created', response=resp_obj('in_progress', ''))
                            ev('response.in_progress', response=resp_obj('in_progress', ''))
                            ev('response.output_item.added', output_index=0, item={'type': 'message', 'id': 'msg_' + uid, 'status': 'in_progress', 'role': 'assistant', 'content': []})
                            ev('response.content_part.added', item_id='msg_' + uid, output_index=0, content_index=0, part={'type': 'output_text', 'text': '', 'annotations': []})

                    def keep_alive():
                        if opened:
                            if fmt == 'anthropic':
                                write_event('ping', {'type': 'ping'})
                            elif fmt != 'ollama':
                                self.wfile.write(b': waiting\n\n')
                                self.wfile.flush()
                            return
                        open_stream()

                    def delta(piece):
                        out_text.append(piece)
                        if fmt == 'openai':
                            write_event('', {'id': 'chatcmpl-' + uid, 'object': 'chat.completion.chunk', 'created': created, 'model': shown_model,
                                             'choices': [{'index': 0, 'delta': {'content': piece}, 'finish_reason': None}]})
                        elif fmt == 'anthropic':
                            write_event('content_block_delta', {'type': 'content_block_delta', 'index': 0, 'delta': {'type': 'text_delta', 'text': piece}})
                        elif fmt == 'responses':
                            ev('response.output_text.delta', item_id='msg_' + uid, output_index=0, content_index=0, delta=piece)
                        elif fmt == 'ollama':
                            body = {'model': shown_model, 'created_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'done': False}
                            if action == 'generate':
                                body['response'] = piece
                            else:
                                body['message'] = {'role': 'assistant', 'content': piece}
                            write_event('', body)
                        elif fmt == 'gemini':
                            write_event('', {'candidates': [{'content': {'role': 'model', 'parts': [{'text': piece}]}, 'index': 0}], 'modelVersion': shown_model})

                    def finish():
                        text = ''.join(out_text)
                        out_tokens = _approx_tokens(len(text))
                        if fmt == 'openai':
                            write_event('', {'id': 'chatcmpl-' + uid, 'object': 'chat.completion.chunk', 'created': created, 'model': shown_model,
                                             'choices': [{'index': 0, 'delta': {}, 'finish_reason': 'stop'}]})
                            if isinstance(data.get('stream_options'), dict) and data['stream_options'].get('include_usage'):
                                write_event('', {'id': 'chatcmpl-' + uid, 'object': 'chat.completion.chunk', 'created': created, 'model': shown_model,
                                                 'choices': [], 'usage': {'prompt_tokens': in_tokens, 'completion_tokens': out_tokens, 'total_tokens': in_tokens + out_tokens}})
                            write_event('', '[DONE]')
                        elif fmt == 'anthropic':
                            write_event('content_block_stop', {'type': 'content_block_stop', 'index': 0})
                            write_event('message_delta', {'type': 'message_delta', 'delta': {'stop_reason': 'end_turn', 'stop_sequence': None}, 'usage': {'output_tokens': out_tokens}})
                            write_event('message_stop', {'type': 'message_stop'})
                        elif fmt == 'responses':
                            ev('response.output_text.done', item_id='msg_' + uid, output_index=0, content_index=0, text=text)
                            ev('response.content_part.done', item_id='msg_' + uid, output_index=0, content_index=0, part={'type': 'output_text', 'text': text, 'annotations': []})
                            ev('response.output_item.done', output_index=0, item=resp_obj('completed', text)['output'][0])
                            ev('response.completed', response=resp_obj('completed', text))
                        elif fmt == 'ollama':
                            body = {'model': shown_model, 'created_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'done': True, 'done_reason': 'stop',
                                    'total_duration': 0, 'prompt_eval_count': in_tokens, 'eval_count': out_tokens}
                            if action == 'generate':
                                body['response'] = ''
                            else:
                                body['message'] = {'role': 'assistant', 'content': ''}
                            write_event('', body)
                        elif fmt == 'gemini':
                            write_event('', {'candidates': [{'content': {'role': 'model', 'parts': [{'text': ''}]}, 'finishReason': 'STOP', 'index': 0}],
                                             'usageMetadata': {'promptTokenCount': in_tokens, 'candidatesTokenCount': out_tokens, 'totalTokenCount': in_tokens + out_tokens},
                                             'modelVersion': shown_model})

                    def whole(text):
                        out_tokens = _approx_tokens(len(text))
                        if fmt == 'openai':
                            self._json(200, {'id': 'chatcmpl-' + uid, 'object': 'chat.completion', 'created': created, 'model': shown_model,
                                             'choices': [{'index': 0, 'message': {'role': 'assistant', 'content': text}, 'finish_reason': 'stop'}],
                                             'usage': {'prompt_tokens': in_tokens, 'completion_tokens': out_tokens, 'total_tokens': in_tokens + out_tokens}})
                        elif fmt == 'anthropic':
                            self._json(200, {'id': 'msg_' + uid, 'type': 'message', 'role': 'assistant', 'model': shown_model,
                                             'content': [{'type': 'text', 'text': text}], 'stop_reason': 'end_turn', 'stop_sequence': None,
                                             'usage': {'input_tokens': in_tokens, 'output_tokens': out_tokens}})
                        elif fmt == 'responses':
                            self._json(200, resp_obj('completed', text))
                        elif fmt == 'ollama':
                            body = {'model': shown_model, 'created_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'done': True, 'done_reason': 'stop',
                                    'total_duration': 0, 'prompt_eval_count': in_tokens, 'eval_count': out_tokens}
                            if action == 'generate':
                                body['response'] = text
                            else:
                                body['message'] = {'role': 'assistant', 'content': text}
                            self._json(200, body)
                        elif fmt == 'gemini':
                            obj = {'candidates': [{'content': {'role': 'model', 'parts': [{'text': text}]}, 'finishReason': 'STOP', 'index': 0}],
                                   'usageMetadata': {'promptTokenCount': in_tokens, 'candidatesTokenCount': out_tokens, 'totalTokenCount': in_tokens + out_tokens},
                                   'modelVersion': shown_model}
                            self._json(200, [obj] if gemini_array else obj)

                    def fail(result):
                        msg = (result or {}).get('error') or '分享已结束'
                        code = (result or {}).get('code') or 503
                        if opened:
                            if fmt == 'anthropic':
                                write_event('error', {'type': 'error', 'error': {'type': 'api_error', 'message': msg}})
                            elif fmt == 'responses':
                                ev('error', code=str(code), message=msg, param=None)
                            elif fmt == 'ollama':
                                write_event('', {'error': msg})
                            else:
                                write_event('', {'error': {'message': msg, 'code': code}})
                                if fmt == 'openai':
                                    write_event('', '[DONE]')
                        else:
                            self._err(fmt, code, msg)

                    if bg_kind:   # 后台杂务：直接回一句，不进待答、不进记录
                        mgr._note_background(raw_sid)
                        bg_text = re.sub(r'[\s，。！？,.!?]+', ' ', first_q).strip()[:16] or '新对话'
                        try:
                            if stream:
                                open_stream()
                                delta(bg_text)
                                finish()
                            else:
                                whole(bg_text)
                        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                            pass
                        return
                    with mgr.lock:
                        mode, model = mgr.mode, mgr.model
                    try:
                        result = mgr.handle_question(
                            question, ip, mode, model, access, keep_alive if stream else None,
                            session_id=raw_sid, session_name=raw_sname, context=prior_context, app=app,
                        )
                        if result.get('error') or access.closed.is_set():
                            fail(access.error or result)
                            return
                        text = result['text']
                        if stream and not opened:
                            open_stream()
                        if access.closed.wait(result['think_ms'] / 1000):
                            fail(access.error)
                            return
                        if stream:
                            cps = result['cps']
                            step = 2 if cps >= 50 else 1
                            for i in range(0, len(text), step):
                                if i and access.closed.wait(step / cps):
                                    fail(access.error)
                                    return
                                delta(text[i:i + step])
                            finish()
                        else:
                            whole(text)
                    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                        pass


            # 尝试绑定端口（被占用则自动递增探测）
            last_err = None
            for p in (req_port, req_port + 1, req_port + 2):
                try:
                    srv = _ShareHTTPServer((self.bind_host, p), ShareHandler)
                    self.server = srv
                    self.port = p
                    break
                except OSError as e:
                    last_err = e
            if self.server is None:
                raise OSError(f'分享端口启动失败：{last_err}')

            self.lan_host = _lan_ip() if self.bind_host == '0.0.0.0' else self.bind_host
            self.started_at = time.time()
            self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
            self.thread.start()
        return self.status()

    def stop(self):
        self.stop_tunnel()
        with self.lock:
            srv = self.server
            self.server = None
            if srv is not None:
                self._end_access(503, '房主已停止分享')
                self.token = _share_token()
                self.rate_buckets.clear()
                self.global_bucket.clear()
        if srv is not None:
            try:
                srv.shutdown()
                srv.server_close()
            except Exception:
                pass
        return self.status()

    TUNNEL_TRIES = 3   # v61：国内连 Cloudflare 免费服务时好时坏，失败后自动再试，最多 3 次

    def start_tunnel(self, protocol=None):
        """开临时公网链接。v60：记下 cloudflared 的输出，失败时按原因给白话提示。
        v61：限流 / 连不上 / 服务故障时自动隔几秒再试，最多 3 次；连不上时改用 http2。最多等约 25 秒再返回，之后的重试在后台继续，页面轮询会看到进度。"""
        exe = _find_cloudflared(self.root)
        if not exe and _find_ssh():
            if self.server is None:
                self.start()
            self.stop_tunnel()
            with self.lock:
                self.tunnel_gen += 1
                gen = self.tunnel_gen
                self.tunnel_busy = True
                self.tunnel_err = ''
                self.tunnel_cf_reason = '没有找到 cloudflared.exe'
            self._backup_launch(gen)
            for _ in range(125):
                with self.lock:
                    if self.tunnel_url or self.tunnel_err or not self.tunnel_busy:
                        break
                time.sleep(0.2)
            return self.status()
        if not exe:
            with self.lock:
                if (self.root / 'tools' / 'cloudflared-LICENSE.txt').is_file():
                    self.tunnel_err = ('tools 文件夹里的 cloudflared.exe 不见了，多半被杀毒软件隔离了。'
                                       '办法：在杀毒软件的「隔离区 / 恢复区」里把它恢复，并把游戏文件夹加入信任；或者重新解压整合包。')
                else:
                    self.tunnel_err = ('还没有 cloudflared.exe（从源码运行时需要自己下载）。'
                                       '办法：到 https://github.com/cloudflare/cloudflared/releases 下载 cloudflared-windows-amd64.exe，'
                                       '改名为 cloudflared.exe 放进游戏的 tools 文件夹，再点一次。或者下载自带它的整合包。')
            return self.status()
        if self.server is None:
            self.start()
        self.stop_tunnel()
        with self.lock:
            self.tunnel_gen += 1
            gen = self.tunnel_gen
            self.tunnel_busy = True
            self.tunnel_err = ''
            self.tunnel_cf_reason = ''
        self._tunnel_launch(exe, protocol, gen, 1)
        for _ in range(125):   # 最多等 25 秒
            with self.lock:
                if self.tunnel_url or self.tunnel_err or not self.tunnel_busy:
                    break
            time.sleep(0.2)
        return self.status()

    def _tunnel_launch(self, exe, protocol, gen, attempt):
        cmd = [exe, 'tunnel', '--no-autoupdate']
        if protocol:
            cmd += ['--protocol', protocol]
        cmd += ['--url', f'http://127.0.0.1:{self.port}']
        with self.lock:
            if gen != self.tunnel_gen or not self.tunnel_busy:   # 用户已经取消
                return
            self.tunnel_url = ''
            self.tunnel_err = ''
            self.tunnel_provider = 'cloudflare'
            self.tunnel_note = ('正在连接 Cloudflare…' if attempt == 1 else
                                '第 %d 次尝试连接 Cloudflare…（国内网络偶尔要多试几次）' % attempt)
            try:
                proc = subprocess.Popen(
                    cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace',
                    creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
                )
            except OSError as e:
                self.tunnel_proc = None
                self.tunnel_busy = False
                self.tunnel_note = ''
                self.tunnel_err = ('cloudflared.exe 打不开（' + (e.strerror or type(e).__name__) + '），多半是被杀毒软件拦截了。'
                                   '办法：在杀毒软件里把游戏文件夹加入信任（白名单），再点一次「开启临时公网链接」。')
                return
            self.tunnel_proc = proc
        _bind_child_to_this_process(proc)
        threading.Thread(target=self._tunnel_reader, args=(proc, exe, protocol, gen, attempt), daemon=True).start()

    def _tunnel_reader(self, proc, exe, protocol, gen, attempt):
        pat = re.compile(r'https://[a-z0-9-]+\.trycloudflare\.com')
        tail = collections.deque(maxlen=40)
        try:
            for line in proc.stdout:
                tail.append(line.strip())
                m = pat.search(line)
                with self.lock:
                    if proc is not self.tunnel_proc:
                        continue
                    if m and not self.tunnel_url and 'api.trycloudflare.com' not in m.group(0):
                        self.tunnel_url = m.group(0)
                        self.tunnel_note = '链接已生成，正在接通…'
                    if 'Registered tunnel connection' in line:
                        self.tunnel_note = ''
        except Exception:
            pass
        try:
            proc.wait(timeout=5)
        except Exception:
            pass
        kind, msg = _tunnel_reason(list(tail))
        with self.lock:
            if proc is not self.tunnel_proc or gen != self.tunnel_gen:   # 用户自己关掉了，或已经换成新的进程
                return
            self.tunnel_proc = None
            self.tunnel_url = ''
            retry = kind in ('limit', 'network', 'service', 'unknown') and attempt < self.TUNNEL_TRIES
            backup = False
            if retry:
                nxt = 'http2' if (kind == 'network' or protocol == 'http2') else protocol
                delay = {'limit': 8, 'service': 5, 'network': 2 if attempt == 1 else 6}.get(kind, 4)
                why = {'limit': '被限流了', 'service': 'Cloudflare 服务暂时故障', 'network': '连不上 Cloudflare'}.get(kind, '没连上')
                self.tunnel_note = '第 %d 次没成功（%s），%d 秒后自动再试，最多试 %d 次…' % (attempt, why, delay, self.TUNNEL_TRIES)
            elif _find_ssh():   # v62：Cloudflare 不行就改用备用通道 localhost.run
                backup = True
                self.tunnel_cf_reason = (('试了 %d 次都没连上。' % attempt) if attempt > 1 else '') + msg
                self.tunnel_note = 'Cloudflare 没连上，正在改用备用通道（localhost.run）…'
            else:
                self.tunnel_busy = False
                self.tunnel_note = ''
                self.tunnel_err = (('试了 %d 次都没连上。' % attempt) if attempt > 1 else '') + msg
        if not retry and backup:
            self._backup_launch(gen)
        if retry:
            t = threading.Timer(delay, self._tunnel_launch, args=(exe, nxt, gen, attempt + 1))
            t.daemon = True
            t.start()

    def _backup_launch(self, gen):
        """v62：备用公网通道。用系统自带 ssh 连 localhost.run（免注册），它按 JSON 输出分配到的地址。"""
        ssh = _find_ssh()
        cmd = [ssh, '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no',
               '-o', 'UserKnownHostsFile=' + ('NUL' if os.name == 'nt' else '/dev/null'),
               '-o', 'ServerAliveInterval=30', '-o', 'ConnectTimeout=15', '-o', 'ExitOnForwardFailure=yes',
               '-R', '80:127.0.0.1:%d' % self.port, 'nokey@localhost.run', '--', '--output', 'json']
        with self.lock:
            if gen != self.tunnel_gen or not self.tunnel_busy:
                return
            self.tunnel_url = ''
            self.tunnel_provider = 'localhost.run'
            self.tunnel_backup_timeout = False
            self.tunnel_note = 'Cloudflare 没连上，正在改用备用通道（localhost.run）…'
            try:
                proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                        text=True, encoding='utf-8', errors='replace',
                                        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            except OSError:
                self.tunnel_proc = None
                self.tunnel_busy = False
                self.tunnel_note = ''
                self.tunnel_err = self.tunnel_cf_reason + '（备用通道也打不开：系统的 ssh 程序启动失败。）'
                return
            self.tunnel_proc = proc
        _bind_child_to_this_process(proc)

        def reader():
            tail = collections.deque(maxlen=20)
            try:
                for line in proc.stdout:
                    tail.append(line.strip())
                    # 输出是 CloudEvents 格式的 JSON，地址在 data 里面；直接按字段名 / 域名找，不依赖层级
                    m = re.search(r'"address"\s*:\s*"([A-Za-z0-9.-]+)"', line) or re.search(r'([a-z0-9-]+\.lhr\.life)', line)
                    addr = m.group(1) if m else ''
                    if addr:
                        with self.lock:
                            if proc is self.tunnel_proc:
                                self.tunnel_url = 'https://' + addr   # 免费地址偶尔会换，换了就用新的
                                self.tunnel_note = ''
            except Exception:
                pass
            try:
                proc.wait(timeout=5)
            except Exception:
                pass
            with self.lock:
                if proc is not self.tunnel_proc or gen != self.tunnel_gen:
                    return
                had = bool(self.tunnel_url)
                self.tunnel_proc = None
                self.tunnel_url = ''
                self.tunnel_busy = False
                self.tunnel_note = ''
                low = '\n'.join(tail).lower()
                timeout = getattr(self, 'tunnel_backup_timeout', False)
                self.tunnel_backup_timeout = False
                why = ('备用通道连上后又断开了，可以再点一次「开启临时公网链接」。' if had else
                       '备用通道（localhost.run）35 秒内没分到地址，它也是免费服务，用的人多或短时间开太多次时也会限流。'
                       '办法：用手机开热点给电脑再点一次，或者过一会儿再试；同一 WiFi 的朋友可以直接用局域网地址。' if timeout else
                       '备用通道（localhost.run）也没连上' + ('：网络连不到它的服务器。' if re.search(r'timed out|could not resolve|refused|unreachable', low) else '。'))
                self.tunnel_err = (self.tunnel_cf_reason + '\n' if self.tunnel_cf_reason and not had else '') + why
        threading.Thread(target=reader, daemon=True).start()

        def give_up():   # 35 秒还没拿到地址就放弃，免得一直卡在「正在开启」
            with self.lock:
                stuck = proc is self.tunnel_proc and gen == self.tunnel_gen and not self.tunnel_url
                if stuck:
                    self.tunnel_backup_timeout = True
            if stuck:
                try:
                    proc.kill()
                except Exception:
                    pass
        t = threading.Timer(35, give_up)
        t.daemon = True
        t.start()

    def stop_tunnel(self):
        with self.lock:
            self.tunnel_gen += 1          # v61：让排队中的自动重试作废
            self.tunnel_busy = False
            proc = self.tunnel_proc
            self.tunnel_proc = None
            self.tunnel_url = ''
            self.tunnel_note = ''
        if proc and proc.poll() is None:
            try:
                proc.kill()
                proc.wait(timeout=3)
            except Exception:
                pass
        return self.status()

    def _draft(self, model, question):
        try:
            answer = self.answer_fn(model, question)
            return answer['text'], bool(answer.get('known'))
        except Exception:
            return '', False

    def handle_question(self, question, client_ip, mode, model, access, keep_alive=None,
                        session_id='', session_name='', context=None, app=''):
        with self.lock:
            cps, pause = self.cps, self.think_ms
        sid, sname, saved_msgs = self._resolve_session(session_id, session_name, client_ip, app)
        ctx = list(context) if context else [{'role': m['role'], 'content': m['content']} for m in saved_msgs[-10:]]
        text, known = '', False
        if mode != 'human':
            text, known = self._draft(model, question)
        if access.closed.is_set():
            return access.error
        if mode == 'auto':
            if not text:
                return {'code': 503, 'error': '小模型暂时无法回答，请房主检查所选模型'}
            self._record(question, text, 'model', client_ip, sid, sname, app)
            return {'text': text, 'cps': cps, 'think_ms': pause}

        item = {'id': 'q-' + secrets.token_hex(8), 'question': question, 'client': client_ip,
                'session_id': sid, 'session_name': sname, 'context': ctx, 'app': app,
                'mode': mode, 'model': model, 'draft': text, 'draft_known': known,
                'created_at': time.time(), 'event': threading.Event(), 'result': None}
        with self.lock:
            if access.closed.is_set():
                return access.error
            if len(self.pending) >= MAX_PENDING:
                return {'error': '当前排队提问太多，请稍后再试', 'code': 429}
            self.pending[item['id']] = item

        deadline = time.monotonic() + WAIT_TIMEOUT
        try:
            while not item['event'].is_set():
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    break
                if keep_alive:
                    keep_alive()
                item['event'].wait(min(10, remaining))
        finally:
            with self.lock:
                self.pending.pop(item['id'], None)
                result = item['result']
        if access.closed.is_set():
            return access.error
        if result is None:
            if model and not text and mode == 'human':
                text, _ = self._draft(model, question)
            source = 'timeout-model' if text else 'timeout-message'
            result = {'text': text or '这次没来得及回答，稍后再问我一次吧。',
                      'source': source, 'cps': cps, 'think_ms': 200}
        if not result.get('error') and not access.closed.is_set():
            self._record(question, result['text'], result['source'], client_ip, sid, sname, app)
        return result

    def submit_reply(self, req_id: str, action: str, text: str = '', cps=None, think_ms=None):
        with self.lock:
            item = self.pending.get(req_id)
            if not item or item['event'].is_set():
                return {'ok': False, 'error': '这条提问已处理或已超时'}
            if action == 'pass' and item['mode'] == 'intercept' and item['draft']:
                reply_text, source = item['draft'], 'model'
            elif action == 'custom':
                reply_text, source = str(text or '').strip(), 'human'
                if not reply_text or len(reply_text) > 2000:
                    return {'ok': False, 'error': '请填写 1 到 2000 字的回复'}
            else:
                return {'ok': False, 'error': '这条提问没有可放行的草稿'}
            item['result'] = {
                'text': reply_text, 'source': source,
                'cps': self.cps if cps is None else max(8, min(120, int(cps))),
                'think_ms': self.think_ms if think_ms is None else max(0, min(4000, int(think_ms))),
            }
            item['event'].set()
            return {'ok': True, 'source': source}

    def _record(self, question: str, answer: str, source: str, client_ip: str,
                session_id: str = '', session_name: str = '', app: str = ''):
        now_str = time.strftime('%H:%M:%S')
        with self.lock:
            sid = session_id or ('ip:' + (client_ip or 'local'))
            sname = session_name or (self.sessions.get(sid, {}).get('name')) or '访客'
            sess = self.sessions.get(sid)
            if sess is not None:
                sess['messages'].append({'role': 'user', 'content': question, 'time': now_str})
                sess['messages'].append({'role': 'assistant', 'content': answer, 'source': source, 'time': now_str})
                sess['updated_at'] = time.time()
                self.sessions.move_to_end(sid)
            self.history.appendleft({
                'id': 'h-' + secrets.token_hex(4),
                'time': now_str,
                'question': question,
                'answer': answer,
                'source': source,  # 'model' | 'human' | 'timeout-model'
                'client': client_ip,
                'session_id': sid,
                'session_name': sname,
                'app': app,
            })
