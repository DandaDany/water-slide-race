# 章魚腳的貼圖：把腳的皮攤平（橫向繞一圈、直向沿著腳），做出兩排吸盤，烘成上下左右都接得起來的一格。用法：Blender -b --factory-startup -P arm.py -- 工作資料夾
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT = ARGS[0]; W, H, UN = 512, 1024, .75; sc = fresh() # 橫 1、直 2；吸盤在 u = .75 那一側
g = Mat('skin'); u, v = g.x, g.y * .5; cu, su, cv, sv = (u * TAU).m('COSINE'), (u * TAU).sin(), (v * TAU).m('COSINE'), (v * TAU).sin()
def n4(k, r=1., detail=6., rough=.6, warp=0.): return g.node('TexNoise', 0, noise_dimensions='4D', Vector=g.vec(cu * r, su * r, cv * r * 2), W=sv * r * 2 * k, Scale=float(k), Detail=float(detail), Roughness=float(rough), Distortion=float(warp))
def c4(k, out=0): return g.node('TexVoronoi', out, voronoi_dimensions='4D', feature='F1', Vector=g.vec(cu, su, cv * 2), W=sv * 2 * k, Scale=float(k))
a, b, d = n4(.9, warp=.6), n4(3.4), n4(11., detail=3); wart = c4(5.5).ss(.34, .1); un = (u - UN).abs().ss(.15, .1); c = g.mix(a.ss(.35, .68), '#57160f', '#b5452a'); c = g.mix(b.ss(.52, .7) * .7, c, '#e08a58'); c = g.mix(c4(2.3).ss(.3, .2) * b.ss(.4, .6) * .55, c, '#f0b98a'); c = g.mix(un, c, g.mix(b, '#e7b596', '#b87458')); c = g.mix(d.ss(.6, .72) * .4, c, '#3d0f0a'); g.bump(a, .05).bump(wart * (un * -1 + 1), .022).bump(b, .018).bump(d, .006).done(c, b * .2 + .14)
s = Mat('sucker'); r = (s.lx * s.lx + s.lz * s.lz) ** .5; ray = (s.lx.m('ARCTAN2', s.lz) * 16).sin() * r.ss(.3, .6) * r.ss(1., .9); k = s.mix(r.ss(.3, .62), '#4a1712', '#c98268'); k = s.mix(r.ss(.66, .84), k, '#f6dcc6'); k = s.mix(ray.ss(.2, .9) * .35, k, '#8a4232'); s.bump(ray, .004).done(k, .16)
hi = [obj('skin', [(i / 64 - .25, j / 48 * 2.6 - .3, 0) for j in range(49) for i in range(97)], [(j * 97 + i, j * 97 + i + 1, (j + 1) * 97 + i + 1, (j + 1) * 97 + i) for j in range(48) for i in range(96)], g)]
prof = [(0, -.03), (.3, -.035), (.45, -.01), (.58, .035), (.72, .062), (.86, .066), (.97, .04), (1.04, .0), (1.1, -.03)]
for row, off in ((-1, 0), (1, .5)): # 一格裡每排四個，兩排交錯
    for j in range(-1, 5): q = .046; o = obj('su', *lathe([(a, b) for a, b in prof], 36), s, [], (UN + row * .051, (j + .5 + off) / 4 * 2, 0), (pi / 2, 0, 0), (q, .55, q * 1.18)); hi.append(o)
for o in hi: o.data.attributes  # 保留 loc、rest 給材質用
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = .2; sc.render.bake.max_ray_distance = .5; big = join('hi', hi); low = obj('low', [(0, 0, 0), (1, 0, 0), (1, 2, 0), (0, 2, 0)], [(0, 1, 2, 3)], Mat('low').done('#808080')); uv = low.data.uv_layers.new(name='u').data
if low.data.polygons[0].normal.y > 0: low.data.flip_normals() # 正面朝 -z
if big.data.polygons[0].normal.y > 0: pass
for l in low.data.loops: p = low.data.vertices[l.vertex_index].co; uv[l.index].uv = (p.x, p.z / 2)
img = bpy.data.images.new('t', W, H, alpha=False, float_buffer=True, is_data=True); m = low.data.materials[0].node_tree; t = m.nodes.new('ShaderNodeTexImage'); t.image = img; m.nodes.active = t; px = np.empty(W * H * 4, np.float32); only(big); low.select_set(True); bpy.context.view_layer.objects.active = low
def go(kind, chan=None, n=16):
    sc.cycles.samples = n
    for q in (g, s):
        if chan: e = q.nt.nodes.new('ShaderNodeEmission'); q.put(e.inputs[0], q.chan[chan]); q.nt.links.new(e.outputs[0], q.out.inputs[0])
        else: q.nt.links.new(q.bsdf.outputs[0], q.out.inputs[0])
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.2); img.pixels.foreach_get(px); return px.reshape(H, W, 4)[..., :3].copy()
enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
def keep(n, a): q = bpy.data.images.new(n, W, H, alpha=False, is_data=True); q.pixels.foreach_set(np.dstack([np.clip(a, 0, 1), np.ones((H, W))]).astype(np.float32).ravel()); q.filepath_raw = f'{OUT}/arm-{n}.png'; q.file_format = 'PNG'; q.save()
base = go('EMIT', 'base'); ao = go('AO', None, 48)[..., :1]; keep('color', enc(base * (.35 + .65 * ao))); keep('normal', go('NORMAL', None)); keep('rough', go('EMIT', 'rough')); print('ARM ok', base.mean((0, 1)), ao.mean())
