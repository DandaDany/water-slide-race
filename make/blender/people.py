# 十五位選手：男女老少、高矮胖瘦。身高在 docs/cast.js；這裡是體型、臉、泳裝、頭髮和配件
from hair import *
def hairline(front=1.578, side=1.49, nape=1.425, soft=.005, ragged=.006): # 髮際線：從額頭、鬢角、耳朵上面到後頸
    def go(q): x, y, z = np.abs(q[..., 0]), q[..., 1], q[..., 2]; t = np.interp(z, [-.13, -.085, -.07, -.058, -.05, -.044, -.02, -.01, .01, .06], [front, front - .012, 1.54, side, side, 1.516, 1.518, 1.49, 1.45, nape]) + ragged * (np.sin(x * 900 + y * 300) * .5 + np.sin(z * 1300)) * .5; return step(-soft, soft, y - t)
    return go
def fade(line, lo, hi, k=.55): return lambda q: line(q) * np.maximum(step(lo, hi, q[..., 1]), k * step(lo - .06, hi, q[..., 1])) # 兩側推短
none = lambda q: np.zeros(q.shape[:-1])
# ── 臉型的零件
JAW = lambda k=1: [((.055, 1.425, -.055), .032, .007 * k, 0, 0), ((0, 1.395, -.125), .022, 0, -.003 * k, -.005 * k)]
NOSE = lambda k: [((0, 1.462, -.142), (.02, .02, .028), k)]
CHUB = lambda k=1: [((.052, 1.447, -.08), .03, .008 * k, -.002 * k, -.005 * k), ((0, 1.378, -.07), (.045, .025, .04), 0, -.011 * k, -.008 * k), ((.04, 1.41, -.09), .025, .006 * k, -.003 * k, -.002 * k)]
SAG = lambda k=1: [((.046, 1.418, -.085), .02, .004 * k, -.007 * k, -.001), ((.033, 1.487, -.125), (.018, .007, .02), 0, -.001, -.0025 * k), ((.1, 1.47, -.03), .02, .002, -.006 * k, 0), ((.05, 1.455, -.1), .016, -.003 * k, 0, .003 * k)]
LEAN = lambda k=1: [((.052, 1.45, -.085), .026, -.005 * k, 0, .003 * k), ((.055, 1.472, -.085), .016, .003 * k, 0, 0)]
CHILD = [((.05, 1.445, -.085), .032, .007, .001, -.004), ((0, 1.462, -.142), (.02, .022, .03), .72), ((0, 1.392, -.12), .03, 0, .007, .006), ((.058, 1.42, -.05), .03, -.007, .003, 0), ((0, 1.56, -.11), (.07, .04, .04), 0, .003, -.006), ((0, 1.52, -.14), (.02, .025, .02), 0, 0, .004)]
# ── 衣服
def rash(sleeve, color, neck=1.371, hem=.9, **k): return dict(type='rash', color=color, reach=sleeve + .05, cut=lambda p: np.maximum.reduce([p[..., 1] - neck, np.abs(p[..., 0]) - sleeve, hem - p[..., 1]]), **k)
def skirt(y0, y1, color, trim, flare=.055, waves=13): # 泳裙：跟著腰圍長出來，前面跟大腿、後面跟屁股
    def go(T):
        H = Head(T); n = 72; A = np.linspace(0, TAU, n + 1)[:-1]; R = []
        for i, a in enumerate(A): d = np.array([np.sin(a), 0, -np.cos(a)]); hs = [H.all.ray_cast(Vector(np.array([0, y, .01]) + d * .6), Vector(-d)) for y in (y0, (y0 + y1) / 2, y1 + .02)]; R.append([.6 - h[3] if h[0] else .1 for h in hs])
        R = np.array(R); R = np.array([np.convolve(np.r_[R[-4:, j], R[:, j], R[:4, j]], np.ones(9) / 9, 'valid') for j in range(3)]).T; V_, C_, W_ = [], [], []; TS = [0, .08, .081, .24, .4, .55, .7, .86, .861, 1]; m = len(TS)
        for j, t in enumerate(TS):
            for i, a in enumerate(A): r_ = max(np.interp(t, [0, .5, 1], R[i]), R[i][0] * .98) + .009 + flare * t ** 1.2 + .009 * t * np.sin(a * waves + np.sin(a * 3)); x, z = np.sin(a) * r_, .01 - np.cos(a) * r_; V_.append((x, y0 + (y1 - y0) * t, z)); C_.append(lin(trim) if t > .8605 or t < .0805 else lin(color)); f = .8 * step(.06, -.06, z) * (.25 + .75 * t); q = np.zeros(12); q[0] = 1 - f; l = step(-.07, .07, x); q[7] = f * (1 - l); q[9] = f * l; W_.append(q)
        solid(T, (V_, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)]), np.array(C_), kind='felt', w=np.array(W_))
    return go
def straw(T): # 草帽
    H = Head(T); n = 72; P_ = [(0, .115), (.04, .114), (.075, .104), (.092, .08), (.0995, .0405), (.1, .04), (.104, .012), (.1045, .0115), (.112, .002), (.14, -.004), (.18, -.006), (.215, .0), (.232, .012), (.236, .008), (.215, -.008), (.17, -.014), (.108, -.008), (.096, .0)]; V_, F_ = lathe(P_, n); V_ = np.array(V_); V_[:, 1] += .0 + .9 * V_[:, 0] ** 2 * (np.hypot(V_[:, 0], V_[:, 2]) > .12); rr = np.hypot(V_[:, 0], V_[:, 2]); a = np.arctan2(V_[:, 2], V_[:, 0]); i = np.repeat(np.arange(len(P_)), n); c = mix(np.tile(lin('#e9c676'), (len(V_), 1)), np.tile(lin('#a9782e'), (len(V_), 1)), ((np.arange(len(V_)) % 2 + i) % 2) * .45); c[(i >= 5) & (i <= 6)] = lin('#c8392f'); V_[:, [0, 2]] *= [1.0, 1.12]; solid(T, (V_, F_), c, at=H.p(0, 1.562, -.035), rot=(-.13, 0, 0), s=H.k, kind='felt')
def whistle(T, H, p): V_, F_ = lathe([(0, -.009), (.009, -.009), (.01, -.006), (.01, .006), (.009, .009), (0, .009)], 20); solid(T, (V_, F_), '#ff5a1f', 1, 'gloss', at=p + [0, -.012, -.006], rot=(0, 0, pi / 2)); solid(T, box(.014, .008, .01), '#ff5a1f', 1, 'gloss', at=p + [.011, -.006, -.006])
def medal(T, H, p): V_, F_ = lathe([(0, -.002), (.019, -.002), (.021, 0), (.019, .002), (0, .002)], 28); solid(T, (V_, F_), '#ffc93a', 1, 'metal', at=p + [0, -.021, -.004], rot=(pi / 2, 0, 0))
def hoops(T): H = Head(T); [solid(T, torus(.02 * H.k, .0018, 26, 8), '#ffd062', at=H.p(s * .084, 1.447, -.034), rot=(0, 0, pi / 2), kind='metal') for s in (-1, 1)]
def pearls(T): H = Head(T); [solid(T, sphere(.0062, 12, 8), '#fff6ea', at=H.p(s * .0835, 1.464, -.036), kind='gloss') for s in (-1, 1)]
def cap(color, paint=None, off=.0065, front=1.572): return lambda T: shell(T, lambda q: np.interp(q[:, 2], [-.13, -.07, -.045, -.01, .05], [front, 1.535, 1.512, 1.49, 1.455]) - q[:, 1], lambda q: np.where((abs(q[:, 0]) > .07) & (q[:, 1] < 1.52), off * 1.6, off), color, 'rubber', 7, paint=paint)
def garden(T): # 阿嬤的花花泳帽
    H = Head(T); cs = ['#ffffff', '#ffe04d', '#ff5f93', '#8fe3ff']
    for i, d in enumerate(dirs(74, lambda d: d[1] > -.12 and not (d[2] < -.55 and d[1] < .42))):
        h = H.b.ray_cast(Vector(H.o + d * .4), Vector(-d)); p = np.array(h[0]) + np.array(h[1]) * .009; flower(T, H, (p,), cs[i % 4], .021, h[1])
def mask(T): # 鯊魚摔角面罩：眼睛和嘴巴挖洞，洞邊一圈白牙
    eye = lambda q: 1 - np.hypot((abs(q[:, 0]) - .034) / .0225, (q[:, 1] - 1.507 - (abs(q[:, 0]) - .03) * .25) / .0135); mo = lambda q: 1 - np.hypot(q[:, 0] / .034, (q[:, 1] - 1.434) / .021); fr = lambda q: q[:, 2] < -.05
    def paint(q, c): w_ = lin('#f3f7f7'); ey, m = eye(q), mo(q); c[(ey > -.75) & fr(q)] = w_; c[(m > -.55) & fr(q)] = w_; c[(q[:, 1] < 1.43 + .012 * np.sin(abs(q[:, 0]) * 150)) & (q[:, 2] < .0)] = w_; return c
    shell(T, lambda q: np.maximum.reduce([np.where(fr(q), eye(q) * .016, -.05), np.where(fr(q), mo(q) * .024, -.05), 1.39 - q[:, 1]]), lambda q: np.full(len(q), .0045), '#16809f', 'cloth', 3, paint=paint); H = Head(T)
    o = [(.000, -.02, .0), (.0, .045, .05), (.0, .09, .085), (.0, .075, .095), (.0, .03, .1), (.0, -.03, .085)]; V_ = [(s * .009 * (1 if i in (0, 5) else .45 if i in (1, 4) else .1), y, z) for s in (-1, 1) for i, (_, y, z) in enumerate(o)]; F_ = [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6) for i in range(6)]; solid(T, (V_, F_), '#16809f', at=H.p(0, 1.592, -.055), s=H.k * 1.05, kind='cloth', smooth_=False) # 背鰭
    for i in range(11): # 嘴邊的尖牙
        a = pi * (i / 10) * 1.0; x, y = .0335 * cos(a), 1.437 + .0195 * sin(a); h = H.b.ray_cast(Vector(H.p(x, y, -.4)), Vector((0, 0, 1))); p = np.array(h[0]) + np.array(h[1]) * .0065; d = unit(np.array([-cos(a) * .6, -1., 0])); q = np.cross(d, h[1]); solid(T, ([tuple(p + q * .0042), tuple(p - q * .0042), tuple(p + d * .0125), tuple(p + np.array(h[1]) * .003)], [(0, 1, 2), (0, 2, 3), (1, 3, 2), (0, 3, 1)]), '#ffffff', kind='gloss', smooth_=False)
def paint_zinc(a, q): m = step(1.15, .8, np.hypot(q[..., 0] / .012, (q[..., 1] - 1.484) / .024)) * (q[..., 2] < -.12) + step(1.1, .8, np.hypot((q[..., 0] - .047) / .013, (q[..., 1] - 1.474 - (q[..., 0] - .047) * .4) / .0038)) * (q[..., 2] < -.06); return mix(a, lin('#f4f8fb'), np.clip(m, 0, 1) * .92)
def paint_red(a, q): return mix(a, lin('#d8492f'), near(q, (0, 1.46, -.15), .016) * .35 + near(q, (.05, 1.468, -.1), .022) * .25)
near = lambda p, c, r: np.exp(-(((p - np.array(c)) / r) ** 2).sum(-1))
vest = lambda a: np.where(a[..., 1] > .96, np.where(a[..., 1] < 1.24, a[..., 0] < .16, (a[..., 0] > .055) & (a[..., 0] < .125)), 0) * (a[..., 1] < 1.37) * (a[..., 0] < .18)
full, front = hairline(), lambda q, m: np.array([q[0] * 3, -.5, .8])
back_ = lambda q, m: np.array([q[0] * 1.5, -.35, 1.])
crown = lambda y=1.6, z=.0: (lambda q, m: np.array([q[0], (q[1] - y) * .6 - .03, q[2] - z]) * 12) # 從髮旋往四面八方

PEOPLE = {
    # 救生員：高、倒三角、平頭
    'hai': dict(skin='#bd7644', hair='#1d1512', eye='#6a452a', stubble=.45, line=fade(hairline(1.575), 1.53, 1.56), brow=dict(t=1.25), face=JAW(1.1), body=dict(cut=1.45, bicep=1.1, delt=1.9, pec=1., lat=1.1, trap=.5, arm=1.16, waist=.9, calf=.92, smile=1, open=.8), swim=[dict(type='short', color='#e5322d')], face_paint=paint_zinc,
        extra=[teeth, spikes('#1d1512', 1.622, lambda q: q[1] > 1.553 and q[2] > -.118 and abs(q[0]) < .078), necklace(1.13, .0022, '#ffd23a', 'cloth', pend=whistle)]),
    # 衝浪：結實勻稱、長馬尾
    'xia': dict(skin='#c98752', hair='#4a2917', eye='#5a3a20', lip='#c4544f', freckles=1, line=hairline(1.582), face=LEAN(.5), body=dict(sex=1, cut=1.2, delt=1.35, lat=.3, smile=1.1, open=.55), swim=[dict(type='one', color='#12b5b0', pattern='stripes')],
        extra=[teeth, ponytail((0, 1.572, .045), '#5a321b', .36, 95, tip='#b9783c', curl=.006), shades(1.578, .024, .55, '#ff8a4a', '#fff4e2')]),
    # 拉車大熊：又高又胖、大鬍子、草帽
    'bear': dict(skin='#e6a276', hair='#5f351b', eye='#4b6b45', line=hairline(1.57), brow=dict(t=1.5), blush=1.5, stubble=.95, face=NOSE(1.22) + CHUB(1.5) + JAW(.8), body=dict(cut=.45, soft=.35, belly=1.55, waist=1.42, chest=1.2, deep=1.38, hips=1.28, arm=1.5, fore=1.35, thigh=1.38, calf=1.22, neck=1.3, pec=.9, trap=.8, hand=1.12, foot=1.08, smile=1, open=.7), swim=[dict(type='trunks', color='#1c7fd0', pattern='flower')],
        extra=[teeth, beard('#6b3d20', .062, tip='#9a6233'), moustache('#6b3d20', [(.003, 1.4475, -.146), (.022, 1.444, -.141), (.04, 1.43, -.124)], [.007, .007, .002]), fall('#5f351b', lambda q: .035, back_, n=380, keep=lambda q: q[1] < 1.56), straw]),
    # 練腿女王：黑皮膚、兩顆澎澎頭
    'lily': dict(skin='#6e3d22', hair='#17100d', eye='#3a2415', lip='#a33a4a', line=hairline(1.58, ragged=.003), face=[((0, 1.462, -.142), (.022, .016, .026), 1.14), ((0, 1.436, -.135), (.03, .014, .02), 1.14)], body=dict(sex=1, cut=1.3, thigh=1.3, calf=1.2, glute=1., quad=1.1, hips=1.12, arm=1.1, delt=1.3, smile=.9, open=.9), swim=[dict(type='one', color='#ff5f7e', pattern='dots')], tie='#ffd84d',
        extra=[teeth, puff((.068, 1.622, -.005), .068, '#241812'), hoops, ring(.44, .49, .034, '#ffd84d', puffy=.004)]),
    # 老派阿公：乾瘦有筋、翹鬍子、條紋連身泳衣
    'grandpa': dict(skin='#d49570', hair='#e6e8ea', eye='#6a6f70', browc='#dfe2e4', age=1, line=lambda q: hairline(1.9)(q) * 0 + hairline(1.7, 1.5)(q) * step(1.545, 1.53, q[..., 1]) * .6, brow=dict(t=1.7), face=NOSE(1.25) + SAG(1.1) + LEAN(1.3), body=dict(cut=1.45, arm=.84, fore=.9, thigh=.84, calf=.86, chest=.94, deep=.92, waist=.96, delt=.5, pec=-.3, lat=-.3, trap=-.4, neck=.9, belly=.12, smile=1.2), swim=[dict(type='singlet', color='#1f2f6e', pattern='stripes')],
        extra=[fall('#eceef0', lambda q: .026, back_, n=620, keep=lambda q: q[1] < 1.55), moustache('#f2f3f4', [(.002, 1.4485, -.147), (.018, 1.4465, -.144), (.036, 1.441, -.128), (.052, 1.447, -.113), (.056, 1.461, -.109), (.05, 1.467, -.112)], [.006, .0075, .0055, .0035, .0025, .0015], 60), ring(.44, .5, .03, '#8a5a34', puffy=.003)]),
    # 金剛阿嬤：矮胖、花花泳帽、泳裙
    'grandma': dict(skin='#e5b08a', hair='#cfcbd0', eye='#5a4638', browc='#a79fa3', lip='#d8324e', age=.9, blush=1.5, line=none, brow=dict(t=1.3), face=NOSE(1.15) + SAG(.9) + CHUB(1.2), body=dict(sex=1, cut=.4, soft=.45, belly=1.05, bust=.6, waist=1.5, chest=1.2, deep=1.25, hips=1.35, arm=1.65, fore=1.55, thigh=1.8, calf=1.6, foot=1.1, neck=1.2, head=1.1, smile=1.3), swim=[dict(type='one', color='#6b3fc0', pattern='flower')],
        extra=[cap('#ff8fbf'), garden, skirt(.93, .78, '#6b3fc0', '#ffd6ea', .05), necklace(1.25, .0068, '#fff6ea', beads=1, wide=.085), pearls]),
    # 金髮阿傑：精瘦腹肌、狼尾、背心曬痕
    'jay': dict(skin='#cc8452', hair='#e2b957', eye='#3f8fc8', browc='#9a7430', line=hairline(1.58, 1.47), tan=vest, face=JAW(.9) + LEAN(.8), body=dict(cut=1.75, arm=1.0, bicep=.5, waist=.84, chest=.97, delt=1.2, pec=.4, thigh=.94, smile=1, open=.5), swim=[dict(type='short', color='#a5d92a', pattern='flower')],
        extra=[teeth, fall('#dcb04e', lambda q: .075 if q[1] > 1.55 or q[2] < -.05 else .05, lambda q, m: np.array([q[0] * 3, .5 if q[2] < -.07 else -.2, 1.]), '#fff0b0', .012, .2, 620, .024, .004, 1.2), fall('#dcb04e', lambda q: .21, lambda q, m: np.array([q[0] * 2.5, -1, .35]), '#fff0b0', .012, .5, 620, .024, .008, .4, keep=lambda q: q[2] > -.02 and q[1] < 1.56), shell_band := (lambda T: shell(T, lambda q: abs(q[:, 1] - 1.558 + (q[:, 2] + .1) * .12) - .011, .0125, '#ff3d8b', 'cloth', 3)), ring(.45, .5, .031, '#ff3d8b', puffy=.003)]),
    # 泳將瑪雅：很高、修長、泳帽泳鏡
    'maya': dict(skin='#a5633a', hair='#17100d', eye='#4a2c18', lip='#a8484f', line=none, face=LEAN(1.1), body=dict(sex=1, cut=1.35, arm=.94, fore=.94, thigh=.92, calf=.95, waist=.9, hips=.92, delt=1.5, lat=1.1, bust=-.35, head=.95, smile=.7), swim=[dict(type='one', color='#16244f', pattern='racer')],
        extra=[cap('#ff7a1f', lambda q, c: np.where((abs(q[:, :1]) < .012), lin('#ffffff'), c)), goggles(1.506, '#5a7dff', '#101a2c', off=.017), necklace(1.2, .0017, pend=medal)]),
    # 鯊魚雷歐：最大隻、面罩
    'leo': dict(skin='#5a3019', hair='#12708f', eye='#3a2012', line=none, face=JAW(1.5), body=dict(cut=1.35, bicep=1.9, delt=2.6, pec=1.6, lat=1.7, trap=1., quad=1.5, arm=1.38, fore=1.3, chest=1.12, deep=1.18, waist=1.06, thigh=1.28, calf=1.22, neck=1.28, hand=1.12, foot=1.08, head=.97, smile=.3, open=1.3), swim=[dict(type='short', color='#12708f', pattern='side')],
        extra=[lambda T: teeth(T, 1), mask, ring(.42, .5, .041, '#f3f7f7', puffy=.003), necklace(1.2, .0055)]),
    # 鋼砲小艾：矮、壯、紅髮雙馬尾、雀斑
    'ai': dict(skin='#eeb08a', hair='#b23c14', eye='#3f9f6a', browc='#8f3312', lip='#d0545c', freckles=1, line=hairline(1.58), brow=dict(t=1.3, a=.6), face=CHUB(.5), body=dict(sex=1, cut=1.15, arm=1.28, fore=1.25, bicep=.7, delt=1.6, thigh=1.28, calf=1.22, waist=1.12, hips=1.1, chest=1.05, trap=.7, neck=1.12, head=1.1, smile=.4, open=1.2), swim=[dict(type='one', color='#ffc928', pattern='side')], tie='#ff5a4a',
        extra=[lambda T: teeth(T, 1), ponytail((.066, 1.565, .0), '#c2481b', .26, 62, tip='#ee8a3c', curl=.014, out=(0, .25, .25)), fall('#c2481b', lambda q: .05, lambda q, m: np.array([q[0] * 4 + .01, -1, -.2]), '#e37a34', .006, .2, 900, .018, 0, .6, keep=lambda q: q[2] < -.085 and q[1] > 1.57), ring(.44, .49, .034, '#ff5a4a', puffy=.004)]),
    # 竹竿阿博：超高超瘦、西瓜皮、眼鏡
    'bo': dict(skin='#dca67e', hair='#14100e', eye='#33200f', line=hairline(1.58), brow=dict(t=1.2, y=.003), face=LEAN(1.5) + NOSE(1.1), body=dict(cut=.95, soft=.35, arm=.62, fore=.68, thigh=.66, calf=.7, waist=.76, chest=.8, deep=.76, hips=.84, neck=.82, delt=-.4, pec=-1.1, lat=-1.4, trap=-1.2, bicep=-.5, glute=-.6, head=.97, foot=1.05, smile=1.2), swim=[dict(type='knee', color='#2e7d5b', pattern='stripes', flare=.03)],
        extra=[fall('#1b1512', lambda q: .03 + max(0, (q[1] - 1.532)) * 1.35, crown(1.6, -.005), '#33261e', .009, .25, 1100, .024, 0, .5, jitter=.08), shades(1.504, -.004, 0, frame='#20242c', r=(.0235, .0195), wire=.0022, glass=True)]),
    # 圓圓阿美：胖、笑得最開心、波浪短髮、泳裙
    'mei': dict(skin='#f0bd98', hair='#3a1f16', eye='#4a2f1c', lip='#e0405a', blush=1.9, line=hairline(1.582), face=CHUB(1.45) + NOSE(.9), body=dict(sex=1, cut=.3, soft=.5, belly=1.35, bust=1.15, waist=1.75, chest=1.3, deep=1.4, hips=1.72, arm=1.9, fore=1.6, thigh=2.05, calf=1.8, foot=1.15, neck=1.35, hand=1.1, glute=.5, head=1.04, smile=1.5, open=.9), swim=[dict(type='one', color='#e8453c', pattern='dots')],
        extra=[teeth, fall('#4a271b', lambda q: .13 + max(0, q[1] - 1.5) * .9, lambda q, m: np.array([np.sign(q[0] + .025) * .8, -.15, .9 if q[2] < -.04 else .2]) if q[1] > 1.545 else np.array([q[0] * 4, -1, 1.1 if q[2] < -.055 else 0]), '#8a5234', .013, .35, 1000, .028, .012, .5, keep=lambda q: not (q[2] < -.1 and q[1] < 1.58)), skirt(.95, .75, '#e8453c', '#ffffff', .06), lambda T: flower(T, Head(T), (.078, 1.545, -.055), '#ffffff', .03, (1, .25, -.5)), pearls]),
    # 啤酒肚阿叔：矮、四肢細、禿頭、小鬍子、金項鍊
    'uncle': dict(skin='#cf8f62', hair='#2a211d', eye='#3a2617', line=lambda q: hairline(1.7, 1.48)(q) * step(1.56, 1.54, q[..., 1]), stubble=.35, age=.35, face_paint=paint_red, brow=dict(t=1.5), face=NOSE(1.3) + CHUB(1.3), body=dict(cut=.6, soft=.3, belly=1.75, waist=1.3, chest=1.02, deep=1.12, hips=1.02, arm=.95, fore=.95, thigh=.9, calf=.86, neck=1.12, pec=.2, delt=.3, glute=-.6, head=1.06, smile=1.2, open=.3), swim=[dict(type='trunks', color='#f08a24', pattern='flower', waist=.93)],
        extra=[fall('#2a211d', lambda q: .03, back_, n=560, keep=lambda q: q[1] < 1.555), lambda T: comb_over(T), moustache('#2a211d', [(.002, 1.4485, -.147), (.016, 1.446, -.144), (.03, 1.438, -.132)], [.0055, .0055, .003], 40), necklace(1.17, .0042)]),
    # 小胖寶弟：小學生、水母衣、手臂圈
    'bao': dict(skin='#e6b086', hair='#1b1411', eye='#33200f', kid=1, blush=1.6, line=hairline(1.572), brow=dict(t=1.05, y=.003), face=CHILD + CHUB(1.0), body=dict(sex=.45, cut=.1, soft=.85, bust=-1, belly=.75, waist=1.35, hips=1.12, chest=.96, deep=1.06, arm=1.35, fore=1.25, thigh=1.35, calf=1.3, head=1.42, hand=1.1, foot=1.1, neck=1.05, delt=-.2, trap=-.6, lat=-.6, eyes=1.28, smile=1.3, open=.9), swim=[dict(type='knee', color='#1f3f8f', flare=.02), rash(.34, '#2f8fe0', pattern='stripes', thick=.003)],
        extra=[teeth, spikes('#1b1411', .019, lambda q: q[1] > 1.5 and full(q * [np.sign(q[0]) or 1, 1, 1]) > .4, 1500, .013, (0, .1, -.35), .3, flat_=False, flare=.7), ring(.1, .2, .058, '#ff8a1f', 'gloss', puffy=.022)]),
    # 小隻妮妮：最小、瘦、丸子頭、全身防曬泳衣
    'nini': dict(skin='#edb992', hair='#2a1812', eye='#4a2f1c', kid=1, blush=1.6, line=hairline(1.58), brow=dict(t=1, y=.003), face=CHILD, body=dict(sex=.55, cut=.1, soft=.85, bust=-1.3, waist=1.1, hips=.9, chest=.86, deep=.9, arm=.86, fore=.9, thigh=.84, calf=.9, head=1.46, hand=1.05, neck=.92, delt=-.5, trap=-.9, lat=-.9, glute=-.8, eyes=1.32, smile=1.4, open=.6), swim=[dict(type='knee', color='#7a4fd0'), rash(.66, '#ff7fb0', pattern='dots', thick=.003)], tie='#ffd84d',
        extra=[teeth, ponytail((.058, 1.592, .0), '#3a2118', .03, 10, tip='#6a4230'), lambda T: buns(T), fall('#3a2118', lambda q: .045, lambda q, m: np.array([q[0] * 3, -1, -.1]), '#5a3626', .007, .2, 1000, .018, 0, .6, keep=lambda q: q[2] < -.088 and q[1] > 1.57), goggles(1.585, '#ffb02a', '#ff4f8f', off=.017, up=1)]),
}
def comb_over(T): # 橫梳過禿頭的幾撮頭髮
    H = Head(T); K = Cards(T, H, '#2a211d')
    for i in range(13):
        z = -.11 + i * .0115; y = 1.545; pts, ns = [], []
        for t in np.linspace(-.95, .75, 9): d = np.array([np.sin(t) , np.cos(t), (z + .03) * 9]); p, n = H.ray(d); pts.append(p + n * .002); ns.append(n)
        K.strip(pts, .016 * H.k, ns, 3, root=.9, taper=.5)
    K.done()
def buns(T):
    H = Head(T); K = Cards(T, H, '#3a2118', '#5a3626')
    for s in (-1, 1):
        o = H.p(s * .064, 1.612, .0); V_, F_ = sphere(.026 * H.k, 20, 14); solid(T, (V_, F_), '#2c1912', at=o, kind='hair')
        for i in range(34): a = rng.uniform(0, TAU); ax_ = unit(np.array([s * .6, 1, .1]) + rng.normal(0, .25, 3)); u = unit(np.cross(ax_, [0, 0, 1])); w_ = np.cross(ax_, u); h = rng.uniform(-.8, .9); pts = [o + (ax_ * h + (u * np.cos(a + t) + w_ * np.sin(a + t)) * np.sqrt(1 - h * h)) * .029 * H.k for t in np.linspace(0, 2.4, 8)]; K.strip(pts, .016 * H.k, unit(np.array(pts) - o), rng.integers(0, 2), root=.9, taper=.7)
    K.done()
