# 用显卡让小模型答题（比浏览器快很多，长步骤的题尤其明显）
# 用法：python native_answer.py 文件夹（里面有 model.json 和 questions.json，结果写 answers.json）
import base64, json, os, sys
import numpy as np
import torch

folder = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'native_train.py'), encoding='utf-8').read()
src = src[:src.index('def main():')].replace("folder = sys.argv[1]", "folder = None")
src = src.replace("if '--watch' in sys.argv:", "if False:")
scope = {}
exec(compile(src, 'native_train_net', 'exec'), scope)
Net = scope['Net']; BOS, EOS, UNK = scope['BOS'], scope['EOS'], scope['UNK']

def main():
    m = json.load(open(os.path.join(folder, 'model.json'), encoding='utf-8'))
    m = m.get('generic', m) if m.get('format') == 'tinynet-bundle-1' else m
    qs = json.load(open(os.path.join(folder, 'questions.json'), encoding='utf-8'))
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    vocab = m['vocab']; index = {c: i for i, c in enumerate(vocab)}
    net = Net(m['V'], m['D'], m['heads'], m['le'], m['ld'], m['F'], m['Pos'])
    with torch.no_grad():
        for k, p in net.p.items():
            arr = np.frombuffer(base64.b64decode(m[k]), dtype='<f4').copy()
            p.copy_(torch.from_numpy(arr).view(p.shape))
    net = net.to(device).eval()
    unk, bos, eos, pos = index[UNK], index[BOS], index[EOS], m['Pos']
    maxlen = int(m.get('meta', {}).get('maxLen', 96))
    out = []
    with torch.no_grad():
        for k in range(0, len(qs), 32):
            part = [([index.get(c, unk) for c in q][-pos:] or [unk]) for q in qs[k:k + 32]]
            a = max(len(x) for x in part)
            pt = torch.tensor([x + [0] * (a - len(x)) for x in part], device=device)
            pm = torch.tensor([[i < len(x) for i in range(a)] for x in part], device=device)
            dt = torch.full((len(part), 1), bos, device=device); alive = torch.ones(len(part), dtype=torch.bool, device=device)
            for _ in range(min(maxlen, pos - 1)):
                logits = net(pt, pm, dt, torch.ones_like(dt, dtype=torch.bool))[:, -1]
                logits[:, bos] = -1e9   # 和游戏一样：不会选开头符号
                nxt = logits.argmax(-1)
                dt = torch.cat([dt, nxt[:, None]], 1); alive &= nxt != eos
                if not alive.any(): break
            for row in dt.tolist():
                seq = row[1:]; seq = seq[:seq.index(eos)] if eos in seq else seq
                raw = ''.join(vocab[t] for t in seq)
                cut = raw.rfind('∴')
                out.append({'text': raw[cut + 1:] if cut >= 0 else raw, 'raw': raw})
    tmp = os.path.join(folder, 'answers.tmp')
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False)
    os.replace(tmp, os.path.join(folder, 'answers.json'))

main()
