"""Считает мягкий свет для живого города и пакует модели для браузера.

python bake.py <папка выгрузки> <public/city/m> [имя ...]

В каждой вершине лежат три числа, посчитанные Cycles: сколько видно неба,
сколько света отразили освещённые солнцем соседи и сколько даёт ночью свет
окон и фонарей. Для земли то же самое лежит картой 15 точек на единицу.
Прямое солнце сцена считает сама: город поворачивается, тени живые.

Формат файла (gzip): длина заголовка u32, JSON, затем потоки байтов подряд —
так они сжимаются вдвое лучше, чем вершины целиком. В props.bin таких записей
несколько, по порядку PROPS и колесо. Читает их models.js.
"""

import gzip
import json
import math
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import city  # noqa: E402
import props  # noqa: E402
import stage  # noqa: E402

STEP = 15  # точек карты земли на единицу
GROUND = (-17.0, -15.0, 34.0, 30.0)  # x, z, ширина, глубина
PLOT = (8.4, 7.2)
FLAT = 0.42  # всё горизонтальное ниже этой высоты берёт свет из карты
GRID = 8191  # шагов на половину модели
LEVELS = np.array([63, 31, 31])  # ступеней света: небо, отражение, ночь
GLOW = 2.4  # ночной свет в файле: sqrt(v / GLOW)
FLYING = {'balloon', 'cloud0', 'cloud1', 'cloud2', 'cabin', 'dolphin', 'gull', 'wheel'}


def simple(night):
    """Материалы для расчёта света: только цвет и свечение, без мелочей."""
    for m in bpy.data.materials:
        if 'code' not in m:
            continue
        code = city.code_of(m)
        kind = code >> 24
        n = m.node_tree.nodes.get('Principled BSDF')
        n.inputs['Specular IOR Level'].default_value = 0
        n.inputs['Roughness'].default_value = 1
        if kind == 1:
            n.inputs['Emission Color'].default_value = (1, 0.58, 0.085, 1)
            n.inputs['Emission Strength'].default_value = 1.6 * night
        elif kind in (2, 4):
            n.inputs['Emission Color'].default_value = (1, 0.5, 0.1, 1)
            n.inputs['Emission Strength'].default_value = (0.6 if kind == 2 else 2.0) * night
        elif kind == 6 and not m.get('tinted'):
            m['tinted'] = 1
            t = m.node_tree
            info = t.nodes.new('ShaderNodeObjectInfo')
            t.links.new(info.outputs['Color'], n.inputs['Base Color'])


class Baker:
    """Меряет свет в любых точках: каждой точке свой квадратик и свой пиксель."""

    def __init__(self, scene):
        self.scene = scene
        c = scene.cycles
        scene.render.engine = 'CYCLES'
        c.device = 'CPU'
        c.use_adaptive_sampling = False
        c.use_denoising = False
        c.max_bounces = 3
        c.diffuse_bounces = 3
        c.sample_clamp_indirect = 3
        scene.render.bake.use_selected_to_active = False
        scene.render.bake.margin = 0
        scene.render.bake.use_pass_color = False
        self.world = bpy.data.worlds.new('bake')
        self.world.use_nodes = True
        scene.world = self.world
        sun = bpy.data.lights.new('sun', 'SUN')
        sun.energy = 3.9
        sun.angle = 0.03
        self.sun = bpy.data.objects.new('sun', sun)
        self.sun.rotation_euler = stage.SUN.to_track_quat('Z', 'Y').to_euler()
        scene.collection.objects.link(self.sun)
        self.mat = bpy.data.materials.new('probe')
        self.mat.use_nodes = True
        t = self.mat.node_tree
        t.nodes.clear()
        self.tex = t.nodes.new('ShaderNodeTexImage')
        t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
        t.nodes.active = self.tex

    def probe(self, pos, nrm):
        n = len(pos)
        side = math.ceil(math.sqrt(n))
        up = np.where(np.abs(nrm[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
        u = np.cross(up, nrm)
        u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9
        v = np.cross(nrm, u)
        s = 0.004
        quad = np.stack([pos - u * s - v * s, pos + u * s - v * s, pos + u * s + v * s, pos - u * s + v * s], 1)
        me = bpy.data.meshes.new('probe')
        me.from_pydata(quad.reshape(-1, 3).tolist(), [], np.arange(n * 4).reshape(-1, 4).tolist())
        ix = np.arange(n)
        x, y = ix % side, ix // side
        uv = np.stack([np.stack([x, y], 1), np.stack([x + 1, y], 1), np.stack([x + 1, y + 1], 1), np.stack([x, y + 1], 1)], 1) / side
        me.uv_layers.new().data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
        me.materials.append(self.mat)
        ob = bpy.data.objects.new('probe', me)
        self.scene.collection.objects.link(ob)
        for k in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_camera'):
            setattr(ob, k, False)
        img = bpy.data.images.new('probe', side, side, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        self.tex.image = img
        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        return ob, img, n

    def read(self, img, n):
        px = np.empty(len(img.pixels), np.float32)
        img.pixels.foreach_get(px)
        return px.reshape(-1, 4)[:n, :3]

    def choose(self, options, nrm):
        """Из нескольких точек грани берёт первую, что не утоплена в соседнем теле."""
        k = len(options)
        ob, img, n = self.probe(np.vstack(options), np.tile(nrm, (k, 1)))
        self.scene.cycles.samples = 12
        simple(0)
        back = self.world.node_tree.nodes['Background'].inputs
        back[0].default_value = (1, 1, 1, 1)
        back[1].default_value = 1
        self.sun.hide_render = True
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'})
        sky = self.read(img, n).mean(1).reshape(k, -1)
        bpy.data.objects.remove(ob)
        bpy.data.images.remove(img)
        open_ = sky > 0.07
        best = np.where(open_.any(0), open_.argmax(0), sky.argmax(0))
        return np.stack(options)[best, np.arange(sky.shape[1])]

    def light(self, pos, nrm, samples=64):
        """Небо, отражённое солнце и ночной свет в точках (координаты Blender)."""
        ob, img, n = self.probe(pos, nrm)
        self.scene.cycles.samples = samples
        back = self.world.node_tree.nodes['Background'].inputs
        run = bpy.ops.object.bake
        simple(0)
        back[0].default_value = (1, 1, 1, 1)
        back[1].default_value = 1
        self.sun.hide_render = True
        run(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        sky = self.read(img, n).mean(1)
        back[1].default_value = 0
        self.sun.hide_render = False
        run(type='DIFFUSE', pass_filter={'INDIRECT'})
        sun = self.read(img, n).mean(1)
        self.sun.hide_render = True
        simple(1)
        run(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        glow = self.read(img, n)[:, 0]
        bpy.data.objects.remove(ob)
        bpy.data.images.remove(img)
        return np.stack([np.clip(sky, 0, 1), np.clip(sun, 0, 1), np.sqrt(np.clip(glow / GLOW, 0, 1))], 1)


def corners(me):
    n = len(me.loops)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    nr = np.empty(n * 3, np.float32)
    me.corner_normals.foreach_get('vector', nr)
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    codes = np.array([city.code_of(m) for m in me.materials], np.uint32)
    return co.reshape(-1, 3)[vi], nr.reshape(-1, 3), np.repeat(codes[mi], 3)


def by_body(pos):
    """Порядок треугольников по телам: одинаковые ящики дают одинаковые байты."""
    _, v = np.unique(np.round(pos * 20000).astype(np.int64), axis=0, return_inverse=True)
    tri = v.reshape(-1, 3)
    label = np.arange(tri.max() + 1)
    while True:
        low = label[tri].min(1)
        before = label.copy()
        for k in range(3):
            np.minimum.at(label, tri[:, k], low)
        label = label[label]
        if (label == before).all():
            break
    body = label[tri[:, 0]]
    first = np.full(len(label), len(tri))
    np.minimum.at(first, body, np.arange(len(tri)))
    turn = np.argsort(first[body], kind='stable')
    return turn, body[turn]


def weld(me):
    """Уникальные вершины модели, индексы и точки, где мерить свет."""
    pos, nrm, code = corners(me)
    turn, body = by_body(pos)
    turn = (turn[:, None] * 3 + [0, 1, 2]).reshape(-1)
    pos, nrm, code = pos[turn], nrm[turn], code[turn]
    lo, hi = pos.min(0), pos.max(0)
    span = float((hi - lo).max()) / 2 or 1
    mid = (lo + hi) / 2
    q = np.round((pos - mid) / span * GRID).astype(np.int64)
    nq = np.round(nrm * 63).astype(np.int64)
    key = np.hstack([q, nq, code[:, None].astype(np.int64)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    # Порядок по первому использованию: индексы сжимаются почти в ноль.
    order = np.full(len(first), -1, np.int64)
    seen = np.unique(inv, return_index=True)[1]
    order[np.argsort(seen)] = np.arange(len(first))
    idx = order[inv]
    pick = np.empty(len(first), np.int64)
    pick[order] = first
    # Меряем чуть в глубине грани, а не на самом ребре: там бывает щель.
    tri = pos.reshape(-1, 3, 3)
    face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(face, axis=1, keepdims=True)
    face = np.repeat(face / (area + 1e-12), 3, 0)
    weight = np.repeat(area, 3, 0) + 1e-9
    centre = np.repeat(tri.mean(1), 3, 0)
    to = centre - pos
    far = np.linalg.norm(to, axis=1, keepdims=True) + 1e-9
    accn = np.zeros((len(first), 3))
    total = np.zeros((len(first), 1))
    np.add.at(accn, idx, face * weight)
    np.add.at(total, idx, weight)
    options = []
    for step in (np.minimum(0.33, 0.12 / far), 0.3, 0.55, 0.8):
        acc = np.zeros((len(first), 3))
        np.add.at(acc, idx, (pos + to * step + face * 0.012) * weight)
        options.append((acc / total).astype(np.float32))
    dirs = accn / (np.linalg.norm(accn, axis=1, keepdims=True) + 1e-9)
    return {
        'idx': idx,
        'q': q[pick].astype(np.int16),
        'nq': nq[pick].astype(np.int8),
        'code': code[pick],
        'mid': mid,
        'span': span,
        # Своё число у каждого тела: ночью окна горят с разной силой.
        'chance': (np.repeat(body, 3)[pick] * 0.61803) % 1,
        'at': options,
        'dir': dirs.astype(np.float32),
    }


def pack(w, light, spots=None, chart=None):
    """Потоки: x y z (разности), нормаль, номер цвета, три света, индексы, карта."""
    light = light.copy()
    lit = w['code'] >> 24 == 1
    light[lit, 1] = w['chance'][lit]
    codes, slot = np.unique(w['code'], return_inverse=True)
    assert len(codes) <= 256, len(codes)
    n = len(slot)
    # Blender -> сцена: (x, y, z) -> (x, z, -y)
    q = w['q'][:, [0, 2, 1]].astype(np.int32) * [1, 1, -1]
    nq = w['nq'][:, [0, 2, 1]].astype(np.int32) * [1, 1, -1]
    mid = [w['mid'][0], w['mid'][2], -w['mid'][1]]
    head = {
        'n': n,
        'tris': len(w['idx']) // 3,
        'mid': [round(float(v), 5) for v in mid],
        'span': round(w['span'], 6),
        'colors': [int(c) for c in codes],
    }
    if spots:
        head['spots'] = [[s['kind'], *(round(s[k], 3) for k in ('x', 'y', 'z', 's')), round(0 if s['kind'] in ('lamp', 'bench') else s['yaw'], 2), s['tint']] for s in spots]
    head['levels'] = LEVELS.tolist()
    parts = []

    def wide(a):
        a = a.astype(np.uint16)
        parts.append((a & 255).astype(np.uint8).tobytes())
        parts.append((a >> 8).astype(np.uint8).tobytes())

    for k in range(3):
        d = np.diff(q[:, k], prepend=0)
        wide(((d << 1) ^ (d >> 31)) & 0xFFFF)
    for k in range(3):
        parts.append((nq[:, k] & 255).astype(np.uint8).tobytes())
    parts.append(slot.astype(np.uint8).tobytes())
    lv = np.round(light * LEVELS).astype(np.int32)
    for k in range(3):
        parts.append((np.diff(lv[:, k], prepend=0) & 255).astype(np.uint8).tobytes())
    # Треугольник: младшая вершина от прошлой и две другие от неё.
    tri = w['idx'].reshape(-1, 3)
    k = tri.argmin(1)
    tri = np.stack([tri[np.arange(len(tri)), (k + j) % 3] for j in range(3)], 1)
    tri = tri[np.lexsort((tri[:, 2], tri[:, 1], tri[:, 0]))]
    step = np.stack([np.diff(tri[:, 0], prepend=0), tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]], 1)
    assert step.min() >= 0 and step.max() < 65536
    for k in range(3):
        wide(step[:, k])
    if chart is not None:
        h, ww, _ = chart.shape
        head['chart'] = [ww, h]
        c = np.round(np.clip(chart, 0, 1) * 63).astype(np.int32)
        for k in range(3):
            g = c[:, :, k]
            d = g.copy()
            d[1:] -= g[:-1]
            d[0, 1:] -= g[0, :-1]
            parts.append((d & 255).astype(np.uint8).tobytes())
    text = json.dumps(head, separators=(',', ':')).encode()
    return struct.pack('<I', len(text)) + text + b''.join(parts)


def blur(a, times=2):
    """Лёгкое сглаживание шума карты."""
    for _ in range(times):
        p = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge')
        a = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * a) / 6
    return a


def chart_points(trees, x0, z0, w, d):
    """Точки карты: верхняя плоскость ниже FLAT под каждым пикселем."""
    nx, nz = round(w * STEP), round(d * STEP)
    pos = np.empty((nz * nx, 3), np.float32)
    down = Vector((0, 0, -1))
    k = 0
    for j in range(nz):
        for i in range(nx):
            x, y = x0 + (i + 0.5) / STEP, -(z0 + (j + 0.5) / STEP)
            best = -0.05
            for t in trees:
                hit = t.ray_cast(Vector((x, y, FLAT)), down, 1.0)
                if hit[0] and hit[0].z > best and abs(hit[1].z) > 0.7:
                    best = hit[0].z
            pos[k] = (x, y, best + 0.02)
            k += 1
    return pos, (nz, nx)


def tree_of(me, dx=0.0, dy=0.0, dz=0.0):
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3) + [dx, dy, dz]
    return BVHTree.FromPolygons(v.tolist(), [p.vertices[:] for p in me.polygons])


def main():
    dumps, public, *only = sys.argv[1:]
    public = Path(public)
    public.mkdir(parents=True, exist_ok=True)
    st = stage.Stage(dumps)
    baker = Baker(st.scene)
    up = np.array([[0, 0, 1.0]])
    want = lambda name: not only or name in only  # noqa: E731
    total = 0

    def lamps(objs):
        """Фонари светят точечно, иначе их ночного круга на земле не видно."""
        made = []
        data = bpy.data.lights.get('street') or bpy.data.lights.new('street', 'POINT')
        data.energy = 12
        data.shadow_soft_size = 0.07
        for o in objs:
            if o.name.split('.')[0] == 'lamp':
                p = o.matrix_world.translation
                one = bpy.data.objects.new('street', data)
                one.location = (p.x, p.y, p.z + 0.78)
                st.scene.collection.objects.link(one)
                made.append(one)
        return made


    def save(name, raw):
        nonlocal total
        out = gzip.compress(raw, 9, mtime=0)
        (public / f'{name}.bin').write_bytes(out)
        total += len(out)
        print(name, len(raw) // 1024, '->', len(out) // 1024, 'KB', flush=True)

    # Предметы: поодиночке на большой светлой площадке, в общий файл.
    bundle = []
    for name in [*props.PROPS, 'wheel'] if want('props') else []:
        st.model(name)
        objs = []
        st.put(name, 0, 0, 0, keep=objs)
        if name not in FLYING:
            floor = bpy.data.meshes.new('floor')
            floor.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
            floor.materials.append(city.material(0xD9CDB6 if name not in ('yacht', 'barge', 'rock') else 0x3E9FB8))
            objs.append(bpy.data.objects.new('floor', floor))
            st.scene.collection.objects.link(objs[-1])
        w = weld(st.meshes[name])
        light = baker.light(baker.choose(w['at'], w['dir']), w['dir'], 96)
        bundle.append(pack(w, light))
        for o in objs:
            bpy.data.objects.remove(o)
    if bundle:
        save('props', b''.join(bundle))

    if only and not any(n == 'ground' or n[0] == 's' and n[1:].isdigit() for n in only):
        return
    # Набережная, дороги и острова.
    st.static('ground', keep=st.fixed)
    street = lamps(st.fixed)
    ground = tree_of(st.meshes['ground'])
    x0, z0, gw, gd = GROUND
    if want('ground'):
        w = weld(st.meshes['ground'])
        light = baker.light(baker.choose(w['at'], w['dir']), w['dir'])
        pos, shape = chart_points([ground], x0, z0, gw, gd)
        lit = baker.light(pos, np.repeat(up, len(pos), 0), 96).reshape(*shape, 3)
        save('ground', pack(w, light, st.spots['ground'], blur(lit)))

    # Районы на своих местах, вместе с набережной.
    for i, s in enumerate(st.sites):
        for level in range(4):
            name = f's{i}{level}'
            if not want(name):
                continue
            start = time.time()
            y = 0.175 if i == 7 else 0.11
            objs = []
            st.static(name, s['x'], y, s['z'], keep=objs)
            if i == 6 and level:
                st.put('wheel', s['x'], 2.92, s['z'], keep=objs)
            made = lamps(objs)
            w = weld(st.meshes[name])
            shift = np.array([s['x'], -s['z'], y], np.float32)
            n = len(w['dir'])
            pw, pd = PLOT
            # Плитка карты ложится точно в сетку общей карты.
            tx = x0 + round((s['x'] - pw / 2 - x0) * STEP) / STEP
            tz = z0 + round((s['z'] - pd / 2 - z0) * STEP) / STEP
            pos, shape = chart_points([ground, tree_of(st.meshes[name], *shift)], tx, tz, pw, pd)
            at = baker.choose([a + shift for a in w['at']], w['dir'])
            every = baker.light(np.vstack([at, pos]), np.vstack([w['dir'], np.repeat(up, len(pos), 0)]))
            save(name, pack(w, every[:n], st.spots[name], blur(every[n:].reshape(*shape, 3))))
            print('  ', round(time.time() - start, 1), 's', flush=True)
            for o in objs + made:
                bpy.data.objects.remove(o)
    print('total', total // 1024, 'KB')


main()
