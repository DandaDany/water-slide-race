# Blender 共用工具：建模、材質、烘焙、輸出。座標一律用遊戲的（x 右、y 上、z 後，正面朝 -z），建物件時才換成 Blender 的 z 朝上
# 用法見 items.py。整包模型共用一張圖集：顏色、法線、ORM（縫隙陰影、粗糙、金屬）
import bpy, bmesh, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix, Euler
sin, cos, pi, TAU, hypot, sqrt = math.sin, math.cos, math.pi, math.pi * 2, math.hypot, math.sqrt
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
B = lambda p: Vector((p[0], -p[2], p[1]))
lerp = lambda a, b, t: a + (b - a) * t
clamp = lambda x, a=0., b=1.: max(a, min(b, x))
smooth = lambda x: (lambda t: t * t * (3 - 2 * t))(clamp(x))
def rgb(h): # '#rrggbb' → 線性
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 16; s.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); s.world = w; return s

# ───────── 材質：節點包成可以直接加減乘除的東西 ─────────
class S:
    def __init__(s, g, o): s.g, s.o = g, o
    def m(a, op, b=None, c=None):
        n = a.g.nt.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate([a, b, c]):
            if v is not None: a.g.put(n.inputs[i], v)
        return S(a.g, n.outputs[0])
    __add__ = __radd__ = lambda a, b: a.m('ADD', b)
    __mul__ = __rmul__ = lambda a, b: a.m('MULTIPLY', b)
    __sub__ = lambda a, b: a.m('SUBTRACT', b)
    __rsub__ = lambda a, b: (a * -1) + b
    __truediv__ = lambda a, b: a.m('DIVIDE', b)
    __pow__ = lambda a, b: a.m('POWER', b)
    __mod__ = lambda a, b: a.m('FLOORED_MODULO', b)
    def abs(a): return a.m('ABSOLUTE')
    def sin(a): return a.m('SINE')
    def floor(a): return a.m('FLOOR')
    def min(a, b): return a.m('MINIMUM', b)
    def max(a, b): return a.m('MAXIMUM', b)
    def ss(a, lo, hi): # smoothstep，lo 可以大於 hi
        n = a.g.nt.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; r = lo > hi; lo, hi = (hi, lo) if r else (lo, hi)
        a.g.put(n.inputs['Value'], a); n.inputs['From Min'].default_value = lo; n.inputs['From Max'].default_value = hi; n.inputs['To Min'].default_value = float(r); n.inputs['To Max'].default_value = float(not r); return S(a.g, n.outputs[0])
class Mat:
    """一種材質。接好 base、rough、metal、bump 之後可以整個拿去烘焙"""
    def __init__(g, name):
        g.mat = bpy.data.materials.new(name); g.mat.use_nodes = True; g.nt = g.mat.node_tree; g.nt.nodes.clear(); g.out = g.nt.nodes.new('ShaderNodeOutputMaterial'); g.bsdf = g.nt.nodes.new('ShaderNodeBsdfPrincipled'); g.nt.links.new(g.bsdf.outputs[0], g.out.inputs[0])
        g.chan = {}; g.bumps = []; r = g.attr('rest'); g.x, g.y, g.z = g.sep(r); g.rest = r; g.loc = g.attr('loc'); g.lx, g.ly, g.lz = g.sep(g.loc)
    def put(g, sock, v):
        if isinstance(v, S): g.nt.links.new(v.o, sock)
        elif isinstance(v, str): sock.default_value = rgb(v)
        else: sock.default_value = v
    def node(g, t, out=0, **kw):
        n = g.nt.nodes.new('ShaderNode' + t)
        for k, v in kw.items():
            if hasattr(n, k): setattr(n, k, v)
        for k, v in kw.items():
            if not hasattr(n, k): g.put(n.inputs[k.replace('_', ' ')], v)
        return S(g, n.outputs[out])
    def attr(g, name): return g.node('Attribute', 1, attribute_name=name)
    def sep(g, v): n = g.nt.nodes.new('ShaderNodeSeparateXYZ'); g.put(n.inputs[0], v); return [S(g, n.outputs[i]) for i in range(3)]
    def vec(g, x, y, z=0.): n = g.nt.nodes.new('ShaderNodeCombineXYZ'); [g.put(n.inputs[i], v) for i, v in enumerate([x, y, z])]; return S(g, n.outputs[0])
    def scale(g, v, s): n = g.nt.nodes.new('ShaderNodeVectorMath'); n.operation = 'MULTIPLY'; g.put(n.inputs[0], v); n.inputs[1].default_value = s if hasattr(s, '__len__') else (s, s, s); return S(g, n.outputs[0])
    def noise(g, k=5., at=None, detail=4., rough=.55, warp=0., stretch=(1, 1, 1)): return g.node('TexNoise', 0, Vector=g.scale(at or g.rest, stretch), Scale=float(k), Detail=float(detail), Roughness=float(rough), Distortion=float(warp))
    def cells(g, k=5., at=None, feature='F1', stretch=(1, 1, 1), out=0): return g.node('TexVoronoi', out, feature=feature, Vector=g.scale(at or g.rest, stretch), Scale=float(k))
    def mix(g, f, a, b, mode='MIX'):
        n = g.nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; g.put(n.inputs[0], f); g.put(n.inputs[6], a); g.put(n.inputs[7], b); return S(g, n.outputs[2])
    def ramp(g, f, stops): # stops：[(位置, 顏色)…]
        n = g.nt.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = rgb(c)
        g.put(n.inputs[0], f); return S(g, n.outputs[0])
    def image(g, path, u, v, out=0): n = g.nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True); n.extension = 'CLIP'; g.put(n.inputs[0], g.vec(u, v)); return S(g, n.outputs[out])
    def cavity(g, d=.03): return g.node('AmbientOcclusion', 1, samples=8, only_local=True, Distance=float(d)) # 1 露在外面，0 縫隙
    def edge(g, r=.01): # 稜角被磨到的地方
        b = g.nt.nodes.new('ShaderNodeBevel'); b.samples = 6; b.inputs[0].default_value = r; d = g.nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; n = g.nt.nodes.new('ShaderNodeNewGeometry'); g.nt.links.new(b.outputs[0], d.inputs[0]); g.nt.links.new(n.outputs['Normal'], d.inputs[1]); return S(g, d.outputs[1]).ss(.985, .88)
    def bump(g, h, k=.01): g.bumps.append((h, k)); return g # h 高度（0 到 1），k 是公尺
    def done(g, base, rough=.5, metal=0.):
        for k, s, v in [('base', 'Base Color', base), ('rough', 'Roughness', rough), ('metal', 'Metallic', metal)]:
            if isinstance(v, str): n = g.nt.nodes.new('ShaderNodeRGB'); n.outputs[0].default_value = rgb(v); v = S(g, n.outputs[0])
            elif not isinstance(v, S): n = g.nt.nodes.new('ShaderNodeValue'); n.outputs[0].default_value = v; v = S(g, n.outputs[0])
            g.chan[k] = v; g.put(g.bsdf.inputs[s], v)
        last = None
        for h, k in g.bumps:
            n = g.nt.nodes.new('ShaderNodeBump'); n.inputs['Distance'].default_value = k; g.put(n.inputs['Height'], h)
            if last: g.nt.links.new(last.outputs[0], n.inputs['Normal'])
            last = n
        if last: g.nt.links.new(last.outputs[0], g.bsdf.inputs['Normal'])
        g.mat['i'] = len(MATS); MATS.append(g); return g
MATS = []

# ───────── 建模 ─────────
def obj(name, verts, faces, mat, mods=(), at=(0, 0, 0), rot=(0, 0, 0), s=1, flat=False):
    """頂點用遊戲座標。mods：('sub', 級數)、('bevel', 寬, 段)、('solid', 厚)、('disp', 函式)。at、rot、s 是套完之後才擺放"""
    me = bpy.data.meshes.new(name); me.from_pydata([B(v) for v in verts], [], faces); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat.mat)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for k, *a in mods:
        if k == 'disp': apply(o); [setattr(v, 'co', B(a[0](*(v.co.x, v.co.z, -v.co.y)))) for v in o.data.vertices]; continue
        m = o.modifiers.new(k, {'sub': 'SUBSURF', 'bevel': 'BEVEL', 'solid': 'SOLIDIFY'}[k])
        if k == 'sub': m.levels = m.render_levels = a[0]
        if k == 'bevel': m.width = a[0]; m.segments = a[1] if len(a) > 1 else 2; m.limit_method = 'ANGLE'; m.angle_limit = .6; m.harden_normals = False
        if k == 'solid': m.thickness = a[0]; m.offset = a[1] if len(a) > 1 else 0
    apply(o); stamp(o, 'loc'); place(o, at, rot, s); stamp(o, 'rest'); shade(o, flat); return o
def apply(o):
    if not o.modifiers: return
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
def stamp(o, name):
    a = o.data.attributes.get(name) or o.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', [q for v in o.data.vertices for q in (v.co.x, v.co.z, -v.co.y)])
def place(o, at=(0, 0, 0), rot=(0, 0, 0), s=1):
    if at == (0, 0, 0) and rot == (0, 0, 0) and s == 1: return
    C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4(); k = s if hasattr(s, '__len__') else (s, s, s) # 遊戲座標 → Blender
    M = Matrix.Translation(Vector(at)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*k, 1)); o.data.transform(C @ M @ C.inverted())
def shade(o, flat=False):
    for p in o.data.polygons: p.use_smooth = not flat
def sharp(o, deg=40): # 角度大的邊保持銳利
    bm = bmesh.new(); bm.from_mesh(o.data)
    for e in bm.edges: e.smooth = len(e.link_faces) != 2 or e.calc_face_angle(0) < math.radians(deg)
    bm.to_mesh(o.data); bm.free(); return o
def loft(rings, closed=True, cap=(True, True)): # 一圈一圈的點連成面
    n = len(rings[0]); V = [p for r in rings for p in r]; F = []
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1): a, b = j * n + i, j * n + (i + 1) % n; F.append((a, b, b + n, a + n))
    if closed and cap[0]: F.append(tuple(range(n))[::-1])
    if closed and cap[1]: F.append(tuple(range(len(V) - n, len(V))))
    return V, F
def lathe(profile, n=32): # profile：[(半徑, 高)…]，繞 y 軸；半徑 0 收成一點
    V, F = [], []
    for r, y in profile: V += [(r * cos(i / n * TAU), y, r * sin(i / n * TAU)) for i in range(n)]
    for j in range(len(profile) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F.append((a, b, b + n, a + n))
    return V, F
def sphere(r=1, n=24, m=16): return lathe([(r * sin(pi * j / m), -r * cos(pi * j / m)) for j in range(m + 1)], n)
def torus(R, r, n=48, m=16, arc=TAU, f=None): # 平躺在 xz 平面
    V, F = [], []; full = arc > TAU - 1e-6; N = n if full else n + 1
    for i in range(N):
        a = i / n * arc; q = f(a) if f else 1
        V += [((R + r * q * cos(b)) * cos(a), r * q * sin(b), (R + r * q * cos(b)) * sin(a)) for b in (j / m * TAU for j in range(m))]
    for i in range(n):
        for j in range(m): a, b = i * m + j, i * m + (j + 1) % m; c = (i + 1) % N * m; F.append((a, b, c + (j + 1) % m, c + j))
    if not full: F += [tuple(range(m)), tuple(range(len(V) - m, len(V)))]
    return V, F
def box(x, y, z): return [(sx * x / 2, sy * y / 2, sz * z / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def pipe(path, r, n=12, cap=True): # 沿著路徑的管子；r 可以是數字或（0 到 1）→ 半徑
    P = [Vector(p) for p in path]; R = []; side = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); side = t.orthogonal().normalized() if side is None else (side - t * side.dot(t)).normalized(); up = t.cross(side); k = r(i / (len(P) - 1)) if callable(r) else r
        R.append([tuple(p + side * cos(a) * k + up * sin(a) * k) for a in (j / n * TAU for j in range(n))])
    return loft(R, True, (cap, cap))
def curve(pts, n=24): # 平滑通過每一點
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []; k = len(P) - 3
    for i in range(n + 1):
        q = i / n * k; j = min(int(q), k - 1); t = q - j; a, b, c, d = P[j:j + 4]; out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out
def copy(o, at=(0, 0, 0), rot=(0, 0, 0), s=1): q = o.copy(); q.data = o.data.copy(); bpy.context.scene.collection.objects.link(q); place(q, at, rot, s); stamp(q, 'rest'); return q
def mirror(o): # 左右對稱的另一半
    q = copy(o); q.data.transform(Matrix.Diagonal((-1, 1, 1, 1))); q.data.flip_normals(); stamp(q, 'rest'); return q
def only(*os): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os]; bpy.context.view_layer.objects.active = os[0]
def join(name, *os):
    os = [o for q in os for o in (q if isinstance(q, (list, tuple)) else [q])]; only(*os)
    if len(os) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o

# ───────── 攤平、烘焙、輸出 ─────────
def unwrap(objs, weight={}, margin=.004):
    """全部攤在同一張圖集。weight 放大重要的東西"""
    only(*objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=margin, area_weight=1., correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        k = weight.get(o.name, 1)
        if k != 1: uv = o.data.uv_layers.active.data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); uv.foreach_set('uv', a * k)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=margin, margin_method='SCALED', shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
def bake(objs, size, tag, out, samples=8):
    """烘成三張圖，回傳 Blender 影像"""
    sc = bpy.context.scene; cs = [o.copy() for o in objs]
    for i, c in enumerate(cs): c.data = c.data.copy(); sc.collection.objects.link(c); c.location = ((i % 8) * 30, (i // 8) * 30, 0)
    big = join('bake', cs); [setattr(o, 'hide_render', True) for o in sc.objects if o != big]
    img = bpy.data.images.new('t', size, size, alpha=False, float_buffer=True, is_data=True); tex = {}
    for g in MATS: n = g.nt.nodes.new('ShaderNodeTexImage'); n.image = img; g.nt.nodes.active = n; tex[g] = n; n.select = True
    b = sc.render.bake; b.margin = max(4, size // 128); b.use_clear = True; px = np.empty(size * size * 4, np.float32)
    def go(kind, chan=None, n=4):
        sc.cycles.samples = n
        for g in MATS:
            if chan: e = g.nt.nodes.new('ShaderNodeEmission'); g.put(e.inputs[0], g.chan[chan]); g.nt.links.new(e.outputs[0], g.out.inputs[0])
            else: g.nt.links.new(g.bsdf.outputs[0], g.out.inputs[0])
        only(big); bpy.ops.object.bake(type=kind); img.pixels.foreach_get(px); return px.reshape(size, size, 4)[..., :3].copy()
    base = go('EMIT', 'base', samples); rough = go('EMIT', 'rough', samples)[..., 0]; metal = go('EMIT', 'metal')[..., 0]; ao = go('AO', None, samples * 6)[..., 0]; nor = go('NORMAL', None, samples)
    for g in MATS: g.nt.nodes.remove(tex[g]); g.nt.links.new(g.bsdf.outputs[0], g.out.inputs[0])
    bpy.data.objects.remove(big); [setattr(o, 'hide_render', False) for o in sc.objects]; bpy.data.images.remove(img)
    enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
    def keep(name, a, data):
        if data: a = a.reshape(size // 2, 2, size // 2, 2, 3).mean((1, 3))
        size_ = a.shape[0]
        q = bpy.data.images.new(f'{tag}-{name}', size_, size_, alpha=False, is_data=data); q.pixels.foreach_set(np.dstack([np.clip(a, 0, 1), np.ones((size_, size_))]).astype(np.float32).ravel()); q.filepath_raw = f'{out}/{tag}-{name}.png'; q.file_format = 'PNG'; q.save(); return q
    return keep('color', enc(base), False), keep('normal', nor, True), keep('orm', np.dstack([ao, rough, metal]), True)
# ───────── 常用材質 ─────────
def flat(name, c, d=None, rough=.35, metal=0., cav=.06): g = Mat(name); b = g.mix(g.noise(4) * .6, c, d or c); b = g.mix((g.cavity(cav) * -1 + 1) * .85, b, '#0c0806'); return g.bump(g.noise(40, detail=3), .002).done(b, g.noise(9) * .15 + rough, metal)
def wood(name, c, d, k=(1, 1, .12), plank=None, axis='y', paint=None): # 一片一片的木板，接縫有釘子
    g = Mat(name); gr = g.noise(14, detail=6, rough=.65, warp=.4, stretch=k); b = g.mix(gr.ss(.25, .8), d, c)
    if plank:
        q = {'x': g.x, 'y': g.y, 'z': g.z}[axis] / plank; f = (q % 1. - .5).abs(); gap = f.ss(.44, .48); idn = (q.floor() * 12.9898).sin() * 43758.5; tone = (idn % 1.); b = g.mix(tone * .45, b, d); along = (g.z if axis != 'z' else g.x) * .55 + tone * 3; end = ((along % 1.) - .5).abs().ss(.485, .495); gap = gap.max(end); nail = ((((along % 1.) - .5).abs() - .465) ** 2 * 3.3 + ((f - .25) * plank) ** 2) ** .5; b = g.mix(gap, b, '#120a06'); b = g.mix(nail.ss(.022, .014), b, '#2c2a2c'); g.bump(gap * -1, .035)
    if paint: p = g.noise(3.5, detail=7, rough=.7); b = g.mix(p.ss(.3, .44), b, paint)
    w = g.edge(.03); b = g.mix(w * .55, b, '#c89a62'); b = g.mix((g.cavity(.25) * -1 + 1) * .9, b, '#0e0704'); g.bump(gr, .012).done(b, gr * .25 + .5); return g
def cloth(name, f, rough=.8, weave=.004): g = Mat(name); w = (g.lx * 90).sin() * (g.ly * 90).sin(); fold = g.noise(1.3, warp=1.5, stretch=(1, .35, 1)); b = f(g); b = g.mix(g.noise(2.2, detail=7).ss(.5, .75) * .35, b, '#4a3420'); b = g.mix((g.cavity(.3) * -1 + 1) * .5, b, '#1a100c'); g.bump(fold, .1).bump(w, weave).done(b, rough); return g
def rope(a, b, r, mat, n=6, sag=0.): a, b = Vector(a), Vector(b); return obj('rp', *pipe([tuple(a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t), 0))) for t in (i / 6 * 1. for i in range(7))], r, n), mat)

# ───────── 輸出 ─────────
def final(name, maps, double=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = not double; nt = m.node_tree; nt.nodes.clear(); N = lambda t: nt.nodes.new('ShaderNode' + t); L = nt.links.new
    o, p = N('OutputMaterial'), N('BsdfPrincipled'); L(p.outputs[0], o.inputs[0]); c, n, r = [N('TexImage') for _ in range(3)]; c.image, n.image, r.image = maps; L(c.outputs[0], p.inputs['Base Color']); k = N('NormalMap'); L(n.outputs[0], k.inputs['Color']); L(k.outputs[0], p.inputs['Normal'])
    s = N('SeparateColor'); L(r.outputs[0], s.inputs[0]); L(s.outputs[1], p.inputs['Roughness']); L(s.outputs[2], p.inputs['Metallic'])
    t = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not t.interface.items_tree: t.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    q = N('Group'); q.node_tree = t; L(s.outputs[0], q.inputs[0]); return m
def export(path, objs, quality=86):
    for o in objs: # 輸出時用不到的屬性先拿掉
        for a in ('rest', 'loc'):
            if a in o.data.attributes: o.data.attributes.remove(o.data.attributes[a])
    only(*objs); bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=quality, export_yup=True, export_apply=False, export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

# ───────── 拍照：檢查用，也拿來做小圖示 ─────────
def studio(env=.55):
    sc = bpy.context.scene; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.cycles.use_denoising = True; w = sc.world; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputWorld'); b = nt.nodes.new('ShaderNodeBackground'); nt.links.new(b.outputs[0], o.inputs[0]); b.inputs[0].default_value = (.75, .87, 1, 1); b.inputs[1].default_value = env
    L = []
    for at, e, s, c in [((-3, 4, -3), 260, 2.5, (1, .95, .86)), ((4, 2, -2.4), 90, 3, (.8, .9, 1)), ((.5, 3, 4), 180, 2, (1, 1, 1))]:
        d = bpy.data.lights.new('k', 'AREA'); d.energy = e; d.size = s; d.color = c; q = bpy.data.objects.new('k', d); sc.collection.objects.link(q); q.location = B(at); q.rotation_euler = (-q.location).to_track_quat('-Z', 'Y').to_euler(); L.append(q)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; c = bpy.data.objects.new('c', cd); sc.collection.objects.link(c); sc.camera = c; return c
def shoot(cam, o, path, size=256, rot=(0, 0, 0), eye=(-.25, .22, -1), pad=1.08, samples=48):
    """把 o 單獨轉好，正面拍一張去背圖"""
    sc = bpy.context.scene; [setattr(q, 'hide_render', q.type == 'MESH' and q != o) for q in sc.objects]; old = o.matrix_world.copy(); C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4(); R = C @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ C.inverted()
    P = [R @ v.co for v in o.data.vertices]; d = B(eye).normalized(); q = (-d).to_track_quat('-Z', 'Y'); inv = q.to_matrix().inverted(); W = [inv @ p for p in P]; lo = [min(w[i] for w in W) for i in range(3)]; hi = [max(w[i] for w in W) for i in range(3)]; size3 = max(hi[0] - lo[0], hi[1] - lo[1]); mid = q.to_matrix() @ Vector([(a + b) / 2 for a, b in zip(lo, hi)])
    k = 1.2 / size3; o.matrix_world = Matrix.Scale(k, 4) @ Matrix.Translation(-mid) @ R; cam.location = d * 6; cam.rotation_euler = q.to_euler(); cam.data.ortho_scale = 1.2 * pad; r = sc.render; r.resolution_x = r.resolution_y = size; r.filepath = path; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; sc.cycles.samples = samples; bpy.ops.render.render(write_still=True); o.matrix_world = old

# ───────── 有機造型：一堆橢圓和圓錐融成一整塊，再減面 ─────────
from mathutils import noise as NZ
def ell(p, s, rot=(0, 0, 0)): return ('e', p, s if hasattr(s, '__len__') else (s, s, s), rot)
def con(a, b, r0, r1): return ('c', a, b, r0, r1)
def both(*q): return [x for p in q for x in (p, (p[0], (-p[1][0], *p[1][1:]), p[2], (p[3][0], -p[3][1], -p[3][2])) if p[0] == 'e' else ('c', (-p[1][0], *p[1][1:]), (-p[2][0], *p[2][1:]), p[3], p[4]))]
def blob(name, parts, mat, voxel=.03, soft=6, faces=2500, disp=None, **at):
    """parts 可以混 ell、con；soft 越大接縫越圓"""
    V, F = [], []
    for q in parts:
        if q[0] == 'e':
            v, f = sphere(1, 20, 12); M = Matrix.Translation(Vector(q[1])) @ Euler(q[3], 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*q[2], 1)); v = [tuple(M @ Vector(p)) for p in v]
        else:
            a, b = Vector(q[1]), Vector(q[2]); d = b - a; L = d.length; n = 10; u = d.normalized(); P = [(q[3] * sin(t), -q[3] * cos(t)) for t in (i / 5 * pi / 2 for i in range(6))] + [(q[4] * cos(t), L + q[4] * sin(t)) for t in (i / 5 * pi / 2 for i in range(6))]; v, f = lathe(P, 16); R = Vector((0, 1, 0)).rotation_difference(u).to_matrix(); v = [tuple(a + R @ Vector(p)) for p in v]
        k = len(V); V += v; F += [tuple(k + i for i in g) for g in f]
    me = bpy.data.meshes.new(name); me.from_pydata([B(v) for v in V], [], F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.use_smooth_shade = True; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = soft; apply(o)
    if disp: o.data.calc_loop_triangles(); N = [v.normal.copy() for v in o.data.vertices]; [setattr(v, 'co', v.co + n * disp(v.co.x, v.co.z, -v.co.y)) for v, n in zip(o.data.vertices, N)]
    n = tris(o)
    if n > faces: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = faces / n; apply(o)
    o.data.materials.clear(); o.data.materials.append(mat.mat); stamp(o, 'loc'); place(o, at.get('at', (0, 0, 0)), at.get('rot', (0, 0, 0)), at.get('s', 1)); stamp(o, 'rest'); shade(o); return o
def nz(x, y, z, k=1., o=4): return NZ.fractal(Vector((x * k, y * k, z * k)), 1., 2., o) # 大約 -1 到 1
