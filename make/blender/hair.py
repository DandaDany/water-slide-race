# 頭髮、鬍子和配件。頭髮是一片一片的髮束，貼髮絲圖；帽子、泳鏡、頭帶直接從頭的表面長出來
from body import *
rng = np.random.default_rng(11)
tri = lambda faces: np.array([(f[0], f[j], f[j + 1]) for f in faces for j in range(1, len(f) - 1)])
class Head:
    """頭的表面：查某個方向的表面點、把點推到表面外面"""
    def __init__(s, T):
        s.T = T; m = (TT[:, 0] <= 1) & (TT[:, 1] % 2 == 0); G = T['G']; f = lambda p: NECK + (np.asarray(p, float) - NECK) * G.head; s.f = f; s.k = G.head; s.dy = -.0376 * G.sex; s.v, s.t = T['v'], TRI[m]; s.b = BVHTree.FromPolygons(T['v'].tolist(), TRI[m].tolist()); s.o = f((0, 1.535 + s.dy, -.03)); s.all = BVHTree.FromPolygons(T['v'].tolist(), TRI.tolist())
    def p(s, x, y, z): return s.f((x, y + s.dy, z)) # 標準臉上的座標 → 這個人
    def ray(s, d): h = s.b.ray_cast(Vector(s.o + unit(np.array(d, float)) * .4), -Vector(unit(np.array(d, float)))); return (np.array(h[0]), np.array(h[1])) if h[0] else (None, None)
    def out(s, q, h, tree=None): # 離表面至少 h
        a, n, *_ = (tree or s.b).find_nearest(Vector(q)); a = np.array(a); n = np.array(n); d = (q - a) @ n; return (q + n * (h - d) if d < h else q), n
class Cards:
    def __init__(s, T, H, color, tip=None): s.T, s.H, s.c, s.tip = T, H, lin(color), lin(tip or color); s.v, s.t, s.n, s.col, s.uv, s.w = [], [], [], [], [], []
    def strip(s, pts, width, nrm, kind=0, w=None, root=.5, taper=.55, round_=.25, tone=None):
        pts = np.array(pts); n = len(pts); d = unit(np.gradient(pts, axis=0)); N = np.array(nrm) if np.ndim(nrm) > 1 else np.repeat([nrm], n, 0); side = unit(np.cross(d, N)); N = unit(np.cross(side, d)); k = len(s.v) and sum(len(q) for q in s.v); t = np.linspace(0, 1, n); wd = width * (1 - (1 - taper) * t ** 1.5) / 2; V = np.concatenate([pts - side * wd[:, None], pts + N * (wd * round_)[:, None], pts + side * wd[:, None]])
        rad = unit(V - s.H.o); nn = unit(np.concatenate([N - side * .5, N, N + side * .5]) * .6 + rad * .55); tint = rng.uniform(.78, 1.18) if tone is None else tone; c = mix(np.tile(s.c, (n * 3, 1)), np.tile(s.tip, (n * 3, 1)), np.tile(t, 3) ** 1.3) * tint * (root + (1 - root) * step(0, .35, np.tile(t, 3)))[:, None]
        a = np.arange(n - 1); q = lambda i, j: np.c_[a + i * n, a + j * n, a + j * n + 1, a + i * n + 1]; f = np.concatenate([q(0, 1), q(1, 2)]); s.t.append(np.concatenate([f[:, :3], f[:, [0, 2, 3]]]) + k); s.v.append(V); s.n.append(nn); s.col.append(c); u = np.repeat([.03, .5, .97], n); u = u if rng.random() < .5 else 1 - u; s.uv.append(np.c_[(kind + u) / 4, np.clip(1 - np.tile(t, 3) * .985 - .008, .002, .998)]); W_ = np.zeros((n * 3, 12)); W_[:, 2] = 1
        if w is not None: k2 = np.tile(w(pts, t), 3); W_[:, 2] = 1 - k2; W_[:, 11] = k2
        s.w.append(W_)
    def done(s):
        if s.v: s.T['P'].add(np.concatenate(s.v), np.concatenate(s.t), np.concatenate(s.col), np.concatenate(s.w), 'hair', np.concatenate(s.n), uv=np.concatenate(s.uv))
def dirs(n, where): # 頭上平均分布的方向，留下 where 說可以的
    i = np.arange(n) + .5; y = 1 - 2 * i / n; a = i * 2.39996; r = np.sqrt(1 - y * y); D = np.c_[r * np.cos(a), y, r * np.sin(a)]; return D[[bool(where(d)) for d in D]]
def grow(H, p, n, comb, length, seg=6, lift=.006, gravity=0., body=True, wave=0., k=40):
    """從 p 長出一束：每一步照 comb(p, n) 的方向走，貼著頭但不鑽進去"""
    pts, ns = [p + n * .0005], [n]; q = p.copy(); d = comb(q, n); ph = rng.uniform(0, 6)
    for i in range(seg):
        g = comb(q, n) if i < seg else d; d = unit(d * .45 + g * .55 + np.array([0, -gravity * (i + 1) / seg, 0])); q = q + d * length / seg; q, n2 = H.out(q, lift * min(1, (i + 1) / 2)); far = norm(q - np.array(H.b.find_nearest(Vector(q))[0]))
        if body: q, _ = H.out(q, .006, H.all)
        n = unit(n2 if far < .03 else unit(q - H.o) * .6 + n * .4); w = np.cross(d, n) * np.sin(i * 1.9 + ph) * wave; pts.append(q + w); ns.append(n)
    return pts, ns
def tangent(d, n): d = d - n * (d @ n); return unit(d)
hair_w = lambda o, a=.02, b=.14: (lambda pts, t: step(a, b, norm(pts - o))) # 離綁點越遠越跟著髮尾那根骨頭甩

def shell(T, cut, off, color, kind='cloth', soft=3, pat=0, head=True, paint=None, bone=2): # 從皮膚往外長一層：泳帽、頭帶、面具
    C, v, n = T['C'], T['v'], T['n']; q = C + [0, .0376 * T['G'].sex if head else 0, 0]; e = cut(q); m = ((TT[:, 0] == 0) & (TT[:, 1] % 2 == 0)) if head else np.ones(len(TRI), bool); t = TRI[m & (e[TRI].min(1) < .014)]; o = off(q) if callable(off) else off; u = v + n * np.asarray(o).reshape(-1, 1) * (T['G'].head if head else 1)
    inn = np.zeros(len(v), bool); inn[np.unique(t)] = True; ed = FE[inn[FE].all(1)]; deg = np.maximum(np.bincount(ed[:, 0], minlength=len(v)), 1)[:, None]; u = relax(u, soft, .5, e=ed, deg=deg); u += n * np.maximum(np.asarray(o) * .8 - ((u - v) * n).sum(1), 0)[:, None]; col = lin(color) if paint is None else paint(q, np.broadcast_to(lin(color), q.shape).copy()); W_ = T['w'] if bone is None else bone; T['P'].add(u, t, col, W_, kind, tnormals(u, t), edge=e, pat=pat); return u
def solid(T, vf, color, bone=2, kind='gloss', at=(0, 0, 0), rot=(0, 0, 0), s=1, w=None, smooth_=True):
    v, f = vf; v = np.array(v, float) * s; t = tri(f); R = np.array(Euler(rot).to_matrix()); v = v @ R.T + np.array(at); c = np.array(color) if not isinstance(color, str) else lin(color)
    if not smooth_: v = v[t].reshape(-1, 3); t = np.arange(len(v)).reshape(-1, 3); c = c[tri(f)].reshape(-1, 3) if np.ndim(c) > 1 else c
    vol = (np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * (v[t[:, 0]] - v.mean(0))).sum(); t = t if vol > 0 else t[:, ::-1]; T['P'].add(v, t, c, bone if w is None else w, kind)

# ───────── 髮型 ─────────
def ponytail(tie, color, length=.3, n=70, tip=None, bits=6, thick=.05, curl=.0, drop=1., w=.02, out=(0, .35, 1), line=None):
    def go(T):
        H = Head(T); K = Cards(T, H, color, tip); ties = [H.p(*tie)] if tie[0] == 0 else [H.p(*tie), H.p(-tie[0], *tie[1:])]; c = T['c']; ok = lambda p: c['line'](((p - NECK) / H.k + NECK - [0, H.dy, 0]) * [np.sign(p[0]) or 1, 1, 1]) > .4
        for d in dirs(620, lambda d: d[1] > -.55):
            p, nn = H.ray(d)
            if p is None or not ok(p): continue
            o = min(ties, key=lambda t: norm(t - p)) if len(ties) == 1 or abs(p[0]) > .004 else ties[rng.integers(2)]; L = norm(o - p)
            if L < .012: continue
            pts, ns = grow(H, p, nn, lambda q, m: tangent(o - q, m), min(L * 1.08, .17), 5, .0045 + .004 * rng.random()); K.strip(pts, .024 * H.k, ns, rng.integers(0, 2), root=.7, taper=.7)
        for o in ties:
            sx = np.sign(o[0]) if len(ties) > 1 else 0; dr = unit(np.array([sx * 1.0, out[1], out[2]]) if sx else np.array(out, float)); hw = hair_w(o, .01, .12)
            for i in range(n):
                a = i * 2.39996; r = np.sqrt((i + .5) / n); u = unit(np.cross(dr, [0, 1, .01])); q = np.cross(u, dr); off = (u * np.cos(a) + q * np.sin(a)) * r; p = o + off * .012; d = unit(dr + off * .55); pts = [p]; L = length * rng.uniform(.72, 1.05); sg = 8; ph = rng.uniform(0, 6)
                for j in range(sg):
                    t = (j + 1) / sg; d = unit(d + np.array([0, -.52 * drop, 0]) * (.5 + t) - off * .1 * t); p = p + d * L / sg; p, _ = H.out(p, .006, H.all); pts.append(p + (u * np.sin(t * 9 + ph) + q * np.cos(t * 9 + ph)) * curl * t)
                K.strip(pts, w * (1.3 if r > .6 else 1), unit(off + [0, .2, .3]), rng.integers(0, 3), w=hw, root=.75, taper=.5)
            solid(T, torus(.0155, .006, 20, 8), T['c'].get('tie', '#ff7a5a'), at=o + dr * .006, rot=(math.atan2(dr[2], dr[1] + 1e-6), 0, 0) if not sx else (.5, 0, -sx * 1.1), kind='cloth')
        K.done()
    return go
def fall(color, length, comb=None, tip=None, lift=.008, gravity=.5, n=700, width=.024, wave=0., loose=False, keep=None, kinds=(0, 3), jitter=.25, seg=7, root=.6):
    """一般披著的頭髮：length 是函式（標準座標、方向）→ 長度"""
    def go(T):
        H = Head(T); K = Cards(T, H, color, tip); c = T['c']; back = lambda p: (p - NECK) / H.k + NECK - [0, H.dy, 0]; tie = H.p(0, 1.56, .04)
        for d in dirs(n, lambda d: d[1] > -.8):
            p, nn = H.ray(d)
            if p is None: continue
            q = back(p); qa = q * [np.sign(q[0]) or 1, 1, 1]
            if c['line'](qa) < .4 or keep and not keep(q): continue
            L = length(q) * rng.uniform(1 - jitter, 1 + jitter * .4)
            if L < .006: continue
            f = comb or (lambda q, m: np.array([q[0] * 2, -.6, .6])); j = rng.normal(0, .12, 3); pts, ns = grow(H, p, nn, lambda a, m: unit(tangent(np.array(f(back(a), m), float) + j, m) + m * .12 * loose), L * H.k, seg, lift * rng.uniform(.5, 1.3), gravity * .3, wave=wave); K.strip(pts, width * H.k * rng.uniform(.8, 1.2), ns, rng.integers(*kinds), w=hair_w(tie, .12, .24) if L > .14 else None, root=root)
        K.done()
    return go
def spikes(color, top, keep, n=900, width=.014, lean=(0, 1, .15), jitter=.12, tip=None, flat_=True, flare=.3): # 短髮：往上立，齊頭或自然
    def go(T):
        H = Head(T); K = Cards(T, H, color, tip)
        for d in dirs(n, lambda d: d[1] > -.2):
            p, nn = H.ray(d); q = None if p is None else (p - NECK) / H.k + NECK - [0, H.dy, 0]
            if q is None or not keep(q): continue
            L = (top - q[1] if flat_ else top) * H.k * rng.uniform(.9, 1.08)
            if L < .004: continue
            g = unit(nn * flare + np.array(lean) + rng.normal(0, jitter, 3)); s = np.cross(g, nn + [.01, 0, 0]); K.strip([p - nn * .002, p + g * L * .5, p + unit(g + np.array(lean) * .2) * L], width * H.k, unit(nn + [0, 0, -.2]) if norm(s) > .05 else np.array([0, 0, -1.]), rng.integers(0, 2), root=.5, taper=.7)
        K.done()
    return go
def beard(color, length=.05, keep=None, n=3000, tip=None, comb=(0, -1, -.25), width=.015, lift=.004):
    def go(T):
        H = Head(T); K = Cards(T, H, color, tip); y0 = 1.4375
        for d in dirs(n, lambda d: d[2] < .25 and d[1] < .05):
            p, nn = H.ray(d)
            if p is None: continue
            q = (p - NECK) / H.k + NECK - [0, H.dy, 0]; a = abs(q[0])
            if not (keep or (lambda q, a: q[1] < 1.452 + .06 * step(.045, .072, a) and q[1] > 1.372 and q[2] < -.02 and not (a < .027 and 1.4285 < q[1] < 1.4475)))(q, a): continue
            L = length * (.45 + .55 * step(1.47, 1.41, q[1])) * rng.uniform(.75, 1.15); pts, ns = grow(H, p, nn, lambda a_, m: unit(np.array([q[0] * 3, comb[1], comb[2]]) + m * .22 + rng.normal(0, .1, 3)), L * H.k, 3, lift, 0, body=False); K.strip(pts, width * H.k, nn, 3, root=.5, taper=.7)
        K.done()
    return go
def moustache(color, pts, r, n=46): # 沿著一條線的鬍子，左右對稱
    def go(T):
        H = Head(T); K = Cards(T, H, color)
        for s in (-1, 1):
            c = curve([tuple(H.p(*p) * [s, 1, 1]) for p in pts], 30); c = np.array([tuple(q) for q in c])
            for i in range(n): a = rng.uniform(0, TAU); t0 = rng.uniform(0, .5); j = (np.linspace(t0, min(1, t0 + .6), 6) * (len(c) - 1)).astype(int); k = np.array([np.interp(x / (len(c) - 1), np.linspace(0, 1, len(r)), r) for x in j]) * H.k; o = np.array([0, np.cos(a), -abs(np.sin(a))]); K.strip(c[j] + o * k[:, None] * rng.uniform(.3, 1), .011 * H.k, unit(o + [0, 0, -.6]), rng.integers(0, 2), root=.85, taper=.5)
        K.done()
    return go
def puff(p, r, color, n=150, both_=True, lump=.2): # 捲捲的一球
    def go(T):
        H = Head(T); K = Cards(T, H, color)
        for s in ((-1, 1) if both_ else (1,)):
            o = H.p(p[0] * s, p[1], p[2]); R = r * H.k; V_, F_ = sphere(R * .86, 24, 16); V_ = np.array([np.array(q) * (1 + lump * .5 * nz(*(np.array(q) * 1.0 + s), 60)) for q in V_]); solid(T, (V_, F_), lin(color) * .8, at=o, kind='hair')
            for d in dirs(n, lambda d: True): u = unit(np.cross(d, [.3, 1, .2]) * np.cos(a := rng.uniform(0, 6)) + np.cross(d, np.cross(d, [.3, 1, .2])) * np.sin(a)); q = o + d * R * .8; K.strip([q - u * R * .28, q + d * R * .22, q + u * R * .28 + d * R * .1], R * .5, d, 3, root=.9, taper=.9)
        K.done()
    return go

# ───────── 配件 ─────────
def teeth(T, low=False): # 一顆一顆的牙齒，排成弧形
    H = Head(T); o = T['G'].open
    for row in ((1, -1) if low else (1,)):
        for i in range(-4, 4):
            x = (i + .5) * .0064; z = -.1235 + x * x * 16; wd = .0031 * (1.12 if abs(i + .5) < 1 else 1); h = .0042 if row > 0 else .0034; y = 1.4415 if row > 0 else 1.4415 - .0092 - .010 * o + .002; V_, F_ = sphere(1, 10, 8); V_ = np.array(V_); V_ = np.sign(V_) * np.abs(V_) ** .6 * [wd, h, .0024]; solid(T, (V_, F_), '#f4efe2', at=H.p(x, y, z), rot=(0, -x * 26, 0), s=H.k)
def shades(y=1.507, z=-.006, tilt=0., lens='#15181d', frame='#101114', r=(.0225, .0185), wire=.0016, glass=False, square=.8): # 眼鏡；y 往上就是推到頭頂
    def go(T):
        H = Head(T); k = H.k
        for s in (-1, 1):
            a = np.linspace(0, TAU, 29)[:-1]; e = np.c_[np.sign(np.cos(a)) * abs(np.cos(a)) ** square * r[0], np.sign(np.sin(a)) * abs(np.sin(a)) ** square * r[1]]; f = lambda u, v_, d=0: H.p(s * .0325 + u, y + v_ * math.cos(tilt) + d * math.sin(tilt), -.1455 + z + (s * .0325 + u) ** 2 * 7 + v_ * math.sin(tilt) * 1 - d * math.cos(tilt) + .12 * tilt * 0)
            rim = [tuple(f(*q)) for q in e]; solid(T, pipe(rim + rim[:2], wire * k, 8, False), frame, kind='rubber')
            if not glass: m = [f(0, 0, .0025)] + [f(q[0] * m_, q[1] * m_, .0025 * (1 - m_ ** 2)) for m_ in (.5, .98) for q in e]; n = len(e); F_ = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]; T['P'].add(np.array(m), tri(F_) if s < 0 else tri(F_)[:, ::-1], lin(lens), 2, 'gloss')
            hinge = f(s * r[0] * .98, r[1] * .35); back = H.p(s * .083, y + .002 + (.02 * tilt), -.035 + z * .3); solid(T, pipe([tuple(hinge), tuple((hinge + back) / 2 + [s * .004, 0, 0]), tuple(back)], wire * k, 8), frame, kind='rubber')
        solid(T, pipe([tuple(H.p(x, y + .004 + (.0095 ** 2 - x * x) * 40, -.1485 + z)) for x in (-.0105, -.005, 0, .005, .0105)], wire * 1.1 * k, 8), frame, kind='rubber')
    return go
def goggles(y=1.506, lens='#2a9fd8', frame='#14202e', strap=None, off=.012, up=0.): # 泳鏡
    def go(T):
        H = Head(T); k = H.k
        for s in (-1, 1):
            o = H.p(s * .0325, y, -.1335)
            if up: h = H.b.ray_cast(Vector(H.p(s * .0325, y, -.5)), Vector((0, 0, 1))); o = np.array(h[0]) + np.array(h[1]) * (off + .004) * k
            V_, F_ = sphere(1, 22, 14); V_ = np.array(V_); E_ = np.sign(V_) * np.abs(V_) ** .85; R = (.75 * up, -s * .32, 0); solid(T, (E_ * [.0245, .0172, .012], F_), frame, at=o, rot=R, kind='rubber', s=k); solid(T, (E_ * [.0195, .0128, .0125], F_), lens, at=o + [0, 0, -.0035], rot=R, kind='gloss', s=k)
        P_ = [H.p(x, y + .002, -.1465) for x in (-.011, 0, .011)]; P_ = [H.out(H.p(x, y, -.13), (off + .006) * k)[0] for x in (-.011, 0, .011)] if up else P_; solid(T, pipe([tuple(p) for p in P_], .0028 * k, 8), frame, kind='rubber')
        band = lambda q: np.maximum(abs(q[:, 1] - y - (q[:, 2] + .11) * .16) - .0055, (-.118 if not up else -.2) - q[:, 2]); shell(T, band, off, strap or frame, 'rubber', 2)
    return go
def flower(T, H, at, col, r=.02, out=None, bone=2, heart='#ffcf3a'): # 五瓣花
    o = H.p(*at) if len(at) == 3 else at[0]; out = unit(np.array(out if out is not None else o - H.o, float)); u = unit(np.cross(out, [.1, 1, .05])); w_ = np.cross(out, u); k = H.k
    for i in range(5):
        a = i * TAU / 5; d = u * cos(a) + w_ * sin(a); s = np.cross(out, d); V_ = []; g = [(0, 0), (.35, .55), (.75, 1), (1, .7), (1.08, 0)]
        for t, wd in g:
            for x in (-1, -.4, .4, 1): V_.append(o + (d * t * r + s * x * wd * r * .5 + out * (.25 + .5 * t * t - .15 * x * x * wd) * r * .55) * k)
        F_ = [(4 * i_ + j, 4 * i_ + j + 1, 4 * i_ + j + 5, 4 * i_ + j + 4) for i_ in range(len(g) - 1) for j in range(3)]; t_ = tri(F_); V_ = np.array(V_); nn = np.cross(V_[t_[8, 1]] - V_[t_[8, 0]], V_[t_[8, 2]] - V_[t_[8, 0]]); t_ = t_ if nn @ out > 0 else t_[:, ::-1]; c = np.array([lin(col) * (.55 + .45 * t) for t, _ in g for _ in range(4)]); T['P'].add(V_, t_, c, bone, 'felt')
    V_, F_ = sphere(r * .2 * k, 10, 8); solid(T, (V_, F_), heart, bone, 'felt', at=o + out * r * .25 * k)
def necklace(y, r=.0026, color='#ffc93a', kind='metal', beads=0, wide=.078, pend=None): # 項鍊：繞著脖子垂到胸口
    def go(T):
        H = Head(T); P_ = []
        for a in np.linspace(0, TAU, 49)[:-1]:
            k = wide * (1 + .5 * (T['G'].neck - 1)); x, c = sin(a) * k, cos(a); z0 = .006 - c * k; top = lambda x_, z_: (lambda h: h[0][1] if h[0] else 1.33)(H.all.ray_cast(Vector((x_, 1.395, z_)), Vector((0, -1, 0)))); yy = top(x, z0) if c < .3 else (lambda t: (1 - t) * top(sin(1.2661) * k * np.sign(x or 1), .006 - .3 * k) + t * y)(((c - .3) / .7) ** 1.15); h = H.all.ray_cast(Vector((x, 1.395, z0)), Vector((0, -1, 0))) if c < .3 else H.all.ray_cast(Vector((x, yy, -.6)), Vector((0, 0, 1))); p = np.array(h[0]) + np.array(h[1]) * (r + .001) if h[0] else np.array((x, yy, z0)); P_.append(p)
        P_ = np.array(P_); 
        for _ in range(6): P_ = P_ * .5 + (np.roll(P_, 1, 0) + np.roll(P_, -1, 0)) * .25
        P_ = np.array([H.out(p, r * .9, H.all)[0] for p in P_]); W_ = lambda m: 1
        if beads: V_, F_ = sphere(r, 12, 8); L_ = np.r_[0, np.cumsum(norm(np.roll(P_, -1, 0) - P_))]; Q_ = np.vstack([P_, P_[:1]]); [solid(T, (V_, F_), color, 1, 'gloss', at=[np.interp(s, L_, Q_[:, j]) for j in range(3)]) for s in np.arange(0, L_[-1], r * 2.02)]
        else: solid(T, pipe([tuple(p) for p in P_] + [tuple(P_[0]), tuple(P_[1])], r, 8, False), color, 1, kind)
        if pend: pend(T, H, P_[0])
    return go
def ring(u0, u1, r, color, kind='cloth', bone=('arm', 'fore'), puffy=0.): # 手臂上的環：護腕、臂圈；u 是離肩膀多遠
    def go(T):
        for s in (-1, 1):
            j = (3 if s < 0 else 5) + (u0 + .2 > .45); m = np.linspace(0, 1, 9); prof = [(r + puffy * sin(pi * t) + (0 if 0 < t < 1 else -.004), .2 + u0 + (u1 - u0) * t) for t in m]; n = 26; V_ = [(x * s, 1.285 + q * cos(a), .012 + q * sin(a)) for q, x in prof for a in np.linspace(0, TAU, n + 1)[:-1]]; solid(T, (V_, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(8) for k in range(n)]), color, j, kind)
    return go
