# 道具和武器。用法：Blender -b --factory-startup -P items.py -- 工作資料夾 圖集大小 [只做哪幾個，逗號分隔] 
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT, SIZE = ARGS[0], int(ARGS[1]); ONLY = ARGS[2].split(',') if len(ARGS) > 2 else None; fresh(); random.seed(7)

# ───────── 材質 ─────────
def plastic(name, c, rough=.3, dirt=.25, tex=0, wear=None): # 塑膠：細刮痕、縫隙積灰、稜角磨白
    g = Mat(name); n = g.noise(9); s = g.noise(70, stretch=(1, 7, 1)); b = g.mix(n.ss(.35, .75) * .18, c, '#ffffff', 'SOFT_LIGHT') if isinstance(c, str) else c
    b = g.mix((g.cavity(.04) * -1 + 1) * dirt * 2, b, '#3a3228'); 
    if wear: b = g.mix(g.edge(.008) * n.ss(.4, .6) * .7, b, wear)
    if tex: g.bump(g.noise(tex, detail=2), .0016)
    return g.bump(s, .0006).done(b, s * .22 + n * .14 + (rough - .17))
def wood(name, c1, c2, rough=.4, axis=(26, 1.6, 26), paint=None):
    g = Mat(name); grain = g.noise(1, detail=7, rough=.62, warp=.5, stretch=axis); ring = (g.noise(.5, detail=2, stretch=axis) * 46).sin() * .5 + .5; f = grain * .65 + ring * .35
    b = g.ramp(f, [(.25, c2), (.5, c1), (.78, c2)]); b = g.mix(g.noise(3).ss(.45, .8) * .35, b, '#3c2413'); g.bump(f, .0025)
    if paint: b = paint(g, b, f)
    return g.done(g.mix((g.cavity(.03) * -1 + 1) * .6, b, '#20140a'), f * .25 + rough - .1)
metal = lambda name, c='#c9d0d6', r=.28: (lambda g: g.bump(g.noise(60, stretch=(1, 9, 1)), .0006).done(g.mix((g.cavity(.02) * -1 + 1) * .8, c, '#2a2c30'), g.noise(18) * .25 + r - .12, 1.))(Mat(name))
def cloth(name, c, k=420.): g = Mat(name); w = (g.x * k).sin() * (g.y * k + g.z * k).sin(); return g.bump(w * .5 + .5, .0008).done(g.mix(g.noise(6) * .3, c, '#202020'), .85)
IT = {}
def item(f): IT[f.__name__] = f; return f

# ───────── 武器：握把在原點，往上長，正面朝 -z ─────────
@item
def flip(): # 藍白拖
    L = curve([(0, 0, 0), (.06, .012, 0), (.088, .09, 0), (.08, .24, 0), (.1, .4, 0), (.098, .49, 0), (.055, .548, 0), (0, .56, 0)], 40); R = curve([(0, 0, 0), (.06, .012, 0), (.084, .09, 0), (.07, .24, 0), (.088, .37, 0), (.086, .46, 0), (.045, .54, 0), (0, .56, 0)], 40)
    at = lambda P, y: next((lerp(a[0], b[0], (y - a[1]) / max(1e-6, b[1] - a[1])) for a, b in zip(P, P[1:]) if a[1] <= y <= b[1]), 0); rim = [(x, y) for x, y, _ in R] + [(-x, y) for x, y, _ in L[-2:0:-1]]; cy = .28
    def lay(f, z, dy=0): return [(x * f, cy + (y - cy) * (1 - (1 - f) * .42), z(x * f, cy + (y - cy) * (1 - (1 - f) * .42)) if callable(z) else z) for x, y in rim]
    bed = lambda x, y: -.006 - .012 * (abs(x) / .09) ** 3 - .012 * smooth(1 - y / .2) * (abs(x) / .08) ** 2 - .009 * smooth((y - .47) / .09) + .006 * math.exp(-((y - .26) / .1) ** 2)
    body = loft([lay(.0, .034), lay(.6, .034), lay(.95, .034), lay(1, .029), lay(1.012, .012), lay(1.0, -.004), lay(.985, lambda x, y: bed(x, y) - .004), lay(.95, lambda x, y: bed(x, y) - .001), lay(.86, bed), lay(.66, bed), lay(.42, bed), lay(.2, bed), lay(.0, bed)])
    g = Mat('sole'); side = g.z; dia = ((g.x + g.y) * 300).sin() * ((g.x - g.y) * 300).sin(); foot = g.noise(5).ss(.4, .7) * ((g.x * 7).abs() * -1 + 1).max(0) * (g.y * 30).sin().abs().ss(-1, 1)
    top = g.mix(foot * .22 + (g.cavity(.05) * -1 + 1) * .5, '#eef2f4', '#8b8476'); c = g.mix((side * 1).ss(.006, .007), top, '#1455b0'); c = g.mix((side * 1).ss(.0165, .0172) * (side * 1).ss(.023, .0223), c, '#f1f4f6'); g.bump(dia.ss(-.2, .5) * (side * 1).ss(.002, -.004), .0022).bump(g.noise(60), .0006); g.done(c, g.noise(12) * .2 + .42)
    sole = obj('sole', *body, g)
    V = []; A, K = 30, 6
    for i in range(A + 1):
        a = i / A * pi; s = abs(cos(a)); lo, hi = lerp(.275, .225, s ** 1.5), lerp(.415, .45, s ** 1.5)
        for j in range(K + 1): y = lerp(lo, hi, j / K); w = (at(R, y) if cos(a) > 0 else at(L, y)) + .008; V.append((cos(a) * w, y, .012 - sin(a) ** .8 * (.098 - .02 * abs(j / K - .5) * 2) if a not in (0, pi) else .03))
    F = [(i * (K + 1) + j, i * (K + 1) + j + 1, (i + 1) * (K + 1) + j + 1, (i + 1) * (K + 1) + j) for i in range(A) for j in range(K)]
    g = Mat('strap'); rib = (g.ly * 185).sin().ss(-.3, .5); n = g.noise(7); c = g.mix(n * .5, '#0f4fb4', '#2f7be0'); c = g.mix(g.edge(.006) * .5, c, '#a8ccff'); c = g.mix((g.cavity(.03) * -1 + 1) * .7, c, '#082a63'); g.bump(rib, .005).bump(g.noise(90), .0005).done(c, n * .15 + .24)
    o = join('flip', sole, obj('strap', V, F, g, [('solid', .013), ('bevel', .004, 2)])); place(o, (0, 0, 0), (0, pi, 0)); return o # 鞋面朝向後面的玩家
@item
def tuna(): # 凍鮪魚
    P = [(.06, .016, .018), (.12, .017, .02), (.17, .034, .028), (.27, .068, .05), (.42, .125, .083), (.58, .163, .106), (.75, .168, .112), (.9, .14, .1), (1.02, .1, .076), (1.1, .062, .048), (1.15, .03, .024), (1.165, .006, .005)]; n = 26
    C = curve([(d, y, w) for y, d, w in P], 46); body = loft([[(w * sin(a), y, -.012 * sin(y * 2.6) + d * cos(a) * (1 if cos(a) > 0 else 1.06)) for a in (i / n * TAU for i in range(n))] for d, y, w in C])
    def skin(name, tone=None):
        g = Mat(name); w = g.noise(6, warp=.4); z = g.z + w * .05 - .025; c = g.ramp(z * 2.6 + .5, [(.06, '#e9eef0'), (.36, '#c3d0d8'), (.5, '#7fa8c0'), (.6, '#2a6591'), (.74, '#123a66'), (1, '#0a1c38')])
        sh = (g.y * 60 + g.noise(9) * 9).sin().ss(.2, 1) * z.ss(-.06, .02) * .18; c = g.mix(sh, c, '#d8ecf4')
        if tone: c = g.mix(.85, c, tone)
        gill = (g.y - .885 + g.z * g.z * 2.2).abs().ss(.0075, .001) * g.z.abs().ss(.115, .1); gap = (g.z + .03 - (g.y * -1 + 1.16) * .2).abs().ss(.005, .001) * g.y.ss(1.055, 1.07)
        c = g.mix((gill + gap).min(1) * .9, c, '#06101c') if not tone else c
        ice = (g.noise(4.5, detail=6, rough=.66) + g.z * .35 + (g.cavity(.05) * -1 + 1) * .25).ss(.54, .68); cr = g.cells(85, out=0); c = g.mix(ice * .8, c, '#eef7ff'); sc = g.cells(70, stretch=(1, .7, 1)).ss(.0, .6)
        g.bump(sc, .0012).bump(ice * (cr * .5 + .6), .007).bump((gill + gap) * -1, .006); return g.done(c, ice * .5 + w * .12 + .16, (ice * -1 + 1) * .55 if not tone else 0.)
    m, y = skin('tuna'), skin('tunafin', '#f0b419'); k = skin('tunadark', '#15335a')
    def fin(pts, mat, t=.011, at=(0, 0, 0), rot=(0, 0, 0)): N = len(pts); return obj('fin', [(s * t / 2, a, b) for s in (-1, 1) for a, b in pts], [tuple(range(N)), tuple(range(N, 2 * N))[::-1]] + [(i, i + N, (i + 1) % N + N, (i + 1) % N) for i in range(N)], mat, [('bevel', .0045, 2)], at, rot)
    o = [obj('body', *body, m)]
    for s in (1, -1): o.append(fin([(.1, s * .004), (.085, s * .05), (.03, s * .14), (-.05, s * .215), (-.075, s * .225), (-.045, s * .16), (-.005, s * .09), (.02, s * .03), (.03, 0)], k, .016))
    o += [fin([(.78, .15), (.72, .235), (.66, .245), (.68, .2), (.64, .155)], k), fin([(.56, .14), (.5, .25), (.4, .345), (.37, .35), (.42, .26), (.46, .19), (.46, .13)], y), fin([(.54, -.15), (.48, -.26), (.38, -.345), (.35, -.35), (.4, -.26), (.44, -.19), (.44, -.14)], y)]
    for i in range(6):
        t = .4 - i * .043; d = next(lerp(a[0], b[0], (t - a[1]) / (b[1] - a[1])) for a, b in zip(C, C[1:]) if a[1] <= t <= b[1])
        for s in (1, -1): o.append(fin([(t + .014, s * (d - .014)), (t - .012, s * (d + .024)), (t - .022, s * (d + .022)), (t - .014, s * (d - .014))], y, .007))
    for s in (1, -1): o.append(fin([(0, -.02), (-.06, -.03), (-.2, .01), (-.235, .035), (-.13, .035), (-.02, .03)], k, .01, (s * .104, .84, -.01), (0, 0, s * .42)))
    for s in (1, -1): o.append(obj('keel', *loft([[(s * (.02 + .026 * sin(q * pi)) + .006 * cos(a), .1 + .12 * q, .008 * sin(a)) for a in (i / 8 * TAU for i in range(8))] for q in (0, .3, .6, 1)]), k, [('sub', 1)]))
    g = Mat('fisheye'); r = (g.ly * g.ly + g.lz * g.lz) ** .5; c = g.mix(r.ss(.5, .54), '#07080b', g.mix(r.ss(.85, .9), g.mix(g.noise(20), '#d9b45a', '#f3e6b4'), '#20303e')); g.done(c, .05)
    for s in (1, -1): o.append(obj('eye', *sphere(1, 20, 12), g, [], (s * .064, 1.03, .012), (0, 0, s * .25), (.022, .031, .031)))
    return join('tuna', *o)
@item
def oar(): # 船槳
    def paint(g, b, f): # 槳葉刷紅漆、兩道白線，邊緣掉漆
        n = g.noise(14, detail=6); chip = (g.edge(.02) * .55 + n + (g.y - 1.55).ss(0, .2) * .1).ss(.72, .76); y = g.y + g.noise(3) * .012; p = g.mix(y.ss(1.33, 1.332), '#f4efe4', '#d8281e'); p = g.mix(y.ss(1.375, 1.377) * y.ss(1.415, 1.413), p, '#f4efe4'); on = y.ss(1.285, 1.287) * (chip * -1 + 1); g.bump(on, .0015); return g.mix(on, b, p)
    w = wood('oarwood', '#c98d4e', '#8a5425', .3, paint=paint); Y = [(.0, .0, .0165), (1.0, .0, .0155), (1.08, .018, .0165), (1.15, .05, .0155), (1.24, .088, .0135), (1.38, .116, .0115), (1.54, .124, .0095), (1.65, .116, .008), (1.71, .088, .007), (1.738, .04, .006), (1.745, .004, .004)]; R = []
    for y, wd, t in Y[1:]: R.append([((wd if wd > .0155 else .0155) * cos(a), y, (t * (.45 + .55 * math.exp(-(cos(a) * wd / .022) ** 2)) + (.005 if abs(cos(a)) < .2 and wd > .02 else 0)) * sin(a) * 1) for a in (i / 24 * TAU for i in range(24))])
    o = [obj('shaft', *loft([[(.0165 * cos(i / 24 * TAU), y, .0165 * sin(i / 24 * TAU)) for i in range(24)] for y in (-.16, .3, .7)] + R), w, [('sub', 1)])]
    g = Mat('grip'); sp = ((g.y * 60 + g.x * 9) % 1.).ss(.0, .16); g.bump(sp, .004).bump(g.noise(120), .0012).done(g.mix(g.noise(20).ss(.5, .8) * .4, '#17191d', '#4b4d52'), .7)
    o.append(obj('wrap', *lathe([(.0, -.14), (.021, -.14), (.0225, -.13), (.0225, .1), (.021, .11), (.0, .11)], 20), g, [])); v = wood('oargrip', '#b9783c', '#7a4a20', .28, (1.6, 26, 26)); o.append(obj('t', *loft([[(x, -.18 + r * sin(a), r * cos(a)) for a in (i / 16 * TAU for i in range(16))] for x, r in [(-.072, .004), (-.07, .016), (-.055, .0215), (-.02, .0185), (.02, .0185), (.055, .0215), (.07, .016), (.072, .004)]]), v, [('sub', 1)])); return join('oar', *o)
LATEX = {}
def latex(c, d): # 氣球皮：越薄越亮，吹口顏色深
    if c not in LATEX: g = Mat('latex' + c); t = g.ly; n = g.noise(4); e = g.mix(t.ss(-.05, .1), d, c); e = g.mix(t.ss(.12, .3) * .1 + n.ss(.5, .8) * .05, e, '#ffffff'); LATEX[c] = g.bump(g.noise(30, detail=2), .0005).done(e, .1)
    return LATEX[c]
def balloon(c, d, at=(0, 0, 0), rot=(0, 0, 0), s=1, n=24):
    P = [(0, -.066), (.012, -.066), (.021, -.06), (.021, -.05), (.012, -.042), (.0085, -.034), (.012, -.026), (.03, -.01), (.07, .025), (.12, .07), (.158, .125), (.172, .18), (.165, .235), (.138, .285), (.092, .322), (.04, .34), (0, .343)]; C = curve([(r, y, 0) for r, y in P], 22); C[0] = (0, -.066, 0); C[-1] = (0, .343, 0)
    return obj('balloon', *lathe([(max(0, r), y) for r, y, _ in C], n), latex(c, d), [], at, rot, s)
@item
def ball(): return join('ball', balloon('#ff2b7f', '#a80d4b', n=28))
@item
def pail(): # 一桶水球
    g = Mat('pailskin'); a = ((g.x.m('ARCTAN2', g.z) / TAU + .25) % .5) - .25; n = g.noise(8); c = g.mix(n * .35, '#ffb300', '#ff9200'); u, v = a * 2.9 + .5, (g.y + .165) / .17; st, al = g.image(OUT + '/pail.png', u, v), g.image(OUT + '/pail.png', u, v, 1); al = al * (g.x * g.x + g.z * g.z).ss(.058, .0585); c = g.mix(al, c, st); c = g.mix((g.cavity(.05) * -1 + 1) * .8, c, '#6b3a00'); c = g.mix(g.edge(.008) * n.ss(.4, .6) * .6, c, '#ffe9b0'); g.bump(g.noise(60, stretch=(1, 6, 1)), .0007).done(c, n * .16 + .22)
    P = [(0, -.2), (.215, -.2), (.232, -.21), (.24, -.2), (.243, -.17), (.262, -.02), (.266, -.01), (.274, -.01), (.276, .01), (.27, .02), (.284, .13), (.3, .135), (.303, .15), (.302, .195), (.312, .2), (.316, .212), (.31, .224), (.296, .222), (.288, .2), (.272, .05), (.25, -.12), (.235, -.17), (0, -.17)]; o = [obj('pail', *lathe(P, 40), g, [('bevel', .003, 1)])]; sharp(o[0], 50)
    w = plastic('pailwhite', '#f2f4f5', .3); st = metal('wire'); arc = [(.318 * cos(t), .17 + .3 * sin(t) * .82, -.3 * sin(t) * .62) for t in (i / 30 * pi for i in range(31))]; o += [obj('wire', *pipe(arc, .0075, 8), st), obj('hold', *pipe(arc[12:19], lambda t: .021 + .004 * sin(t * pi), 14), w, [])] + [obj('ear', *lathe([(0, 0), (.03, 0), (.034, .006), (.03, .016), (0, .018)], 16), w, [], (s * .298, .168, 0), (0, 0, -s * pi / 2)) for s in (1, -1)]
    for c, d, x, y, z, rx, rz in [('#ff2b7f', '#a80d4b', -.12, .12, -.08, -.5, .5), ('#1fa4ff', '#0a4f9e', .13, .12, -.07, -.5, -.6), ('#35d05f', '#0f7a30', .02, .12, .14, .7, .1), ('#ff7a1f', '#a83d06', .0, .25, .0, .25, -.2), ('#ffd21f', '#b07a00', -.15, .12, .1, .6, .7), ('#8a4dff', '#4a1aa8', .16, .13, .11, .5, -.7)]: o.append(balloon(c, d, (x, y - .04, z), (rx, 0, rz), .82, 18))
    return join('pail', *o)

# ───────── 補給 ─────────
@item
def energy(): # 體力飲料
    P = [(0, -.335), (.12, -.335), (.14, -.358), (.15, -.362), (.16, -.352), (.178, -.325), (.198, -.3), (.2, -.28), (.2, .27), (.197, .29), (.178, .325), (.17, .34), (.176, .35), (.177, .36), (.17, .366), (.162, .36), (.158, .343), (.13, .338), (0, .338)]; g = Mat('can'); a = g.x.m('ARCTAN2', g.z) / TAU; u = a + .25; u = u % 1.; lab = g.image(OUT + '/can.png', u, (g.y + .285) / .565); on = g.y.ss(-.285, -.283) * g.y.ss(.282, .28); n = g.noise(5)
    dew = g.cells(34).ss(.34, .22) * g.noise(6).ss(.5, .62) * on; al = g.mix(g.noise(40, stretch=(1, 12, 1)) * .4, '#dfe5ea', '#aab3bb'); g.bump(dew, .006).bump((g.y * 9).sin() * n, .002).done(g.mix(on, al, g.mix(dew * .25, lab, '#ffffff')), dew * -.1 + n * .1 + .17, on * -.35 + .95); o = [obj('can', *lathe(P, 40), g, [])]; sharp(o[0], 55)
    t = metal('tab'); o.append(obj('tab', *loft([[(w * cos(q), h, z + .0 + w * .0 + .05 * sin(q)) for q in (i / 18 * TAU for i in range(18))] for w, h, z in [(.03, .343, -.03), (.034, .346, -.03), (.034, .352, -.03), (.03, .355, -.03)]]), t, [])); o.append(obj('rivet', *lathe([(0, .338), (.016, .338), (.016, .358), (.01, .362), (0, .362)], 12), t)); return join('energy', *o)
@item
def surf(): # 衝浪板
    n = 24; R = []
    for i in range(41):
        q = i / 40; z = -1.25 + 2.5 * q; w = .345 * max(.0, sin(pi * clamp(q * .93 + .035)) ) ** .52 * (1 - .1 * q); t = .04 * max(.05, sin(pi * clamp(q * .9 + .05))) ** .5; y = .06 + .17 * max(0, .42 - q) ** 2 * 2.6 + .05 * max(0, q - .75) ** 2 * 4
        R.append([(w * (abs(cos(a)) ** .8) * (1 if cos(a) > 0 else -1), y + t * (abs(sin(a)) ** .9) * (1.15 if sin(a) > 0 else -.9), z) for a in (k / n * TAU for k in range(n))])
    g = Mat('board'); u, v = g.x / .72 + .5, (g.z * -1 + 1.25) / 2.5; top = g.image(OUT + '/surf.png', u, v); st = (g.x.abs()).ss(.008, .006); bot = g.mix(st, g.mix((g.z + 1.25 + g.x.abs() * .9).ss(.5, .505), '#e5352d', '#f6ecd6'), '#7a4b26'); up = g.node('NewGeometry', 1); nz = g.sep(up)[2]; c = g.mix(nz.ss(-.1, .1), bot, top); wax = g.z.ss(.1, .25) * g.z.ss(1.05, .85) * nz.ss(.3, .8) * g.x.abs().ss(.3, .2); wx = g.cells(38).ss(.5, .15) * g.noise(7).ss(.35, .55) * wax; c = g.mix(wx * .45, c, '#ffffff'); rail = (nz.abs()).ss(.35, .15); c = g.mix(rail, c, '#0d4f8b'); g.bump(wx, .004).bump(g.noise(3), .002).done(c, wx * .5 + g.noise(9) * .12 + .07)
    o = [obj('board', *loft(R), g)]; f = plastic('surffin', '#15181d', .2)
    for x, z, s, r in [(0, 1.0, 1, 0), (.17, .8, .72, .18), (-.17, .8, .72, -.18)]: pts = [(-.11, 0), (-.03, -.11), (.07, -.2), (.13, -.21), (.1, -.13), (.1, 0)]; N = len(pts); o.append(obj('fin', [(k * .008, b, a) for k in (-1, 1) for a, b in pts], [tuple(range(N)), tuple(range(N, 2 * N))[::-1]] + [(i, i + N, (i + 1) % N + N, (i + 1) % N) for i in range(N)], f, [('bevel', .005, 2)], (x, .035, z), (0, 0, r), s))
    b = plastic('leash', '#101216', .5); o.append(obj('leash', *pipe([(.02, .105, 1.12), (.06, .12, 1.05), (.13, .115, .98), (.16, .11, .86), (.1, .112, .8), (.02, .112, .86), (.03, .114, .95)], .009, 8), b)); return join('surf', *o)
@item
def ring(): # 充氣游泳圈
    g = Mat('pvc'); a = g.x.m('ARCTAN2', g.z); k = (a * (10 / TAU)) % 2.; red = k.ss(.985, 1.) * k.ss(1.995, 1.98); rr = (g.x * g.x + g.z * g.z) ** .5; seam = (g.y).abs().ss(.007, .002) ; rad = (((a * (10 / TAU)) % 1.) - .5).abs().ss(.487, .497); wr = (a * 74 + g.noise(5) * 7).sin() * (rr * 1).ss(.5, .4) ; wr2 = (a * 52 + g.noise(4) * 9).sin() * rr.ss(.66, .74) * .5; n = g.noise(6)
    c = g.mix(red, g.mix(n * .3, '#f7f8f8', '#dfe6ea'), g.mix(n * .4, '#f0283a', '#d4142a')); c = g.mix((seam + rad).min(1) * .35, c, '#7d1a22'); g.bump(seam, .004).bump(rad, .003).bump(wr + wr2, .004).done(c, n * .12 + .16)
    o = [obj('ring', *torus(.56, .19, 90, 22, f=lambda a: 1 - .035 * abs(cos(a * 5)) ** 12 + .006 * sin(a * 37)), g)]; v = plastic('valve', '#eef3f5', .2); o.append(obj('valve', *lathe([(0, 0), (.032, 0), (.03, .008), (.014, .012), (.013, .04), (.018, .044), (.018, .056), (0, .058)], 16), v, [], (.3, .15, -.3), (-.35, 0, -.35))); return join('ring', *o)
@item
def bowl(): # 保齡球（陷阱）
    g = Mat('bowlskin'); n = g.noise(5, warp=2.2, detail=6); v = (n * 24).sin().ss(.55, 1); c = g.mix(v, g.ramp(n, [(.35, '#08090d'), (.55, '#191430'), (.7, '#3a1030')]), '#7d5cff'); o = [obj('ballb', *sphere(.32, 44, 30), g.done(c, n * .06 + .05), [])]; r = plastic('insert', '#ff3b2f', .2); d = Mat('hole').done('#020203', .6)
    for x, y in [(-.06, .17), (.06, .175), (.0, .06)]: q = Vector((x, y, -sqrt(.32 ** 2 - x * x - y * y))); e = Vector((0, 1, 0)).rotation_difference(q.normalized()).to_euler('XYZ'); o += [obj('in', *torus(.036, .007, 22, 8), r, [], tuple(q * .999), tuple(e)), obj('dk', *lathe([(0, 0), (.034, 0)], 22), d, [], tuple(q * 1.004), tuple(e))]
    return join('bowl', *o)
@item
def dog(): # 熱狗堡（海盜船發的）
    g = Mat('bun'); n = g.noise(7); top = g.y.ss(-.08, .16); c = g.mix(top + n * .2 - .1, '#f3d79a', '#b8641f'); c = g.mix(g.noise(40).ss(.55, .75) * .25, c, '#8a4512'); g.bump(g.noise(60, detail=6), .002).done(c, .42); cap = lambda R, L, sq=1.: loft([[(x, R * k * sin(a) * sq, R * k * cos(a)) for a in (i / 18 * TAU for i in range(18))] for x, k in [(-L - R, .02), (-L - R * .88, .5), (-L - R * .55, .83), (-L, 1), (-L * .3, 1.04), (L * .3, 1.04), (L, 1), (L + R * .55, .83), (L + R * .88, .5), (L + R, .02)]])
    o = [obj('bunn', *cap(.17, .34, .95), g, [], (0, -.02, z), (r, 0, 0)) for z, r in [(.13, .5), (-.13, -.5)]]; g = Mat('sausage'); gr = ((g.x * 42 + g.z * 20).sin()).ss(.8, .97) * g.y.ss(.06, .12); c = g.mix(gr * .75, g.mix(g.noise(8), '#b5381a', '#8c2410'), '#2c0c05'); g.bump(gr * -1, .004).done(c, .22); o.append(obj('saus', *cap(.1, .47), g, [('sub', 1)][:0], (0, .12, 0))); g = Mat('mustard').done('#ffc60a', .18); o.append(obj('must', *pipe([(-.44 + i * .022, .222 - .03 * abs(sin(i * .8)), .055 * sin(i * .8)) for i in range(41)], .018, 8), g, [])); g = Mat('leaf'); g.bump(g.noise(26, warp=1), .008).done(g.mix(g.noise(14), '#5fae2b', '#2f7d1c'), .4)
    for s in (1, -1): o.append(obj('let', [(-.46 + i * .023, .07 + j * .05 + .018 * sin(i * 1.7 + j * 2), s * (.1 + j * .045 + .022 * sin(i * 1.3 + j))) for i in range(41) for j in range(3)], [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(40) for j in range(2)], g, [('solid', .008)]))
    return join('dog', *o)
@item
def stars():
    g = Mat('gold'); g.bump(g.noise(20), .001).done('#ffc21a', .2, .75); V = [(r * sin(i * pi / 5), r * cos(i * pi / 5), 0) for i in range(10) for r in [.1 if i % 2 == 0 else .046]]; N = 10; return join('stars', obj('star', [(x, y, z) for z in (-.016, .016) for x, y, _ in V] + [(0, 0, -.034), (0, 0, .034)], [(20, (i + 1) % N, i) for i in range(N)] + [(21, i + N, (i + 1) % N + N) for i in range(N)] + [(i, (i + 1) % N, (i + 1) % N + N, i + N) for i in range(N)], g, [('bevel', .007, 2)]))
@item
def dock(): # 水道旁的小棧板
    def plank(g, b, f): return g.mix((g.noise(2.5, stretch=(1, 1, 3)) + g.y.ss(-.3, -1.1) * .3).ss(.5, .75) * .55, b, '#7f8a86')
    m = wood('plank', '#b98a57', '#7c5a36', .62, (1.5, 22, 22), plank); p = wood('post', '#8f6b44', '#5b4028', .7, (22, 1.5, 22), plank); o = []
    for i in range(6): z = -.625 + i * .25; o.append(obj('pl', *box(1.72 + .05 * sin(i * 9), .055, .232), m, [('bevel', .012, 2)], (.02 * sin(i * 5), -.0275 + .004 * sin(i * 7), z), (.006 * sin(i * 3), .012 * sin(i * 11), 0)))
    o += [obj('bm', *box(.1, .13, 1.44), p, [('bevel', .012, 2)], (x, -.125, 0)) for x in (.68, -.62)] + [obj('leg', *pipe([(.7, -.1, z), (-.95, -1.25, z)], .06, 12), p) for z in (.58, -.58)] + [obj('pt', *pipe([(-.72, -.35, z), (-.72, 1.06, z)], lambda t: .056 - .006 * t, 14), p, [('bevel', .012, 2)]) for z in (.62, -.62)]
    g = Mat('rope'); tw = ((g.lz * 1 + g.ly * .5) * 120 + g.lx * 60).sin(); g.bump(tw * .5 + .5, .006).done(g.mix(tw.ss(-.8, .6), '#7a5c34', '#dcc08c'), .9)
    for y0, sag in ((1.0, .14), (.55, .1)): o.append(obj('rp', *pipe([(-.72, y0 - sag * (1 - (2 * t - 1) ** 2), -.62 + 1.24 * t) for t in (i / 16 for i in range(17))], .022, 9), g))
    for z in (.62, -.62): o += [obj('wr', *torus(.066, .018, 20, 8), g, [], (-.72, y, z), (.05 * k, 0, .06)) for k, y in enumerate((.96, .995, 1.03, .52, .555))]
    b = metal('bolt', '#9a9c9e', .5); o += [obj('bo', *lathe([(0, .012), (.012, .012), (.016, .006), (.016, 0)], 8), b, [], (x, .0, -.625 + i * .25)) for i in range(6) for x in (.68, -.62)]; return join('dock', *o)

L = [f() for n, f in IT.items() if not ONLY or n in ONLY]; print('TRIS', {o.name: tris(o) for o in L}, flush=True)
if 'shots' in ARGS: # 先看造型，不烘焙
    cam = studio(); [shoot(cam, o, f'{OUT}/look-{o.name}.png', 360, *{'tuna': ((0, 1.25, -.7),), 'oar': ((0, .35, -.7),), 'surf': ((-1.15, .0, -.5),), 'dock': ((0, 2.5, 0),), 'dog': ((0, .2, 0), (-.1, .5, -1)), 'ring': ((-.75, .2, 0),), 'pail': ((-.3, .2, 0),)}.get(o.name, ((0, .2, 0),)), samples=24) for o in L]; sys.exit()
def fist(): # 空手的圖示，不放進遊戲場景
    g = Mat('fistskin'); n = g.noise(5); c = g.mix(n * .5, '#e9a06c', '#c9703f'); c = g.mix((g.cavity(.12) * -1 + 1) * .9, c, '#6a2614'); g.bump(g.noise(40), .004).done(c, .36); F = [((x, .2, -.3), .135 - .012 * abs(i - 1)) for i, x in enumerate((-.33, -.11, .11, .31))]
    parts = [ell((0, 0, .0), (.42, .36, .3))] + [q for (x, y, z), r in F for q in (con((x, .24, .02), (x, .2, -.3), r, r), con((x, .2, -.3), (x, -.06, -.34), r, r * .95), con((x, -.06, -.34), (x, -.12, -.14), r * .95, r * .8))] + [con((-.42, -.1, -.02), (-.3, -.26, -.3), .15, .135), con((-.3, -.26, -.3), (.06, -.24, -.42), .135, .11), con((.03, -.1, .2), (.1, -.35, .75), .27, .24)]
    return blob('fist', parts, g, .022, 2, 9000)
def icons():
    cam = studio(); V = {'flip': (0, .45 - pi, -.35), 'tuna': (0, 1.25, -.75), 'oar': (0, .3, -.75), 'ball': (0, .2, -.12), 'energy': (-.12, .3, -.12), 'surf': (-1.25, 0, -.6), 'ring': (-.95, .3, 0), 'pail': (-.42, .15, 0), 'bowl': (-.1, .2, 0), 'fist': (.1, .55, .12)}
    for o in L + [fist()]:
        if o.name in V: shoot(cam, o, f'{OUT}/icon-{o.name}.png', 384, V[o.name])
if 'icons' in ARGS: icons(); sys.exit() # 只重拍小圖示
unwrap(L, {'flip': 1.9, 'tuna': 1.25, 'oar': 1.25, 'ball': 1.1, 'energy': 1.5, 'surf': .8, 'ring': .75, 'bowl': .8, 'stars': 1.2, 'dock': .42, 'dog': .6, 'pail': 1.05}); maps = bake(L, SIZE, 'items', OUT); f = final('items', maps)
for o in L: o.data.materials.clear(); o.data.materials.append(f); [setattr(p, 'material_index', 0) for p in o.data.polygons]
export(f'{OUT}/items.glb', L); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/items.blend', compress=True)
icons()
