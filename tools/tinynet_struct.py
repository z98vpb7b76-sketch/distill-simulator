"""读取组合小模型文件（tinynet-bundle-1 = 通用网络 tinynet-4 + 专用网络 tinyitem-1 / tinycol-1），在本地回答问题。
纯 Python，不需要任何第三方库。推理过程和 src/v7/tinynet-struct.js 完全一致：
能被专用网络接手的题（逐项对应、竖式计算）交给专用网络，其余交给通用网络。"""
import base64, json, math, struct
from tinynet_seq import TinySeq, load_seq

NB, NUMS, DIG = 64, 2, 12


def _floats(s):
    raw = base64.b64decode(s)
    return list(struct.unpack('<%df' % (len(raw) // 4), raw))


def _cls(c):
    if 'A' <= c <= 'Z':
        return 'A'
    if 'a' <= c <= 'z':
        return 'a'
    if '0' <= c <= '9':
        return '0'
    return ''


def runs(text):
    out, n, i, s = [], {'A': 0, 'a': 0, '0': 0}, 0, str(text)
    while i < len(s):
        k = _cls(s[i])
        if not k:
            out.append({'cls': '', 'text': s[i]})
            i += 1
            continue
        j = i
        while j < len(s) and _cls(s[j]) == k:
            j += 1
        out.append({'cls': k, 'ord': n[k], 'text': s[i:j]})
        n[k] += 1
        i = j
    return out


def template(text):
    m = {'A': 'Ⓐ', 'a': 'ⓐ', '0': '#'}
    return ''.join(m.get(r['cls'], r['text']) for r in runs(text))


def _segment(rs, seg):
    for r in rs:
        if r['cls'] == seg['cls'] and r.get('ord') == seg['ord']:
            return r
    return None


def _sig(x):
    return 1.0 / (1.0 + math.exp(-x))


class _Item:
    """逐项对应网络：题目里某一串字的每个字 → 答案的一项。"""

    def __init__(self, o):
        self.desc, self.inV, self.outV, self.H, self.O = o['desc'], o['inV'], o['outV'], o['H'], o['O']
        self.W1, self.b1, self.W2, self.b2 = (_floats(o[k]) for k in ('W1', 'b1', 'W2', 'b2'))
        self.ii = {c: i for i, c in enumerate(self.inV)}
        self.ti = {t: i for i, t in enumerate(self.desc['templates'])}
        self.seen = set(o.get('seen') or [])

    def _features(self, prompt):
        t = self.ti.get(template(prompt))
        if t is None:
            return None
        rs = runs(prompt)
        seg = self.desc['seg']
        r = _segment(rs, seg)
        if r is None:
            return None
        nums = [min(NB - 1, int(x['text'])) for x in rs if x['cls'] == '0' and not (seg['cls'] == '0' and x['ord'] == seg['ord'])][:NUMS]
        V, T = len(self.inV), len(self.desc['templates'])
        ctx = [V + t] + [V + T + k * NB + v for k, v in enumerate(nums)]
        return [[self.ii.get(c, 0)] + ctx for c in r['text']]

    def covers(self, prompt):
        f = self._features(prompt)
        return bool(f) and all(','.join(map(str, a)) in self.seen for a in f)

    def answer(self, prompt):
        H, O, outs = self.H, self.O, []
        for act in self._features(prompt):
            h = self.b1[:]
            for a in act:
                row = a * H
                for j in range(H):
                    h[j] += self.W1[row + j]
            h = [math.tanh(v) for v in h]
            z = self.b2[:]
            for j, v in enumerate(h):
                if v:
                    row = j * O
                    for k in range(O):
                        z[k] += v * self.W2[row + k]
            best = 0
            for k in range(1, len(z)):
                if z[k] > z[best]:
                    best = k
            outs.append(self.outV[best] if best < len(self.outV) else '')
        if self.desc['order'] == 'rev':
            outs.reverse()
        return outs[0] if self.desc['order'] == 'one' else self.desc['sep'].join(outs)


def _num_runs(prompt):
    rs, out = runs(prompt), []
    for i, r in enumerate(rs):
        if r['cls'] != '0':
            continue
        p = rs[i - 1] if i >= 1 else None
        pp = rs[i - 2] if i >= 2 else None
        out.append({'text': r['text'], 'neg': bool(p and p['text'] == '-' and not (pp and pp['cls'] == '0'))})
    return out


class _Col:
    """竖式网络：数字按位对齐，先从高位往低位扫一遍，再从个位往高位逐列写答案。"""
    G = ['Wz', 'Wr', 'Wn', 'bz', 'br', 'bn']

    def __init__(self, o):
        self.desc, self.D, self.Hb, self.H = o['desc'], o['D'], o['Hb'], o['H']
        self.B = {k: _floats(o['B' + k]) for k in self.G}
        self.F = {k: _floats(o['F' + k]) for k in self.G}
        self.Wo, self.bo, self.Ws, self.bs = (_floats(o[k]) for k in ('Wo', 'bo', 'Ws', 'bs'))
        self.v2 = (self.desc.get('v') or 1) >= 2
        self.Wq, self.bq = (_floats(o['Wq']), _floats(o['bq'])) if self.v2 else (None, None)
        self.pairs = self.v2 and self.desc['K'] >= 2
        self.ti = {t: i for i, t in enumerate(self.desc['templates'])}

    def _inputs(self, prompt):
        t = self.ti.get(template(prompt))
        if t is None:
            return None
        nums, L, K = _num_runs(prompt), self.desc['L'], self.desc['K']
        if len(nums) != K or any(len(n['text']) > L - 1 for n in nums):
            return None
        def dig(s, j):
            return int(s[len(s) - 1 - j]) if j < len(s) else 10
        P0 = K * DIG + len(self.desc['templates'])
        b0 = int(nums[1]['text']) if len(nums) > 1 and len(nums[1]['text']) == 1 else 10
        xs = []
        for j in range(L):
            x = [0.0] * self.D
            for k, nm in enumerate(nums):
                if not self.pairs or k >= 2:   # 有数字配对时不再单独看前两个数的数字（和 JS 一致）
                    x[k * DIG + dig(nm['text'], j)] = 1.0
                if nm['neg']:
                    x[k * DIG + 11] = 1.0
            x[K * DIG + t] = 1.0
            if self.pairs:
                a = dig(nums[0]['text'], j)
                x[P0 + 11 * a + dig(nums[1]['text'], j)] = 1.0
                x[P0 + 121 + 11 * a + b0] = 1.0
                x[P0 + 242 + 11 * (dig(nums[0]['text'], j - 1) if j > 0 else 10) + b0] = 1.0
            xs.append(x)
        return xs

    @staticmethod
    def _gru(p, I, H, x, hp):
        z, r, n = p['bz'][:], p['br'][:], p['bn'][:]
        for i in range(I):
            v = x[i]
            if not v:
                continue
            row = i * H
            for j in range(H):
                z[j] += v * p['Wz'][row + j]
                r[j] += v * p['Wr'][row + j]
                n[j] += v * p['Wn'][row + j]
        for i in range(H):
            v = hp[i]
            if not v:
                continue
            row = (I + i) * H
            for j in range(H):
                z[j] += v * p['Wz'][row + j]
                r[j] += v * p['Wr'][row + j]
        z = [_sig(v) for v in z]
        r = [_sig(v) for v in r]
        for i in range(H):
            v = r[i] * hp[i]
            if not v:
                continue
            row = (I + i) * H
            for j in range(H):
                n[j] += v * p['Wn'][row + j]
        return [(1 - z[j]) * math.tanh(n[j]) + z[j] * hp[j] for j in range(H)]

    def covers(self, prompt):
        shape = template(prompt) + '|' + ','.join(str(len(n['text'])) for n in _num_runs(prompt))
        return shape in self.desc['accepted'] and self._inputs(prompt) is not None

    def answer(self, prompt):
        xs = self._inputs(prompt)
        L, D, Hb, H = len(xs), self.D, self.Hb, self.H
        hb = [None] * L
        h = [0.0] * Hb
        for j in range(L - 1, -1, -1):
            h = self._gru(self.B, D, Hb, xs[j], h)
            hb[j] = h
        hf, digits, stopped = [0.0] * H, '', False
        for j in range(L):
            hf = self._gru(self.F, D + Hb, H, xs[j] + hb[j], hf)
            z = self.bo[:]
            for i in range(H):
                v, row = hf[i], i * 11
                for k in range(11):
                    z[k] += v * self.Wo[row + k]
            best = 0
            for k in range(1, 11):
                if z[k] > z[best]:
                    best = k
            if not stopped:
                if best == 10:
                    stopped = True
                else:
                    digits = str(best) + digits
        zs = self.bs[:]
        for i in range(H):
            for k in range(2):
                zs[k] += hf[i] * self.Ws[i * 2 + k]
        if not digits:
            return ''
        digits = digits.lstrip('0') or '0'
        rem = ''
        if self.v2:
            zq = self.bq[:]
            for i in range(Hb):
                v, row = hb[0][i], i * 11
                for k in range(11):
                    zq[k] += v * self.Wq[row + k]
            b = 0
            for k in range(1, 11):
                if zq[k] > zq[b]:
                    b = k
            if b != 10:
                rem = '余' + str(b)
        return ('-' if zs[1] > zs[0] and digits != '0' else '') + digits + rem


class TinyBundle:
    def __init__(self, data):
        o = json.loads(data) if isinstance(data, (str, bytes)) else data
        if o.get('format') == 'tinynet-4':
            o = {'format': 'tinynet-bundle-1', 'generic': o, 'experts': []}
        if o.get('format') != 'tinynet-bundle-1':
            raise ValueError('不是组合小模型文件（需要 tinynet-bundle-1）')
        self.generic = load_seq(o['generic'])
        self.meta = o.get('meta', {})
        self.experts = [_Col(e) if e.get('format') == 'tinycol-1' else _Item(e) for e in o.get('experts', [])]

    def answer(self, prompt):
        t = template(prompt)
        for e in self.experts:
            ok = isinstance(e, _Col) or t in e.desc['templates']
            if ok and e.covers(prompt):
                return e.answer(prompt)
        return self.generic.answer(prompt)
