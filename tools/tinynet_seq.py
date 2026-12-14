"""读取通用小模型文件（tinynet-4 或新结构 tinyformer-1，编码器-解码器 + 注意力），在本地回答问题。纯 Python，不需要任何第三方库。
推理过程和 src/v7/tinynet-seq.js 完全一致：编码器逐字读题，解码器逐字写答案，每写一个字都回头看题目（注意力）。"""
import base64, json, math, struct

BOS, EOS, UNK, THEREFORE = '\u0002', '\u0004', '\u0005', '∴'
GRU = ['Wz', 'Wr', 'Wn', 'bz', 'br', 'bn']
KEYS = ['E'] + ['enc' + k for k in GRU] + ['dec' + k for k in GRU] + ['Wa', 'Wo', 'bo']


def _floats(s):
    raw = base64.b64decode(s)
    return list(struct.unpack('<%df' % (len(raw) // 4), raw))


def _rows(flat, n_rows, n_cols):
    return [flat[i * n_cols:(i + 1) * n_cols] for i in range(n_rows)]


def _sig(x):
    return 1.0 / (1.0 + math.exp(-x)) if x > -60 else 0.0


class TinySeq:
    def __init__(self, data):
        o = json.loads(data) if isinstance(data, (str, bytes)) else data
        if o.get('format') != 'tinynet-4':
            raise ValueError('不是通用小模型文件（需要 tinynet-4）')
        self.vocab, self.V, self.H, self.M = o['vocab'], o['V'], o['H'], o['M']
        self.meta = o.get('meta', {})
        self.index = {c: i for i, c in enumerate(self.vocab)}
        H, M, V, I = self.H, self.M, self.V, self.M + self.H
        f = {k: _floats(o[k]) for k in KEYS}
        if len(f['E']) != V * M or len(f['Wo']) != 2 * H * V:
            raise ValueError('模型文件损坏')
        self.E = _rows(f['E'], V, M)
        self.g = {}
        for p in ('enc', 'dec'):
            self.g[p] = {'Wz': _rows(f[p + 'Wz'], I, H), 'Wr': _rows(f[p + 'Wr'], I, H), 'Wn': _rows(f[p + 'Wn'], I, H),
                         'bz': f[p + 'bz'], 'br': f[p + 'br'], 'bn': f[p + 'bn']}
        self.Wa = _rows(f['Wa'], H, H)
        self.Wo = _rows(f['Wo'], 2 * H, V)
        self.bo = f['bo']

    def _tok(self, text):
        unk = self.index[UNK]
        return [self.index.get(c, unk) for c in text]

    @staticmethod
    def _accum(base, x, W):
        out = base[:]
        for i, xi in enumerate(x):
            if xi:
                row = W[i]
                out = [a + xi * b for a, b in zip(out, row)]
        return out

    def _step(self, p, tok, hp):
        g = self.g[p]
        x = self.E[tok] + hp
        z = [_sig(v) for v in self._accum(g['bz'], x, g['Wz'])]
        r = [_sig(v) for v in self._accum(g['br'], x, g['Wr'])]
        xr = self.E[tok] + [ri * hi for ri, hi in zip(r, hp)]
        n = [math.tanh(v) for v in self._accum(g['bn'], xr, g['Wn'])]
        return [(1 - zj) * nj + zj * hj for zj, nj, hj in zip(z, n, hp)]

    def _out(self, h, es):
        H = self.H
        wh = [0.0] * H
        for i, hi in enumerate(h):
            if hi:
                wh = [a + hi * b for a, b in zip(wh, self.Wa[i])]
        sc = [sum(a * b for a, b in zip(wh, e)) for e in es]
        att = []
        if sc:                               # 空题目时没有可看的字，context 为 0（和 JS 一致）
            m = max(sc)
            ex = [math.exp(v - m) for v in sc]
            s = sum(ex)
            att = [v / s for v in ex]
        c = [0.0] * H
        for a, e in zip(att, es):
            c = [ci + a * ei for ci, ei in zip(c, e)]
        logits = self.bo[:]
        for j, v in enumerate(h):           # 先加完 h 部分，再加 c 部分（和 JS 的顺序一致）
            if v:
                logits = [a + v * b for a, b in zip(logits, self.Wo[j])]
        for j, v in enumerate(c):
            if v:
                logits = [a + v * b for a, b in zip(logits, self.Wo[H + j])]
        return max(range(self.V), key=lambda k: logits[k])

    def generate(self, prompt, max_len=96):
        h = [0.0] * self.H
        es = []
        for t in self._tok(prompt):
            h = self._step('enc', t, h)
            es.append(h)
        tok, eos, out = self.index[BOS], self.index[EOS], ''
        for _ in range(max_len):
            h = self._step('dec', tok, h)
            best = self._out(h, es)
            if best == eos:
                break
            out += self.vocab[best]
            tok = best
        return out

    def answer(self, prompt):
        raw = self.generate(prompt, int(self.meta.get('maxLen') or 96))
        i = raw.rfind(THEREFORE)
        return raw[i + 1:] if i >= 0 else raw


class TinyFormer:
    """新结构（tinyformer-1）：和 src/v7/tinynet-seq.js 的 tfGenerate 逐题一致。写答案时缓存前面的字，纯 Python 也够快。"""

    def __init__(self, data):
        o = json.loads(data) if isinstance(data, (str, bytes)) else data
        if o.get('format') != 'tinyformer-1':
            raise ValueError('不是新结构的小模型文件（需要 tinyformer-1）')
        self.vocab, self.V, self.D, self.F = o['vocab'], o['V'], o['D'], o['F']
        self.heads, self.le, self.ld, self.Pos = o['heads'], o['le'], o['ld'], o['Pos']
        self.meta = o.get('meta', {})
        self.index = {c: i for i, c in enumerate(self.vocab)}
        D, V, F = self.D, self.V, self.F
        self.E = _rows(_floats(o['E']), V, D)
        self.P = _rows(_floats(o['P']), self.Pos, D)
        self.Wo = _rows(_floats(o['Wo']), D, V)
        self.bo = _floats(o['bo'])
        if len(self.E) != V or len(self.E[0]) != D:
            raise ValueError('模型文件损坏')
        self.p = {}

        def norm(p):
            self.p[p] = (_floats(o[p + 'g']), _floats(o[p + 'b']))

        def att(p):
            self.p[p] = {k: _rows(_floats(o[p + k]), D, D) for k in ('Wq', 'Wk', 'Wv', 'Wo')}
            self.p[p].update({k: _floats(o[p + k]) for k in ('bq', 'bk', 'bv', 'bo')})

        def feed(p):
            self.p[p] = (_rows(_floats(o[p + 'W1']), D, F), _floats(o[p + 'b1']), _rows(_floats(o[p + 'W2']), F, D), _floats(o[p + 'b2']))

        for kind, count in (('e', self.le), ('d', self.ld)):
            for i in range(count):
                p = kind + str(i)
                norm(p + 'n1')
                att(p + 'a')
                norm(p + 'n2')
                if kind == 'd':
                    att(p + 'c')
                    norm(p + 'n3')
                feed(p + 'f')
        norm('en')
        norm('dn')

    @staticmethod
    def _linear(x, W, b):
        out = b[:]
        for xi, row in zip(x, W):
            out = [a + xi * c for a, c in zip(out, row)]
        return out

    def _norm(self, x, p):
        g, b = self.p[p]
        D = self.D
        m = sum(x) / D
        s = math.sqrt(sum((v - m) ** 2 for v in x) / D + 1e-5)
        return [(v - m) / s * gi + bi for v, gi, bi in zip(x, g, b)]

    def _attend(self, q, keys, vals, p):
        A = self.p[p]
        if not keys:                        # 空题目时没有可看的字（和 JS 一致）
            return self._linear([0.0] * self.D, A['Wo'], A['bo'])
        Q = self._linear(q, A['Wq'], A['bq'])
        h, dh = self.heads, self.D // self.heads
        sc = 1 / math.sqrt(dh)
        out = []
        for c in range(h):
            o = c * dh
            qq = Q[o:o + dh]
            scores = [sc * sum(a * b for a, b in zip(qq, k[o:o + dh])) for k in keys]
            mx = max(scores)
            ex = [math.exp(v - mx) for v in scores]
            total = sum(ex)
            part = [0.0] * dh
            for e, v in zip(ex, vals):
                w = e / total
                part = [a + w * b for a, b in zip(part, v[o:o + dh])]
            out += part
        return self._linear(out, A['Wo'], A['bo'])

    def _feed(self, x, p):
        W1, b1, W2, b2 = self.p[p]
        return self._linear([max(v, 0.0) for v in self._linear(x, W1, b1)], W2, b2)

    def _keys(self, rows, p):
        A = self.p[p]
        return [self._linear(r, A['Wk'], A['bk']) for r in rows], [self._linear(r, A['Wv'], A['bv']) for r in rows]

    def _embed(self, tok, t):
        return [a + b for a, b in zip(self.E[tok], self.P[t])]

    def generate(self, prompt, max_len=96):
        unk = self.index[UNK]
        toks = [self.index.get(c, unk) for c in prompt][-self.Pos:]
        x = [self._embed(tok, t) for t, tok in enumerate(toks)]
        for l in range(self.le):
            p = 'e' + str(l)
            y = [self._norm(r, p + 'n1') for r in x]
            K, Va = self._keys(y, p + 'a')
            x = [[a + b for a, b in zip(r, self._attend(q, K, Va, p + 'a'))] for r, q in zip(x, y)]
            x = [[a + b for a, b in zip(r, self._feed(self._norm(r, p + 'n2'), p + 'f'))] for r in x]
        mem = [self._norm(r, 'en') for r in x]
        cross = [self._keys(mem, 'd%dc' % l) for l in range(self.ld)]
        cache = [([], []) for _ in range(self.ld)]
        tok, eos, out, t = self.index[BOS], self.index[EOS], '', 0
        while t < max_len and t + 1 < self.Pos:
            r = self._embed(tok, t)
            for l in range(self.ld):
                p = 'd' + str(l)
                y = self._norm(r, p + 'n1')
                A = self.p[p + 'a']
                cache[l][0].append(self._linear(y, A['Wk'], A['bk']))
                cache[l][1].append(self._linear(y, A['Wv'], A['bv']))
                r = [a + b for a, b in zip(r, self._attend(y, cache[l][0], cache[l][1], p + 'a'))]
                r = [a + b for a, b in zip(r, self._attend(self._norm(r, p + 'n2'), cross[l][0], cross[l][1], p + 'c'))]
                r = [a + b for a, b in zip(r, self._feed(self._norm(r, p + 'n3'), p + 'f'))]
            logits = self._linear(self._norm(r, 'dn'), self.Wo, self.bo)
            best = 0
            for k in range(1, self.V):
                if logits[k] > logits[best]:
                    best = k
            if best == eos:
                break
            out += self.vocab[best]
            tok = best
            t += 1
        return out

    def answer(self, prompt):
        raw = self.generate(prompt, int(self.meta.get('maxLen') or 96))
        i = raw.rfind(THEREFORE)
        return raw[i + 1:] if i >= 0 else raw


def load_seq(data):
    """按文件格式挑结构：新结构或老结构。"""
    o = json.loads(data) if isinstance(data, (str, bytes)) else data
    return TinyFormer(o) if o.get('format') == 'tinyformer-1' else TinySeq(o)
