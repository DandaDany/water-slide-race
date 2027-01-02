# 十五位選手。用法：blender -b --factory-startup -P cast.py -- 工作資料夾(放 human.npz) [名字,名字]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from body import *
import hair
from people import PEOPLE
KIND = dict(skin=0, hair=1, cloth=2, gloss=3, metal=4, rubber=5, felt=6); SH = {a: float(b) for a, b in __import__('re').findall(r"id: '(\w+)'.*?sh: ([\d.]+)", open(os.path.dirname(os.path.abspath(__file__)) + '/../../docs/cast.js').read())} # 肩寬要跟遊戲骨架一樣
PAT = ['plain', 'stripes', 'dots', 'side', 'racer', 'flower']
Nz = np.random.default_rng(4).random((32, 32, 32))
def noise(p, k): # 平滑的亂數，0 到 1
    q = np.asarray(p) * k; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); g = lambda a, b, c: Nz[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32]; x, y, z = f[..., 0], f[..., 1], f[..., 2]
    return ((g(0, 0, 0) * (1 - x) + g(1, 0, 0) * x) * (1 - y) + (g(0, 1, 0) * (1 - x) + g(1, 1, 0) * x) * y) * (1 - z) + ((g(0, 0, 1) * (1 - x) + g(1, 0, 1) * x) * (1 - y) + (g(0, 1, 1) * (1 - x) + g(1, 1, 1) * x) * y) * z
near = lambda p, c, r: np.exp(-(((p - np.array(c)) / r) ** 2).sum(-1))

def tone(c, p, sex): # 膚色：關節、臉頰偏紅，曬痕偏白；頭和身體用同一個公式，脖子才不會有接縫
    k = lin(c['skin']); a = np.abs(p); a = np.stack([a[..., 0], p[..., 1], p[..., 2]], -1); red = k * [1.02, .6, .52] + [.02, 0, 0]; pale = k * .8 + np.array([1, .9, .82]) * .2; q = mix(np.broadcast_to(k, p.shape), pale, .3 * noise(p, 21)); q = q * (1 - .1 * noise(p, 60))[..., None]
    r = sum(near(a, *s) * f for s, f in [(((.45, 1.26, .03), .05), .5), (((.104, .47, -.05), .055), .6), (((.8, 1.3, -.01), .05), .6), (((.115, .02, -.12), .05), .6), (((.1, .04, .07), .05), .5), (((.21, 1.33, 0), .07), .35)]); q = mix(q, red, np.clip(r, 0, .7))
    if sex < .5 and not c.get('kid'): d = np.hypot(a[..., 0] - .098, p[..., 1] - 1.19); q = mix(q, k * [.55, .34, .3], step(.0135, .0105, d) * (p[..., 2] < -.04) * .8)
    if 'tan' in c: q = mix(q, pale * .55 + np.array([1, .86, .76]) * .45, c['tan'](a) * .8)
    return q

class Parts: # 收集一件一件的東西，最後合成一個網格
    def __init__(s): s.v, s.n, s.c, s.m, s.w, s.uv, s.t, s.k = [], [], [], [], [], [], [], 0
    def add(s, v, tri, col, w, kind='skin', n=None, uv=None, edge=None, pat=0, tex=False, ao=None):
        v = np.asarray(v, float); tri = np.asarray(tri, int); N = len(v); used = np.unique(tri); re = np.full(N, -1); re[used] = np.arange(len(used)); n = tnormals(v, tri) if n is None else n; col = np.broadcast_to(col, (N, 3)); W = np.zeros((N, 12)) if np.isscalar(w) else w
        if np.isscalar(w): W[:, w] = 1
        m = np.zeros((N, 4)); m[:, 0] = KIND[kind]; m[:, 1] = pat; m[:, 2] = 1 if ao is None else ao; m[:, 3] = 0 if edge is None else np.clip(np.round(np.clip(.5 + edge * 14, 0, 1) * 255), 1, 255)
        a = np.full((N, 1), 0. if tex else 1.); s.v.append(v[used]); s.n.append(n[used]); s.c.append(np.c_[col, a][used]); s.m.append(m[used]); s.w.append(W[used]); s.uv.append((np.zeros((N, 2)) if uv is None else uv)[used]); s.t.append(re[tri] + s.k); s.k += len(used)

def weld(v, tri, tuv): # 同一點但貼圖座標不同（接縫）要拆開
    key = np.round(np.c_[tri.ravel(), tuv.reshape(-1, 2) * 8192]).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return tri.ravel()[i], tuv.reshape(-1, 2)[i], inv.reshape(-1, 3)

# ───────── 泳裝：剪裁線是一個函式，負的在布裡面；邊緣由遊戲的著色器裁，才會俐落 ─────────
def cutter(q, G):
    low = {'trunks': .66, 'short': .74, 'singlet': .7, 'knee': .5}.get(q['type'], 0); wl = q.get('waist', .955)
    def top(p): a = np.abs(p[..., 0]); y, z = p[..., 1], p[..., 2]; t = np.where(z < 0, 1.245 - .05 * step(.085, 0, a), 1.24 - .12 * step(.1, 0, a)); return np.maximum(np.minimum(y - t, np.abs(a - .105) - .0112), a - .165 - .03 * step(1.2, 1.1, y))
    def hem(p): a = np.abs(p[..., 0]); return low - p[..., 1] if low else .785 + .085 * step(.05, .16, a) - p[..., 1]
    return {'one': lambda p: np.maximum(top(p), hem(p)), 'singlet': lambda p: np.maximum(top(p), hem(p))}.get(q['type'], lambda p: np.maximum(p[..., 1] - wl + .01 * step(-.02, .05, p[..., 2]), hem(p)))
def suit(P, c, q, C, v, n, w, G, off=.0055):
    cut = q['cut'] if 'cut' in q else cutter(q, G); e = cut(C); tri = TRI[(e[TRI].min(1) < .016) & (np.abs(C[TRI][:, :, 0]).max(1) < q.get('reach', .4))]; loose = q['type'] in ('trunks', 'short', 'knee'); ids = np.unique(tri); inn = np.zeros(len(v), bool); inn[ids] = True; ed = FE[inn[FE].all(1)]; deg = np.maximum(np.bincount(ed[:, 0], minlength=len(v)), 1)[:, None]
    o = np.full(len(v), off) + q.get('thick', 0); u = v + n * o[:, None]
    if loose: lo = {'trunks': .66, 'short': .74, 'knee': .5}[q['type']]; f = step(.88, lo, C[:, 1]); u += unit(n * [1, 0, 1]) * (f * q.get('flare', .016) * (.75 + .5 * noise(C * [1, .25, 1], 24)))[:, None]
    u = relax(u, 9 if loose else 5, .5, e=ed, deg=deg); d = ((u - v) * n).sum(1); u += n * np.maximum(off * .7 - d, 0)[:, None]; nn = tnormals(u, tri)
    P.add(u, tri, lin(q['color']), w, 'cloth', nn, edge=e, pat=PAT.index(q.get('pattern', 'plain')) + (8 if loose else 0)); return e

def eyes(P, c, C, v, G, face): # 眼球：虹膜畫在頭部貼圖的角落
    f = G.sex; e = np.array([.0315, 1.506 * (1 - f) + 1.4684 * f, -.1166]); r = .01155; n, m = 18, 12
    for s in (-1, 1):
        o = e * [s, 1, 1]; i = np.nonzero(norm(C[:NV] - o) < .022)[0]; A = C[:NV][i] - o; M_, *_ = np.linalg.lstsq(np.c_[A, np.ones(len(i))], v[:NV][i], rcond=None); k = (abs(np.linalg.det(M_[:3])) ** (1 / 3)); ctr = M_[3]
        th = np.linspace(0, pi, m + 1); ph = np.linspace(0, TAU, n + 1); p = np.array([[sin(a) * cos(b), sin(a) * sin(b), -cos(a)] for a in th for b in ph]); look = np.array([-.04 * s, .0]); t = np.array([q for a in range(m * 2 // 3) for b in range(n) for q in ((a * (n + 1) + b, a * (n + 1) + b + 1, (a + 1) * (n + 1) + b + 1), (a * (n + 1) + b, (a + 1) * (n + 1) + b + 1, (a + 1) * (n + 1) + b))])
        ang = np.repeat(th, n + 1) / 1.9; uv = (EYE + np.c_[np.tile(np.cos(ph), m + 1), np.tile(np.sin(ph), m + 1)] * (np.minimum(ang, 1) * EYE_R)[:, None] + look * EYE_R * .3 * 0) / 2
        v2 = ctr + p * r * k * c.get('eyeball', 1.); N2 = p.copy(); tr = t if (np.cross(v2[t[5, 1]] - v2[t[5, 0]], v2[t[5, 2]] - v2[t[5, 0]]) @ N2[t[5, 0]]) > 0 else t[:, ::-1]; P.add(v2, tr, (1, 1, 1), 2, 'gloss', N2, uv=uv, tex=True)
EYE, EYE_R = np.array([.91, .52]), .07 # 在頭部貼圖裡的位置（0 到 1）

# ───────── 臉：在標準臉的座標上畫，換臉型也會跟著走 ─────────
SIZE = 512
def raster(C): # 貼圖的每一點對到標準臉上的哪裡
    m = (TT[:, 0] == 0) & (TT[:, 1] == 0); pos = np.full((SIZE, SIZE, 3), np.nan)
    for t, u in zip(TRI[m], TUV[m]):
        q = u * 2 * SIZE - .5; x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int); X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, SIZE - 1) + 1), np.arange(max(y0, 0), min(y1, SIZE - 1) + 1)); d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
        if abs(d) < 1e-9: continue
        a = ((q[1, 1] - q[2, 1]) * (X - q[2, 0]) + (q[2, 0] - q[1, 0]) * (Y - q[2, 1])) / d; b = ((q[2, 1] - q[0, 1]) * (X - q[2, 0]) + (q[0, 0] - q[2, 0]) * (Y - q[2, 1])) / d; g = 1 - a - b; k = (a > -.02) & (b > -.02) & (g > -.02); pos[Y[k], X[k]] = (a[..., None] * C[t[0]] + b[..., None] * C[t[1]] + g[..., None] * C[t[2]])[k]
    for _ in range(8): # 邊緣往外補幾個像素
        h = np.isnan(pos[..., 0])
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): q = np.roll(pos, (dy, dx), (0, 1)); z = h & ~np.isnan(q[..., 0]); pos[z] = q[z]; h &= ~z
    return pos
def paint(c, C, G):
    p = raster(C); void = np.isnan(p[..., 0]); p = np.nan_to_num(p, nan=1.3); f = G.sex; p[..., 0] = np.abs(p[..., 0]); q = p.copy(); dy = 1.506 - (1.506 * (1 - f) + 1.4684 * f); q[..., 1] += dy # q：眼睛高度對齊的臉部座標
    x, y, z = q[..., 0], q[..., 1], q[..., 2]; k = lin(c['skin']); dark = k * [.52, .34, .3]; a = tone(c, p, f); red = k * [1.05, .55, .48] + [.03, 0, 0]
    a = mix(a, red, np.clip(near(q, (.05, 1.465, -.1), .028) * .55 * c.get('blush', 1) + near(q, (0, 1.463, -.15), .018) * .5 + near(q, (.083, 1.49, -.03), .03) * .5, 0, .75)) # 臉頰、鼻頭、耳朵
    a = mix(a, k * [.8, .66, .64], np.clip(near(q, (.033, 1.5, -.125), (.028, .016, .03)) * .5, 0, 1)) # 眼窩
    a = mix(a, dark, step(.0045, .002, np.hypot((x - .0315) / 1.9, y - 1.5125 + np.abs(x - .031) * .16)) * step(-.1, -.11, z) * (.5 if f < .5 else .95)) # 睫毛根
    my = 1.438; lip = lin(c['lip']) if 'lip' in c else mix(k, lin('#b4584e'), .42); a = mix(a, lip, step(1.15, .8, np.hypot(x / .0265, (y - my + .001) / np.where(y > my, .0085 - .1 * np.maximum(x - .006, 0), .0115 - .12 * np.maximum(x - .004, 0)).clip(.002))) * (z < -.1) * .9); a = mix(a, dark * .5, step(.0016, .0005, np.abs(y - my + .0015)) * step(.029, .02, x) * (z < -.1) * .8)
    hair = lin(c['hair']); st = .5 + .5 * np.sin(x * 2300 + y * 900 + noise(q, 300) * 6); B = {'t': 1, 'a': 0, 'y': 0, **c.get('brow', {})}; u = np.clip((x - .012) / .042, 0, 1); by = 1.5265 + B['y'] + .0065 * np.sin(u * 2.5) + B['a'] * .012 * (u - .4); th = (.0052 if f < .5 else .0034) * B['t'] * (1 - .6 * u); a = mix(a, lin(c.get('browc', c['hair'])) * .8, step(1.25, .5, np.abs(y - by) / th + np.clip((.014 - x) / .006, 0, 2) + np.clip((x - .052) / .006, 0, 2)) * (.55 + .45 * st) * (z < -.06))
    if c.get('stubble'): m = step(1.475, 1.45, y - .05 * step(.045, .07, x)) * step(1.365, 1.395, y) * step(-.02, -.05, z); m = np.maximum(m * (1 - near(q, (0, 1.438, -.14), (.03, .012, .05)) * .9), 0); a = mix(a, mix(k, hair, .6), m * c['stubble'] * (.6 + .4 * noise(q, 500)))
    if c.get('freckles'): a = mix(a, lin('#a8562c'), (noise(q, 210) > .74) * near(q, (.03, 1.475, -.12), (.035, .02, .05)) * .55)
    if c.get('age'): g = c['age']; line = lambda d, w: step(w, 0, np.abs(d)); cr = line(x - .024 - (1.467 - y) * .42, .0018) * step(1.43, 1.44, y) * step(1.472, 1.46, y) + sum(line(y - 1.553 - i * .0105 - .003 * np.cos(x * 60), .0013) * step(.05, .03, x) for i in range(3)) + sum(line(y - 1.505 - (x - .05) * s, .001) * step(.05, .053, x) * step(.068, .06, x) for s in (-.35, 0, .4)) + line(y - 1.489 + .2 * (.033 - x), .0014) * step(.045, .038, x) * step(.014, .02, x); a = mix(a, k * [.62, .44, .4], np.clip(cr * (z < -.05), 0, 1) * .6 * g); a = mix(a, k * [.68, .5, .42], (noise(q, 95) > .8) * .35 * g)
    if 'line' in c: a = mix(a, mix(k * .75, hair, .82), c['line'](q) * (.72 + .28 * st)) # 髮根
    if 'face_paint' in c: a = c['face_paint'](a, q)
    a[void] = k
    U, V_ = np.meshgrid((np.arange(SIZE) + .5) / SIZE, (np.arange(SIZE) + .5) / SIZE); r = np.hypot(U - EYE[0], V_ - EYE[1]) / EYE_R; t = np.arctan2(V_ - EYE[1], U - EYE[0]); iris = lin(c['eye']); e = mix(np.broadcast_to([.86, .83, .8], a.shape), np.array([.75, .5, .46]), step(.62, 1, r) * .6); s = .5 + .5 * np.sin(t * 31 + np.sin(t * 9) * 2); ir = .41 * c.get('iris', 1); e = mix(e, iris[None, None] * (.9 + 1.1 * s[..., None]), step(ir + .03, ir - .02, r)); e = mix(e, iris * .15, step(ir - .09, ir, r) * step(ir + .05, ir, r)); e = mix(e, np.array([.004, .004, .005]), step(ir * .5, ir * .42, r)); e = mix(e, np.array([1, 1, 1.]), step(.09, .05, np.hypot(U - EYE[0] + EYE_R * .17, V_ - EYE[1] - EYE_R * .2) / EYE_R)); m = r < 1.06; a[m] = e[m]
    return np.clip(a, 0, 1)

# ───────── 一個人 ─────────
def build(name):
    c = PEOPLE[name]; c['body']['sh'] = SH[name]; C0, v0, w0, G = figure(c); n0 = normals(v0); C, v = fine(C0), fine(v0, n0); w = fine(w0); w /= w.sum(1, keepdims=True); n = tnormals(v); P = Parts(); np.random.seed(7)
    hide = np.full(len(v), 9.)
    for q in c['swim']: hide = np.minimum(hide, suit(P, c, q, C, v, n, w, G))
    keep = ~(hide[TRI] < -.02).all(1); ids, uv, tri = weld(v, TRI[keep], TUV[keep]); head = (TT[keep][:, 0] == 0) & (TT[keep][:, 1] % 2 == 0); hv = np.zeros(len(ids), bool); hv[tri[head]] = True; inner = np.zeros(len(ids), bool); inner[tri[(TT[keep][:, 0] == 1) & (TT[keep][:, 1] % 2 == 0)]] = True
    col = tone(c, C, G.sex)[ids]; col[inner & ~hv] = lin('#3a0f12')
    for flag in (True, False): t = tri[head == flag]; P.add(v[ids], t, col, w[ids], 'skin', n[ids], uv=uv, tex=flag)
    eyes(P, c, C, v, G, None); T = dict(P=P, c=c, C=C, v=v, n=n, w=w, G=G, tri=TRI)
    for f in c.get('extra', []): f(T)
    V3, N3, T3 = np.concatenate(P.v), np.concatenate(P.n), np.concatenate(P.t); M3 = np.concatenate(P.m); ed = M3[:, 3]; solid = ~((ed[T3] > 0).all(1) & (ed[T3] > 131).any(1)); bvh = BVHTree.FromPolygons(V3.tolist(), T3[solid].tolist()); M3[:, 2] *= shade(bvh, V3, N3)
    W3 = np.concatenate(P.w); ix = np.argsort(-W3, 1)[:, :4]; ww = np.take_along_axis(W3, ix, 1); ww = ww / ww.sum(1, keepdims=True); q = np.floor(ww * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    C3 = np.concatenate(P.c); C3[:, :3] = np.clip(C3[:, :3], 0, 1) ** (1 / 2.2); np.savez(f'{W}/who-{name}.npz', pos=V3, nor=N3, col=np.round(C3 * 255).astype(np.uint8), mat=np.round(np.c_[M3[:, :2], M3[:, 2] * 255, M3[:, 3]]).astype(np.uint8), bone=ix.astype(np.uint8), weight=q.astype(np.uint8), uv=np.concatenate(P.uv), idx=T3, face=np.round(np.clip(paint(c, C, G), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)[::-1])
    print('WHO', name, '頂點', len(V3), '三角形', len(T3), flush=True)
if __name__ == '__main__':
    for n in (ARGS[1].split(',') if len(ARGS) > 1 else PEOPLE): build(n)
