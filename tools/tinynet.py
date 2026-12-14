"""读取游戏导出的小模型文件（tinynet-2），在本地回答问题。纯 Python，不需要任何第三方库。
和 src/v7/tinynet.js 的推理过程完全一致：一位一位地算，隐藏状态带到下一位。"""
import base64, json, math, re, struct

ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'


def _floats(s):
    raw = base64.b64decode(s)
    return list(struct.unpack('<%df' % (len(raw) // 4), raw))


class TinyNet:
    def __init__(self, data):
        o = json.loads(data) if isinstance(data, (str, bytes)) else data
        if o.get('format') != 'tinynet-2' or o.get('task') not in ('addition', 'caesar'):
            raise ValueError('不是游戏的小模型文件')
        self.task, self.I, self.H, self.C = o['task'], o['inputSize'], o['hidden'], o['classes']
        self.meta = o.get('meta', {})
        self.Wx, self.Wh, self.b, self.Wy, self.by = (_floats(o[k]) for k in ('Wx', 'Wh', 'b', 'Wy', 'by'))
        if len(self.Wx) != self.I * self.H or len(self.Wh) != self.H * self.H:
            raise ValueError('模型文件损坏')

    # ---- 题型：和 JS 里的编码器一一对应 ----
    def _parse(self, prompt):
        if self.task == 'addition':
            m = re.match(r'^(\d{1,3}(?:\+\d{1,3}){0,2})=\?*$', re.sub(r'\s+', '', prompt))
            return [int(x) for x in m.group(1).split('+')] if m else None
        m = re.search(r'([A-Z]{1,6})\s*每个字母向后移\s*(\d{1,2})\s*位', prompt)
        if not m or not 0 <= int(m.group(2)) <= 25:
            return None
        return {'word': m.group(1), 'k': int(m.group(2))}

    def _seq(self, p):
        cols = []
        if self.task == 'addition':
            for c in range(4):
                x = [0.0] * 33
                for i in range(3):
                    s = str(p[i]) if i < len(p) else ''
                    d = len(s) - 1 - c
                    x[i * 11 + (int(s[d]) if d >= 0 else 10)] = 1.0
                cols.append(x)
        else:
            for i in range(6):
                x = [0.0] * 53
                ch = p['word'][i] if i < len(p['word']) else None
                x[ALPHA.index(ch) if ch else 26] = 1.0
                x[27 + p['k']] = 1.0
                cols.append(x)
        return cols

    def _decode(self, cls):
        if self.task == 'addition':
            s = ''.join('' if k == 10 else str(k) for k in reversed(cls))
            return s.lstrip('0') or '0'
        return ''.join('' if k == 26 else ALPHA[k] for k in cls)

    def answer(self, prompt):
        p = self._parse(prompt.strip())
        if p is None:
            return None
        H, I, C = self.H, self.I, self.C
        prev, out = [0.0] * H, []
        for x in self._seq(p):
            h = self.b[:]
            for i in range(I):
                if x[i]:
                    row = i * H
                    for j in range(H):
                        h[j] += x[i] * self.Wx[row + j]
            for i in range(H):
                if prev[i]:
                    row = i * H
                    for j in range(H):
                        h[j] += prev[i] * self.Wh[row + j]
            h = [math.tanh(v) for v in h]
            z = self.by[:]
            for j in range(H):
                row = j * C
                for k in range(C):
                    z[k] += h[j] * self.Wy[row + k]
            out.append(max(range(C), key=lambda k: z[k]))
            prev = h
        return self._decode(out)

    def task_name(self):
        return '加法' if self.task == 'addition' else '字母移位'
