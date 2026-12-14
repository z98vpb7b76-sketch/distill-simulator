"""自动对格式：把随口说的问题，对到小模型练过的某种问法上（2026-11-02，Claude）。

做法：
1. 从练过的题（meta.known）里归纳出"问法模板"：「」或“”里的内容、数字、英文单词是可换的空；
   没有这些标记的（如"摩纳哥的首都是什么？"），和同类题比较，共同的前后缀是固定部分，中间是空。
2. 对收到的话，按字的两两组合和每个模板的固定部分比相似度，挑最像的；
   再从这句话里取出要填的内容（引号里的、数字、英文，或去掉固定字和虚词后剩下的字），填进模板。
3. 填不满或太不像就放弃，返回 None，由接口回复"我只认识这些问法"。
"""
import re

SLOT = re.compile(r'(「[^」]*」|“[^”]*”|\d+(?:\.\d+)?|[A-Za-z]+)')
FILLER = '请问|请|告诉我|说说|说一下|一下|是什么|是哪里|是哪儿|在哪里|在哪儿|在哪|是啥|叫什么|是多少|知道|你|我想|能不能'
STOP = set('一个是的什么啥哪个字吗呢吧请问说告诉我下和与跟拼合起来在边面儿呀啊么怎写成等于多少几里叫有些就那这它？?，,。.！!、：:；; ')


def _kind(part):
    if part.startswith('「') or part.startswith('“'):
        return 'q'
    if part[0].isdigit():
        return 'n'
    if part[0].isascii() and part[0].isalpha():
        return 'w'
    return None


def _common_suffix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[-1 - n] == b[-1 - n]:
        n += 1
    return n


def _common_prefix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    return n


def templates(known):
    """返回 [(模板部件列表, 例句)]；部件是 ('lit', 文字) 或 ('q'|'n'|'w'|'f', 原值)。"""
    out, seen = [], set()
    plain = [k for k in known if not SLOT.search(k)]
    for k in known:
        if SLOT.search(k):
            parts = [(_kind(x) or 'lit', x) for x in SLOT.split(k) if x]
        else:
            # 和其他无标记题比：共同后缀（至少 3 个字）或共同前缀当固定部分
            suf = max((_common_suffix(k, o) for o in plain if o != k), default=0)
            pre = max((_common_prefix(k, o) for o in plain if o != k), default=0)
            if suf >= 3 and suf < len(k):
                parts = [('f', k[:len(k) - suf]), ('lit', k[len(k) - suf:])]
            elif pre >= 3 and pre < len(k):
                parts = [('lit', k[:pre]), ('f', k[pre:])]
            else:
                continue
        shape = tuple(p if t == 'lit' else t for t, p in parts)
        if shape not in seen:
            seen.add(shape)
            out.append((parts, k))
    return out


def _bigrams(s):
    s = re.sub(r'\s+', '', s)
    return {s[i:i + 2] for i in range(len(s) - 1)}


def _similar(a, b):
    x, y = _bigrams(a), _bigrams(b)
    return 2 * len(x & y) / (len(x) + len(y)) if x and y else 0


# 常见口语说法先换成题库里的说法
SAME = [('啥', '什么'), ('哪儿', '哪里'), ('在哪里', '是什么'), ('在哪', '是什么'), ('是哪里', '是什么'), ('叫什么', '是什么'),
        ('是哪个字', '组成哪个字'), ('是什么字', '组成哪个字'), ('拼成', '组成'), ('合成', '组成'), ('拼起来', '组成')]
MATH = [(r'(\d)\s*加上?\s*(\d)', r'\1 + \2'), (r'(\d)\s*减去?\s*(\d)', r'\1 - \2'), (r'(\d)\s*乘以?\s*(\d)', r'\1 × \2'),
        (r'(\d)\s*除以\s*(\d)', r'\1 ÷ \2'), (r'\s*(等于多少|是多少|等于几|得多少)\s*[？?]?$', ' = ?')]


def normalize(text):
    for a, b in SAME:
        text = text.replace(a, b)
    for a, b in MATH:
        text = re.sub(a, b, text)
    return text


def interpret(known, text, threshold=0.15):
    """返回 (改写后的问题, 例句) 或 None。"""
    text = normalize(text.strip())
    if text in known:
        return (text, text)
    if not known or not text:
        return None
    quoted = re.findall(r'[「“"\'‘]([^」”"\'’]{1,12})[」”"\'’]', text)
    numbers = re.findall(r'\d+(?:\.\d+)?', text)
    words = re.findall(r'[A-Za-z]+', text)
    best = None
    for parts, example in templates(known):
        lit = ''.join(p for t, p in parts if t == 'lit')
        score = _similar(lit, text)
        if best and score <= best[0]:
            continue
        litchars = set(lit)
        # 去掉引号里的内容、固定字和虚词后剩下的汉字，按原顺序
        bare = re.sub(r'[「“"\'‘][^」”"\'’]*[」”"\'’]', ' ', text)
        loose = [c for c in bare if '一' <= c <= '鿿' and c not in litchars and c not in STOP]
        q, n, w = list(quoted), list(numbers), [x for x in words if x not in lit]
        filled, ok = [], True
        for t, p in parts:
            if t == 'lit':
                filled.append(p)
            elif t == 'q':
                v = q.pop(0) if q else (loose.pop(0) if loose and len(p) == 3 else None)
                if v is None:
                    ok = False
                    break
                filled.append(p[0] + v + p[-1])
            elif t == 'n':
                if not n:
                    ok = False
                    break
                filled.append(n.pop(0))
            elif t == 'w':
                if not w:
                    ok = False
                    break
                filled.append(w.pop(0))
            else:  # 'f'：剩下的连续汉字里最长的一段
                # 名字里可能有"那、里"这类字，所以这里只去掉整段的客套话和固定字，不按单字虚词拆
                rest = re.sub(FILLER, ' ', bare)
                runs = re.findall(r'[一-鿿]+', ''.join(c if (c not in litchars and c not in '的是吗呢吧啊呀？?，,。.！!') else ' ' for c in rest))
                if not runs:
                    ok = False
                    break
                filled.append(max(runs, key=len))
        if ok and score >= threshold:
            best = (score, ''.join(filled), example)
    return (best[1], best[2]) if best else None
