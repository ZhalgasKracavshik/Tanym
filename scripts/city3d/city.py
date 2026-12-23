"""Общая часть: читает выгрузку export.mjs и собирает из неё объекты Blender.

Сцена сайта: x вправо, y вверх, z к зрителю. Blender: z вверх.
Перевод: (x, y, z) -> (x, -z, y).

Цвет вершины упакован как 0xMMRRGGBB, MM — материал (см. scene.js):
0 матовый, 1 окно, 2 золото, 3 море, 4 светится, 5 струи, 6 листва, 7 трава,
8 облако, 9 окрашенный кузов (цвет подставляет сцена).
"""

import json
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np

KINDS = ['loose', 'box', 'column', 'ball', 'ring', 'slab', 'facet']


def srgb(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def rgb(code):
    return tuple(((code >> s) & 255) / 255 for s in (16, 8, 0))


def is_glass(code):
    """То же условие, что в шейдере: синеватые поверхности считаются стеклом."""
    r, g, b = rgb(code)
    return code >> 24 == 0 and b > r + 0.12 and g > r + 0.08 and g < 0.79


def read(path):
    raw = Path(path).read_bytes()
    n = int.from_bytes(raw[:4], 'little')
    head = json.loads(raw[4 : 4 + n])
    count = head['count']
    at = 4 + n
    pos = np.frombuffer(raw, '<f4', count * 3, at).reshape(-1, 3)
    col = np.frombuffer(raw, '<u4', count, at + count * 12)
    ids = np.frombuffer(raw, '<u4', count, at + count * 16)
    head.update(pos=pos, col=col[::3], part=ids[::3])
    return head


def material(code):
    """Один материал на цвет. Настоящий вид ему даёт covers.py."""
    name = f'c{code:08x}'
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m['code'] = f'{code:08x}'
        c = [srgb(v) for v in rgb(code)]
        m.diffuse_color = (*c, 1)
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1)
    return m


def code_of(m):
    return int(m['code'], 16)


def finish(bm, name, parts=None, split=50.0, codes=None):
    """bmesh -> объект со сглаживанием и нормалями, взвешенными по площади.

    Скруглённое ребро в один сегмент с такими нормалями блестит как настоящая
    фаска, хотя вершин столько же, сколько у острого ящика.
    """
    layer = bm.faces.layers.int.get('part')
    for e in bm.edges:
        limit = split
        if parts is not None and layer and e.link_faces:
            kind = parts[e.link_faces[0][layer]]
            limit = {'loose': 30, 'column': 62, 'facet': 3}.get(KINDS[kind], split)
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(7) < math.radians(limit)
    for f in bm.faces:
        f.smooth = True
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for c in codes:
        me.materials.append(material(c))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('normals', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    mod.weight = 50
    return ob


def build(name, data, bevel=True):
    pos, col, part = data['pos'], data['col'], data['part']
    # Сварка вершин внутри одного тела; панели из отдельных полигонов общие.
    key = np.empty((len(pos), 4), np.int64)
    key[:, 0] = np.repeat(part, 3)
    key[:, 1:] = np.round(pos.astype(np.float64) * 4000)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    tris = inv.reshape(-1, 3)
    ok = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])
    verts = pos[first].copy()
    # Плиты дорог лежат в одной плоскости: разводим на волос, чтобы не спорили.
    verts[:, 1] += (key[first, 0] % 53) * 4e-5
    codes, slot = np.unique(col, return_inverse=True)

    bm = bmesh.new()
    layer = bm.faces.layers.int.new('part')
    vs = [bm.verts.new((float(x), float(-z), float(y))) for x, y, z in verts]
    for i in np.nonzero(ok)[0]:
        a, b, c = tris[i]
        try:
            f = bm.faces.new((vs[a], vs[b], vs[c]))
        except ValueError:
            continue  # двойной полигон
        f.material_index = int(slot[i])
        f[layer] = int(part[i])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.dissolve_limit(
        bm, angle_limit=math.radians(0.6), use_dissolve_boundaries=False, verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'}
    )
    kinds, sizes = data['kinds'], data['sizes']
    if bevel:
        groups = {}
        for e in bm.edges:
            if len(e.link_faces) != 2:
                continue
            p = e.link_faces[0][layer]
            if KINDS[kinds[p]] not in ('box', 'column', 'slab') or sizes[p] < 0.035:
                continue
            if e.calc_face_angle(0) < math.radians(40):
                continue
            # Рёбра тонких шестигранных стоек не трогаем, только торцы.
            if KINDS[kinds[p]] == 'column' and min(len(f.verts) for f in e.link_faces) == len(e.link_faces[0].verts) == len(e.link_faces[1].verts):
                continue
            w = min(max(0.17 * sizes[p], 0.006), 0.045)
            groups.setdefault(round(math.log(w) * 4), []).append((e, w))
        for items in groups.values():
            edges = [e for e, _ in items if e.is_valid]
            bmesh.ops.bevel(
                bm,
                geom=edges,
                offset=min(w for _, w in items),
                offset_type='OFFSET',
                segments=1,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
                material=-1,
            )
    return finish(bm, name, kinds, codes=[int(c) for c in codes])


def evaluated(ob):
    """Треугольники объекта с готовыми нормалями: позиции, нормали, коды цвета."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    n = len(me.loops)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    nr = np.empty(n * 3, np.float32)
    me.corner_normals.foreach_get('vector', nr)
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    codes = np.array([code_of(m) for m in ob.data.materials], np.uint32)
    ob.evaluated_get(dg).to_mesh_clear()
    assert n == len(mi) * 3
    return co.reshape(-1, 3)[vi], nr.reshape(-1, 3), codes[mi]
