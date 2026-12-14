"""Serve the game and forward model calls only for this local game origin."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from urllib.parse import urlparse, quote
import json, os, pathlib, re, sys, threading, time, webbrowser
from collections import OrderedDict
import tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tinynet import TinyNet
from tinynet_seq import load_seq
from tinynet_struct import TinyBundle
from interpret import interpret
from share_bridge import ShareManager
ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = ROOT / 'models'
NATIVE = ROOT / 'tmp' / 'native'
NATIVE_LOCK = threading.Lock()
native_process = None
# ---------- 找电脑上装了 PyTorch 的 Python ----------
# 顺序：环境变量 → 玩家自己填的 / 上次自动找到的（存在 settings/torch_python.json）→ 随游戏带的 python-torch 文件夹
SETTINGS = ROOT / 'settings'
TORCH_CFG = SETTINGS / 'torch_python.json'
TORCH_SEARCH = {'running': False, 'found': [], 'checked': 0, 'done': False}
TORCH_LOCK = threading.Lock()
def has_torch_files(p):
 # 只看文件，不运行：常见的几种装法里 torch 都在 python 旁边的 Lib/site-packages 里
 p = pathlib.Path(p)
 if not p.is_file(): return False
 for base in (p.parent, p.parent.parent):
  if (base / 'Lib' / 'site-packages' / 'torch' / '__init__.py').exists(): return True
 return False
def check_python(path):
 """真的运行一下，确认能用 PyTorch 和 numpy，顺便看有没有 N 卡。返回说明，失败时带 error。"""
 import subprocess
 path = str(path).strip().strip('"')
 if not path: return {'ok': False, 'error': '路径是空的'}
 p = pathlib.Path(path)
 if p.is_dir():
  for name in ('python.exe', 'python_embeded/python.exe', 'python/python.exe', 'Scripts/python.exe', 'venv/Scripts/python.exe', '.venv/Scripts/python.exe'):
   if (p / name).is_file(): p = p / name; break
 if not p.is_file(): return {'ok': False, 'error': '找不到这个文件：' + str(p)}
 code = ('import json,sys;import numpy;import torch;c=torch.cuda.is_available();'
         'print(json.dumps({"torch":torch.__version__,"cuda":c,"gpu":torch.cuda.get_device_name(0) if c else "","python":sys.version.split()[0]}))')
 try:
  r = subprocess.run([str(p), '-c', code], capture_output=True, text=True, timeout=120, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
 except Exception as e:
  return {'ok': False, 'error': '运行不了这个 Python：' + str(e)[:120]}
 try: info = json.loads(r.stdout.strip().splitlines()[-1])
 except Exception:
  err = (r.stderr or '').strip().splitlines()
  last = err[-1] if err else ''
  if 'torch' in last: return {'ok': False, 'error': '这个 Python 里没有装 PyTorch'}
  if 'numpy' in last: return {'ok': False, 'error': '这个 Python 里没有装 numpy'}
  return {'ok': False, 'error': '检查失败：' + last[:150]}
 info.update(ok=True, path=str(p))
 if not info['cuda']: info['warning'] = '找到了 PyTorch，但用不了 N 卡显卡，训练会非常慢'
 return info
def torch_saved():
 try: return json.loads(TORCH_CFG.read_text(encoding='utf-8'))
 except Exception: return None
def torch_save(info, source):
 SETTINGS.mkdir(exist_ok=True)
 TORCH_CFG.write_text(json.dumps({**info, 'source': source}, ensure_ascii=False, indent=1), encoding='utf-8')
def native_python():
 env = os.environ.get('DISTILL_TORCH_PYTHON', '')
 if env and has_torch_files(env): return env
 saved = torch_saved()
 if saved and saved.get('path') and pathlib.Path(saved['path']).is_file(): return saved['path']
 bundled = ROOT / 'python-torch' / 'python.exe'
 if has_torch_files(bundled): return str(bundled)
 return None
def torch_candidates():
 """列出电脑上可能装了 PyTorch 的 Python（只看文件，很快）。"""
 import glob, shutil, subprocess, string
 seen, out = set(), []
 def add(p):
  try: p = str(pathlib.Path(p).resolve())
  except Exception: return
  if p.lower() in seen: return
  seen.add(p.lower())
  if has_torch_files(p): out.append(p)
 for name in ('python', 'python3'):
  w = shutil.which(name)
  if w: add(w)
 try:
  r = subprocess.run(['py', '-0p'], capture_output=True, text=True, timeout=10, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
  for line in r.stdout.splitlines():
   m = re.search(r'([A-Za-z]:\\.*python\.exe)', line)
   if m: add(m.group(1))
 except Exception: pass
 home = pathlib.Path.home(); local = os.environ.get('LOCALAPPDATA', '')
 pats = [local + r'\Programs\Python\*\python.exe', r'C:\Python*\python.exe']
 for conda in (home / 'anaconda3', home / 'miniconda3', pathlib.Path(r'C:\ProgramData\anaconda3'), pathlib.Path(r'C:\ProgramData\miniconda3')):
  pats += [str(conda / 'python.exe'), str(conda / 'envs' / '*' / 'python.exe')]
 drives = [d + ':\\' for d in string.ascii_uppercase if os.path.exists(d + ':\\')]
 # 常见的整合包（ComfyUI、秋叶包、WebUI 等）：盘符下一两层文件夹里的 python
 for d in drives:
  for depth in ('*\\', '*\\*\\', '*\\*\\*\\'):
   for tail in ('python_embeded\\python.exe', 'python\\python.exe', 'venv\\Scripts\\python.exe', '.venv\\Scripts\\python.exe', 'python.exe'):
    if depth == '*\\*\\*\\' and tail == 'python.exe': continue   # 太深的一般文件夹不翻，免得找太久
    pats.append(d + depth + tail)
 for pat in pats:
  for p in glob.glob(pat):
   add(p)
   TORCH_SEARCH['checked'] += 1
 return out
def torch_search(auto_save=False):
 with TORCH_LOCK:
  if TORCH_SEARCH['running']: return
  TORCH_SEARCH.update(running=True, found=[], checked=0, done=False)
 def run():
  try:
   found = []
   for p in torch_candidates():
    info = check_python(p)
    if info.get('ok'): found.append(info); TORCH_SEARCH['found'] = sorted(found, key=lambda x: (not x['cuda'], x['path']))
   if auto_save and not native_python():
    best = next((x for x in TORCH_SEARCH['found'] if x['cuda']), None)
    if best: torch_save(best, 'auto')
  finally:
   TORCH_SEARCH.update(running=False, done=True)
 threading.Thread(target=run, daemon=True).start()
def torch_state():
 cur = native_python(); saved = torch_saved() or {}
 info = saved if saved.get('path') == cur else ({'path': cur} if cur else None)
 return {'current': info, 'available': bool(cur), 'search': TORCH_SEARCH}
def native_stop():
 global native_process
 if native_process and native_process.poll() is None:
  native_process.kill(); native_process.wait()
 native_process = None
def native_start(body, key):
 # 同一时间只练一个模型：新任务顶掉旧任务
 global native_process
 import subprocess
 py = native_python()
 if not py: raise ValueError('这台电脑还没有本地训练组件')
 with NATIVE_LOCK:
  native_stop(); NATIVE.mkdir(parents=True, exist_ok=True)
  for name in ('status.json', 'model.json'):
   (NATIVE / name).unlink(missing_ok=True)
  (NATIVE / 'job.json').write_bytes(body)
  (NATIVE / 'key.txt').write_text(key, encoding='utf-8')
  (NATIVE / 'status.json').write_text('{"state":"starting"}', encoding='utf-8')
  log = open(NATIVE / 'log.txt', 'w', encoding='utf-8')
  env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONWARNINGS': 'ignore'}
  native_process = subprocess.Popen([py, str(ROOT / 'tools' / 'native_train.py'), str(NATIVE), '--watch'], stdin=subprocess.PIPE, stdout=log, stderr=log, env=env, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
SELFTEST = ROOT / 'tmp' / 'selftest'
selftest_process = None
def selftest_start(body):
 # 出题后自测：同一时间只跑一个，新的顶掉旧的
 global selftest_process
 import subprocess
 py = native_python()
 if not py: raise ValueError('这台电脑还没有本地训练组件')
 if selftest_process and selftest_process.poll() is None:
  selftest_process.kill(); selftest_process.wait()
 SELFTEST.mkdir(parents=True, exist_ok=True)
 for name in ('status.json', 'result.json'): (SELFTEST / name).unlink(missing_ok=True)
 (SELFTEST / 'job.json').write_bytes(body)
 (SELFTEST / 'status.json').write_text('{"state":"starting"}', encoding='utf-8')
 env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONWARNINGS': 'ignore'}
 log = open(SELFTEST / 'log.txt', 'w', encoding='utf-8')
 selftest_process = subprocess.Popen([py, str(ROOT / 'tools' / 'selftest.py'), str(SELFTEST)], stdout=log, stderr=log, env=env, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
def selftest_status():
 try: value = json.loads((SELFTEST / 'status.json').read_text(encoding='utf-8'))
 except Exception: value = {'state': 'idle'}
 if value.get('state') in ('starting', 'training', 'testing') and (selftest_process is None or selftest_process.poll() is not None): value = {'state': 'error', 'error': '自测意外结束'}
 if value.get('state') == 'done':
  try: value['result'] = json.loads((SELFTEST / 'result.json').read_text(encoding='utf-8'))
  except Exception: value = {'state': 'error', 'error': '自测结果读取失败'}
 return value
ANSWER_LOCK = threading.Lock()
def native_answer(body):
 # 用显卡答题：浏览器里一道一道写长步骤太慢
 import subprocess
 py = native_python()
 if not py: raise ValueError('这台电脑还没有本地训练组件')
 data = json.loads(body); folder = ROOT / 'tmp' / 'native-answer'
 with ANSWER_LOCK:
  folder.mkdir(parents=True, exist_ok=True)
  (folder / 'answers.json').unlink(missing_ok=True)
  (folder / 'model.json').write_text(data['model'], encoding='utf-8')
  (folder / 'questions.json').write_text(json.dumps([str(q) for q in data['questions']][:200], ensure_ascii=False), encoding='utf-8')
  env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONWARNINGS': 'ignore'}
  r = subprocess.run([py, str(ROOT / 'tools' / 'native_answer.py'), str(folder)], capture_output=True, timeout=600, env=env, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
  if r.returncode != 0 or not (folder / 'answers.json').exists(): raise ValueError('显卡答题失败')
  return json.loads((folder / 'answers.json').read_text(encoding='utf-8'))
def native_status():
 try: value = json.loads((NATIVE / 'status.json').read_text(encoding='utf-8'))
 except Exception: value = {'state': 'idle'}
 if value.get('state') in ('starting', 'training') and (native_process is None or native_process.poll() is not None):
  value = {'state': 'error', 'error': '本地训练意外结束'}
 value['available'] = bool(native_python())
 try: value['key'] = (NATIVE / 'key.txt').read_text(encoding='utf-8')
 except Exception: value['key'] = ''
 return value
PORT = int(os.environ.get('DISTILL_PORT') or 8765)   # 测试安装包时可以换端口，玩家不用管
ORIGIN = 'http://127.0.0.1:%d' % PORT
HOSTS = ('127.0.0.1:%d' % PORT, 'localhost:%d' % PORT)
ENTRY = '开始游戏.html'
def load_tiny_model(data):
 obj=json.loads(data) if isinstance(data,(str,bytes)) else data
 if obj.get('format')=='tinyformer-1':return load_seq(obj)
 if obj.get('format') in ('tinynet-4','tinynet-bundle-1'):return TinyBundle(obj)
 return TinyNet(obj)
class ModelCache:
 """Cache verified models by file identity; reload on replacement or modification."""
 def __init__(self,limit=8): self.limit=limit;self.lock=threading.RLock();self.entries=OrderedDict()
 def get(self,path):
  path=path.resolve()
  with self.lock:
   stat=path.stat();signature=(stat.st_mtime_ns,stat.st_size,stat.st_ino)
   hit=self.entries.get(path)
   if hit and hit[0]==signature:
    self.entries.move_to_end(path);return hit[1]
   net=load_tiny_model(path.read_text(encoding='utf-8'))
   self.entries[path]=(signature,net);self.entries.move_to_end(path)
   while len(self.entries)>self.limit:self.entries.popitem(last=False)
   return net
 def save(self,path,data):
  load_tiny_model(data) # Validate before changing an existing model file.
  payload=json.dumps(data,ensure_ascii=False);path=path.resolve()
  with self.lock:
   path.parent.mkdir(parents=True,exist_ok=True);temp_dir=ROOT/'tmp';temp_dir.mkdir(exist_ok=True)
   tmp=None
   try:
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=temp_dir,prefix='tiny-model-',suffix='.tmp',delete=False) as f:
     tmp=f.name;f.write(payload)
    os.replace(tmp,path);tmp=None;self.entries.pop(path,None)
   finally:
    if tmp and os.path.exists(tmp):os.unlink(tmp)
def pick_question(net,text):
 """聊天软件常把用户的话包在自己的说明里；按小模型练过的问法，从整段文字里找出那一句。"""
 text=text.strip();known=(getattr(net,'meta',None) or {}).get('known') or (getattr(getattr(net,'generic',None),'meta',None) or {}).get('known') or []
 if not known or text in known: return text
 pats=set()
 for k in known:
  parts=re.split(r'(「[^」]*」|\d+)',k)
  pats.add(''.join(r'「[^」\n]{1,12}」' if x.startswith('「') else r'\d+' if x[:1].isdigit() else re.escape(x) for x in parts if x))
 best=None
 for p in pats:
  for m in re.finditer(p,text):
   if best is None or m.end()>best.end() or m.end()==best.end() and len(m.group(0))>len(best.group(0)): best=m
 return best.group(0) if best else None
MODEL_CACHE=ModelCache()
def answer_tiny_model(model_stem,question):
 """复用现有本地小模型推理与问法匹配逻辑，供对外分享与后台代打草稿使用。"""
 model=re.sub(r'[^A-Za-z0-9_-]','',str(model_stem or '').replace('tiny:',''))
 path=MODELS/(model+'.json')
 if not model or not path.exists(): raise ValueError('没有这个小模型：'+model)
 net=MODEL_CACHE.get(path)
 picked=pick_question(net,question);guess=None
 if picked is None:
  known0=(getattr(net,'meta',None) or {}).get('known') or (getattr(getattr(net,'generic',None),'meta',None) or {}).get('known') or []
  hit=interpret(known0,question)
  if hit: picked=guess=hit[0]
 if picked is None:
  known=(getattr(net,'meta',None) or {}).get('known') or (getattr(getattr(net,'generic',None),'meta',None) or {}).get('known') or []
  forms,shapes=[],set()
  for k in known:
   shape=re.sub(r'「[^」]*」|\d+','□',k)
   if shape not in shapes: shapes.add(shape);forms.append(k)
  return {'text':'我只认识练过的问法，换成下面这样问我试试：\n'+'\n'.join(forms[:5]),'known':False,'guess':None}
 ans=net.answer(picked)
 if not ans:
  reply='这道题我没学过，我只会'+net.task_name()+'题。' if isinstance(net,TinyNet) else '这次我没有想出答案。'
  return {'text':reply,'known':False,'guess':guess}
 text=ans+('\n（我理解成：'+guess+'）' if guess else '')
 return {'text':text,'known':True,'guess':guess}
SHARE=ShareManager(ROOT,MODELS,answer_tiny_model)
class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self, req, fp, code, msg, headers, newurl): return None
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
 def log_message(self,*args): pass
 def end_headers(self):
  # 页面文件每次都向服务器确认有没有更新（没改就 304，很快）；避免浏览器拿着旧页面，更新后看不到
  if not any(h.lower().startswith(b'cache-control') for h in getattr(self,'_headers_buffer',[])): self.send_header('Cache-Control','no-cache')
  super().end_headers()
 def do_GET(self):
  if self.path=='/v1/models' and self.local():
   self.json(200,{'object':'list','data':[{'id':'tiny:'+f.stem,'object':'model','owned_by':'local'} for f in sorted(MODELS.glob('*.json'))]});return
  if self.path=='/api/native/status' and self.local(): self.json(200,native_status());return
  if self.path=='/api/selftest/status' and self.local(): self.json(200,selftest_status());return
  if self.path=='/api/native/python' and self.local(): self.json(200,torch_state());return
  if self.path=='/api/share/status':
   if not self.local() or (self.headers.get('Origin') and not self.local_page()): self.send_error(403);return
   self.json(200,SHARE.status());return
  if self.path=='/api/native/model' and self.local():
   path=NATIVE/'model.json'
   if not path.exists(): self.json(404,{'error':'模型还没练好'});return
   body=path.read_bytes();self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(body);return
  if self.path=='/api/ping':
   body=b'{"app":"distill-sim"}';self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(body);return
  super().do_GET()
 def local(self):
  return self.headers.get('Host') in HOSTS
 def local_page(self):
  return self.local() and self.headers.get('Origin')=='http://'+self.headers.get('Host','')
 def json(self,code,obj):
  body=json.dumps(obj,ensure_ascii=False).encode();self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(body)
 def read_json(self,limit):
  size=int(self.headers.get('Content-Length','0'))
  if size<1 or size>limit: raise ValueError('请求太大或为空')
  return json.loads(self.rfile.read(size))
 def do_POST(self):
  # 训练组件：自动查找 / 玩家填写的路径 / 清除
  if self.path in ('/api/native/python/search','/api/native/python/set','/api/native/python/clear'):
   if not self.local() or self.headers.get('Origin')!=ORIGIN: self.send_error(403);return
   try:
    if self.path.endswith('search'): torch_search(); self.json(200,torch_state());return
    if self.path.endswith('clear'):
     TORCH_CFG.unlink(missing_ok=True); self.json(200,torch_state());return
    data=self.read_json(4000); info=check_python(str(data.get('path','')))
    if info.get('ok'): torch_save(info,'manual')
    self.json(200 if info.get('ok') else 400,{**torch_state(),'check':info})
   except Exception as e: self.json(400,{'error':str(e)})
   return
  if self.path=='/api/selftest/start':
   if not self.local() or self.headers.get('Origin')!=ORIGIN: self.send_error(403);return
   try:
    size=int(self.headers.get('Content-Length','0'))
    if size<1 or size>60000000: raise ValueError('请求太大或为空')
    selftest_start(self.rfile.read(size));self.json(200,{'ok':True})
   except Exception as e: self.json(400,{'error':str(e)})
   return
  if self.path=='/api/native/answer':
   if not self.local() or self.headers.get('Origin')!=ORIGIN: self.send_error(403);return
   try:
    size=int(self.headers.get('Content-Length','0'))
    if size<1 or size>40000000: raise ValueError('请求太大或为空')
    self.json(200,{'answers':native_answer(self.rfile.read(size))})
   except Exception as e: self.json(400,{'error':str(e)})
   return
  if self.path=='/api/native/train':
   if not self.local() or self.headers.get('Origin')!=ORIGIN: self.send_error(403);return
   try:
    size=int(self.headers.get('Content-Length','0'))
    if size<1 or size>300000000: raise ValueError('请求太大或为空')
    key=re.sub(r'[^0-9]','',self.headers.get('X-Native-Key',''))[:20];native_start(self.rfile.read(size),key);self.json(200,{'ok':True})
   except Exception as e: self.json(400,{'error':str(e)})
   return
  # 对外分享与大模型模拟器（后台冒充代打）管理接口：仅允许本机游戏页面操作
  if self.path in ('/api/share/start','/api/share/stop','/api/share/config','/api/share/reply','/api/share/tunnel'):
   if not self.local_page(): self.send_error(403);return
   try:
    data=self.read_json(20000)
    if not isinstance(data,dict): raise ValueError('操作参数须为对象')
    if self.path.endswith('/start'): self.json(200,SHARE.start(data));return
    if self.path.endswith('/stop'): self.json(200,SHARE.stop());return
    if self.path.endswith('/config'): self.json(200,SHARE.configure(data));return
    if self.path.endswith('/tunnel'):
     self.json(200,SHARE.start_tunnel() if data.get('enable') else SHARE.stop_tunnel());return
    if self.path.endswith('/reply'):
     res=SHARE.submit_reply(str(data.get('id','')),str(data.get('action','custom')),str(data.get('text','')),data.get('cps'),data.get('think_ms'))
     self.json(200 if res.get('ok') else 400,{**res,'status':SHARE.status()});return
   except Exception as e: self.json(400,{'error':str(e)})
   return
  # 真训练小模型：保存模型文件（只接受本机游戏页面）
  if self.path=='/api/tiny/save':
   if not self.local_page(): self.send_error(403);return
   try:
    data=self.read_json(16000000);name=re.sub(r'[^A-Za-z0-9_-]','',str(data.get('name','')))[:40]
    if not name: raise ValueError('名字只能用字母、数字、短横线')
    MODEL_CACHE.save(MODELS/(name+'.json'),data['model'])
    self.json(200,{'ok':True,'name':name})
   except Exception as e: self.json(400,{'error':str(e)})
   return
  # 和常见大模型一样格式的问答接口（目前只允许本机调用；对外分享以后再做安全设计）
  if self.path=='/v1/chat/completions':
   if not self.local(): self.send_error(403);return
   try:
    data=self.read_json(200000);model=str(data.get('model','')).replace('tiny:','');model=re.sub(r'[^A-Za-z0-9_-]','',model)
    path=MODELS/(model+'.json')
    if not model or not path.exists(): self.json(404,{'error':{'message':'没有这个小模型：'+model}});return
    net=MODEL_CACHE.get(path)
    msgs=[m for m in data.get('messages',[]) if m.get('role')=='user'];c=msgs[-1].get('content','') if msgs else ''
    # 聊天软件可能把内容发成分段数组
    question=''.join(x.get('text','') for x in c if isinstance(x,dict)) if isinstance(c,list) else str(c)
    picked=pick_question(net,question);guess=None
    if picked is None:
     # 不是练过的原句：试着对到最像的练过的问法上，回答时说明"我理解成"
     known0=(getattr(net,'meta',None) or {}).get('known') or (getattr(getattr(net,'generic',None),'meta',None) or {}).get('known') or []
     hit=interpret(known0,question)
     if hit: picked=guess=hit[0]
    if picked is None:
     # 一句练过的问法都没找到：不瞎猜，告诉对方它认识的问法
     known=(getattr(net,'meta',None) or {}).get('known') or (getattr(getattr(net,'generic',None),'meta',None) or {}).get('known') or []
     forms,shapes=[],set()
     for k in known:
      shape=re.sub(r'「[^」]*」|\d+','□',k)
      if shape not in shapes: shapes.add(shape);forms.append(k)
     text='我只认识练过的问法，换成下面这样问我试试：\n'+'\n'.join(forms[:5])
    else:
     ans=net.answer(picked)
     text=ans if ans is not None else '这道题我没学过，我只会'+net.task_name()+'题。'
     if guess: text+='\n（我理解成：'+guess+'）'
    cid='tiny-'+str(int(time.time()*1000))
    if data.get('stream'):
     # 聊天软件默认要流式回答：一次发完整段，再发结束标记
     self.send_response(200);self.send_header('Content-Type','text/event-stream; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers()
     for d,f in (({'role':'assistant','content':text},None),({},'stop')):
      self.wfile.write(('data: '+json.dumps({'id':cid,'object':'chat.completion.chunk','created':int(time.time()),'model':'tiny:'+model,'choices':[{'index':0,'delta':d,'finish_reason':f}]},ensure_ascii=False)+'\n\n').encode())
     self.wfile.write(b'data: [DONE]\n\n');return
    self.json(200,{'id':cid,'object':'chat.completion','created':int(time.time()),'model':'tiny:'+model,
     'choices':[{'index':0,'message':{'role':'assistant','content':text},'finish_reason':'stop'}],'usage':{'prompt_tokens':len(question),'completion_tokens':len(text),'total_tokens':len(question)+len(text)}})
   except Exception as e: self.json(400,{'error':{'message':str(e)}})
   return
  if self.path != '/api/model' or self.headers.get('Host') != HOSTS[0] or self.headers.get('Origin') != ORIGIN or self.headers.get('Content-Type','').split(';')[0] != 'application/json':
   self.send_error(403);return
  try:
   size=int(self.headers.get('Content-Length','0'))
   if size<1 or size>2000000: raise ValueError('bad length')
   data=json.loads(self.rfile.read(size));url=data['url'];parsed=urlparse(url)
   if parsed.username or parsed.password or not(parsed.scheme=='https' or parsed.scheme=='http' and parsed.hostname in ('localhost','127.0.0.1','::1')): raise ValueError('invalid URL')
   headers={k:v for k,v in data.get('headers',{}).items() if k.lower() in ('content-type','authorization','x-api-key','anthropic-version','x-goog-api-key')}
   req=Request(url,data=json.dumps(data['body']).encode(),headers=headers,method='POST')
   with build_opener(NoRedirect()).open(req,timeout=300) as response: result=response.read(4000000)
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(result)
  except HTTPError as e:
   self.send_response(e.code);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps({'error':'Upstream HTTP '+str(e.code),'detail':upstream_detail(e)},ensure_ascii=False).encode())
  except TimeoutError:
   self.send_response(504);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"error":"The selected service took too long"}')
  except Exception:
   self.send_response(502);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"error":"Cannot reach the selected service"}')
def upstream_detail(e):
 # 大模型服务说明的出错原因（只取文字，不转发别的内容）
 try:
  x=json.loads(e.read(20000));m=x.get('error',x.get('message',''))
  if isinstance(m,dict): m=m.get('message','')
  return str(m)[:300]
 except Exception: return ''
class Server(ThreadingHTTPServer):
 # Windows 上默认允许两个程序抢同一个端口，这里关掉，保证只会有一个游戏服务
 allow_reuse_address=False
 def server_bind(self):
  import socket
  if hasattr(socket,'SO_EXCLUSIVEADDRUSE'): self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
  super().server_bind()
def running():
 from urllib.request import urlopen
 try:
  with urlopen('http://127.0.0.1:%d/api/ping'%PORT,timeout=1.5) as r: return b'distill-sim' in r.read(200)
 except Exception: return False
def owner_pid():
 """找出正在占用游戏端口的进程号（Windows 用 netstat），找不到返回 None。"""
 import subprocess
 try:
  out=subprocess.run(['netstat','-ano','-p','TCP'],capture_output=True,text=True,timeout=5).stdout
 except Exception: return None
 for line in out.splitlines():
  parts=line.split()
  if len(parts)>=5 and parts[1].endswith(':%d'%PORT) and parts[3].upper()=='LISTENING':
   try: return int(parts[4])
   except ValueError: return None
 return None
def stop_old(pid):
 """关掉旧的游戏服务器，等端口空出来。"""
 import subprocess
 subprocess.run(['taskkill','/PID',str(pid),'/F'],capture_output=True)
 for _ in range(30):
  if not running(): return True
  time.sleep(.2)
 return not running()
def already_running():
 """已经有游戏服务器在跑：说清楚，并让玩家选择直接用它，还是关掉它在这个窗口重新启动。返回 True 表示要重新启动。"""
 pid=owner_pid()
 print('')
 print('游戏服务器已经在运行'+('（进程号 %d）'%pid if pid else '')+'。')
 print('它可能是之前在后台开的、没有窗口，所以任务栏上看不到。')
 print('')
 print('  直接按回车：用它打开游戏（这个窗口会关掉）。')
 print('  输入 R 再按回车：关掉旧的服务器，在这个窗口重新启动。以后关掉这个窗口，游戏服务器就停了。')
 try: choice=input('> ').strip().lower()
 except EOFError: choice=''
 if choice=='r' and pid:
  if stop_old(pid): print('旧的服务器已关掉，正在重新启动……'); return True
  print('没能关掉旧的服务器，先直接用它。')
 webbrowser.open('http://127.0.0.1:%d/'%PORT+quote(ENTRY))
 return False
if __name__=='__main__':
 # 带任何参数（如 --help）只打印说明就退出，免得被工具误启动成看不见窗口的后台服务器、一直占着端口
 if len(sys.argv)>1:
  print('用法：python tools\\game_server.py   （不带参数）\n启动本地游戏服务（端口 %d），并打开游戏页面。关掉这个窗口就停止服务。\n自动测试时可设环境变量 DISTILL_NO_BROWSER=1，不弹浏览器。'%PORT);raise SystemExit(0)
 if os.environ.get('DISTILL_NO_BROWSER'): webbrowser.open=lambda *a,**k: None   # 自动测试时不弹浏览器
 if running() and not already_running(): raise SystemExit(0)
 try: server=Server(('127.0.0.1',PORT),Handler)
 except OSError:
  print('端口 %d 被别的程序占用了。'%PORT+'请关掉占用它的程序，或者重启电脑后再双击启动。');input('按回车关闭');raise SystemExit(1)
 print('游戏服务器已启动：'+ORIGIN+'/ 。玩的时候请别关这个窗口，关掉它游戏服务器就停了。')
 # 第一次运行、还没设置训练组件时，在后台找一找电脑上有没有装好 PyTorch 的 Python
 if not native_python(): torch_search(auto_save=True)
 threading.Timer(.8,lambda:webbrowser.open(ORIGIN+'/'+quote(ENTRY))).start()
 try:server.serve_forever()
 except KeyboardInterrupt:pass
 finally:SHARE.stop()
