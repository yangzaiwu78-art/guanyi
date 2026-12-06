# 由 Unihan 生成起名字库：康熙笔画（部首还原）、拼音、繁体、常用度
import re, json, sys, collections
D = '/tmp/unihan/'
F = collections.defaultdict(dict)
for fn in ['Unihan_IRGSources.txt', 'Unihan_Readings.txt', 'Unihan_Variants.txt', 'Unihan_DictionaryLikeData.txt', 'Unihan_OtherMappings.txt']:
    for line in open(D + fn, encoding='utf-8'):
        if line.startswith('#') or not line.strip(): continue
        cp, k, v = line.rstrip('\n').split('\t', 2)
        F[chr(int(cp[2:], 16))][k] = v
RAD = {}
ranges = [(1,6,1),(7,29,2),(30,60,3),(61,94,4),(95,117,5),(118,146,6),(147,166,7),(167,175,8),(176,186,9),(187,194,10),(195,200,11),(201,204,12),(205,208,13),(209,210,14),(211,211,15),(212,213,16),(214,214,17)]
for a,b,s in ranges:
    for r in range(a,b+1): RAD[r]=s
NUM = {'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10}
TONE = {'ā':('a',1),'á':('a',2),'ǎ':('a',3),'à':('a',4),'ē':('e',1),'é':('e',2),'ě':('e',3),'è':('e',4),'ī':('i',1),'í':('i',2),'ǐ':('i',3),'ì':('i',4),'ō':('o',1),'ó':('o',2),'ǒ':('o',3),'ò':('o',4),'ū':('u',1),'ú':('u',2),'ǔ':('u',3),'ù':('u',4),'ǖ':('v',1),'ǘ':('v',2),'ǚ':('v',3),'ǜ':('v',4),'ü':('v',5),'ḿ':('m',2),'ń':('n',2),'ň':('n',3),'ǹ':('n',4)}
def num_py(p):
    t = 5; out = ''
    for ch in p:
        if ch in TONE: b, t = TONE[ch]; out += b
        else: out += ch
    return out + str(t)
NAME_TRAD = dict(zip('万丰云优台圣宁岭庄异怀怜愿杰极气洁胜苹与儿体价惊离确网虫触赶筑构机据扑坏听厂几划苏', '萬豐雲優臺聖寧嶺莊異懷憐願傑極氣潔勝蘋與兒體價驚離確網蟲觸趕築構機據撲壞聽廠幾劃蘇'))
# 常见姓名用字中，Unicode 部首或笔画与通行康熙笔画不一致者
KX_FIX = {'初':7,'熙':13,'致':10,'城':10,'誠':14,'戴':18,'郎':14,'晟':11,'宬':10,'珹':11,'鋮':15,'郕':14}
def trad_of(c):
    if c in NAME_TRAD: return NAME_TRAD[c]
    tv = F[c].get('kTraditionalVariant')
    if not tv: return c
    vs = [chr(int(x[2:], 16)) for x in tv.split()]
    others = [v for v in vs if v != c]
    if not others or 'kBigFive' in F[c]: return c
    big5 = [v for v in others if 'kBigFive' in F.get(v, {})]
    return (big5 or others)[0]
def kangxi(c):
    if c in NUM: return NUM[c]
    if c in KX_FIX: return KX_FIX[c]
    f = F.get(c, {})
    rs = f.get('kRSUnicode')
    if not rs: return None
    ts = f.get('kTotalStrokes')
    best = None
    for ent in rs.split():
        m = re.match(r"(\d+)'*\.(-?\d+)", ent)
        r, s = int(m.group(1)), int(m.group(2))
        t = int(ts.split()[-1]) if ts else RAD[r] + max(s, 0)
        # 部首还原：部首按原字笔画计（氵4、扌4、艹6、辶7、阝左8右7、王旁5、月肉6 等）
        k = t if s <= 0 else t + max(0, RAD[r] - (t - s))
        best = k if best is None else max(best, k)
    return best
def readings(c):
    f = F[c]; out = []
    if 'kMandarin' in f: out += f['kMandarin'].split()
    if 'kHanyuPinyin' in f:
        for grp in f['kHanyuPinyin'].split():
            out += grp.split(':')[1].split(',')
    seen = []
    for p in out:
        n = num_py(p)
        if n not in seen: seen.append(n)
    return seen
chars = []
for c, f in F.items():
    if 'kMandarin' not in f or 'kRSUnicode' not in f: continue
    g = f.get('kIRG_GSource', ''); t = f.get('kIRG_TSource', ''); h = f.get('kIRG_HSource', '')
    core = 'kUnihanCore2020' in f
    gb = g.startswith('G0-')
    if not (core or gb or g.startswith('G1-') or g.startswith('G3-') or t.startswith('T1-') or t.startswith('T2-') or h):
        continue
    if ord(c) > 0xFFFF and not core: continue
    chars.append(c)
print(len(chars), file=sys.stderr)
rows = []
for c in sorted(chars, key=lambda x: ord(x)):
    f = F[c]
    tr = trad_of(c)
    k = kangxi(tr) if tr in F else kangxi(c)
    if k is None: continue
    rd = readings(c)
    ts = int(f['kTotalStrokes'].split()[0])
    flags = ('g' if f.get('kIRG_GSource','').startswith('G0-') else '') + ('c' if 'kUnihanCore2020' in f else '')
    rad = int(re.match(r"(\d+)", f['kRSUnicode'].split()[0]).group(1))
    rows.append((c, tr if tr != c else '', k, ','.join(rd[:4]), ts, flags, rad))
json.dump(rows, open('/tmp/hz/rows.json', 'w'), ensure_ascii=False)
print(len(rows), file=sys.stderr)
