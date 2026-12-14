# 本地显卡训练：结构和参数格式与游戏里的 tinyformer-1 完全一样，练完的模型直接回到游戏里答题、保存。
# 用法：python native_train.py 任务文件夹（里面有 job.json；进度写 status.json，结果写 model.json）
import base64, json, math, os, sys, threading, time
import numpy as np
import torch
import torch.nn.functional as F

BOS, EOS, UNK = '\u0002', '\u0004', '\u0005'
folder = sys.argv[1]
# 游戏服务器关掉时一起停，不留下占着显卡的训练
if '--watch' in sys.argv:
    threading.Thread(target=lambda: (sys.stdin.read(), os._exit(0)), daemon=True).start()

def status(**k):
    tmp = os.path.join(folder, 'status.tmp')
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(k, f, ensure_ascii=False)
    os.replace(tmp, os.path.join(folder, 'status.json'))

class Net(torch.nn.Module):
    def __init__(s, V, D, heads, le, ld, ffn, pos):
        super().__init__()
        s.V, s.D, s.h, s.le, s.ld, s.ffn, s.pos = V, D, heads, le, ld, ffn, pos
        s.p = torch.nn.ParameterDict()
        s.w('E', (V, D), D); s.w('P', (pos, D), D); s.w('Wo', (D, V), D); s.z('bo', V)
        for kind, L in (('e', le), ('d', ld)):
            for i in range(L):
                p = kind + str(i)
                s.n(p + 'n1'); s.att(p + 'a'); s.n(p + 'n2')
                if kind == 'd': s.att(p + 'c'); s.n(p + 'n3')
                s.w(p + 'fW1', (D, ffn), D); s.z(p + 'fb1', ffn); s.w(p + 'fW2', (ffn, D), ffn); s.z(p + 'fb2', D)
        s.n('en'); s.n('dn')
    def w(s, k, shape, fan):
        sd = 1 / math.sqrt(fan); s.p[k] = torch.nn.Parameter((torch.rand(shape) * 2 - 1) * sd)
    def z(s, k, n): s.p[k] = torch.nn.Parameter(torch.zeros(n))
    def n(s, k): s.p[k + 'g'] = torch.nn.Parameter(torch.ones(s.D)); s.z(k + 'b', s.D)
    def att(s, k):
        for x in ('Wq', 'Wk', 'Wv', 'Wo'): s.w(k + x, (s.D, s.D), s.D)
        for x in ('bq', 'bk', 'bv', 'bo'): s.z(k + x, s.D)
    def lin(s, x, w, b): return x @ s.p[w] + s.p[b]
    def norm(s, x, k):
        m = x.mean(-1, keepdim=True); c = x - m; r = (c.pow(2).mean(-1, keepdim=True) + 1e-5).sqrt()
        return c / r * s.p[k + 'g'] + s.p[k + 'b']
    def attend(s, q, kv, k, mask):
        B, N, D = q.shape; M = kv.shape[1]; dh = D // s.h
        Q = s.lin(q, k + 'Wq', k + 'bq').view(B, N, s.h, dh).transpose(1, 2)
        K = s.lin(kv, k + 'Wk', k + 'bk').view(B, M, s.h, dh).transpose(1, 2)
        W = s.lin(kv, k + 'Wv', k + 'bv').view(B, M, s.h, dh).transpose(1, 2)
        out = F.scaled_dot_product_attention(Q, K, W, attn_mask=mask).transpose(1, 2).reshape(B, N, D)
        return s.lin(out, k + 'Wo', k + 'bo')
    def feed(s, x, k): return s.lin(F.relu(s.lin(x, k + 'W1', k + 'b1')), k + 'W2', k + 'b2')
    def forward(s, pt, pm, dt, dm):
        T = dt.shape[1]
        emb = lambda t: s.p['E'][t] + s.p['P'][:t.shape[1]]
        key = pm[:, None, None, :]; x = emb(pt)
        for l in range(s.le):
            k = 'e' + str(l); y = s.norm(x, k + 'n1'); x = x + s.attend(y, y, k + 'a', key)
            x = x + s.feed(s.norm(x, k + 'n2'), k + 'f')
        mem = s.norm(x, 'en')
        self_mask = torch.tril(torch.ones(T, T, dtype=torch.bool, device=dt.device))[None, None] & dm[:, None, None, :]
        x = emb(dt)
        for l in range(s.ld):
            k = 'd' + str(l); y = s.norm(x, k + 'n1'); x = x + s.attend(y, y, k + 'a', self_mask)
            x = x + s.attend(s.norm(x, k + 'n2'), mem, k + 'c', key)
            x = x + s.feed(s.norm(x, k + 'n3'), k + 'f')
        return s.lin(s.norm(x, 'dn'), 'Wo', 'bo')

def main():
    job = json.load(open(os.path.join(folder, 'job.json'), encoding='utf-8'))
    if not torch.cuda.is_available(): raise RuntimeError('没有找到可用的 NVIDIA 显卡')
    device = 'cuda'; seed = int(job.get('seed', 7)) & 0xffff
    torch.manual_seed(seed); np.random.seed(seed)
    vocab = job['vocab']; index = {c: i for i, c in enumerate(vocab)}
    unk, bos, eos = index[UNK], index[BOS], index[EOS]
    pos = int(job.get('pos', 256))
    enc = lambda t: [index.get(c, unk) for c in t]
    rows = [(enc(p)[-pos:] or [unk], ([bos] + enc(t))[:pos], (enc(t) + [eos])[:pos]) for p, t in job['samples']]
    N = len(rows); Lp = max(len(r[0]) for r in rows); Lt = max(len(r[1]) for r in rows)
    P = np.zeros((N, Lp), np.int32); I = np.zeros((N, Lt), np.int32); O = np.full((N, Lt), -100, np.int64)
    lp = np.zeros(N, np.int64); lt = np.zeros(N, np.int64)
    for n, (a, b, c) in enumerate(rows):
        P[n, :len(a)] = a; I[n, :len(b)] = b; O[n, :len(c)] = c; lp[n] = len(a); lt[n] = len(b)
    del rows
    net = Net(len(vocab), int(job['dim']), int(job['heads']), int(job['layers']), int(job['layers']), int(job['ffn']), pos).to(device)
    lr = float(job.get('lr', 1e-3)); BS = 128; base = max(1, int(job['reps']) // BS)
    limit = max(base, int(job.get('maxReps', job['reps'])) // BS)
    opt = torch.optim.AdamW(net.parameters(), lr, weight_decay=.01)
    began = time.time(); state = {'last': 0, 'loss': 0.0, 'done': 0}
    def chunk(steps, scale, total, warm):
        for g in opt.param_groups: g['lr'] = lr * scale
        sch = torch.optim.lr_scheduler.LambdaLR(opt, lambda t: (min(1, (t + 1) / 200) if warm else 1) * (.5 * (1 + math.cos(math.pi * min(1, t / steps)))))
        for step in range(steps):
            pick = np.random.randint(0, N, BS); a = int(lp[pick].max()); b = int(lt[pick].max())
            pt = torch.from_numpy(P[pick, :a]).long().to(device)
            dt = torch.from_numpy(I[pick, :b]).long().to(device)
            out = torch.from_numpy(O[pick, :b]).to(device)
            pm = torch.from_numpy(np.arange(a)[None] < lp[pick, None]).to(device)
            dm = torch.from_numpy(np.arange(b)[None] < lt[pick, None]).to(device)
            loss = F.cross_entropy(net(pt, pm, dt, dm).reshape(-1, net.V), out.reshape(-1), ignore_index=-100)
            opt.zero_grad(set_to_none=True); loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0); opt.step(); sch.step()
            state['done'] += 1; now = time.time()
            if now - state['last'] > 1:
                state['last'] = now; state['loss'] = float(loss)
                if not math.isfinite(state['loss']): raise RuntimeError('训练数值出错')
                status(state='training', done=state['done'] * BS, total=total * BS, loss=round(state['loss'], 4), elapsed=round(now - began, 1), check=state.get('check'))
    # 练完先用没练过的题自测一下：没学会就再多练一会儿（最多到 maxReps），学会了就停
    check = [(enc(p)[-pos:] or [unk], a) for p, a in job.get('check', [])][:64]
    def selftest():
        if not check: return 1.0
        net.eval(); right = 0; maxlen = min(int(job.get('meta', {}).get('maxLen', 96)), Lt + 2)
        with torch.no_grad():
            for k in range(0, len(check), 64):
                part = check[k:k + 64]; a = max(len(x[0]) for x in part)
                pt = torch.tensor([x[0] + [0] * (a - len(x[0])) for x in part], device=device)
                pm = torch.tensor([[i < len(x[0]) for i in range(a)] for x in part], device=device)
                dt = torch.full((len(part), 1), bos, device=device); alive = torch.ones(len(part), dtype=torch.bool, device=device)
                for _ in range(maxlen):
                    nxt = net(pt, pm, dt, torch.ones_like(dt, dtype=torch.bool))[:, -1].argmax(-1)
                    dt = torch.cat([dt, nxt[:, None]], 1); alive &= nxt != eos
                    if not alive.any(): break
                for row, (_, ans) in zip(dt.tolist(), part):
                    seq = row[1:]; seq = seq[:seq.index(eos)] if eos in seq else seq
                    got = ''.join(vocab[t] for t in seq).rsplit('∴', 1)[-1]
                    right += got == ans
        net.train(); return right / len(check)
    total = base; chunk(base, 1.0, total, True); state['check'] = round(selftest(), 3)
    while state['check'] < float(job.get('target', .95)) and total < limit:
        before = state['check']; extra = min(max(1, base // 3), limit - total); total += extra
        chunk(extra, .4, total, False); state['check'] = round(selftest(), 3)
        if state['check'] - before < .03: break   # 多练也不见涨：再练只是白等
    steps = total
    meta = {**job.get('meta', {}), 'nativeReps': steps * BS, 'selfTest': state.get('check'), 'nativeSeconds': round(time.time() - began), 'examples': N, 'trained': time.strftime('%Y-%m-%dT%H:%M:%S')}
    model = {'format': 'tinyformer-1', 'arch': 'tf', 'vocab': vocab, 'V': net.V, 'D': net.D, 'F': net.ffn, 'heads': net.h, 'le': net.le, 'ld': net.ld, 'Pos': pos, 'meta': meta}
    for k, v in net.p.items(): model[k] = base64.b64encode(v.detach().cpu().numpy().astype('<f4').tobytes()).decode()
    tmp = os.path.join(folder, 'model.tmp')
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(model, f, ensure_ascii=False)
    os.replace(tmp, os.path.join(folder, 'model.json'))
    status(state='done', done=steps * BS, total=steps * BS, loss=round(state['loss'], 4), elapsed=round(time.time() - began, 1), check=state.get('check'))

try: main()
except Exception as e:
    status(state='error', error=str(e)[:300]); raise
