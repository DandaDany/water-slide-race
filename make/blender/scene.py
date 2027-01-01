# 風景和水道配件：小木屋、熱氣球、燈塔、帆船、遺跡、珊瑚、海帶、魚、鯨魚、隧道口、支柱、起點平台、終點門
# 用法：Blender -b --factory-startup -P scene.py -- 工作資料夾 圖集大小 包裹名（scene、candy、sunset、sky、ocean）
#      Blender … -- 工作資料夾 1024 模型名,模型名 shots　　只拍照檢查
# scene 是每個世界都用的，貼圖包在 GLB 裡；四個世界各有一張自己的圖集，遊戲一次只載一張
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT, SIZE = ARGS[0], int(ARGS[1]); 
PACK = { # 模型：貼圖密度。越常貼著鏡頭經過的越大
    'scene': {'post': .5, 'post-wood': .5, 'post-head': .5, 'post-foot': .4, 'start': 1, 'start-paint': .5, 'goal': .6},
    'candy': {'hutT': .4, 'balloonA': .5, 'balloonB': .5, 'boat': .1, 'portal-candy': 1}, 'sunset': {'lighthouse': .2, 'boat': .1, 'ruin': .4, 'portal-sunset': .8},
    'sky': {'hutS': .4, 'balloonA': .5, 'balloonB': .5, 'portal-sky': .8}, 'ocean': {'coralA': 1, 'coralB': 1, 'coralC': 1, 'kelp': .4, 'fishA': .7, 'fishB': .7, 'fishC': .7, 'whale': .09, 'ruin': .28, 'portal-ocean': .6}}
NAME = ARGS[2]; ONLY = PACK.get(NAME) or NAME.split(','); SLICE = {} # SLICE：繞一圈重複的東西只烘一片，烘完再轉成一整圈
fresh(); random.seed(5); IT = {}; U = random.uniform
def item(f): IT[f.__name__.replace('_', '-')] = f; return f
def stone(name='stone', c='#b3a88f', d='#756b58', moss=.5): g = Mat(name); n = g.noise(2.2, detail=8, rough=.68); q = g.noise(.9); b = g.mix(n.ss(.3, .7), d, c); b = g.mix(g.cells(7).ss(.16, .05) * .5, b, '#4d4538'); b = g.mix(g.edge(.05) * .5, b, '#d9ceb4'); b = g.mix((q + g.y * .02).ss(.52, .66) * moss, b, '#4c6a2a'); b = g.mix((g.cavity(.25) * -1 + 1) * .9, b, '#1a1610'); return g.bump(n, .05).bump(g.noise(14, detail=6), .012).done(b, .85)
def glass(name='lit', c='#ffd98a', d='#ff9b38'): g = Mat(name); return g.done(g.mix(((g.ly + .5) * .9).ss(0, 1), d, c), .15)
def metalp(name, c, rust='#8a4a22', k=.5, rough=.35, met=0.): g = Mat(name); n = g.noise(3, detail=8, rough=.7); b = g.mix(g.noise(1.2) * .4, c, '#8b9296'); r = (n + (g.cavity(.1) * -1 + 1) * .35).ss(.66, .76) * k; b = g.mix(r, b, rust); b = g.mix((g.cavity(.12) * -1 + 1) * .7, b, '#15181a'); return g.bump(r, .004).bump(g.noise(30), .0015).done(b, r * .45 + rough, met)
def grid(name, f, n, m, mat, mods=(), **k): return obj(name, [f(i / n, j / m) for j in range(m + 1) for i in range(n + 1)], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)], mat, mods, **k)
def log(a, b, r, mat, n=10): a, b = Vector(a), Vector(b); return obj('lg', *pipe([tuple(a.lerp(b, t)) for t in (0, .02, .35, .65, .98, 1)], lambda t: r * (.9 if t in (0, 1) else 1) * (1 + .05 * sin(t * 9 + a.y * 5)), n), mat)

# ───────── 小木屋 ─────────
@item
def hutT(): # 海島：竹牆、茅草頂、木平台
    bm = Mat('bamb'); q = (bm.x * 5.2 + bm.z * 5.2); f = ((q % 1.) - .5).abs(); idn = ((q.floor() * 12.9).sin() * 4375.) % 1.; jo = (((bm.y * .9 + idn) % 1.) - .5).abs().ss(.47, .5); c = bm.mix(idn * .6, '#d2ab62', '#9a7434'); c = bm.mix(jo * .7, c, '#5a3f1a'); c = bm.mix(f.ss(.4, .5), c, '#2e1e0c'); c = bm.mix(bm.noise(1.1, detail=6).ss(.5, .75) * .4, c, '#6f6a3c'); c = bm.mix((bm.cavity(.5) * -1 + 1) * .7, c, '#1c1208'); bm.bump((f * f) * -4., .05).bump(jo, .01).done(c, .5)
    th = Mat('thatch'); s = th.noise(16, stretch=(1, .1, 1), detail=7, rough=.7); s2 = th.noise(50, stretch=(1, .06, 1), detail=3); c = th.mix(s.ss(.25, .75), '#a98546', '#f8de9c'); c = th.mix(s2.ss(.55, .75) * .6, c, '#f0d798'); c = th.mix(th.noise(.9, detail=5).ss(.55, .75) * .25, c, '#7d7a44'); c = th.mix((th.cavity(.3) * -1 + 1) * .6, c, '#3a2810'); th.bump(s, .09).bump(s2, .03).done(c, .9)
    wd = wood('hwood', '#a9794a', '#6b4526', plank=.3, axis='x', k=(1, 1, .12)); pl = wood('hpost', '#8a6238', '#54371d', k=(1, .1, 1)); gl = glass(); dr = wood('door', '#3f7f86', '#254c52', plank=.2, axis='x', paint='#4b98a0')
    o = [obj('fl', *box(7.6, .16, 6.6), wd, [('bevel', .03, 1)], (0, .62, .5)), obj('wl', *box(5.4, 2.5, 4), bm, [('bevel', .05, 2)], (0, 1.9, -.2))] + [obj('po', *pipe([(x, -1.2, z), (x, .5, z), (x, .9 if z < 3 else 3.2, z)], .12, 9), pl) for x in (-3.5, 0, 3.5) for z in (-2.5, 3.4)]
    tiers = [(4.95, 2.7), (4.2, 3.4), (4.45, 3.12), (3.35, 4.1), (3.62, 3.8), (2.4, 4.78), (2.68, 4.48), (1.35, 5.42), (1.62, 5.14), (.45, 5.9), (.2, 6.1)]; N = 44; R = []
    for i, (r, y) in enumerate(tiers):
        lip = i in (0, 2, 4, 6, 8); R.append([(r * (abs(cos(a)) ** .62) * (1 if cos(a) > 0 else -1) * (1 + lip * U(-.014, .014)), y - lip * U(0, .05), .5 + r * .84 * (abs(sin(a)) ** .62) * (1 if sin(a) > 0 else -1) * (1 + lip * U(-.014, .014))) for a in (k / N * TAU for k in range(N))])
    o += [obj('th', *loft([[(x * .86, y + .1, .5 + (z - .5) * .86) for x, y, z in R[0]]] + R), th), obj('tk', *sphere(.3, 12, 8), th, [], (0, 6.1, .5), (0, 0, 0), (1, .7, 1))]
    o += [obj('dr', *box(1.05, 1.95, .1), dr, [('bevel', .02, 1)], (-1.3, 1.68, 1.84)), obj('dk', *sphere(.06, 8, 6), pl, [], (-.92, 1.65, 1.92))] + [x for wx in (.55, 1.9) for x in (obj('wn', *box(.9, .9, .08), gl, [], (wx, 2.05, 1.82)), obj('wf', *box(1.06, .1, .2), pl, [('bevel', .02, 1)], (wx, 1.56, 1.86)), obj('wf', *box(1.06, .09, .16), pl, [('bevel', .02, 1)], (wx, 2.53, 1.86)), obj('wf', *box(.07, .95, .13), pl, [], (wx, 2.05, 1.86)), obj('wf', *box(.95, .06, .13), pl, [], (wx, 2.05, 1.86)), *[obj('wf', *box(.1, 1, .16), pl, [('bevel', .02, 1)], (wx + e * .5, 2.05, 1.86)) for e in (-1, 1)], obj('sh', *box(1.1, .05, .8), dr, [('bevel', .015, 1)], (wx, 2.82, 2.2), (-.55, 0, 0)))]
    o += [obj('rl', *pipe(p, .055, 7), pl) for p in ([(-3.5, 1.45, 3.4), (-.6, 1.48, 3.4)], [(1.0, 1.48, 3.4), (3.5, 1.45, 3.4)], [(3.5, 1.45, 3.4), (3.5, 1.45, -2.3)], [(-3.5, 1.45, 3.4), (-3.5, 1.45, -2.3)])] + [obj('rl', *pipe([(x, .7, 3.4), (x, 1.45, 3.4)], .035, 6), pl) for x in (-3, -2.4, -1.8, -1.2, -.6, 1.0, 1.6, 2.2, 2.8)] + [obj('st', *box(1.5, .1, .36), wd, [('bevel', .02, 1)], (.2, .42 - i * .24, 3.95 + i * .36)) for i in range(4)]
    bd = Mat('board'); bd.done(bd.mix((bd.lx.abs() * 7).sin().abs().ss(.5, .6), '#ffd23a', '#e8402c'), .2); o += [obj('sb', *loft([[(w * cos(a), y, .05 * sin(a)) for a in (i / 12 * TAU for i in range(12))] for y, w in ((0, .05), (.2, .22), (.7, .32), (1.5, .32), (2.1, .2), (2.4, .02))]), bd, [], (2.9, .7, 2.0), (-.16, .3, 0)), obj('ln', *lathe([(0, -.2), (.12, -.17), (.15, 0), (.12, .17), (0, .2)], 10), gl, [], (.2, 2.55, 3.3))]; return join('hutT', *o)
@item
def hutS(): # 雪山：圓木牆、石頭煙囪、厚厚的積雪
    lw = wood('logw', '#9a6a3e', '#53341c', k=(.12, 1, 1)); g = Mat('logx'); n = g.noise(6, stretch=(.5, 2, .5), detail=7, warp=.5); c = g.mix(n.ss(.25, .75), '#5a3a20', '#a87748'); c = g.mix((g.cavity(.3) * -1 + 1) * .95, c, '#140c06'); g.bump(n, .03).done(c, .7); sn = Mat('snow'); m = sn.noise(1.4); c = sn.mix(m * .5, '#ffffff', '#d3e2f4'); c = sn.mix((sn.cavity(.5) * -1 + 1) * .7, c, '#8fb0d6'); sn.bump(sn.noise(3), .05).bump(sn.noise(30), .01).done(c, .6); st = stone('chim', '#a6a29a', '#5f5b57', 0); gl = glass('litS', '#ffe09a', '#ff9a34'); dr = wood('doorS', '#7a2f22', '#45160f', plank=.22, axis='x', k=(1, .12, 1)); ic = Mat('icicle'); ic.done(ic.mix(ic.noise(3), '#e4f5ff', '#a8d6f2'), .08)
    o = [obj('bs', *box(6.9, .8, 5.5), st, [('bevel', .12, 2)], (0, -.1, 0))]
    for i in range(7): y = .46 + i * .4; o += [log((-3.5, y, z), (3.5, y, z), .215, g, 9) for z in (-2.3, 2.3)] + [log((x, y + .2, -2.75), (x, y + .2, 2.75), .215, g, 9) for x in (-3, 3)]
    o += [obj('gb', [(x, 3.3, -2.5), (x, 3.3, 2.5), (x, 5.05, 0), (x + .2 * s, 3.3, -2.5), (x + .2 * s, 3.3, 2.5), (x + .2 * s, 5.05, 0)], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], lw) for x, s in ((-3.1, 1), (2.9, 1))]
    for s in (1, -1):
        o.append(grid('rf', lambda a, b: ((a - .5) * 7.5, 5.25 - b * 2.55, s * b * 3.45), 2, 2, lw, [('solid', .14)]))
        def snow(a, b): x = (a - .5) * 7.9; e = min(1, min(a, 1 - a) * 14) ** .5 * min(1, (1.0 - b) * 9 + .18) ** .5; return x, 5.36 - b * 2.62 + .3 * e + .1 * nz(x, b * 4, s, .9), s * (b * 3.62 + .1 * nz(x, 3, s, 1.3) * b)
        o.append(grid('sn', snow, 22, 9, sn, [('solid', .1)] if s > 0 else [('solid', .1)]))
        o += [obj('ic', *lathe([(0, -l), (.03, -l * .6), (.06, -.05), (.0, .03)], 6), ic, [], (x, 2.82 + .04 * U(-1, 1), s * 3.56)) for x, l in ((-3.5 + i * .32 + U(-.1, .1), U(.15, .62)) for i in range(22))]
    o += [obj('ch', *lathe([(.62, 0), (.56, 2.9), (.7, 2.95), (.7, 3.2), (.42, 3.22), (.4, 3.0), (0, 3.0)], 7), st, [('bevel', .03, 1)], (1.9, 3.2, -1.3)), obj('cs', *lathe([(.72, 0), (.66, .16), (.48, .2), (.44, .05)], 14), sn, [], (1.9, 6.4, -1.3)), obj('dr', *box(1.15, 2.05, .14), dr, [('bevel', .03, 1)], (-1.4, 1.35, 2.52)), obj('df', *box(1.45, .18, .24), lw, [('bevel', .03, 1)], (-1.4, 2.46, 2.56)), obj('dk', *sphere(.07, 8, 6), ic, [], (-.98, 1.3, 2.62))] + [obj('df', *box(.16, 2.1, .22), lw, [('bevel', .03, 1)], (-1.4 + e * .66, 1.36, 2.56)) for e in (-1, 1)]
    for wx in (.45, 1.95): o += [obj('wn', *box(.95, .95, .1), gl, [], (wx, 1.9, 2.5)), obj('sl', *box(1.25, .16, .4), lw, [('bevel', .03, 1)], (wx, 1.36, 2.62)), obj('ss', *box(1.2, .14, .36), sn, [('bevel', .06, 3)], (wx, 1.5, 2.64))] + [obj('wf', *box(*d), lw, [('bevel', .02, 1)], (wx + a, 1.9 + b, 2.56)) for a, b, d in ((-.52, 0, (.12, 1.05, .16)), (.52, 0, (.12, 1.05, .16)), (0, .52, (1.16, .12, .16)), (0, 0, (.07, .95, .12)), (0, 0, (.95, .07, .12)))]
    o += [log((3.55 + j * .28 + (i % 2) * .14, .28 + i * .25, -1.2), (3.55 + j * .28 + (i % 2) * .14, .28 + i * .25, .1), .13, g, 7) for i in range(4) for j in range(3 - i // 2)] + [blob('dr', [ell((3.6, .1, 1.9), (1.3, .5, 1.2)), ell((-3.6, .05, -1), (1.1, .55, 1.9)), ell((0, -.1, 3.1), (2.2, .32, .9))], sn, .14, 3, 500)]; return join('hutS', *o)

# ───────── 熱氣球 ─────────
def balloon(name, a, b, c3):
    g = Mat(name + 'e'); an = g.lx.m('ARCTAN2', g.lz) * (16 / TAU); k = (an % 2.).ss(.98, 1.02) - (an % 2.).ss(1.98, 2.); seam = ((an % 1.) - .5).abs().ss(.45, .49); z = (an * 2 % 2. - 1.).abs(); band = ((g.ly - .15).abs() + (z - .5) * .16).ss(.3, .29); c = g.mix(k, a, b); c = g.mix(band, c, g.mix(k, c3, a)); c = g.mix(((g.ly - .15).abs() + (z - .5) * .16 - .33).abs().ss(.03, .025), c, '#fff6e0'); c = g.mix(seam * .55, c, '#2a1510'); c = g.mix(g.noise(1.2, detail=6).ss(.5, .8) * .25, c, '#5f4630'); c = g.mix(g.ly.ss(-.95, -1.2) * .5, c, '#2a1a12'); g.bump(seam * -1, .08).bump(g.noise(.7), .03).done(c, .55)
    w = Mat('wick'); u = (w.x.m('ARCTAN2', w.z) * 9); v = w.y * 22; t = (u * 2).sin() * v.sin(); cw = w.mix(t.ss(-.5, .5), '#5f3a18', '#c89254'); cw = w.mix((w.cavity(.15) * -1 + 1) * .8, cw, '#1c0f06'); w.bump(t, .02).done(cw, .75); le = flat('leath', '#7a4322', '#4a2410', .45); ro = flat('ropeb', '#e2cfa0', '#9a8050', .8); me = flat('burn', '#c6ccd2', '#6f777e', .25, .9); fl = glass('flame', '#fff0a0', '#ff8a2a')
    P = curve([(.62, -1.32, 0), (.78, -1.05, 0), (.96, -.55, 0), (1.0, -.0, 0), (.93, .42, 0), (.7, .78, 0), (.36, .96, 0), (0, 1.0, 0)], 20); N = 48
    V = [(p[0] * (1 - .035 * (1 - abs(sin(i / N * 8 * TAU / 1)) ** .7) * min(1, p[0] * 3)) * cos(i / N * TAU), p[1], p[0] * (1 - .035 * (1 - abs(sin(i / N * 8 * TAU)) ** .7) * min(1, p[0] * 3)) * sin(i / N * TAU)) for p in P for i in range(7)]
    SLICE[name] = obj(name + '-slice', V, [(j * 7 + i, (j + 1) * 7 + i, (j + 1) * 7 + i + 1, j * 7 + i + 1) for j in range(len(P) - 1) for i in range(6)], g, [], (0, 8.1, 0), (0, 0, 0), (4, 4.5, 4)), 8; o = [obj('bk', *loft([[(r * (abs(cos(q)) ** .5) * (1 if cos(q) > 0 else -1), y, r * (abs(sin(q)) ** .5) * (1 if sin(q) > 0 else -1)) for q in ((i + .5) / 20 * TAU for i in range(20))] for y, r in ((-.45, .68), (-.4, .74), (.35, .8), (.75, .82), (.76, .74), (-.3, .66))]), w)]
    sq = lambda r, y: curve([(r * (abs(cos(q)) ** .5) * (1 if cos(q) > 0 else -1), y, r * (abs(sin(q)) ** .5) * (1 if sin(q) > 0 else -1)) for q in (i / 20 * TAU for i in range(21))], 30); o += [obj('rm', *pipe(sq(.79, .78), .085, 7), le), obj('rb', *pipe(sq(.75, -.4), .06, 6), le), obj('br', *lathe([(0, 0), (.14, 0), (.16, .25), (.1, .42), (.12, .5), (0, .5)], 10), me, [], (0, 1.85, 0)), obj('bf', *lathe([(.08, 0), (.16, .25), (.07, .7), (0, 1.0)], 8), fl, [], (0, 2.3, 0)), obj('bh', *torus(.55, .035, 20, 6), me, [], (0, 1.85, 0))]
    for k in range(4): q = (k + .5) / 4 * TAU; o += [rope((.72 * cos(q), .78, .72 * sin(q)), (.55 * cos(q), 1.85, .55 * sin(q)), .03, me, 5)] + [rope((.55 * cos(q), 1.85, .55 * sin(q)), (2.45 * cos(q + e), 2.3, 2.45 * sin(q + e)), .018, ro, 4) for e in (-.5, -.17, .17, .5)] + [obj('sg', *lathe([(0, -.2), (.11, -.18), (.12, .06), (.05, .14), (0, .14)], 7), le, [], (.9 * cos(q + .6), .05, .9 * sin(q + .6)))]
    return join(name, *o)
@item
def balloonA(): return balloon('balloonA', '#c8321f', '#f2dfb6', '#1f4f7a')
@item
def balloonB(): return balloon('balloonB', '#1f5a94', '#f0b938', '#c93a22')

# ───────── 燈塔、帆船、遺跡 ─────────
@item
def lighthouse():
    g = Mat('plas'); n = g.noise(1.3, detail=8, rough=.7); cr = g.cells(1.1, feature='DISTANCE_TO_EDGE').ss(.02, .0) * n.ss(.5, .6); t = (g.y / 3.5) % 2.; b = g.mix(t.ss(.99, 1.01) - t.ss(1.99, 2.), '#f4ecdc', '#c8301f'); b = g.mix(n.ss(.55, .7) * .5, b, '#b9a88c'); b = g.mix(g.noise(3, stretch=(1, .12, 1), detail=6).ss(.56, .75) * .5, b, '#7a5a3c'); ch = (n + g.noise(7) * .3).ss(.82, .86); b = g.mix(ch, b, '#9a7a62'); b = g.mix(cr * .8, b, '#3a2c22'); b = g.mix((g.cavity(.6) * -1 + 1) * .8, b, '#1c1410'); g.bump(ch * -1, .04).bump(n, .03).done(b, .6)
    st = stone('lbase', '#9d9384', '#5c5448', .3); ir = metalp('liron', '#2f3a40', k=.8); gl = glass('lamp', '#fff6c8', '#ffd24a'); rd = metalp('lroof', '#a8281c', k=.5, rough=.3); wd = wood('ldoor', '#3a5f66', '#20383c', plank=.22, axis='x'); tw = lambda y: lerp(3.45, 2.15, clamp(y / 19.5) ** .85)
    o = [obj('tw', *lathe([(tw(y), y) for y in (0, .5, 2, 4, 6, 8, 10, 12, 14, 16, 18, 19.5)], 36), g), obj('bs', *lathe([(4.6, -2), (4.5, .2), (4.3, .5), (3.6, .62), (3.5, .9), (3.3, .9)], 28), st), obj('cr', *lathe([(2.1, 19.2), (2.3, 19.5), (2.9, 20.1), (3.1, 20.15), (3.1, 20.45), (0, 20.45)], 36), ir), obj('lr', *lathe([(1.62, 20.4), (1.62, 21), (1.5, 21.05)], 20), g), obj('gs', *lathe([(1.38, 21), (1.38, 23.2), (0, 23.2)], 10), gl), obj('rf', *lathe([(1.95, 23.1), (1.9, 23.25), (1.5, 23.85), (.75, 24.55), (.3, 24.85), (.26, 25.1), (.34, 25.3), (.2, 25.5), (0, 25.55)], 24), rd), obj('rd', *pipe([(0, 25.4, 0), (0, 27, 0)], .035, 5), ir)]
    o += [obj('mu', *pipe([(1.44 * cos(q), 21, 1.44 * sin(q)), (1.44 * cos(q), 23.2, 1.44 * sin(q))], .05, 5), ir) for q in (i / 10 * TAU for i in range(10))] + [obj('mh', *torus(1.44, .05, 30, 6), ir, [], (0, 22.1, 0))] + [obj('rl', *torus(2.95, .045, 40, 6), ir, [], (0, y, 0)) for y in (20.95, 21.5)] + [obj('rp', *pipe([(2.95 * cos(q), 20.4, 2.95 * sin(q)), (2.95 * cos(q), 21.5, 2.95 * sin(q))], .035, 5), ir) for q in (i / 18 * TAU for i in range(18))] + [obj('kb', *box(.16, .8, .8), ir, [('bevel', .03, 1)], (2.45 * cos(q), 19.65, 2.45 * sin(q)), (0, -q + pi / 2, 0)) for q in (i / 12 * TAU for i in range(12))]
    for y, q in ((6.2, .2), (10.4, 1.9), (14.6, 3.4), (10.4, 4.6)): r = tw(y); o += [obj('wf', *box(.95, 1.5, .5), st, [('bevel', .06, 2)], (r * sin(q), y, r * cos(q)), (0, q, 0)), obj('wn', *box(.62, 1.1, .2), gl, [], ((r + .18) * sin(q), y, (r + .18) * cos(q)), (0, q, 0)), obj('wm', *box(.06, 1.1, .1), ir, [], ((r + .28) * sin(q), y, (r + .28) * cos(q)), (0, q, 0))]
    o += [obj('df', *box(1.9, 3.1, .8), st, [('bevel', .1, 2)], (0, 1.9, 3.25)), obj('dr', *box(1.25, 2.4, .2), wd, [('bevel', .04, 1)], (0, 1.75, 3.64)), obj('dh', *box(2.2, .22, 1.1), st, [('bevel', .05, 1)], (0, 3.5, 3.4))] + [obj('sp', *box(2.3 + i * .5, .26, .55), st, [('bevel', .05, 1)], (0, .55 - i * .26, 4.1 + i * .5)) for i in range(4)]; return join('lighthouse', *o)
@item
def boat():
    hw = wood('bhull', '#f1ece0', '#a89c86', plank=.24, axis='y', paint='#e9e3d4'); g = Mat('bline'); g.done(g.mix(g.noise(3) * .5, '#b92a1e', '#7c160e'), .3); dk = wood('bdeck', '#c08d56', '#855a32', plank=.16, axis='x'); mt = wood('bmast', '#b5834e', '#7a5230', k=(1, .1, 1)); rp = flat('brope', '#e6d6ae', '#a08a5a', .8); o = []; zs = [-4.3, -4.0, -3.4, -2.4, -1.2, 0, 1.4, 2.6, 3.5, 4.0]
    def sec(z): e = (z + .3) / 4.2; w = 1.5 * max(.015, 1 - abs(e) ** (2.1 if e < 0 else 4.5) * (1 if e < 0 else .45)); k = -.85 + .8 * abs(e) ** 2.6; top = .55 + .35 * max(0, -e) ** 2; return [(w * a, lerp(k, top, b), z) for a, b in ((.05, 0), (.5, .12), (.82, .35), (.96, .62), (1.02, .85), (1, 1))]
    S = [sec(z) for z in zs]; o.append(obj('hl', *loft([s + [(s[-1][0] * .88, s[-1][1] - .02, s[-1][2]), (s[-1][0] * .86, s[-1][1] - .2, s[-1][2]), (-s[-1][0] * .86, s[-1][1] - .2, s[-1][2]), (-s[-1][0] * .88, s[-1][1] - .02, s[-1][2])] + [(-x, y, z) for x, y, z in s[::-1]] for s in S]), hw)); o += [obj('rl', *pipe(curve([(e * s[-1][0], s[-1][1] + .02, s[-1][2]) for s in S], 24), .065, 7), g) for e in (1, -1)] + [obj('rl', *pipe(curve([(e * s[3][0] * 1.01, s[3][1], s[3][2]) for s in S], 24), .04, 6), g) for e in (1, -1)]
    o += [obj('dk', [(e * s[-1][0] * .85, s[-1][1] - .17, s[-1][2]) for s in S for e in (-1, 1)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(S) - 1)], dk), obj('cb', *box(1.5, .6, 2), hw, [('bevel', .12, 3)], (0, .85, -.4)), obj('ct', *box(1.65, .1, 2.2), dk, [('bevel', .04, 2)], (0, 1.18, -.4)), obj('bn', *box(2.2, .12, .4), dk, [('bevel', .03, 1)], (0, .62, 2.6)), obj('ti', *pipe([(0, .8, 3.9), (0, 1.0, 2.8)], .045, 6), mt), obj('ru', *box(.08, 1.3, .5), hw, [('bevel', .03, 1)], (0, -.1, 4.2)), obj('ms', *pipe([(0, .4, -1.5), (0, 9, -1.35)], lambda t: .11 - .05 * t, 9), mt), obj('bm', *pipe([(0, 1.9, -1.45), (0, 1.8, 3.2)], .07, 7), mt)]
    c = cloth('bsail', lambda k: k.mix(((k.y / 1.25) % 1. - .5).abs().ss(.24, .26), '#fbf1dc', '#e4583a'), weave=0); cj = cloth('bjib', lambda k: k.mix(k.noise(2) * .3, '#fdf6e6', '#e6d6b6'), weave=0); o += [grid('sl', lambda a, b: (.62 * sin(pi * a) * (1 - b * .7) * (.35 + b), 2.0 + b * 6.7, -1.4 + a * 4.5 * (1 - b) ** .8), 10, 10, c, [('solid', .03)]), grid('jb', lambda a, b: (.5 * sin(pi * a) * (1 - b) * 1.2, 1.1 + b * 6.9 + (1 - a) * .0, lerp(-4.2, -1.5, b) + a * 2.3 * (1 - b)), 7, 8, cj, [('solid', .03)])] + [rope(a, b, .018, rp, 4) for a, b in (((0, 1.0, -4.3), (0, 8.9, -1.35)), ((0, .7, 4.1), (0, 8.9, -1.35)), ((1.4, .6, -.8), (0, 7.5, -1.4)), ((-1.4, .6, -.8), (0, 7.5, -1.4)), ((0, 1.8, 3.1), (0, .8, 3.3)))]; return join('boat', *o)
@item
def ruin():
    s = stone('ruinA', '#c6b795', '#83755a', .75); s2 = stone('ruinB', '#b0a284', '#6c604a', .85); lf = Mat('ivy'); c = lf.mix(lf.noise(5), '#6c9a34', '#2c5418'); lf.done(lf.mix((lf.cavity(.2) * -1 + 1) * .8, c, '#10200a'), .6); o = []
    def col(x, z, h, top=True):
        N = 20; fl = lambda r, y: [(x + r * (1 - .07 * (i % 2)) * cos(i / N * TAU), y, z + r * (1 - .07 * (i % 2)) * sin(i / N * TAU)) for i in range(N)]; n = max(1, round(h / 1.2)); q = [obj('cb', *box(1.7, .4, 1.7), s, [('bevel', .08, 2)], (x, .55, z)), obj('ct', *torus(.66, .14, 20, 7), s, [], (x, .85, z))]
        for i in range(n): a, b = .9 + i * h / n, .9 + (i + 1) * h / n - .03; r0, r1 = lerp(.62, .5, i / n), lerp(.62, .5, (i + 1) / n); q.append(obj('cd', *loft([fl(r0 * .96, a), fl(r0, a + .05), fl(r1, b - .05), fl(r1 * .96, b)]), s if i % 2 else s2, [], (0, 0, 0), (0, 0, 0)))
        if top: q += [obj('cp', *lathe([(.5, 0), (.55, .1), (.82, .4), (.82, .46), (0, .46)], 20), s, [], (x, .9 + h, z)), obj('cq', *box(1.75, .32, 1.75), s, [('bevel', .05, 2)], (x, 1.5 + h, z))]
        return q
    o += [obj('pl', *box(8.2, .5, 5), s2, [('bevel', .1, 2)], (0, .1, 0)), obj('p2', *box(9.2, .5, 6), s, [('bevel', .1, 2)], (0, -.35, 0))] + col(-2.5, 0, 4.2) + col(2.5, 0, 4.2) + col(-2.5, -3.2, 2.1, False) + col(3.1, 2.2, 1.0, False)[:3]
    o += [obj('li', *box(3.5, .95, 1.5), s, [('bevel', .09, 2)], (-1.75, 6.3, 0), (0, 0, .012)), obj('l2', *box(3.2, .95, 1.5), s2, [('bevel', .09, 2)], (1.75, 6.27, 0), (0, .03, -.02)), obj('l3', *box(5.2, .6, 1.8), s, [('bevel', .12, 2)], (-.6, 7.05, 0), (0, .02, .01))]
    for i in range(9): d = U(.7, 1.5); o.append(obj('rb', *box(d, d * U(.5, .8), d * U(.6, 1)), (s, s2)[i % 2], [('bevel', .1, 2)], (U(-3.6, 3.6), .6 + U(-.1, .2), U(1, 2.6) * (1 if i % 3 else -1)), (U(-.3, .3), U(0, 3), U(-.3, .3))))
    o.append(obj('fd', *lathe([(0, -1.2), (.5, -1.2), (.56, -1.1), (.56, 1.1), (.5, 1.2), (0, 1.2)], 18), s2, [], (-.2, .85, 1.9), (pi / 2, 0, 1.1))); V, F = [], []
    for k in range(330): # 藤蔓葉子
        q = k % 3; t = U(0, 1); p = [(-2.5 + .68 * cos(t * 9), .9 + t * 5, .68 * sin(t * 9)), (lerp(-3.4, 1.6, t), 7.35 + .12 * sin(t * 20), .7 - .25 * U(0, 1)), (U(-1.2, .8), 6.9 - t ** .6 * U(.2, 1.9), .9)][q]; a, b = U(0, TAU), U(-.6, .6); r = U(.13, .26); e1 = Vector((cos(a), sin(b) * .6, sin(a))).normalized() * r; e2 = Vector((-sin(a) * .4, -1, cos(a) * .4)).normalized() * r * 1.2; p = Vector(p); n = len(V); V += [tuple(p), tuple(p + e1 * .7 + e2 * .5), tuple(p + e2 * 1.5), tuple(p - e1 * .7 + e2 * .5)]; F.append((n, n + 1, n + 2, n + 3))
    o += [obj('iv', V, F, lf)]; return join('ruin', *o)

# ───────── 海底 ─────────
def reefm(name, a, b, tip): g = Mat(name); p = g.cells(20, feature='SMOOTH_F1').ss(.45, .05); n = g.noise(2.2, detail=6); c = g.mix(n.ss(.3, .7), b, a); c = g.mix(p * .7, c, tip); c = g.mix(((g.cavity(.35)) ** 2).ss(.35, .95), g.mix(.6, c, '#1a0a14'), c); return g.bump(p, .012).bump(n, .05).done(c, .6)
@item
def coralA(): # 鹿角珊瑚
    R = random.Random(3); P = []
    def grow(p, d, l, r, n):
        q = p + d * l; P.append(con(tuple(p), tuple(q), r, r * .8))
        if n == 0: P.append(ell(tuple(q), r * .9)); return
        for k in range(3 if n > 1 else 2): a = (k + R.uniform(.1, .9)) / (3 if n > 1 else 2) * TAU; grow(q, (d * .8 + Vector((cos(a) * .75, R.uniform(.1, .5), sin(a) * .75))).normalized(), l * R.uniform(.68, .9), r * .76, n - 1)
    for a in (0, 2.1, 4.2): grow(Vector((.2 * cos(a), -.3, .2 * sin(a))), Vector((cos(a) * .55, 1, sin(a) * .55)).normalized(), .8, .22, 3)
    return join('coralA', blob('c', P, reefm('ra', '#ff7350', '#d23a4a', '#ffe2c4'), .075, 2, 2600))
@item
def coralB(): # 桌面珊瑚加腦珊瑚
    m = reefm('rb', '#f0a53a', '#b8641c', '#ffe9a8'); g = Mat('brain'); w = g.noise(1.6, warp=2.6, detail=1); l = (w * 34).sin(); c = g.mix(l.ss(-.4, .5), '#3c7a58', '#b6e07a'); g.bump(l, .06).done(g.mix((g.cavity(.3) * -1 + 1) * .8, c, '#0c2418'), .5); o = []
    for y, r, x, z in ((.55, 1.5, 0, 0), (1.15, 1.15, .35, .2), (1.7, .75, .1, -.15)): N = 36; o.append(obj('tb', *loft([[(x + rr * (1 + .1 * nz(cos(i / N * TAU) * 2 + y * 5, sin(i / N * TAU) * 2, 0, 1)) * cos(i / N * TAU), y + yy + .05 * sin(i * 1.1) * (rr > .5), z + rr * (1 + .1 * nz(cos(i / N * TAU) * 2 + y * 5, sin(i / N * TAU) * 2, 0, 1)) * sin(i / N * TAU)) for i in range(N)] for yy, rr in ((-.62, .2), (-.3, .24), (-.1, r * .6), (.0, r * .95), (.05, r), (.1, r * .96), (.02, r * .5), (-.02, .05))]), m))
    o += [obj('br', *sphere(.62, 26, 16), g, [], (-1.2, .2, .7), (0, 0, 0), (1, .85, 1)), obj('br', *sphere(.4, 20, 12), g, [], (1.1, .1, -.9), (0, 1, 0), (1, .8, 1))]; return join('coralB', *o)
@item
def coralC(): # 管狀海綿加海扇
    m = reefm('rc', '#f29ac0', '#b0487e', '#ffe6f2'); f = Mat('fan'); v = f.cells(9, feature='DISTANCE_TO_EDGE').ss(.07, .02); f.bump(v, .02).done(f.mix(v, '#c8503a', '#ffc49a'), .6); o = []
    for x, z, h, r, t in ((0, 0, 1.9, .3, .1), (.55, .2, 1.35, .25, .3), (-.5, .25, 1.5, .27, -.28), (.15, -.5, 1.1, .22, .1), (-.25, .65, .8, .2, -.1)): o.append(obj('tu', *lathe([(r * .55, -.3), (r * .7, 0), (r * .95, h * .5), (r * 1.05, h * .9), (r * 1.12, h), (r * .9, h + .04), (r * .72, h - .05), (r * .6, h * .45), (0, h * .4)], 14), m, [], (x, 0, z), (0, 0, -t)))
    def fan(a, b): q = (a - .5) * 2.5; r = b * 1.75 * (1 + .1 * sin(a * 19) * b); return (sin(q) * r - 1.0, cos(q) * r + .1, -.35 + .14 * sin(a * 9 + b * 5))
    return join('coralC', *o, grid('fn', fan, 18, 9, f, [('solid', .05)]), obj('fs', *pipe([(-1, -.4, -.35), (-1, .4, -.35)], .09, 7), f))
@item
def kelp():
    g = Mat('kelp'); mid = g.attr('loc'); c = g.mix((g.y / 16).ss(0, 1), '#5c8a2c', '#dbe070'); c = g.mix(g.noise(1.4, detail=5) * .5, c, '#a08a34'); c = g.mix((g.noise(14, stretch=(1, .15, 1)).ss(.5, .7)) * .4, c, '#1c3c14'); g.bump(g.noise(3, stretch=(1, .4, 1)), .05).done(c, .35); o = []
    for k in range(4):
        q = k * 1.7; B = Vector((1.1 * cos(q), 0, 1.1 * sin(q))); H = (16, 13, 14.5, 11)[k]; P = lambda y: B + Vector((.6 * sin(y * .5 + k), y, .6 * cos(y * .4 + k * 2))); o.append(obj('st', *pipe([tuple(P(H * i / 9)) for i in range(10)], lambda t: .07 - .03 * t, 4), g))
        for i in range(15):
            y = .9 + i * (H - 1) / 15; a = i * 2.4 + k; d = Vector((cos(a), .35, sin(a))); s = Vector((-sin(a) * .45, .85, cos(a) * .45)); L = 2.7 - .9 * abs(i / 15 - .5); W = .36; p = P(y); V = []
            for j in range(6): t = j / 5; c0 = p + d * L * t + Vector((0, -1.5 * t * t, 0)); w = W * sin(pi * min(1, t * .9 + .1)) ** .7 + .01; V += [tuple(c0 - s * w), tuple(c0 + Vector((0, .05 * (-1) ** j, 0))), tuple(c0 + s * w)]
            o += [obj('bl', V, [(j * 3 + e, j * 3 + e + 1, j * 3 + e + 4, j * 3 + e + 3) for j in range(5) for e in (0, 1)], g)] + ([obj('fl', *sphere(.11, 5, 3), g, [], tuple(p + d * .12))] if i % 3 == 0 else [])
    return join('kelp', *o)
def fish(name, paint, deep, tall, rough=.22):
    g = Mat(name + 'm'); sc = g.cells(24, stretch=(.5, 1.3, 1), feature='DISTANCE_TO_EDGE').ss(.0, .12); c = paint(g); c = g.mix((sc * -1 + 1) * .3, c, '#0a1420'); c = g.mix((g.y / deep).ss(-.5, -1.1) * .45, c, '#ffffff'); c = g.mix((g.cavity(.08) * -1 + 1) * .5, c, '#081018'); g.bump(sc, .0025).done(c, rough); w = flat('fe', '#f7f2d8', '#d8c67a', .1); k = flat('fp', '#06070a', '#000000', .05); N = 12; prof = [(-1.02, .03, .03), (-.95, .1, .14), (-.78, .2, .34), (-.5, .29, .62), (-.15, .32, .86), (.25, .27, .84), (.6, .17, .56), (.85, .09, .28), (1.0, .06, .22)]
    o = [obj('bd', *loft([[(x * cos(a), y * deep * sin(a), z) for a in (i / N * TAU for i in range(N))] for z, x, y in prof]), g)]
    def fin(P): n = len(P) // 2; return obj('fn', P, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], g, [('solid', .02)])
    d = deep; o += [fin([(0, y * d * .2, .95) for y in (-1, -.5, 0, .5, 1)] + [(0, y * d * .95, 1.6 - .28 * (1 - abs(y))) for y in (-1, -.5, 0, .5, 1)]), fin([(0, d * .78 * (1 - .5 * (i / 5) ** 2), -.4 + i * .22) for i in range(6)] + [(0, d * (.95 + tall * sin(pi * (i + 1) / 7)) * (1 - .35 * (i / 5) ** 2), -.25 + i * .24) for i in range(6)]), fin([(0, -d * .74 * (1 - .4 * (i / 4) ** 2), .1 + i * .16) for i in range(5)] + [(0, -d * (.85 + tall * .7 * sin(pi * (i + 1) / 6)), .24 + i * .18) for i in range(5)])]
    for s in (1, -1): o += [fin([(s * .28, -.05 * d - y * .16, -.35) for y in (0, .5, 1)] + [(s * .62, -.02 - y * .34 * d, .05 + y * .12) for y in (0, .5, 1)]), obj('ey', *sphere(.085, 9, 6), w, [], (s * .175, .1 * d + .06, -.72), (0, s * .25, 0), (.62, 1, 1)), obj('ep', *sphere(.052, 8, 5), k, [], (s * .212, .1 * d + .06, -.735), (0, s * .25, 0), (.5, 1, 1))]
    return join(name, *o)
@item
def fishA(): return fish('fishA', lambda g: g.mix((((g.z + .5).abs().ss(.16, .14)).max((g.z - .12).abs().ss(.17, .15))).max((g.z - .78).abs().ss(.1, .08)), g.mix(g.noise(2) * .5, '#ff7a1c', '#e04a0a'), '#fdfbf2'), .62, .35)
@item
def fishB(): return fish('fishB', lambda g: g.mix(g.z.ss(.72, .8), g.mix((g.noise(1.1, warp=.6) + g.y * .3).ss(.52, .58), '#2a62d8', '#0c1746'), '#ffd426'), .78, .25)
@item
def fishC(): return fish('fishC', lambda g: g.mix((g.y * 3 + .1).ss(-.3, .5), '#e6edf0', g.mix(((g.z * 7).sin()).ss(.3, .6), '#4f7f8c', '#1e3a4a')), .5, .2, .14)
@item
def whale():
    g = Mat('whsk'); n = g.noise(.35, detail=8, rough=.65); bel = (g.y + g.noise(.5) * 1.6).ss(-1.2, -2.6); gr = ((g.x.m('ARCTAN2', g.y * -1 + 2) * 26).sin()).ss(-.5, .3) * (g.y + .2).ss(-.6, -1.4) * g.z.ss(5, 1); c = g.mix(n.ss(.3, .7), '#2b4560', '#4a6b86'); c = g.mix(bel, c, '#dfe7e6'); c = g.mix(gr * .75, c, '#7f97a6'); ba = g.cells(3.2).ss(.2, .1) * g.noise(.4, detail=2).ss(.56, .62); c = g.mix(ba, c, '#e8e0c8'); scar = g.noise(1.4, stretch=(1, 1, .1), detail=3).ss(.66, .7); c = g.mix(scar * .5, c, '#9fb4c2'); c = g.mix((g.cavity(1.) * -1 + 1) * .7, c, '#0c1824'); g.bump(gr * -1, .35).bump(ba, .15).bump(n, .12).done(c, .32); k = flat('wheye', '#0a0c10', '#000000', .08)
    P = [ell((0, 0, -6), (7.6, 6.2, 13.5)), ell((0, -1.6, -14), (6.2, 4.4, 8.5)), ell((0, -2.9, -9), (6.6, 4.6, 12)), ell((0, .6, 6), (5.2, 4.6, 12)), ell((0, 1.4, 14), (2.9, 2.8, 9)), ell((0, 2.0, 20), (1.5, 1.5, 6)), con((0, 4.6, 7), (0, 6.3, 9.4), 1.1, .35), ell((0, 5.0, -12.5), (1.3, .7, 1.8))] + both(ell((3.2, 2.3, 25.0), (3.6, .8, 1.9), (0, -.5, .1)), ell((6.0, 2.6, 26.6), (1.7, .55, 1.1), (0, -.8, .1)), ell((6.9, -.9, -15.2), (.9, .8, 1.1)), *[ell((lerp(6.2, 15.2, t), lerp(-2.9, -6.6, t), -7 + 6.5 * t ** 1.4), (1.7, .75 - .15 * t, 2.1 - 1.2 * t)) for t in (i / 7 for i in range(8))]) # 胸鰭是一串橢圓，才不會分岔
    o = [blob('wh', P, g, .34, 4, 5200, lambda x, y, z: .12 * nz(x, y, z, .3))] + [obj('ey', *sphere(.5, 12, 8), k, [], (s * 7.0, -.6, -15.9)) for s in (1, -1)]; return join('whale', *o)

# ───────── 隧道口：中心在管子中央，+z 朝外 ─────────
@item
def portal_candy(): # 花圈，只繞上面，底下是水道
    arc = lambda t: -.5 + t * (pi + 1.)
    vn = Mat('vine'); n = vn.noise(5, warp=1, detail=6); c = vn.mix(n.ss(.3, .7), '#4e3016', '#9a6e3a'); vn.bump(n, .05).done(vn.mix((vn.cavity(.2) * -1 + 1) * .9, c, '#140c04'), .8); lf = Mat('leafg'); rr = lf.attr('loc'); mid = lf.lx.abs().ss(.02, .0); vein = ((lf.ly + lf.lx.abs() * .8) * 30).sin().ss(.6, .95); c = lf.mix(lf.noise(3), '#2f7a22', '#79b23a'); c = lf.mix(vein * .35 + mid * .6, c, '#c6e38a'); lf.bump(vein, .01).done(lf.mix((lf.cavity(.15) * -1 + 1) * .7, c, '#0a1c06'), .4); o = []
    for k in range(4): N = 46; o.append(obj('vi', *pipe([((2.62 + .13 * cos(q * 9 + k * pi / 2)) * cos(q), (2.62 + .13 * cos(q * 9 + k * pi / 2)) * sin(q), .13 * sin(q * 9 + k * pi / 2)) for q in (arc(i / N) for i in range(N + 1))], .085, 6), vn))
    LV = [(x * w, y, .05 * abs(x) - .12 * y * y) for y, w in ((0, .02), (.12, .13), (.3, .17), (.48, .11), (.62, .0)) for x in (-1, 0, 1)]; LF = [(j * 3 + e, j * 3 + e + 1, j * 3 + e + 4, j * 3 + e + 3) for j in range(4) for e in (0, 1)]
    for i in range(72): a = arc((i + .5) / 72) + U(-.03, .03); r = 2.66 + U(-.12, .24); o.append(obj('lf', LV, LF, lf, [], (r * cos(a), r * sin(a), U(-.02, .26)), (U(-.5, .9), U(-.5, .5), a + U(-1.5, 1.5) - pi / 2), U(.75, 1.25)))
    def bloom(c, d, e, at, rot, s): # 扶桑花：五片皺皺的花瓣和花蕊
        m = Mat('bl' + c); r = (m.lx * m.lx + m.ly * m.ly) ** .5; v = ((m.ly.m('ARCTAN2', m.lx) * 40).sin()).ss(.5, 1.); k = m.mix(r.ss(.02, .17), e, c); k = m.mix(r.ss(.2, .42) * .6, k, d); m.bump(v, .0012).done(m.mix(v * .1, k, e), .55); V, F = [], []
        for j in range(5):
            b = len(V); q = j / 5 * TAU
            for u in range(5):
                for w in (-1, -.5, 0, .5, 1): t = u / 4; R = .03 + .38 * t; W = .2 * (t * (1.25 - t) * 2.6) ** .6 + .015; x, y = R - .05 * abs(w) * t, W * w; V.append((x * cos(q) - y * sin(q), x * sin(q) + y * cos(q), .16 * t ** .6 - .1 * t * t + .025 * sin(w * 7 + u) * t + .012 * (w + 1)))
            F += [(b + u * 5 + w, b + (u + 1) * 5 + w, b + (u + 1) * 5 + w + 1, b + u * 5 + w + 1) for u in range(4) for w in range(4)]
        return [obj('bl', V, F, m, [], at, rot, s), obj('pi', *pipe([(0, 0, 0), (.02, .01, .16), (.05, .02, .3)], lambda t: .018 + .012 * (t > .6), 6), YL, [], at, rot, s)] + [obj('pd', *sphere(.022, 5, 4), YL, [], at, rot, s * 1.) for _ in ()]
    YL = flat('pist', '#ffd83a', '#e8960a', .5); C = [('#ff3f7e', '#ff9cc0', '#8a0030'), ('#ffc21a', '#ffe88a', '#c03a00'), ('#ff6a2a', '#ffb07a', '#8a1400'), ('#fdf7ee', '#ffffff', '#e0407a'), ('#9a5af0', '#d4b4ff', '#3c0a80')]
    for i in range(15): a = arc((i + .5) / 15); r = 2.72 + U(-.06, .14); o += bloom(*C[i % 5], (r * cos(a), r * sin(a), .24), (U(-.35, .35), U(-.35, .35), U(0, 6)), U(.95, 1.35))
    return join('portal-candy', *o)
@item
def portal_sunset(): # 礦坑木架
    w = wood('beamw', '#a06c3c', '#5a3820', k=(1, .1, 1)); w2 = wood('beamx', '#8d5f36', '#4e301a', k=(.1, 1, 1)); ir = metalp('miron', '#3b3734', k=1.1, rough=.5, met=.6); gl = glass('mlamp', '#ffe9a6', '#ff9a2e'); rk = stone('mrock', '#b3623a', '#6e3018', 0)
    def beam(a, b, t, m=w): a, b = Vector(a), Vector(b); d = b - a; L = d.length; return obj('bm', *box(t, L, t * .92), m, [('bevel', .035, 2)], tuple((a + b) / 2), (0, 0, -math.atan2(d.x, d.y)))
    o = [obj('rg', *torus(2.5, .13, 48, 8), ir, [], (0, 0, -.1), (pi / 2, 0, 0))]
    for s in (1, -1): o += [beam((s * 3.0, -3.2, .1), (s * 2.82, 2.8, .1), .5), beam((s * 2.75, 1.35, .28), (s * 1.3, 2.75, .28), .28), beam((s * 2.95, -1.1, .36), (s * 3.05, .3, .36), .24)] + [obj('pl', *box(.56, .9, .05), ir, [('bevel', .015, 1)], (s * 2.84, y, .36)) for y in (2.35, -.6)] + [obj('bt', *lathe([(.055, 0), (.055, .05), (0, .07)], 6), ir, [], (s * 2.84 + e * .17, y + f * .3, .38), (pi / 2, 0, 0)) for y in (2.35, -.6) for e in (-1, 1) for f in (-1, 1)] + [obj('lh', *pipe(curve([(s * 2.6, 2.3, .4), (s * 2.3, 2.42, .55), (s * 2.25, 2.2, .6)], 6), .025, 5), ir), obj('lc', *lathe([(.15, 0), (.17, .05), (.05, .2), (0, .22)], 10), ir, [], (s * 2.25, 1.98, .6)), obj('lg', *lathe([(0, -.3), (.12, -.28), (.135, -.14), (.12, 0), (0, 0)], 10), gl, [], (s * 2.25, 1.99, .6)), obj('lb', *lathe([(0, -.06), (.15, -.05), (.15, 0), (0, .01)], 10), ir, [], (s * 2.25, 1.69, .6))] + [obj('lw', *pipe([(s * 2.25 + .135 * cos(q), 1.99, .6 + .135 * sin(q)), (s * 2.25 + .135 * cos(q), 1.69, .6 + .135 * sin(q))], .012, 4), ir) for q in (0, 1.57, 3.14, 4.71)]
    o += [beam((-3.6, 2.95, .1), (3.6, 3.05, .1), .56, w2), beam((-3.2, 3.52, -.05), (3.3, 3.42, -.05), .34, w2)] + [beam((x, 3.3, -.3), (x + U(-.1, .1), 4.0 + U(-.1, .2), -.3), .3) for x in (-2.4, -1.2, 0, 1.3, 2.5)]
    for i in range(16): a = U(-.25, pi + .25); r = U(3.0, 3.6); d = U(.35, .75); o.append(obj('rk', *sphere(d, 7, 5), rk, [], (r * cos(a) * 1.08, r * sin(a) + .1, U(-.7, -.35)), (U(0, 3), U(0, 3), 0), (1, U(.6, .9), .8), True))
    sg = wood('msign', '#c79a5a', '#7e5630', k=(.1, 1, 1)); ar = Mat('mskull'); o += [obj('sg', *box(1.9, .62, .09), sg, [('bevel', .03, 1)], (0, 2.98, .46), (0, 0, .03))] + [obj('sc', *box(.1, .34, .02), ir, [], (x, 2.98, .52), (0, 0, z)) for x, z in ((-.5, .8), (-.34, -.8), (-.02, .8), (.14, -.8), (.46, .8), (.62, -.8))]; return join('portal-sunset', *o)
@item
def portal_sky(): # 冰柱
    ic = Mat('ice'); n = ic.noise(1.6, detail=7, warp=.8); c = ic.mix(n.ss(.3, .75), '#4fa6de', '#e2f5ff'); c = ic.mix(ic.edge(.05) * .8, c, '#ffffff'); c = ic.mix((ic.cavity(.3) * -1 + 1) * .7, c, '#12508c'); ic.bump(n, .03).bump(ic.cells(3, feature='DISTANCE_TO_EDGE').ss(.04, 0), .003).done(c, .07); sn = Mat('psnow'); sn.bump(sn.noise(4), .05).done(sn.mix((sn.cavity(.3) * -1 + 1) * .8, '#ffffff', '#9cc2e6'), .6); o = [obj('rg', *torus(2.58, .24, 64, 10, TAU, lambda q: 1 + .2 * nz(cos(q) * 3, sin(q) * 3, 1, 1)), ic, [], (0, 0, 0), (pi / 2, 0, 0))]
    for i in range(58): a = i / 58 * TAU + U(-.05, .05); l = U(.55, 1.75) * (1 + .25 * (i % 5 == 0)); w = U(.13, .27); o.append(obj('cr', *loft([[(r * cos(q), y, r * sin(q)) for q in (k / 6 * TAU for k in range(6))] for y, r in ((-.2, w * .9), (l * .62, w), (l, .01))]), ic, [], (2.55 * cos(a), 2.55 * sin(a), U(-.12, .22)), (U(-.35, .35), U(0, 3), a - pi / 2 + U(-.3, .3)), 1, True))
    for i in range(22): a = pi * (.13 + .74 * i / 21); l = U(.3, 1.05) * sin(a); o.append(obj('ci', *lathe([(0, -l), (.02, -l * .85), (.05, -l * .4), (.1, 0), (0, .1)], 7), ic, [], (2.42 * cos(a), 2.42 * sin(a), .16 + U(-.05, .08))))
    o += [blob('sn', [ell((2.75 * cos(a), 2.75 * sin(a), .02), (.42, .26, .36)) for a in (pi * (.12 + .76 * i / 13) for i in range(14))], sn, .08, 4, 900)]; return join('portal-sky', *o)
@item
def portal_ocean(): # 銅管法蘭
    b = Mat('brass'); n = b.noise(2.5, detail=8, rough=.7); v = (n + (b.cavity(.12) * -1 + 1) * .4).ss(.56, .7); c = b.mix(b.noise(1.2) * .5, '#e0a848', '#9a6420'); c = b.mix(v, c, '#3f9a86'); b.bump(n, .01).done(c, v * .5 + .2, v * -.8 + 1.); bn = flat('barn', '#e9e2cc', '#9c937c', .8); gl = glass('port', '#bff4ff', '#4ac0e8'); o = [obj('fl', *lathe([(2.38, -.3), (2.5, -.3), (2.5, -.12), (2.98, -.12), (3.02, -.08), (3.02, .1), (2.98, .14), (2.62, .14), (2.58, .2), (2.58, .34), (2.5, .4), (2.4, .36), (2.38, .2)], 72), b, [], (0, 0, 0), (pi / 2, 0, 0)), obj('rp', *torus(2.5, .075, 72, 7), b, [], (0, 0, .36), (pi / 2, 0, 0))]
    for i in range(24): a = i / 24 * TAU; o += [obj('bt', *lathe([(.1, 0), (.1, .1), (.085, .12), (0, .12)], 6), b, [], (2.8 * cos(a), 2.8 * sin(a), .13), (pi / 2, 0, 0)), obj('ws', *lathe([(.135, 0), (.135, .03), (0, .03)], 10), b, [], (2.8 * cos(a), 2.8 * sin(a), .12), (pi / 2, 0, 0))]
    for a in (.8, pi - .8): o += [obj('lm', *torus(.26, .06, 20, 8), b, [], (3.25 * cos(a), 3.25 * sin(a), .12), (pi / 2, 0, 0)), obj('lg', *sphere(.22, 12, 8), gl, [], (3.25 * cos(a), 3.25 * sin(a), .1)), obj('lr', *pipe([(3.0 * cos(a), 3.0 * sin(a), 0), (3.25 * cos(a), 3.25 * sin(a), 0)], .12, 8), b)]
    for i in range(34): a = U(0, TAU); r = U(2.6, 3.0); q = U(.05, .12); o.append(obj('bn', *lathe([(q, 0), (q * .55, q * .9), (q * .3, q * .8), (0, q * .5)], 7), bn, [], (r * cos(a), r * sin(a), .13), (pi / 2, 0, 0)))
    return join('portal-ocean', *o)

# ───────── 支柱：一節四公尺往下疊；頭是托住水道的鞍座，腳是水泥墩 ─────────
@item
def post(): # 一場有上千節，面數要少
    g = metalp('steel', '#c9d2d6', k=.55, rough=.38); return join('post', obj('p', *pipe([(0, -2, 0), (0, 2, 0)], .3, 12, False), g), *[obj('f', *lathe([(.3, -.05), (.44, -.05), (.44, .05), (.3, .05)], 12), g, [], (0, y, 0)) for y in (-1.93, 1.93)])
@item
def post_wood(): g = wood('logp', '#9c6a3e', '#54341c', k=(1, .1, 1)); ir = metalp('bandp', '#47413c', k=1., rough=.5, met=.6); return join('post-wood', obj('p', *pipe([(0, -2, 0), (.01, -1, .01), (0, 1, 0), (0, 2, 0)], lambda t: .31 + .02 * sin(t * 7), 12, False), g), *[obj('f', *lathe([(.3, -.09), (.35, -.09), (.35, .09), (.3, .09)], 14), ir, [], (0, y, 0)) for y in (-1.85, 1.7)])
@item
def post_head(): # y = 0 是水道底部，往下
    g = metalp('steelh', '#c9d2d6', k=.55, rough=.38); rb = flat('rub', '#1c1e20', '#0c0d0e', .7); arc = [(2.5 * sin(a), 2.5 - 2.5 * cos(a), 0) for a in (-.45 + i * .1 for i in range(10))]; return join('post-head', obj('s', *loft([[(x, y + d, z) for d, z in ((-.2, -.22), (-.2, .22), (-.06, .22), (-.06, -.22))] for x, y, _ in arc]), g, [('bevel', .02, 1)]), obj('r', *loft([[(x * .985, y + d, z) for d, z in ((-.06, -.18), (-.06, .18), (.02, .18), (.02, -.18))] for x, y, _ in arc]), rb), obj('c', *lathe([(.3, -1.5), (.36, -1.4), (.36, -1.1), (.24, -.9), (.22, -.3), (0, -.28)], 16), g), *[obj('a', *pipe([(s * .2, -1.05, 0), (s * .9, -.02, 0)], .09, 8), g) for s in (1, -1)])
@item
def post_foot(): # y = 0 是地面
    c = stone('conc', '#b9b4aa', '#8a857b', .35); g = metalp('steelf', '#aab2b6', k=.9, rough=.45); return join('post-foot', obj('c', *lathe([(1.05, -1.3), (.98, .1), (.9, .22), (0, .22)], 10), c, [('bevel', .04, 1)]), obj('p', *box(1.0, .07, 1.0), g, [('bevel', .015, 1)], (0, .26, 0)), *[obj('b', *lathe([(.06, 0), (.06, .09), (.03, .1), (.03, .18), (0, .18)], 6), g, [], (x * .4, .28, z * .4)) for x in (-1, 1) for z in (-1, 1)], *[obj('g', [(.28, .28, -.02), (.5, .28, -.02), (.28, .62, -.02), (.28, .28, .02), (.5, .28, .02), (.28, .62, .02)], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], g, [], (0, 0, 0), (0, i * pi / 2, 0)) for i in range(4)])

# ───────── 起點平台、終點門 ─────────
@item
def start(): # 原點在出水口，+z 是後面
    d = wood('sdeck', '#bb8a56', '#7c5430', plank=.3, axis='z', k=(.12, 1, 1)); b = wood('sbeam', '#8f6238', '#55371e', k=(1, 1, .1)); m = metalp('spole', '#eef2f2', k=.15, rough=.22); rp = flat('srope', '#e2cf9c', '#97804e', .8); o = [obj('dk', *box(3.5, .1, 4.3), d, [('bevel', .02, 1)], (0, -.05, 2.15)), obj('mt', *box(1.7, .03, 2.6), flat('mat', '#1f6f9a', '#124760', .75), [('bevel', .01, 1)], (0, .01, 1.9))]
    for s in (1, -1): o += [obj('bm', *box(.18, .32, 4.4), b, [('bevel', .03, 1)], (s * 1.5, -.26, 2.15)), obj('pl', *pipe([(s * 1.18, 0, .4), (s * 1.18, 2.62, .4)], .07, 14), m), obj('cl', *lathe([(.19, 0), (.19, .03), (.1, .06), (.09, .16), (.07, .16)], 14), m, [], (s * 1.18, 0, .4)), obj('bx', *box(.08, .1, 4.1), b, [('bevel', .02, 1)], (s * 1.66, .55, 2.35))] + [obj('rp', *pipe([(s * 1.66, -.3, z), (s * 1.66, 1.05, z)], .045, 9), m) for z in (1.15, 2.2, 3.2, 4.2)] + [obj('rs', *pipe([(s * 1.66, .98 - .1 * sin(pi * t) * 1., lerp(z, z + 1.0, t)) for t in (0, .25, .5, .75, 1)], .022, 5), rp) for z in (1.15, 2.2, 3.2)]
    return join('start', *o)
@item
def start_paint(): # 白色，遊戲裡染成水道的顏色
    w = Mat('spaint'); w.done(w.mix((w.cavity(.1) * -1 + 1) * .6, w.mix(w.noise(4, detail=6).ss(.6, .75) * .3, '#ffffff', '#b8b0a4'), '#55504a'), .28); return join('start-paint', *[q for s in (1, -1) for q in (obj('a', *lathe([(.0, -.13), (.1, -.1), (.135, 0), (.1, .1), (0, .13)], 14), w, [], (s * 1.18, 2.68, .4)), obj('b', *pipe([(s * 1.18, .18, .4), (s * 1.18, .62, .4)], .085, 14), w), obj('c', *pipe([(s * 1.66, 1.07, 1.05), (s * 1.66, 1.07, 4.3)], .06, 9), w))], obj('d', *box(3.5, .14, .12), w, [('bevel', .03, 2)], (0, -.06, -.02)))
@item
def goal(): # 半寬 5.75
    m = metalp('gpole', '#f2f5f5', k=.12, rough=.2); g = Mat('check'); a = ((g.x * 1.913).floor() + ((g.y - 3.5) * 2.38).floor()) % 2.; c = g.mix(a.ss(.4, .6), '#f8f6ee', '#14161a'); c = g.mix(g.noise(2, detail=6).ss(.55, .8) * .2, c, '#8a7a66'); g.bump(g.noise(.9, warp=1), .06).done(c, .6); r = flat('gred', '#e2291e', '#9c120c', .2); y = flat('gyel', '#ffcb2e', '#d98c00', .25); h = 5.75; o = [grid('bn', lambda p, q: ((p - .5) * 2 * h, 3.5 + q * 1.26, .07 * sin(p * 19) * (1 - q * .6)), 40, 3, g, [('solid', .05)]), obj('tb', *pipe([(-h, 4.86, 0), (h, 4.86, 0)], .1, 12), m), obj('lb', *pipe([(-h, 3.42, 0), (h, 3.42, 0)], .06, 9), m)]
    for s in (1, -1): o += [obj('pl', *pipe([(s * h, -1.4, 0), (s * h, 5.3, 0)], .15, 16), m), obj('bl', *sphere(.27, 18, 12), r, [], (s * h, 5.5, 0)), obj('ft', *lathe([(.42, -1.5), (.4, -1.2), (.2, -1.0), (.15, -1.0)], 16), m, [], (s * h, 0, 0))] + [obj('sr', *torus(.155, .03, 16, 6), r, [], (s * h, y_, 0), (0, 0, 0), (1, 3, 1)) for y_ in (.4, 1.2, 2.0, 2.8)]
    for i in range(23): x = (i / 22 - .5) * 2 * h * .97; o.append(obj('bu', *sphere(.085, 7, 5), (y, r)[i % 2], [], (x, 5.02, 0)))
    V, F = [], []; C = [flat(f'pn{i}', c, c, .6) for i, c in enumerate(('#ff4a3a', '#ffcb2e', '#2aa7e8', '#37c65a'))]
    for i in range(26): x = (i + .5) / 26 * 2 * h - h; y0 = 3.34 - .18 * sin(pi * ((i + .5) / 26 * 4 % 1)); o.append(obj('pn', [(x - .17, y0, 0), (x + .17, y0, 0), (x, y0 - .42, .04)], [(0, 2, 1)], C[i % 4], [('solid', .015)]))
    return join('goal', *o)
def whole(o): # 把重複的那一片轉滿一圈，接回本體
    if o.name not in SLICE: return o
    q, n = SLICE[o.name]; return join(o.name, o, *[copy(q, rot=(0, i / n * TAU, 0)) for i in range(1, n)], q)
L_ = [f() for n, f in IT.items() if n in ONLY]
if 'shots' in ARGS:
    L_ = [whole(o) for o in L_]; print('TRIS', {o.name: tris(o) for o in L_}, flush=True); cam = studio(); SIDE = {'hutT': (.6, .3, 1), 'hutS': (.6, .3, 1), 'ruin': (.5, .35, 1), 'lighthouse': (.5, .25, 1), 'boat': (-1, .25, -.6), 'whale': (-.9, .2, -.8), 'goal': (-.2, .1, -1)}
    [shoot(cam, o, f'{OUT}/look-{o.name}.png', 440, (0, 0, 0), (.25, .1, 1) if 'portal' in o.name else (-1, .15, -.5) if 'fish' in o.name else (-.6, .5, -1) if 'start' in o.name else SIDE.get(o.name, (-.4, .25, -1)), samples=12) for o in L_]; sys.exit()
A_ = L_ + [q for q, _ in SLICE.values()]; unwrap(A_, {**ONLY, **{q.name: ONLY[n] for n, (q, _) in SLICE.items()}}); maps = bake(A_, SIZE, NAME, OUT); f = final(NAME, maps, True) if NAME == 'scene' else None
for o in A_:
    o.data.materials.clear(); [setattr(p, 'material_index', 0) for p in o.data.polygons]
    if f: o.data.materials.append(f)
L_ = [whole(o) for o in L_]; print('TRIS', NAME, {o.name: tris(o) for o in L_}, sum(map(tris, L_)), flush=True)
if NAME != 'scene':
    for o in L_: o.name = NAME + '-' + o.name.split('-')[0] # portal-candy → candy-portal
    for m, z, q in zip(maps, (SIZE, SIZE // 2, SIZE // 4), (84, 86, 82)): m.scale(z, z); m.file_format = 'WEBP'; m.save(filepath=f'{OUT}/{m.name}.webp', quality=q)
export(f'{OUT}/{NAME}.glb', L_)
