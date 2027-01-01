# 特殊事件：飛天海盜船、飛碟、大章魚、貨機、降落傘、巨浪門、海鷗、起點橫桿。用法：Blender -b --factory-startup -P events.py -- 工作資料夾 圖集大小 [只做哪幾個] [shots]
# 名字結尾是 -glow 的會在遊戲裡自己發光；章魚腳的貼圖在 arm.py
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT, SIZE = ARGS[0], int(ARGS[1]); ONLY = ARGS[2].split(',') if len(ARGS) > 2 and ARGS[2] != 'shots' else None; fresh(); random.seed(8); IT = {}
def item(f): IT[f.__name__.replace('_', '-')] = f; return f
def flat(name, c, d=None, rough=.35, metal=0., cav=.06): g = Mat(name); b = g.mix(g.noise(4) * .6, c, d or c); b = g.mix((g.cavity(cav) * -1 + 1) * .85, b, '#0c0806'); return g.bump(g.noise(40, detail=3), .002).done(b, g.noise(9) * .15 + rough, metal)
def wood(name, c, d, k=(1, 1, .12), plank=None, axis='y', paint=None): # 一片一片的木板，接縫有釘子
    g = Mat(name); gr = g.noise(14, detail=6, rough=.65, warp=.4, stretch=k); b = g.mix(gr.ss(.25, .8), d, c)
    if plank:
        q = {'x': g.x, 'y': g.y, 'z': g.z}[axis] / plank; f = (q % 1. - .5).abs(); gap = f.ss(.44, .48); idn = (q.floor() * 12.9898).sin() * 43758.5; tone = (idn % 1.); b = g.mix(tone * .45, b, d); along = (g.z if axis != 'z' else g.x) * .55 + tone * 3; end = ((along % 1.) - .5).abs().ss(.485, .495); gap = gap.max(end); nail = ((((along % 1.) - .5).abs() - .465) ** 2 * 3.3 + ((f - .25) * plank) ** 2) ** .5; b = g.mix(gap, b, '#120a06'); b = g.mix(nail.ss(.022, .014), b, '#2c2a2c'); g.bump(gap * -1, .035)
    if paint: p = g.noise(3.5, detail=7, rough=.7); b = g.mix(p.ss(.3, .44), b, paint)
    w = g.edge(.03); b = g.mix(w * .55, b, '#c89a62'); b = g.mix((g.cavity(.25) * -1 + 1) * .9, b, '#0e0704'); g.bump(gr, .012).done(b, gr * .25 + .5); return g
def cloth(name, f, rough=.8): g = Mat(name); w = (g.lx * 90).sin() * (g.ly * 90).sin(); fold = g.noise(1.3, warp=1.5, stretch=(1, .35, 1)); b = f(g); b = g.mix(g.noise(2.2, detail=7).ss(.5, .75) * .35, b, '#4a3420'); b = g.mix((g.cavity(.3) * -1 + 1) * .5, b, '#1a100c'); g.bump(fold, .1).bump(w, .004).done(b, rough); return g
def rope(a, b, r, mat, n=6, sag=0.): a, b = Vector(a), Vector(b); return obj('rp', *pipe([tuple(a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t), 0))) for t in (i / 6 * 1. for i in range(7))], r, n), mat)

# ───────── 海盜船：吊在氣球下面飛 ─────────
def hull_at(z, t): # t：-1 龍骨，0 水線，1 船舷。回傳（半寬，高）
    e = abs(z) / 6.4; bow = z < 0; w = 2.35 * max(0, 1 - (e ** (2.6 if bow else 4.5)) * (1 if bow else .42)) + .02; sheer = .55 + 1.15 * e ** 2.2 + (.55 if z > 3.3 else 0); keel = -2.5 + (1.9 * e ** 3 if bow else .7 * e ** 4)
    if t < 0: k = 1 + t; return w * k ** .55 * .92, lerp(keel, -.35, k)
    return w * (.92 + .12 * t), lerp(-.35, sheer, t)
@item
def ship():
    hw = wood('hull', '#8a5a33', '#4a2c18', plank=.34); g = hw; dk = wood('deck', '#b98a57', '#7a5330', plank=.3, axis='x', k=(1, 1, .12)); tr = wood('trim', '#6b2018', '#3d100c', paint='#9c2a1e'); gd = flat('gold', '#e8b64a', '#a06c18', .25, 1.); ir = flat('iron', '#33363d', '#15171b', .4, .9); mast = wood('mast', '#a87646', '#6a4424', k=(1, .1, 1)); rp = flat('rope', '#c9a76a', '#8a6a3a', .8); wn = flat('win', '#ffcf6a', '#ff9a2c', .2)
    zs = [-6.4, -6.2, -5.8, -5.2, -4.4, -3.4, -2.2, -1, .2, 1.4, 2.6, 3.28, 3.32, 4.2, 5.2, 6.0, 6.4]; ts = [-1, -.9, -.75, -.55, -.3, 0, .3, .55, .8, 1]; R = []
    for z in zs: s = [hull_at(z, t) for t in ts]; R.append([(w, y, z) for w, y in s] + [(w * .9, y - .0, z) for w, y in [s[-1]]] + [(w * .9, max(.3 if z < 3.3 else 1.1, -9), z) for w, y in [s[-1]]] + [(-w * .9, max(.3 if z < 3.3 else 1.1, -9), z) for w, y in [s[-1]]] + [(-w * .9, y, z) for w, y in [s[-1]]] + [(-w, y, z) for w, y in s[::-1]])
    o = [obj('h', *loft(R), hw)]
    o += [obj('dk', [(s * hull_at(z, 1)[0] * .9, (.33 if z < 3.3 else 1.13), z) for z in zs for s in (-1, 1)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(zs) - 1)], dk)]
    for t, r, m in ((.99, .1, tr), (.52, .06, gd), (.02, .09, tr)): o += [obj('rl', *pipe(curve([(s * (hull_at(z, t)[0] + .03), hull_at(z, t)[1], z) for z in zs], 40), r, 8), m) for s in (1, -1)]
    o.append(obj('kl', *pipe(curve([(0, 1.9, -6.75), (0, .2, -6.5), (0, -1.1, -5.6), (0, -2.2, -3.6), (0, -2.6, 0), (0, -2.5, 4), (0, -1.9, 6.1), (0, .4, 6.55)], 30), .14, 8), tr))
    # 砲門、大砲
    for s in (1, -1):
        for z in (-3.2, -1.3, .6, 2.5):
            w, y = hull_at(z, .36); o += [obj('pf', *box(.12, .78, .84), tr, [('bevel', .03, 2)], (s * (w + .0), y, z)), obj('pi', *box(.14, .56, .62), ir, [], (s * (w + .01), y, z)), obj('pl', *box(.06, .66, .72), tr, [('bevel', .02, 2)], (s * (w + .36), y + .62, z), (0, 0, s * 1.15)), obj('cn', *lathe([(0, -.3), (.2, -.3), (.24, -.1), (.2, .1), (.19, .62), (.235, .68), (.235, .8), (.14, .82), (.12, .6), (0, .6)], 18), ir, [], (s * (w + .05), y, z), (0, 0, -s * pi / 2))]
        for z in (4.1, 5.2): w, y = hull_at(z, .55); o += [obj('wf', *box(.12, .74, .7), gd, [('bevel', .04, 2)], (s * (w + .01), y + .1, z)), obj('wi', *box(.14, .54, .5), wn, [], (s * (w + .02), y + .1, z))] + [obj('wb', *box(.16, .56, .035), gd, [], (s * (w + .02), y + .1, z)), obj('wb', *box(.16, .035, .52), gd, [], (s * (w + .02), y + .1, z))]
    # 船尾樓、燈、欄杆
    o += [obj('bk', *box(3.1, 1.5, .14), hw, [('bevel', .03, 2)], (0, .95, 3.3)), obj('door', *box(.9, 1.2, .1), tr, [('bevel', .03, 2)], (0, .9, 3.2)), obj('tr', *box(3.1, 2.1, .2), tr, [('bevel', .08, 3)], (0, 1.1, 6.42))] + [obj('sw', *box(.56, .66, .08), wn, [('bevel', .02, 2)], (x, 1.25, 6.54)) for x in (-1, 0, 1)] + [obj('sf', *torus(.42, .05, 4, 6), gd, [], (x, 1.25, 6.56), (pi / 2, pi / 4, 0), (1, 1, 1.15)) for x in (-1, 0, 1)]
    for s in (1, -1):
        for i in range(8): z = -4.4 + i * 1.02; w, y = hull_at(z, 1); o.append(obj('po', *lathe([(.05, 0), (.03, .1), (.06, .22), (.03, .34), (.045, .42)], 8), tr, [], (s * w * .97, y + .02, z)))
        o += [obj('hr', *pipe(curve([(s * hull_at(z, 1)[0] * .97, hull_at(z, 1)[1] + .46, z) for z in (-4.5, -2.5, -.5, 1.5, 3.1)], 16), .05, 7), tr)]
    o += [obj('lp', *pipe([(0, 2.1, 6.5), (0, 2.7, 6.6)], .04, 6), ir), obj('lb', *lathe([(0, -.3), (.16, -.24), (.2, .1), (.1, .24), (0, .34)], 10), wn, [], (0, 2.95, 6.6)), obj('wh', *torus(.42, .05, 24, 8), mast, [], (0, 1.95, 4.3), (pi / 2, 0, 0))] + [obj('ws', *pipe([(0, 0, 0), (.58 * cos(a), .58 * sin(a), 0)], .032, 6), mast, [], (0, 1.95, 4.3)) for a in (i / 8 * TAU for i in range(8))] + [obj('wp', *pipe([(0, 1.1, 4.5), (0, 1.95, 4.42)], .09, 8), tr)]
    for s in (1, -1): o += [obj('br', *lathe([(.0, 0), (.24, 0), (.31, .3), (.24, .62), (0, .62)], 14), mast, [], (s * .9, .33, -3.2 + s * .2)), obj('bh', *torus(.29, .025, 18, 6), ir, [], (s * .9, .48, -3.2 + s * .2)), obj('bh', *torus(.29, .025, 18, 6), ir, [], (s * .9, .8, -3.2 + s * .2))]
    # 船首像：張嘴的骷髏頭
    bn = flat('bone', '#efe3c6', '#b99f6c', .5, cav=.12); o += [blob('sk', [ell((0, 1.55, -7.35), (.36, .4, .42)), ell((0, 1.28, -7.55), (.24, .22, .26)), ell((0, 1.05, -7.5), (.2, .1, .24))], bn, .035, 3, 900)] + [obj('ey', *sphere(.11, 10, 8), ir, [], (s * .15, 1.58, -7.7)) for s in (1, -1)] + [obj('te', *box(.07, .12, .05), bn, [('bevel', .012, 1)], (x * .09, 1.13, -7.76)) for x in (-1.5, -.5, .5, 1.5)] + [obj('bs', *pipe([(0, 1.5, -5.9), (0, 2.5, -9.1)], lambda t: .15 - .07 * t, 10), mast)]
    # 桅杆和帆
    def sail(w, h, x, y, z, m, bulge=1.15):
        n, k = 12, 10; P = lambda i, j, back: ((i / n - .5) * w * (1 - .1 * (j / k)), y + (j / k - .5) * h - .16 * h * (1 - j / k) * (1 - (2 * i / n - 1) ** 2) * -1, z - bulge * cos((i / n - .5) * pi * .92) * sin((j / k * .86 + .1) * pi) - (0 if back else .03))
        return obj('sail', [P(i, j, 1) for j in range(k + 1) for i in range(n + 1)], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(k) for i in range(n)], m, [('solid', .05)])
    stripe = lambda a, b, c, x: cloth(x, lambda g: g.mix(((g.y / c) % 1. - .5).abs().ss(.24, .26), a, b)); red = stripe('#e6d8bb', '#96261f', 1.5, 'clothR')
    def skull(g): # 骷髏加交叉骨頭，帆的中心在 (0, 4)
        u, v = g.x, g.y - 4.15; head = ((u / .82) ** 2 + ((v - .15) / .78) ** 2) ** .5; jaw = (u.abs() / .5).max((v + .62).abs() / .34); eyes = (((u.abs() - .32) / .24) ** 2 + ((v - .08) / .22) ** 2) ** .5; nose = (u.abs() * 1.6).max(0.) + (v + .28).abs() * 1.3; tooth = ((u * 9).sin().abs().ss(.16, .05)) * (v + .6).ss(.06, -.02); b1 = ((u * .5 + v + .75).abs()).max((u.abs() - 1.5) * .6); b2 = ((u * -.5 + v + .75).abs()).max((u.abs() - 1.5) * .6); m = head.ss(1.02, .98).max(jaw.ss(1.03, .97)).max(b1.ss(.13, .11)).max(b2.ss(.13, .11)); m = m * (eyes.ss(.98, 1.02)) * (nose.ss(.16, .2)) * (tooth * -1 + 1); return g.mix(m, '#1b1a22', '#f3ead4')
    blk = cloth('clothB', skull); nav = cloth('clothN', lambda g: g.mix(((g.y / 1.3) % 1. - .5).abs().ss(.24, .26), '#23222c', '#3a3947'))
    for z, h in ((-2.6, 8.7), (1.6, 10.1)):
        o += [obj('ms', *pipe([(0, .2, z), (0, h * .55, z), (0, h, z + .1)], lambda t: .19 - .09 * t, 12), mast), obj('nest', *lathe([(.1, -.05), (.52, 0), (.62, .46), (.56, .46), (.47, .06), (.1, .06)], 16), tr, [], (0, h * .62, z)), obj('tp', *sphere(.14, 10, 7), gd, [], (0, h + .1, z + .1))]
    for w, h, y, z, m in ((4.7, 3.2, 3.5, -2.78, red), (3.9, 2.4, 6.75, -2.76, red), (5.1, 3.9, 4.05, 1.4, blk), (4.1, 2.7, 7.95, 1.44, nav)):
        o += [sail(w, h, 0, y, z, m), obj('yd', *pipe([(-w * .53, y + h * .5, z), (0, y + h * .5 + .05, z), (w * .53, y + h * .5, z)], lambda t: .06 + .05 * (1 - abs(2 * t - 1)), 8), mast)]
    for s in (1, -1):
        for z, h in ((-2.6, 6.3), (1.6, 7.3)):
            for d in (-.7, -.1, .5): o.append(rope((s * 2.25, .75, z + d + .2), (s * .1, h, z), .032, rp, 5))
            for q in (.16, .32, .48, .64): o.append(rope((s * lerp(2.25, .1, q), lerp(.75, h, q), z - .5 + .5 * q), (s * lerp(2.25, .1, q), lerp(.75, h, q), z + .7 - .5 * q), .022, rp, 4))
    o += [rope((0, 2.5, -9), (0, 8.5, -2.6), .03, rp, 5), rope((0, 8.6, -2.6), (0, 10, 1.6), .03, rp, 5), rope((0, 10, 1.7), (0, 2.6, 6.4), .03, rp, 5)]
    fl = cloth('flag', lambda g: g.mix(((g.ly / .3) ** 2 + ((g.lx - .75) / .34) ** 2).ss(1.05, .95), '#15141a', '#f3ead4')); o.append(obj('fg', [(.1 + i * .17, s * .42 * (1 - i * .03), .12 * sin(i * .9)) for i in range(10) for s in (-1, 1)], [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(9)], fl, [('solid', .03)], (0, 10.75, 1.7), (0, -pi / 2, 0)))
    o.append(obj('fp', *pipe([(0, 10, 1.7), (0, 11.3, 1.7)], .035, 6), mast))
    # 補丁氣球
    def balloon(name, a, b):
        g = Mat(name); t = g.lx.m('ARCTAN2', g.lz) * (8 / TAU); k = (t % 2.).ss(.99, 1.01) - (t % 2.).ss(1.99, 2.); seam = ((t % 1.) - .5).abs().ss(.465, .495); patch = (((g.lx - .1) / .32).abs().max(((g.ly + .15) / .26).abs())).ss(1.02, .98) * g.lz.ss(0, -.05); st = patch * ((g.lx * 50).sin() * (g.ly * 50).sin()).ss(.2, .5) * 0.; c = g.mix(k, a, b); c = g.mix(seam * .6, c, '#3a1c12'); c = g.mix(patch, c, '#3f6e8c'); c = g.mix(g.noise(3, detail=6).ss(.5, .8) * .3, c, '#5a3a20'); g.bump(seam * -1, .05).bump(patch, .03).bump(g.noise(1.6), .03).done(c, .4); return g
    bA, bB = balloon('balA', '#c9281e', '#f0dfbb'), balloon('balB', '#e3b23a', '#7c2018')
    for s in (1, -1):
        for z in (-3.7, 0, 3.7):
            y = 7.2 + (2. if z == 0 else 0); P = [(0, -1.25), (.14, -1.2), (.34, -1.0), (.7, -.62), (.94, -.1), (.96, .3), (.8, .72), (.46, .95), (0, 1.02)]; C = curve([(a, b, 0) for a, b in P], 15); o += [obj('bl', *lathe([(max(0, p[0]), p[1]) for p in C], 22), bA if (z == 0) == (s > 0) else bB, [], (s * 3.5, y, z), (0, z, s * -.07), (1.8, 2.05, 1.8))]
            o += [rope((s * (3.5 + 1.2 * cos(a)), y - 1.3, z + 1.2 * sin(a)), (s * 2.2, .95, z * .88), .028, rp, 4) for a in (.3, 1.9, 3.5, 5.1)]
    return join('ship', *o)
# ───────── 飛碟 ─────────
@item
def ufo():
    m = Mat('hullu'); r = (m.x * m.x + m.z * m.z) ** .5; a = m.x.m('ARCTAN2', m.z) * (20 / TAU); ln = ((a % 1.) - .5).abs().ss(.478, .492) * r.ss(1.6, 1.7); rg = lambda R, w=.02: (r - R).abs().ss(w, w * .5); pl = (ln + rg(2.4) + rg(3.5) + rg(4.4)).min(1.); riv = ((((a * 2 % 1.) - .5) * .24) ** 2 * 6 + ((r - 3.35).abs().min((r - 2.55).abs()).min((r - 4.3).abs())) ** 2) ** .5; n = m.noise(3, detail=7); c = m.mix(n, '#b9c4d6', '#7f8ba3'); tone = ((a.floor() * 12.99 + (r * .9).floor() * 78.2).sin() * 4375.5) % 1.; c = m.mix(tone * .35, c, '#5f6a86'); c = m.mix(pl, c, '#12141c'); c = m.mix(riv.ss(.045, .03), c, '#e8eef8'); c = m.mix(n.ss(.6, .8) * .35, c, '#3b3f52'); m.bump(pl * -1, .03).bump(riv.ss(.05, .03), .012).done(c, n * .25 + .16, .92)
    dk = flat('under', '#3d4460', '#1c2030', .3, .9); pu = flat('purp', '#7a46e0', '#3e1f90', .22, .4); P = curve([(0, .78, 0), (1.9, .74, 0), (2.15, .66, 0), (3.4, .46, 0), (4.6, .22, 0), (5.3, .06, 0), (5.42, -.02, 0), (5.3, -.1, 0), (4.4, -.32, 0), (3.3, -.66, 0), (3.1, -.72, 0)], 30); o = [obj('bd', *lathe([(p[0], p[1]) for p in P], 72), m), obj('un', *lathe([(3.15, -.68), (3.0, -1.0), (2.5, -1.3), (1.7, -1.42), (1.6, -1.3), (1.0, -1.28), (0, -1.28)], 48), dk), obj('ri', *torus(2.12, .13, 60, 10), pu, [], (0, .74, 0)), obj('ro', *torus(5.36, .1, 80, 8), pu, [], (0, -.02, 0))]
    for i in range(8): t = i / 8 * TAU; o += [obj('pod', *box(.5, .22, .7), dk, [('bevel', .06, 3)], (2.9 * cos(t), .62, 2.9 * sin(t)), (0, -t + pi / 2, 0)), obj('leg', *lathe([(.1, 0), (.3, -.1), (.34, -.36), (.18, -.42), (0, -.42)], 14), pu, [], (2.25 * cos(t + .4), -1.3, 2.25 * sin(t + .4)))]
    for i in range(14): t = i / 14 * TAU; o.append(obj('sk', *torus(.3, .06, 18, 8), dk, [], (4.62 * cos(t), .24, 4.62 * sin(t)), (-.22 * sin(t) * -1, 0, .22 * cos(t) * -1)))
    # 駕駛艙和外星人
    o += [obj('fl', *lathe([(0, .8), (1.9, .8)], 30), dk), obj('ds', *box(1.7, .5, .5), pu, [('bevel', .12, 3)], (0, 1.0, -1.15), (-.35, 0, 0))] + [obj('lv', *pipe([(s * .5, 1.1, -1.0), (s * .52, 1.5, -.85)], .035, 6), dk) for s in (1, -1)] + [obj('lk', *sphere(.09, 10, 7), pu, [], (s * .52, 1.54, -.83)) for s in (1, -1)]
    k = Mat('alien'); n = k.noise(4); c = k.mix(n, '#79d64a', '#3f9a2a'); c = k.mix(k.noise(9).ss(.6, .68) * .6, c, '#c8f27a'); mo = (((k.x / .24) ** 2 + ((k.y - 1.56 - k.x * k.x * .9) / .035) ** 2)).ss(1.1, .8) * k.z.ss(0, -.1); c = k.mix(mo, c, '#12300c'); c = k.mix((k.cavity(.12) * -1 + 1) * .7, c, '#123a10'); k.bump(k.noise(26), .012).done(c, n * .12 + .18)
    o += [blob('al', [ell((0, 2.0, 0), (.78, .66, .7)), ell((0, 1.62, -.06), (.46, .36, .42)), con((0, 1.4, 0), (0, .95, .05), .2, .34), *both(con((.28, 1.2, 0), (.55, 1.1, -.5), .1, .08), con((.55, 1.1, -.5), (.52, 1.5, -.82), .08, .09), con((.3, 2.5, .05), (.5, 3.1, .1), .07, .045), ell((.52, 3.18, .1), .13))], k, .045, 5, 2600)]; e = Mat('aeye'); hi = ((e.lx + .25) ** 2 + (e.ly - .35) ** 2) ** .5; e.done(e.mix(hi.ss(.2, .14) * e.lz.ss(0, -.1), '#07060c', '#ffffff'), .05); o += [obj('ae', *sphere(1, 20, 14), e, [], (s * .34, 1.98, -.58), (.1, s * -.35, s * -.45), (.2, .32, .12)) for s in (1, -1)]; return join('ufo', *o)
@item
def ufo_glow():
    o = []; C = [flat(f'gl{i}', c, c, .3) for i, c in enumerate(('#7dff6a', '#ffe14a', '#ff5ad0'))]
    for i in range(14): t = i / 14 * TAU; o.append(obj('gl', *sphere(.25, 14, 9), C[i % 3], [], (4.64 * cos(t), .28, 4.64 * sin(t)), (0, 0, 0), (1, .7, 1)))
    for i in range(8): t = i / 8 * TAU + .4; o.append(obj('gl', *sphere(.24, 12, 8), C[0], [], (2.25 * cos(t), -1.72, 2.25 * sin(t)), (0, 0, 0), (1, .5, 1)))
    return join('ufo-glow', *o, obj('gc', *lathe([(1.55, -1.36), (1.2, -1.46), (0, -1.5)], 30), C[0]))
# ───────── 大章魚 ─────────
def octo(name, suck=None): # 濕滑的皮，深淺斑紋；suck：這裡是吸盤那一面
    g = Mat(name); a = g.noise(.55, detail=8, rough=.62, warp=.8); b = g.noise(2.6, detail=6, rough=.65); v = g.cells(5.5, feature='SMOOTH_F1').ss(.5, .05); c = g.mix(a.ss(.3, .7), '#57160f', '#b5452a'); c = g.mix(b.ss(.52, .72) * .7, c, '#e08a58'); c = g.mix(g.cells(1.7).ss(.28, .2) * b.ss(.4, .6) * .55, c, '#f0b98a'); c = g.mix((g.cavity(.5) * -1 + 1) * .85, c, '#260806'); g.bump(a, .25).bump(v, .07).bump(b, .05); return g, c, b
@item
def kraken():
    g, c, n = octo('octo'); g.done(c, n * .2 + .16); parts = [ell((0, 6.6, 1.4), (3.9, 4.6, 4.2), (.35, 0, 0)), ell((0, 9.4, 3.2), (2.5, 2.4, 2.8), (.5, 0, 0)), ell((0, 2.2, -.3), (3.3, 2.6, 3.1)), ell((0, .2, 0), (4.2, 1.8, 4.0)), *both(ell((2.2, 3.3, -2.2), (1.45, 1.35, 1.4)), ell((2.35, 4.25, -2.55), (1.35, .6, 1.1), (.35, 0, -.3)), ell((2.3, 2.1, -2.6), (1.25, .55, 1.0)))] + [con((3.0 * cos(a), .8, 3.0 * sin(a)), (5.2 * cos(a), -1.2, 5.2 * sin(a)), 1.25, .95) for a in (i / 8 * TAU + .2 for i in range(8))] + [ell((cos(a) * 3.1, 6.4 + 2.6 * sin(i * 2.1), 1.6 + sin(a) * 3.5), .55) for i, a in enumerate(j * 2.4 for j in range(11))]
    o = [blob('hd', parts, g, .2, 7, 7000, lambda x, y, z: .16 * nz(x, y, z, .55) + .1 * sin(y * 2.1 + 2 * nz(x, y, z, .3)) * smooth((y - 4) / 3))]
    e = Mat('oeye'); r = (e.lx * e.lx + e.ly * e.ly) ** .5; slit = ((e.lx.abs() / .62) ** 2.4 + (e.ly.abs() / .17) ** 2) ; f = (e.ly.m('ARCTAN2', e.lx) * 30).sin() * .5 + .5; c = e.mix(r.ss(.3, .85), '#ffd34a', '#b85a0e'); c = e.mix(f * r.ss(.2, .6) * .5, c, '#6a2a06'); c = e.mix(r.ss(.86, .95), c, '#1c0a06'); c = e.mix(slit.ss(1.1, .9) * e.lz.ss(0, -.1), c, '#040303'); hi = ((e.lx + .3) ** 2 + (e.ly - .36) ** 2) ** .5; c = e.mix(hi.ss(.15, .1) * e.lz.ss(0, -.1), c, '#ffffff'); e.done(c, .05); o += [obj('ey', *sphere(1, 30, 20), e, [], (s * 2.55, 3.2, -3.0), (0, s * -.38, 0), 1.02) for s in (1, -1)]
    o.append(obj('sp', *pipe(curve([(3.2, 2.2, -.2), (4.5, 2.5, -.7), (5.2, 3.1, -1.4)], 8), lambda t: .8 - .28 * t, 16), g, [('solid', .15)])); return join('kraken', *o)
# ───────── 貨機、降落傘 ─────────
@item
def plane():
    g = Mat('fus'); n = g.noise(2, detail=7); pl = ((g.z * 1.1 % 1.) - .5).abs().ss(.485, .495); red = (g.y + .12 - g.z * .03).ss(.01, -.01); st = (g.y - .02 - g.z * .03).abs().ss(.05, .04); win = (((((g.z + .1) / .62) % 1. - .5).abs() / .28).max((g.y - .3).abs() / .15)).ss(1.05, .95) * g.z.ss(-1.3, -1.2) * g.z.ss(1.7, 1.6); c = g.mix(red, '#f4f2ea', '#e2452c'); c = g.mix(st, c, '#163a66'); c = g.mix(win, c, '#0f1a26'); c = g.mix(pl * .5, c, '#4a4640'); c = g.mix(n.ss(.55, .78) * .3, c, '#6b5a48'); c = g.mix((g.cavity(.15) * -1 + 1) * .7, c, '#1a1410'); g.bump(pl * -1, .012).done(c, n * .15 + .22)
    w = Mat('wing'); pw = ((w.x * .9 % 1.) - .5).abs().ss(.485, .495); tip = w.x.abs().ss(3.62, 3.65); chk = ((w.x * 1.9).floor() + (w.z * 1.9).floor()) % 2.; c = w.mix(tip, '#f4f2ea', w.mix(chk, '#e2452c', '#f7f4ea')); c = w.mix(pw * .6, c, '#4a4640'); c = w.mix(w.noise(2, detail=7).ss(.55, .78) * .3, c, '#6b5a48'); w.bump(pw * -1, .012).done(c, .26); r = flat('redp', '#e2452c', '#a82c18', .25); k = flat('blk', '#16181d', '#050506', .4); m = flat('mtl', '#aab4c0', '#6a7480', .25, .95); y = flat('yl', '#ffcb2a', '#d68c00', .3)
    C = curve([(0, .1, -3.5), (.34, .1, -3.3), (.62, .1, -2.7), (.8, .1, -1.6), (.82, .1, 0), (.74, .14, 1.3), (.5, .26, 2.5), (.24, .36, 3.4), (.04, .4, 3.75)], 26); o = [obj('f', *loft([[(max(.01, p[0]) * cos(a), p[1] + max(.01, p[0]) * 1.02 * sin(a), p[2]) for a in (i / 26 * TAU for i in range(26))] for p in C]), g)]
    def foil(L, ch, th, at, rot=(0, 0, 0), m=w, tap=.72): return obj('wg', *loft([[(x * L, th * (1 - .4 * abs(x)) * s * sin(pi * t) ** .6 * (1 if s > 0 else .5), ((1 - t if s > 0 else t) - .4) * ch * (1 - (1 - tap) * abs(x))) for s, t in [(1, i / 9) for i in range(10)] + [(-1, i / 9) for i in range(1, 9)]] for x in (-1, -.96, -.7, -.4, -.1, .1, .4, .7, .96, 1)]), m, [], at, rot)
    o += [foil(4.6, 1.45, .13, (0, .78, -.35)), foil(1.75, .85, .08, (0, .5, 3.05), m=r), foil(.85, .95, .08, (0, 1.05, 3.05), (0, 0, pi / 2), r, .6)]
    o += [obj('cab', *loft([[(wd * cos(a), .62 + h * max(0, sin(a)) ** .8, z) for a in (i / 14 * pi for i in range(15))] for z, wd, h in ((-2.5, .36, .02), (-2.0, .52, .42), (-1.3, .56, .5), (-.8, .5, .3))], closed=False), k, [('solid', .03)])]
    for x in (-2.15, 2.15):
        o += [obj('en', *lathe([(0, -.95), (.2, -.92), (.3, -.7), (.37, -.4), (.36, .3), (.22, .9), (0, 1.05)], 20), r, [], (x, .62, -.85), (pi / 2, 0, 0)), obj('sp', *lathe([(.17, 0), (.14, .16), (0, .3)], 14), y, [], (x, .62, -1.78), (-pi / 2, 0, 0)), obj('ex', *pipe([(x + .3, .5, -.9), (x + .42, .42, -.2)], .07, 8), m)] + [obj('pb', *loft([[(r_ * .075 * (1.25 - q) + 0, q * .95, r_ * .0 + s * .02) for r_, s in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for q in (.1, .4, .75, 1)]), k, [], (x, .62, -1.82), (0, .35, j / 3 * TAU)) for j in range(3)]
        o += [obj('fl', *loft([[(x + wd * cos(a), -1.05 + .3 * sin(a) * (1 if sin(a) > 0 else 1.15), z) for a in (i / 14 * TAU for i in range(14))] for z, wd in ((-2.6, .03), (-2.3, .2), (-1.4, .32), (.2, .3), (1.3, .05))]), g), *[obj('sr', *pipe([(x, -.85, z), (x * .97, .6, z + .1)], .05, 7), m) for z in (-1.4, -.1)]]
    o += [obj('ht', *box(.9, .04, 1.1), k, [], (0, -.72, 1.0)), obj('ro', *pipe([(0, .9, 3.0), (0, 2.0, 3.35)], .02, 5), m)]; return join('plane', *o)
@item
def chute():
    g = Mat('silk'); a = g.lx.m('ARCTAN2', g.lz) * (12 / TAU); k = (a % 2.).ss(.99, 1.01) - (a % 2.).ss(1.99, 2.); seam = ((a % 1.) - .5).abs().ss(.46, .495); c = g.mix(k, '#f8efe0', '#f0383a'); c = g.mix(seam * .5, c, '#5a2018'); c = g.mix(g.noise(3).ss(.5, .8) * .2, c, '#8a4a3a'); wr = (a * TAU * 3).sin() * g.ly.ss(1.6, .2); g.bump(seam * -1, .05).bump(wr, .03).done(c, .55); N = 48; rp = flat('cord', '#efe7d6', '#b0a488', .8); o = []
    def P(t, i, d=0.): q = i / N * TAU; b = 1 + .055 * abs(sin(q * 6)) * (1 - t * .6); R = (2.95 - d) * sin((1 - t) * pi / 2) ** .8 * b; return (R * cos(q), 4.15 + (2.6 - d) * sin(t * pi / 2) * (1 + .03 * abs(sin(q * 6))), R * sin(q))
    V = [P(j / 10, i) for j in range(11) for i in range(N)]; o.append(obj('cp', V, [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(10) for i in range(N)], g, [('solid', .05)], (0, 0, 0)))
    for i in range(12): q = i / 12 * TAU; o.append(obj('cd', *pipe([(2.9 * cos(q), 4.18, 2.9 * sin(q)), (1.2 * cos(q), 2.3, 1.2 * sin(q)), (.28 * cos(q), .95, .28 * sin(q))], .022, 4), rp))
    return join('chute', *o)
# ───────── 造浪池的門：一圈浪花包著牌子 ─────────
@item
def gate():
    s = Mat('wavb'); n = s.noise(3, warp=1.2); r = ((s.x ** 2 + (s.y - .6) ** 2) ** .5 - 3.4); a = (s.y - .6).m('ARCTAN2', s.x); ba = ((a * 9 + r * 5 + n * 1.2).sin()).ss(-.15, .15); c = s.mix(ba, '#0c6fb8', '#35c1f0'); c = s.mix((r + (a * 18).sin() * .1).ss(.34, .42) * s.y.ss(.5, .7), c, '#f4fbff'); c = s.mix((s.cavity(.15) * -1 + 1) * .7, c, '#06304f'); s.bump(s.noise(1.5), .03).done(c, .16); f = Mat('foamw'); f.bump(f.noise(9, detail=2), .02).done(f.mix(f.ly.ss(.42, .1), f.mix((f.cavity(.15) * -1 + 1) * .9, f.mix(f.noise(4) * .5, '#ffffff', '#dff2fb'), '#7fc3e6'), '#2fb4ea'), .3); y = flat('ylw', '#ffc928', '#d98a00', .25); rd = flat('rd', '#e8342a', '#a01c14', .25); wh = flat('wht', '#fbf8ee', '#cfc8b4', .3)
    o = [obj('ar', *torus(3.4, .46, 72, 16, pi, lambda q: 1 + .12 * sin(q * 18)), s, [], (0, .6, 0), (-pi / 2, 0, 0))] + [obj('lg', *lathe([(.75, -2.0), (.72, -1.7), (.5, -1.55), (.48, .4), (.62, .5), (.62, .75), (0, .8)], 24), s, [], (x, 0, 0)) for x in (-3.4, 3.4)] + [obj('lb', *torus(.58, .1, 30, 8), y, [], (x, .62, 0)) for x in (-3.4, 3.4)]
    def curl(d): # 往下捲的浪頭：底寬、越捲越細，末端碎成泡沫
        P = [(0, 0), (.02, d * .55), (.14, d * .95), (.38, d * 1.16), (.64, d * 1.06), (.74, d * .8), (.62, d * .6)]; R = [.56, .46, .36, .27, .2, .15, .1]; return [con((*P[i], 0), (*P[i + 1], 0), R[i], R[i + 1]) for i in range(6)] + [ell((.68 + .2 * cos(j * 2.4), d * .72 + .2 * sin(j * 2.4), .16 * sin(j * 1.7)), .1 + .03 * (j % 3)) for j in range(9)]
    for i in range(11): q = (i + .5) / 11 * pi; x, yy = 3.7 * cos(q), .6 + 3.7 * sin(q); L = i < 5; o.append(blob('cl', curl(.72 + .22 * (i % 2)), f, .05, 2, 620, lambda x, y, z: .012 * nz(x, y, z, 5), at=(x, yy, 0), rot=(0, 0 if L else pi, q - pi / 2), s=1.05))
    # 招牌：一道浪，沒有字
    sg = Mat('sign'); u, v = sg.x, sg.y - 5.15; d = ((u / 1.55) ** 2 + (v / .95) ** 2) ** .5; cur = ((u - .15) ** 2 + (v - .1) ** 2) ** .5; wv = (v + .3 - (u * 3.2 + .6).sin() * .18 - u * .1).ss(.02, -.02); ring = (cur - .38).abs().ss(.13, .1) * (u + v * .5).ss(-.35, -.3); c = sg.mix(wv.max(ring), '#ffd23a', '#0f78c4'); c = sg.mix((cur - .5).abs().ss(.05, .03) * (u + v).ss(-.2, -.1), c, '#ffffff'); c = sg.mix(d.ss(.86, .88), c, '#ffffff'); c = sg.mix(d.ss(.93, .95), c, '#e8342a'); sg.done(c, .2); o.append(obj('sg', *lathe([(0, -.1), (.98, -.1), (1, -.06), (1, .06), (.98, .1), (0, .1)], 48), sg, [], (0, 5.15, 0), (pi / 2, 0, 0), (1.6, 1, 1.0))); b = flat('bulb', '#fff3b0', '#ffe070', .1); o += [obj('bu', *sphere(.075, 8, 6), b, [], (1.47 * cos(q), 5.15 + .91 * sin(q), -.12)) for q in (i / 22 * TAU for i in range(22))]
    return join('gate', *o)
# ───────── 會抓人的海鷗：救生員帽 ─────────
@item
def gull():
    g = Mat('feath'); fe = (g.cells(16, stretch=(1, 1, .45)).ss(.45, .1)); n = g.noise(6); c = g.mix(n * .5, '#fbfcfd', '#d5dde6'); c = g.mix(g.y.ss(.02, .2) * g.z.ss(-.3, .1), c, '#9aa7b8'); c = g.mix(g.z.ss(.95, 1.1), c, '#2a2e36'); c = g.mix((g.cavity(.08) * -1 + 1) * .6, c, '#56606e'); g.bump(fe, .003).done(c, .55); o = [blob('bd', [ell((0, 0, .1), (.32, .3, .66)), ell((0, .1, -.35), (.24, .25, .3)), ell((0, .3, -.62), (.235, .23, .27)), ell((0, .02, .75), (.16, .1, .4)), ell((0, .03, 1.05), (.24, .03, .2))], g, .03, 5, 1700)]; b = Mat('bill'); b.done(b.mix((((b.z + 1.05) / .05) ** 2 + ((b.y - .2) / .04) ** 2).ss(1.1, .9), b.mix(b.noise(8) * .5, '#ffb01f', '#e67a00'), '#d3261a'), .25)
    o += [blob('bl', [con((0, .28, -.8), (0, .25, -1.12), .075, .045), con((0, .25, -1.12), (0, .17, -1.2), .045, .015), con((0, .21, -.8), (0, .2, -1.05), .05, .03)], b, .018, 2, 420)]; w = flat('white', '#fdf9ec', '#d8d0ba', .15); k = flat('pup', '#08080a', '#000000', .06); rm = flat('rim', '#d3261a', '#8a120c', .3)
    for s in (1, -1): o += [obj('ew', *sphere(.07, 14, 10), w, [], (s * .165, .37, -.78)), obj('ep', *sphere(.035, 12, 8), k, [], (s * .2, .375, -.832)), obj('er', *torus(.07, .012, 18, 6), rm, [], (s * .18, .37, -.79), (pi / 2, 0, s * .6)), obj('bw', *box(.13, .03, .05), k, [('bevel', .008, 1)], (s * .17, .455, -.82), (0, s * .4, s * -.35)), obj('lg', *pipe([(s * .12, -.2, .15), (s * .15, -.42, .2), (s * .15, -.62, .05)], .03, 7), b)] + [obj('to', *pipe([(s * .15, -.62, .05), (s * .15 + q * .12, -.68, -.12), (s * .15 + q * .15, -.76, -.14)], lambda t: .024 - .01 * t, 6), b) for q in (-1, 0, 1)]
    r = Mat('cap'); cr = (r.lx.abs().max((r.ly - .03).abs())); cross = ((r.lx.abs() / .035).max((r.ly - .1).abs() / .09)).ss(1.05, .95).max(((r.lx.abs() / .09).max((r.ly - .1).abs() / .035)).ss(1.05, .95)) * r.lz.ss(-.1, -.14); r.bump(r.noise(8), .01).done(r.mix(cross, r.mix(r.noise(4) * .5, '#e5322a', '#b01d16'), '#ffffff'), .6); o += [obj('cp', *lathe([(.24, 0), (.25, .03), (.24, .13), (.19, .19), (0, .21)], 22), r, [], (0, .47, -.58), (.1, 0, 0)), obj('br', *loft([[(x * .2, .0 - .03 * abs(x) ** 2 + d, -.13 - y * .2 * (1 - x * x * .55)) for x in (i / 6 - 1 for i in range(13))] for y, d in ((.3, .01), (1, -.03))], closed=False), r, [('solid', .02)], (0, .48, -.62), (.1, 0, 0))]; return join('gull', *o)
@item
def gull_wing(): # 右翼，左翼在遊戲裡鏡射
    g = Mat('wingf'); q = (g.x * 11 - g.z * 2.5); f = (q % 1. - .5).abs().ss(.44, .49) * g.z.ss(-.05, .05); row = (g.z - .02 + (q * TAU).sin() * .015).abs().ss(.014, .006); c = g.mix(g.noise(5) * .5, '#eef2f6', '#b9c4d2'); c = g.mix(g.z.ss(-.05, .1) * .6, c, '#8796aa'); c = g.mix(g.x.ss(1.45, 1.62), c, '#1d2026'); c = g.mix((f + row) * .6, c, '#4a5464'); c = g.mix(g.cells(30).ss(.2, .1) * g.x.ss(1.7, 1.75) * .8, c, '#ffffff'); g.bump((f + row) * -1, .012).done(c, .55); N = 22; V = []
    for i in range(N + 1): t = i / N; x = .12 + 1.9 * t; lead = -.26 - .16 * sin(min(1, t * 1.9) * pi) + .5 * max(0, t - .5) ** 1.3; tr = .36 - .3 * t ** 2.2 + (.05 * (i % 2)) * (.3 + t); y = .22 * sin(t * pi * .8); V += [(x, y + .035 * (1 - t), lead), (x, y + .05 * (1 - t * .7), lerp(lead, tr, .3)), (x, y + .015, lerp(lead, tr, .65)), (x, y - .02, tr)]
    return join('gull-wing', obj('w', V, [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(N) for j in range(3)], g, [('solid', .025)]))
# ───────── 起點橫桿、砲彈、斷掉的木板 ─────────
@item
def bar():
    m = Mat('chrome'); n = m.noise(6, stretch=(.2, 1, 1)); m.bump(m.noise(60, stretch=(.1, 1, 1)), .0006).done(m.mix(n * .5, '#dfe6ea', '#9aa4ac'), n * .15 + .12, 1.); k = Mat('grip'); dia = ((k.x * 190 + k.y.m('ARCTAN2', k.z) * 4).sin() * (k.x * 190 - k.y.m('ARCTAN2', k.z) * 4).sin()); k.bump(dia, .003).done(k.mix(k.noise(8), '#d8281e', '#8e120c'), .55); y = flat('clamp', '#ffc928', '#c98200', .3); o = [obj('b', *pipe([(-1.24 + i * .31, 0, 0) for i in range(9)], .034, 16), m)]
    for s in (1, -1): o += [obj('g', *pipe([(s * q, 0, 0) for q in (.15, .16, .3, .44, .45)], lambda t: .045 if .1 < t < .9 else .05, 16), k), obj('c', *lathe([(0, -.11), (.1, -.11), (.125, -.085), (.125, .085), (.1, .11), (0, .11)], 20), y, [], (s * 1.18, 0, 0), (0, 0, pi / 2))] + [obj('bt', *lathe([(.022, 0), (.022, .02), (0, .024)], 6), m, [], (s * 1.18, .118 * cos(a), .118 * sin(a)), (a, 0, 0)) for a in (i / 4 * TAU for i in range(4))]
    return join('bar', *o)
@item
def shell(): g = flat('ironb', '#3a3d45', '#17181c', .38, .85); return join('shell', obj('b', *sphere(.42, 22, 14), g), obj('s', *torus(.42, .018, 40, 6), g), obj('f', *pipe([(0, .4, 0), (.03, .52, 0), (.1, .6, .02)], .03, 7), flat('fuse', '#d9b26a', '#8a6a30', .8)))

L_ = [f() for n, f in IT.items() if not ONLY or n in ONLY]; print('TRIS', {o.name: tris(o) for o in L_}, flush=True)
if 'shots' in ARGS:
    cam = studio(); E = {'ship': (-1, .25, -.9), 'ufo': (-.2, .35, -1), 'kraken': (-.35, .15, -1), 'plane': (-.8, .4, -1), 'gull': (-.7, .15, -1), 'gull-wing': (0, 1, -.2), 'bar': (-.3, .3, -1), 'gate': (-.2, .05, -1)}; [shoot(cam, o, f'{OUT}/look-{o.name}.png', 520, (0, 0, 0), E.get(o.name, (-.35, .2, -1)), samples=16) for o in L_]; sys.exit()
unwrap(L_, {'ship': .3, 'ufo': .3, 'ufo-glow': .05, 'kraken': .3, 'plane': .5, 'chute': .3, 'gate': .36, 'gull': 1.5, 'gull-wing': 1.3, 'bar': 1.3, 'shell': .5}); maps = bake(L_, SIZE, 'events', OUT); f = final('events', maps)
for o in L_: o.data.materials.clear(); o.data.materials.append(f); [setattr(p, 'material_index', 0) for p in o.data.polygons]
export(f'{OUT}/events.glb', L_); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/events.blend', compress=True)
