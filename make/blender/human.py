# 把 Blender 官方人體底模（CC0）整理成遊戲骨架能用的樣子：手臂舉平、手指握起來、算好權重、烘一張共用的皮膚細節圖。
# 用法：blender -b -Y --factory-startup -P human.py -- human_base_meshes_bundle.blend 輸出資料夾
import bpy, sys, numpy as np
from mathutils import Vector, Matrix
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
K = .957 # 底模身高 1.68，乘上這個就跟遊戲骨架對齊
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(SRC, link=False) as (_, b): b.objects = ['GEO-body_male_realistic', 'GEO-body_female_realistic']
SC = bpy.context.scene; SC.render.engine = 'CYCLES'; SC.cycles.samples = 24; SC.cycles.device = 'CPU'
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def co(m): a = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def only(*o): bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in o]; bpy.context.view_layer.objects.active = o[-1]

# 每個 UV 方格對應到 1024 圖上的哪一格（x, y, 寬，單位是四分之一張）；左右半身共用
CELL = {(0, 0): (0, 0, 2), (1, 0): (2, 0, 1), (2, 0): (3, 0, 1), (3, 0): (2, 1, 1), (4, 0): (3, 1, 1), (0, 1): (0, 2, 1), (1, 1): (1, 2, 1), (2, 1): (2, 2, 1), (5, 0): (3, 2, 1), (6, 0): (0, 3, 1), (7, 0): (1, 3, 1), (8, 0): (2, 3, 1)}
def pack(me):
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); out = np.zeros_like(uv); tile = np.zeros((len(me.polygons), 2), int)
    for p in me.polygons: l = list(p.loop_indices); tile[p.index] = np.floor(uv[l].mean(0)).astype(int)
    lt = np.repeat(tile, [p.loop_total for p in me.polygons], axis=0); uv = uv - lt; lt[:, 1] %= 2
    for t, (x, y, w) in CELL.items():
        m = (lt == t).all(1); a, b = uv[m].min(0), uv[m].max(0); s = w / 4; e = .007; out[m] = [x / 4 + e, y / 4 + e] + (uv[m] - a) / (b - a) * (s - 2 * e)
    return out, lt

def joints(v): # 從截面中心找關節；回傳左半身（x > 0）
    def leg(z): m = (abs(v[:, 2] - z) < .02) & (v[:, 0] > .02) & (abs(v[:, 0]) < .3) & ((v[:, 2] < .6) | (v[:, 1] > -.2)); return np.array([v[m, 0].min() + v[m, 0].max(), v[m, 1].min() + v[m, 1].max(), 2 * z]) / 2
    return leg
J = { # 男女各自量的：肩、肘、腕、指根
    'm': [(.183, .022, 1.345), (.287, .022, 1.1), (.372, -.052, .872), (.405, -.09, .79)],
    'f': [(.165, .018, 1.308), (.262, .022, 1.07), (.352, -.05, .852), (.385, -.088, .775)] }
T = lambda *p: Vector((p[0] / K, p[2] / K, p[1] / K)) # 遊戲座標（y 朝上、z 朝後）轉 Blender

data = {}
for key, ob in zip('mf', b.objects):
    SC.collection.objects.link(ob); ob.location = (0, 0, 0); me = ob.data; v0 = co(me); ob.name = key; H = 1.684 / (v0[:, 2].max()) # 女生放大到一樣高，之後再用 tall 調
    only(ob); ob.modifiers[0].levels = 3; ob.modifiers[0].render_levels = 3
    dg = bpy.context.evaluated_depsgraph_get(); hi = bpy.data.objects.new('hi', bpy.data.meshes.new_from_object(ob.evaluated_get(dg))); SC.collection.objects.link(hi); hi.data.shade_smooth()
    low = ob.copy(); low.data = me.copy(); low.modifiers.clear(); SC.collection.objects.link(low); SC.collection.objects.unlink(ob); me = low.data; low.name = 'low-' + key; me.shade_smooth()
    if me.attributes.get('custom_normal'): me.attributes.remove(me.attributes['custom_normal'])
    uv, lt = pack(me)
    # ── 骨架：每根互不相連，直接指定要去的位置
    leg = joints(v0); S, E, W, N = [Vector(p) for p in J[key]]; knee, ank = leg(.475), leg(.1); ank[2] = .065; hip = Vector((.092, .0, .88))
    B = {'hip': ((0, .005, .9), (0, .005, 1.0), (0, .005, .9), (0, .005, 1.0)), 'chest': ((0, .005, 1.05), (0, .005, 1.28), (0, .005, 1.05), (0, .005, 1.28)), 'head': ((0, .0, 1.43), (0, -.02, 1.65), (0, .0, 1.43), (0, -.02, 1.65))}
    for s, n in ((1, 'L'), (-1, 'R')):
        m = lambda p: Vector((p[0] * s, p[1], p[2])); g = lambda *p: m(T(*p)); base = m((.03, -.0, S[2] - .0)); sh = g(.192, 1.29, .012)
        B |= {'clav' + n: (base, m(S), base, sh), 'arm' + n: (m(S), m(E), sh, g(.45, 1.285, .012)), 'fore' + n: (m(E), m(W), g(.45, 1.285, .012), g(.715, 1.285, .006)), 'hand' + n: (m(W), m(N), g(.715, 1.285, .006), g(.8, 1.285, .002)),
              'leg' + n: (m(hip), m(knee), g(.094, .84, .004), g(.104, .47, .002)), 'shin' + n: (m(knee), m(ank), g(.104, .47, .002), g(.106, .062, .012)), 'foot' + n: (m(ank), m((ank[0] + .02, -.1, .02)), g(.106, .062, .012), g(.116, .022, -.125))}
    ar = bpy.data.objects.new('rig', bpy.data.armatures.new('rig')); SC.collection.objects.link(ar); only(ar); bpy.ops.object.mode_set(mode='EDIT')
    for n, (a, c, *_) in B.items(): e = ar.data.edit_bones.new(n); e.head = a; e.tail = c; e.roll = 0
    bpy.ops.object.mode_set(mode='OBJECT'); only(low, ar); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in low.vertex_groups]; Wt = np.zeros((len(v0), len(names)))
    for q in me.vertices:
        for g in q.groups: Wt[q.index, g.group] = g.weight
    lost = Wt.sum(1) < .2; print(key, 'joints', [round(x, 3) for x in knee], [round(x, 3) for x in ank], '沒分到權重', lost.sum(), v0[lost].min(0) if lost.any() else '', v0[lost].max(0) if lost.any() else '')
    hi_z = v0[:, 2] > 1.46; Wt[lost | hi_z] = 0; Wt[lost | hi_z, names.index('head')] = 1 # 嘴裡、眼皮、整顆頭
    Wt /= Wt.sum(1, keepdims=True)
    for g in low.vertex_groups: g.add(range(len(v0)), 0, 'REPLACE')
    for i in range(len(v0)):
        for j in np.nonzero(Wt[i])[0]: low.vertex_groups[j].add([i], float(Wt[i, j]), 'REPLACE')
    only(ar); bpy.ops.object.mode_set(mode='POSE')
    for n, (a, c, a2, c2) in B.items():
        r0 = ar.data.bones[n].matrix_local; d0 = (Vector(c) - Vector(a)).normalized(); d1 = (Vector(c2) - Vector(a2)).normalized(); R = d0.rotation_difference(d1).to_matrix().to_4x4(); L = (Vector(c2) - Vector(a2)).length / (Vector(c) - Vector(a)).length
        ar.pose.bones[n].matrix = Matrix.Translation(a2) @ R @ r0.to_3x3().to_4x4() @ Matrix.Diagonal((1, L, 1, 1))
    bpy.ops.object.mode_set(mode='OBJECT')
    md = low.modifiers[0]; md.use_deform_preserve_volume = True; cs = low.modifiers.new('cs', 'CORRECTIVE_SMOOTH'); cs.iterations = 14; cs.factor = .5; cs.smooth_type = 'LENGTH_WEIGHTED'
    sg = low.vertex_groups.new(name='soft'); soft = np.maximum(step(.14, .09, np.linalg.norm(v0 * [1, 1, 1] - np.array(S) * [1, 1, 1] - 0, axis=1)), step(.14, .09, np.linalg.norm(v0 * [-1, 1, 1] - np.array(S), axis=1))); soft = np.maximum(soft, step(.13, .08, np.linalg.norm(np.abs(v0) * [1, 0, 1] - [.09, 0, .86], axis=1)) * .8)
    for i, w in enumerate(soft): sg.add([i], float(w), 'REPLACE')
    cs.vertex_group = 'soft'; bpy.context.view_layer.update(); v = co(low.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()) * K
    v = np.c_[-v[:, 0], v[:, 2], v[:, 1]] # 從這裡開始用遊戲座標：x 右、y 上、z 後
    # ── 二頭肌轉到上面，手掌朝上：沿著手臂慢慢轉
    ax = np.abs(v[:, 0]); sgn = np.sign(v[:, 0]); arm = Wt[:, [names.index(q + s) for q in ('arm', 'fore', 'hand') for s in 'LR']].sum(1); th = -np.radians(62 * step(.2, .36, ax) + 30 * step(.46, .7, ax)) * np.where(ax > .17, 1, 0) * step(0, .5, arm)
    y, z = v[:, 1] - 1.285, v[:, 2] - .01; c, s = np.cos(th), np.sin(th); v[:, 1], v[:, 2] = 1.285 + y * c - z * s, .01 + y * s + z * c
    data[key] = v; data[key + 'w'] = Wt; data[key + 'v0'] = v0 * H
    # ── 皮膚細節：高低模都留在原姿勢烘，只烘半身
    lo = bpy.data.objects.new('lo', me.copy()); SC.collection.objects.link(lo); lo.data.uv_layers[0].data.foreach_set('uv', uv.ravel()); import bmesh
    bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < 0], context='FACES'); bm.to_mesh(lo.data); bm.free()
    mat = bpy.data.materials.new('b'); mat.use_nodes = True; node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node; lo.data.materials.clear(); lo.data.materials.append(mat); hi.data.materials.clear(); hi.data.materials.append(bpy.data.materials.new('h'))
    low.hide_render = True; ar.hide_render = True; bk = SC.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = .006; bk.max_ray_distance = .015; bk.margin = 6
    hm = hi.data.materials[0]; hm.use_nodes = True; N2 = hm.node_tree; ao = N2.nodes.new('ShaderNodeAmbientOcclusion'); ao.only_local = True; ao.inputs['Distance'].default_value = .025; ao.samples = 12; em = N2.nodes.new('ShaderNodeEmission'); N2.links.new(ao.outputs['AO'], em.inputs[0]); N2.links.new(em.outputs[0], [n for n in N2.nodes if n.type == 'OUTPUT_MATERIAL'][0].inputs[0])
    for kind in ('NORMAL', 'EMIT'):
        im = bpy.data.images.new(key + kind, 1024, 1024, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; node.image = im; only(hi, lo)
        bpy.ops.object.bake(type=kind); im.filepath_raw = f'{OUT}/skin-{key}-{kind.lower()}.png'; im.file_format = 'PNG'; im.save()
    for o in (hi, lo, ar, low): bpy.data.objects.remove(o)
me = b.objects[0].data; F = np.array([list(p.vertices) + [-1] * (4 - p.loop_total) for p in me.polygons]); uv, lt = pack(me)
np.savez_compressed(f'{OUT}/human.npz', **data, faces=F, uv=uv, tile=lt, bones=np.array(names)); print('BONES', names)
