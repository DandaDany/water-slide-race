# 沙灘旗：六面共用形狀，只差印哪一格。用法：Blender -b --factory-startup -P flags.py -- 工作資料夾（要先有 flags.png）
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT = ARGS[0]; fresh(); m = bpy.data.materials.new('flags'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(OUT + '/flags.png'); nt.links.new(t.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .62; m.use_backface_culling = False
H, W = 3.3, .8; edge = lambda q: .6 + .4 * smooth(q / .3) if q < .55 else sqrt(max(0, 1 - ((q - .55) / .455) ** 2)) # 上圓下窄的羽毛形
def flag(i, name):
    R, C = 30, 10; V, F, UV = [], [], []
    for side in (1, -1): # 正反兩面各一層，字才不會左右相反
        b = len(V)
        for r in range(R + 1):
            q = r / R; w = W * edge(q)
            for c in range(C + 1): x = c / C; V.append((.03 + x * w, .62 + q * H, .09 * sin(x * 4.4 + q * 2.2) * x * (.35 + q) + side * .004)); UV.append(((i + (.03 + .94 * x * edge(q) if side > 0 else .97 - .94 * x * edge(q))) * 256 / 1920, .02 + .96 * q))
        F += [(f if side > 0 else f[::-1]) for f in [(b + r * (C + 1) + c, b + r * (C + 1) + c + 1, b + (r + 1) * (C + 1) + c + 1, b + (r + 1) * (C + 1) + c) for r in range(R) for c in range(C)]]
    path = curve([(0, -.6, 0), (0, 1.5, 0), (0, 2.9, 0), (.06, 3.5, 0), (.3, 3.74, 0), (.5, 3.76, 0)], 26); pv, pf = pipe(path, lambda t: .03 - .017 * t, 10); b = len(V); V += pv; F += [tuple(b + k for k in f) for f in pf]; UV += [(.985, .5)] * len(pv)
    me = bpy.data.meshes.new(name); me.from_pydata([B(v) for v in V], [], F); u = me.uv_layers.new(); [setattr(u.data[l.index], 'uv', UV[l.vertex_index]) for l in me.loops]; me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); shade(o); return o
L = [flag(i, 'flag-' + n) for i, n in enumerate(['arm', 'energy', 'surf', 'ring', 'pail', 'bowl', 'ask'])]
only(*L); bpy.ops.export_scene.gltf(filepath=OUT + '/flags.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_yup=True, export_animations=False)
cam = studio(.9); [shoot(cam, o, f'{OUT}/look-{o.name}.png', 360, (0, pi, 0), (0, .05, -1), samples=16) for o in L]
