# 人物的身體：拿 human.py 整理好的底模，照參數改體型、畫膚色、剪泳裝。座標都是遊戲的（x 右、y 上、z 後）
from kit import *
from mathutils.bvhtree import BVHTree
import heapq
W = ARGS[0]; Z = np.load(W + '/human.npz'); BASE = {'m': Z['m'], 'f': Z['f']}; FACES = [[int(i) for i in f if i >= 0] for f in Z['faces']]; NV = len(BASE['m'])
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(v, float) - a) / (b - a), 0, 1))
norm = lambda a: np.linalg.norm(a, axis=-1); unit = lambda a: a / np.maximum(norm(a)[..., None], 1e-9)
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
lin = lambda h: np.array(rgb(h)[:3])
START = np.r_[0, np.cumsum([len(f) for f in FACES])]; TILE = [tuple(Z['tile'][START[i]]) for i in range(len(FACES))]; UV = Z['uv']
PAL = { # 遊戲骨架的編號；底模的左邊在遊戲裡是 -x
    'hip': 0, 'chest': 1, 'head': 2, 'clavL': 1, 'clavR': 1, 'armL': 3, 'foreL': 4, 'handL': 4, 'armR': 5, 'foreR': 6, 'handR': 6, 'legL': 7, 'shinL': 8, 'footL': 8, 'legR': 9, 'shinR': 10, 'footR': 10}
WT = np.zeros((NV, 12)); SIDE = {}
for key in 'mf':
    w = np.zeros((NV, 12)); [np.add.at(w, (slice(None), PAL[str(n)]), Z[key + 'w'][:, i]) for i, n in enumerate(Z['bones'])]; SIDE[key] = w
    SIDE[key + 'hand'] = sum(Z[key + 'w'][:, i] for i, n in enumerate(Z['bones']) if 'hand' in str(n))
NEAR = [set() for _ in range(NV)]
for f in FACES:
    for a, b in zip(f, f[1:] + f[:1]): NEAR[a].add(b); NEAR[b].add(a)
E0 = np.array([(a, b) for a in range(NV) for b in NEAR[a]]); DEG = np.bincount(E0[:, 0], minlength=NV)[:, None]
def relax(v, n, k=.6, w=None, e=E0, deg=DEG): # 抹平 n 次
    v = v.copy()
    for _ in range(n): q = np.zeros_like(v); np.add.at(q, e[:, 0], v[e[:, 1]]); d = (q / np.maximum(deg, 1) - v) * k; v += d if w is None else d * w[:, None]
    return v
QA = np.array([f if len(f) == 4 else f + [f[2]] for f in FACES])
def normals(v, q=QA): n = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]]); o = np.zeros_like(v); [np.add.at(o, q[:, i], n) for i in range(3)]; np.add.at(o, q[:, 3], n * (q[:, 3] != q[:, 2])[:, None]); return unit(o)
SGN = np.sign(normals(BASE['m'])[np.argmax(BASE['m'][:, 1]), 1]) # 座標換手系後面的方向會反，頭頂的法線要朝上
if SGN < 0: FACES = [f[::-1] for f in FACES]; UV = np.concatenate([UV[START[i]:START[i + 1]][::-1] for i in range(len(FACES))]); QA = np.array([f if len(f) == 4 else f + [f[2]] for f in FACES])

# ───────── 手指：從手腕量距離找到五個指尖，再把每一節彎起來，握成可以抓橫桿和武器的樣子 ─────────
def flood(v, src, allow):
    d = {i: 0. for i in src}; h = [(0., i) for i in src]
    while h:
        x, i = heapq.heappop(h)
        if x > d[i]: continue
        for j in NEAR[i]:
            if j in allow and (y := x + float(norm(v[i] - v[j]))) < d.get(j, 9): d[j] = y; heapq.heappush(h, (y, j))
    return d
def turn(p, o, a, ang): a = unit(a); q = p - o; c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]; return o + q * c + np.cross(a, q) * s + a * (q @ a)[:, None] * (1 - c)
def fingers(v):
    out = v.copy()
    for s in (-1, 1):
        hand = {i for f, t in zip(FACES, TILE) if t[0] == 2 and t[1] in (0, 2) for i in f if v[i, 0] * s > .5}; x = np.array(sorted(hand)); wr = [i for i in hand if abs(v[i, 0]) < abs(v[x, 0]).min() + .012]; d = flood(v, wr, hand); tips = []
        for i in sorted(d, key=d.get, reverse=True):
            if len(tips) < 5 and all(norm(v[i] - v[j]) > .018 for j in tips) and all(d[i] >= d[j] for j in NEAR[i] if j in d): tips.append(i)
        t = [flood(v, [i], hand) for i in tips]; own = {i: min(range(len(tips)), key=lambda k: t[k].get(i, 9)) for i in hand}; L = [max(d.values())]; th = min(range(len(tips)), key=lambda k: d[tips[k]]) # 拇指離手腕最近
        palm = unit(np.cross(v[tips[(th + 1) % 5]] - v[wr].mean(0), v[tips[th]] - v[wr].mean(0))); c = v[x].mean(0)
        if palm[1] < 0: palm = -palm
        for k, tip in enumerate(tips):
            ids = np.array([i for i in hand if own[i] == k and t[k][i] < .1]); dist = np.array([t[k][i] for i in ids]); cen = lambda r: v[ids[abs(dist - r) < .009]].mean(0); thumb = k == th
            J = [(.026, .7), (.052, .8)] if thumb else [(.022, .8), (.046, 1.45), (.082, 1.2)]; dirn = unit(cen(.012) - cen(J[-1][0])); up = np.array([0, .75, -.65]) if thumb else palm; up = up - dirn * (up @ dirn); ax = np.cross(dirn, up); p = v[ids].copy()
            for r, a in J[::-1]: o = cen(r) if r == J[-1][0] else p[abs(dist - r) < .009].mean(0); p = turn(p, o, ax, a * step(r + .007, r - .007, dist))
            out[ids] = p
    return out
for key in 'mf': BASE[key + 'open'] = BASE[key]; BASE[key] = fingers(BASE[key])
def lips(): # 每一點沿著皮膚走到人中近還是到下巴近：1 屬於下唇和下巴，嘴角剛好一半，張嘴才不會撕破
    v = BASE['m']; ok = {i for i in range(NV) if abs(v[i, 0]) < .07 and 1.36 < v[i, 1] < 1.48 and v[i, 2] < -.02}; near = lambda p: min(ok, key=lambda i: norm(v[i] - p)); a, b = flood(v, [near((0, 1.455, -.145))], ok), flood(v, [near((0, 1.4185, -.14))], ok); q = near((.0265, 1.4375, -.118)); z = a[q] - b[q]; r = (v[:, 1] < 1.4375).astype(float)
    for i in ok:
        if i in a and i in b: r[i] = step(-.006, .006, a[i] - b[i] - z)
    return r
LOW = lips()

# ───────── 細分：頭、手、腳本來就夠密，只把身體和四肢切細一倍 ─────────
DENSE = [t[0] in (0, 1, 2, 4) and t[1] in (0, 2) for t in TILE]; EDGE = {}
for f, d in zip(FACES, DENSE):
    if not d:
        for a, b in zip(f, f[1:] + f[:1]): EDGE.setdefault((min(a, b), max(a, b)), len(EDGE))
EV = np.array(list(EDGE)); MID = [i for i, d in enumerate(DENSE) if not d]; FID = {f: NV + len(EV) + j for j, f in enumerate(MID)}; TRI, TUV, TT = [], [], []
for i, (f, d) in enumerate(zip(FACES, DENSE)):
    n = len(f); u = UV[START[i]:START[i + 1]]; e = [EDGE.get((min(a, b), max(a, b))) for a, b in zip(f, f[1:] + f[:1])]
    if d and all(k is None for k in e): polys = [[(v, u[j]) for j, v in enumerate(f)]]
    elif d: p = [q for j in range(n) for q in [(f[j], u[j])] + ([(NV + e[j], (u[j] + u[(j + 1) % n]) / 2)] if e[j] is not None else [])]; k = next(j for j, q in enumerate(p) if q[0] >= NV); polys = [p[k:] + p[:k]]
    else: c = (FID[i], u.mean(0)); polys = [[(f[j], u[j]), (NV + e[j], (u[j] + u[(j + 1) % n]) / 2), c, (NV + e[j - 1], (u[j] + u[j - 1]) / 2)] for j in range(n)]
    for p in polys:
        for j in range(1, len(p) - 1): TRI.append([p[0][0], p[j][0], p[j + 1][0]]); TUV.append([p[0][1], p[j][1], p[j + 1][1]]); TT.append(TILE[i])
TRI, TUV, TT = np.array(TRI), np.array(TUV), np.array(TT); MF = np.array([FACES[i] if len(FACES[i]) == 4 else FACES[i] + [FACES[i][2]] for i in MID])
def fine(v, n=None): # 有法線就順著弧度補點，沒有就取平均
    a, b = v[EV[:, 0]], v[EV[:, 1]]; e = (a + b) / 2
    if n is not None: d = b - a; e = e + ((d * n[EV[:, 1]]).sum(1)[:, None] * n[EV[:, 1]] - (d * n[EV[:, 0]]).sum(1)[:, None] * n[EV[:, 0]]) / 8
    q = lambda i, j: e[[EDGE[(min(x, y), max(x, y))] if x != y else 0 for x, y in zip(MF[:, i], MF[:, j])]]; es = [q(0, 1), q(1, 2), q(2, 3), q(3, 0)]; tri = MF[:, 2] == MF[:, 3]; c = sum(es) / 2 - v[MF].sum(1) / 4; c[tri] = (es[0] + es[1] + es[3])[tri] / 3
    return np.concatenate([v, e, c])
FE = np.concatenate([TRI[:, [0, 1]], TRI[:, [1, 2]], TRI[:, [2, 0]]]); FE = np.unique(np.concatenate([FE, FE[:, ::-1]]), axis=0)
def tnormals(v, t=TRI): n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); o = np.zeros_like(v); [np.add.at(o, t[:, i], n) for i in range(3)]; return unit(o)

# ───────── 體型 ─────────
NECK = np.array([0, 1.37, .015])
def figure(c):
    """回傳（標準身材的點、這個人的點、權重）。標準身材用來決定衣服剪到哪、顏色畫在哪"""
    g = dict(sex=0, cut=1., arm=1., fore=1., delt=1., thigh=1., calf=1., chest=1., deep=1., waist=1., hips=1., belly=0., glute=0., bust=0., neck=1., head=1., hand=1., foot=1., sh=1., smile=0., open=0., eyes=1.1, soft=0, bicep=0., quad=0., lat=0., trap=0., pec=0.); g.update(c['body']); G = type('G', (), g); s = G.sex
    key = 'f' if s > .5 else 'm'; C = BASE['m'] * (1 - s) + BASE['f'] * s; w = SIDE[key]; hand = SIDE[key + 'hand']; v = C.copy(); ax = abs(v[:, 0]); sg = np.sign(v[:, 0])
    armw, legw, headw = w[:, 3:7].sum(1), w[:, 7:11].sum(1), w[:, 2]; feet = step(.11, .07, v[:, 1]); body = np.clip(1 - headw * step(1.37, 1.42, v[:, 1]) - hand - feet, 0, 1); ob = {**BASE}[key + 'open']; near = lambda p, r, m=True: np.exp(-(((np.c_[ax, v[:, 1:]] if m else v) - p) ** 2 / np.array(r if hasattr(r, '__len__') else (r, r, r)) ** 2).sum(1))
    low = relax(v, 14); v = low + (v - low) * (1 + (G.cut - 1) * body)[:, None] # 肌肉線條：把起伏放大或抹平
    if G.soft: v = mix(v, relax(v, 30), body * G.soft)
    n = normals(v); push = lambda p, r, a, d=None: np.add(v, (near(p, r) * a * body)[:, None] * (n if d is None else np.c_[sg * d[0], np.full(NV, d[1]), np.full(NV, d[2])]), out=v)
    # 肌肉：長在真的肌肉位置上
    push((.33, 1.325, .0), (.065, .05, .05), .016 * G.bicep); push((.31, 1.245, .02), (.075, .05, .05), .013 * G.bicep); push((.215, 1.31, .012), (.06, .06, .07), .016 * G.delt - .016); push((.53, 1.285, .01), (.07, .07, .07), .009 * (G.fore - 1) * 3)
    push((.085, 1.2, -.1), (.075, .05, .07), .02 * G.pec); push((.15, 1.12, .05), (.06, .1, .07), .022 * G.lat); push((.07, 1.345, .03), (.06, .04, .06), .02 * G.trap); push((.115, .66, -.06), (.06, .12, .07), .017 * G.quad); push((.09, .64, .06), (.06, .12, .06), .012 * G.quad); push((.11, .36, .05), (.05, .07, .06), .012 * G.quad)
    push((.075, .855, .1), (.07, .065, .07), .03 * G.glute)
    if G.bust: push((.085, 1.17, -.1), (.065, .055, .07), .04 * G.bust)
    # 粗細：離骨頭軸心的距離乘上倍數
    k = np.interp(ax, [.17, .26, .33, .45, .53, .69, .74], [1, (G.arm + 1) / 2 if G.arm < 1 else G.arm * .55 + .45, G.arm, (G.arm + G.fore) / 2 * .97, G.fore, (G.fore + 2) / 3, G.hand]); m = step(.25, .8, armw); ctr = np.c_[v[:, 0], np.full(NV, 1.285), np.full(NV, .012)]; v += (v - ctr) * ((k - 1) * m)[:, None]
    y = C[:, 1]; lx = np.interp(y, [.06, .47, .84], [.106, .104, .098]) * sg; k = np.interp(y, [.0, .05, .12, .33, .47, .66, .82, .9], [G.foot, (G.foot + G.calf) / 2, (G.calf + 1) / 2, G.calf, (G.calf + G.thigh) / 2 * .97, G.thigh, G.thigh, 1]); m = step(.3, .85, legw); ctr = np.c_[lx, y, np.full(NV, .005)]; v += (v - ctr) * ((k - 1) * m)[:, None] * [1, 0, 1]; v[:, 0] += sg * np.maximum(k - 1, 0) * .035 * m * step(.3, .7, y)
    t = np.clip(1 - m - armw, 0, 1) * (1 - step(1.33, 1.4, y)); kx = np.interp(y, [.8, .9, 1.0, 1.1, 1.2, 1.3], [G.hips, G.hips, G.waist, (G.waist + G.chest) / 2, G.chest, (G.chest + 1) / 2]); kz = np.interp(y, [.8, .9, 1.0, 1.1, 1.2, 1.3], [(G.hips + 1) / 2, (G.hips + G.waist) / 2, G.waist, (G.waist + G.deep) / 2, G.deep, (G.deep + 1) / 2]); v[:, 0] += v[:, 0] * (kx - 1) * t; v[:, 2] += (v[:, 2] - .015) * (kz - 1) * t
    if G.belly: # 肚子：往前、往下，兩側也跟著鼓
        d = unit(v - [0, 1.03, .06]); b = np.exp(-(((v - [0, .985, -.06]) / [.15, .125, .15]) ** 2).sum(1)) * np.clip(1 - m * 1.2, 0, 1); v += d * (b * .135 * G.belly)[:, None] * [1, .75, 1.15]; v[:, 1] -= b * .02 * G.belly
    m = step(1.31, 1.37, y) * step(1.45, 1.39, y) * step(.11, .075, ax) * np.maximum(step(-.085, -.055, C[:, 2]), step(1.385, 1.365, y)); v[:, [0, 2]] += (v[:, [0, 2]] - [0, .02]) * ((G.neck - 1) * m)[:, None] # 只有脖子，不要把下巴撐寬
    # ── 表情：嘴角、張嘴、眼睛大小；ly 把男女的眼睛高度對齊
    ly = y + (.0376 * s); E = np.c_[ax, ly, C[:, 2]]; L = np.array([0, 1.4375, -.13]); fr = step(-.02, -.06, C[:, 2]) * headw; at = lambda p, r: np.exp(-(((E - p) / r) ** 2).sum(1)) * headw
    m = at((.026, 1.439, -.118), (.013, .012, .03)) * G.smile; v += m[:, None] * np.c_[sg * .0065, np.full(NV, .0075), np.full(NV, .003)]; m = at((.043, 1.462, -.105), (.02, .016, .03)) * max(G.smile, 0); v += m[:, None] * np.c_[sg * .003, np.full(NV, .005), np.full(NV, -.004)]
    if G.open: # 嘴巴張開：下唇和下巴往下，上唇微微掀起
        a = fr * LOW * (step(1.34, 1.40, ly) * .6 + .4); q = np.exp(-((ly - L[1]) / .009) ** 2); a *= step(.06, .02, ax) * (1 - q) + step(.029, .014, ax) * q; v[:, 1] -= a * .014 * G.open; v[:, 2] += a * .003 * G.open; u = at((0, 1.4435, -.135), (.021, .009, .03)) * (1 - LOW) * step(.027, .015, ax); v[:, 1] += u * .0042 * min(G.open, 1)
    for p, r, *d in c.get('face', []): # 捏臉：在某一點附近往某個方向推；只給一個數字就是放大縮小
        a = (at(p, np.array(r)) * step(1.0, .9, 0))[:, None]
        if len(d) == 1: o = np.c_[sg * p[0], np.full(NV, p[1] - .0376 * s), np.full(NV, p[2])]; v += (v - o) * (d[0] - 1) * a
        else: v += a * np.c_[sg * d[0] * np.minimum(1, ax / .008), np.full(NV, d[1]), np.full(NV, d[2])]
    if G.belly > .5 and c.get('face'): m = at((.02, 1.375, -.06), (.07, .04, .07)); v = mix(v, relax(v, 10), np.clip(m * 1.6, 0, 1)) # 胖的人下巴和脖子的摺痕抹順
    if G.eyes != 1: o = np.array([.0315, 1.506, -.1166]); m = np.exp(-(norm(E - o) / .021) ** 4) * headw; q = v - np.c_[sg * o[0], np.full(NV, o[1] - .0376 * s), np.full(NV, o[2])]; v += q * ((G.eyes - 1) * m)[:, None]
    hw = np.clip(headw * step(1.345, 1.43, y), 0, 1); v = NECK + (v - NECK) * (1 + (G.head - 1) * hw)[:, None]
    if G.sh != 1: v[:, 0] += sg * .2 * (G.sh - 1) * np.clip(armw + w[:, 1] * step(.06, .19, ax) * step(1.1, 1.25, y), 0, 1)
    x = abs(v[:, 0]); in_ = (ax > .002) & (legw > .3) & (y < .84); v[in_, 0] = np.sign(C[in_, 0]) * np.maximum(x[in_], .004 + .002 * step(.84, .6, y[in_])) # 大腿內側不要穿到另一邊
    return C, v, w, G

def rays(n): i = np.arange(n) + .5; r, a = np.sqrt(i / n), i * 2.39996; return np.c_[r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)]
def shade(bvh, p, n, far=.11, k=20): # 每一點往外射線，看多近就被擋住
    R = rays(k); o = np.ones(len(p))
    for i, (a, b) in enumerate(zip(p, n)):
        b = Vector(b); t = b.orthogonal().normalized(); q = b.cross(t); s = 0; a = Vector(a) + b * .0025
        for x, y, z in R: h = bvh.ray_cast(a, t * x + q * y + b * z, far)[3]; s += 1 if h is None else (h / far) ** .7
        o[i] = s / k
    return o
