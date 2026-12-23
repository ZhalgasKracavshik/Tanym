"""Предметы, которые повторяются по городу: деревья, фонари, машины, лодки.

Каждая форма лепится здесь один раз, scene.js расставляет копии. Все функции
возвращают объект Blender (z вверх, вперёд — к -y, то есть к зрителю сцены).
Цвет TINT у листвы и кузова заменяется цветом конкретной копии.
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from city import finish

LEAF, CLOUD, PAINT, LIT, GOLD, GLOW = 0x6000000, 0x8000000, 0x9000000, 0x1000000, 0x2000000, 0x4000000
WOOD, WHITE, RAIL, GLASS, DARK = 0x8A5638, 0xFFFFF4, 0x648397, 0x2A6F96, 0x253442
TINT_LEAF, TINT_PAINT = LEAF + 0xFFFFFF, PAINT + 0xFFFFFF
TAU = math.tau
# covers.py поднимает детализацию крон и облаков: в браузер уходит 1.
DETAIL = 1


class Kit:
    """Собирает предмет из простых тел; у каждого тела свой цвет и фаска."""

    def __init__(self):
        self.bm = bmesh.new()
        self.codes = []

    def slot(self, code):
        if code not in self.codes:
            self.codes.append(code)
        return self.codes.index(code)

    def add(self, bm, code, bevel=0.0, matrix=None, segments=1):
        """Вливает тело; bevel скругляет его острые рёбра."""
        if matrix is not None:
            bm.transform(matrix)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(38)]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)
        for f in bm.faces:
            f.material_index = self.slot(code)
        me = bpy.data.meshes.new('tmp')
        bm.to_mesh(me)
        bm.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    def box(self, at, size, code, bevel=0.0, turn=0.0, taper=1.0, segments=1):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if v.co.z > 0 and taper != 1:
                v.co.x *= taper
                v.co.y *= taper
        m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Diagonal((*size, 1))
        self.add(bm, code, bevel, m, segments)

    def rod(self, a, b, r, code, R=None, n=8, bevel=0.0):
        a, b = Vector(a), Vector(b)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if R is None else R, depth=(b - a).length)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        q = (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        self.add(bm, code, bevel, Matrix.Translation((a + b) / 2) @ q)

    def ball(self, at, r, code, sub=2, squash=(1, 1, 1)):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        self.add(bm, code, 0, Matrix.Translation(at) @ Matrix.Diagonal((*squash, 1)))

    def lathe(self, rows, code, n=16, at=(0, 0, 0), gore=None):
        """Тело вращения: rows = [(радиус, высота)]. gore(i) даёт цвет дольки."""
        bm = bmesh.new()
        rings = []
        for r, z in rows:
            if r < 1e-4:
                rings.append([bm.verts.new((0, 0, z))] * n)
            else:
                rings.append([bm.verts.new((r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), z)) for i in range(n)])
        slots = {}
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                loop = []
                for v in (a[i], a[j], b[j], b[i]):
                    if v not in loop:
                        loop.append(v)
                if len(loop) > 2:
                    slots[bm.faces.new(loop)] = i
        if gore:
            for f, i in slots.items():
                f.material_index = self.slot(gore(i))
            bm.transform(Matrix.Translation(at))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            me = bpy.data.meshes.new('tmp')
            bm.to_mesh(me)
            bm.free()
            self.bm.from_mesh(me)
            bpy.data.meshes.remove(me)
        else:
            self.add(bm, code, 0, Matrix.Translation(at))

    def poly(self, faces, code, bevel=0.0):
        """Тело из списка граней с координатами вершин."""
        bm = bmesh.new()
        seen = {}
        for f in faces:
            vs = []
            for p in f:
                k = tuple(round(c, 5) for c in p)
                if k not in seen:
                    seen[k] = bm.verts.new(p)
                vs.append(seen[k])
            bm.faces.new(vs)
        self.add(bm, code, bevel)

    def loft(self, rings, code, bevel=0.0, segments=1):
        """Замкнутое тело, натянутое на сечения с одинаковым числом точек."""
        bm = bmesh.new()
        rows = [[bm.verts.new(p) for p in ring] for ring in rings]
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
        self.add(bm, code, bevel, segments=segments)

    def blob(self, balls, code, voxel, faces, rough=0.0, scale=6.0, seed=0, floor=None):
        """Мягкая масса из шаров: слить вокселями, помять шумом, упростить."""
        bm = bmesh.new()
        for (x, y, z), r, sq in balls:
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*sq, 1)))
        me = bpy.data.meshes.new('blob')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('blob', me)
        bpy.context.scene.collection.objects.link(ob)
        re = ob.modifiers.new('r', 'REMESH')
        re.mode = 'VOXEL'
        re.voxel_size = voxel
        sm = ob.modifiers.new('s', 'SMOOTH')
        sm.iterations = 2
        dg = bpy.context.evaluated_depsgraph_get()
        out = bmesh.new()
        out.from_mesh(ob.evaluated_get(dg).to_mesh())
        bpy.data.objects.remove(ob)
        out.normal_update()
        shift = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
        moves = [v.normal * (rough * noise.noise(v.co * scale + shift) * 1.6) for v in out.verts]
        for v, d in zip(out.verts, moves):
            v.co += d
            if floor is not None and v.co.z < floor:
                v.co.z = floor + (v.co.z - floor) * 0.15
        me = bpy.data.meshes.new('blob')
        out.to_mesh(me)
        count = len(out.faces)
        out.free()
        ob = bpy.data.objects.new('blob', me)
        bpy.context.scene.collection.objects.link(ob)
        de = ob.modifiers.new('d', 'DECIMATE')
        de.ratio = min(1, faces * DETAIL / (count * 2))
        dg = bpy.context.evaluated_depsgraph_get()
        out = bmesh.new()
        out.from_mesh(ob.evaluated_get(dg).to_mesh())
        bpy.data.objects.remove(ob)
        self.add(out, code)

    def done(self, name, split=50.0):
        return finish(self.bm, name, None, split, self.codes)


def oak(k, rnd, code=TINT_LEAF, seed=1):
    k.rod((0, 0, -0.02), (0.01, 0, 0.36), 0.062, WOOD, 0.036, 7)
    for a in (0.6, 2.9, 4.6):
        k.rod((0.01, 0, 0.32), (0.13 * math.cos(a), 0.13 * math.sin(a), 0.6), 0.03, WOOD, 0.016, 5)
    balls = [((0, 0, 0.88), 0.27, (1, 1, 0.95))]
    for i in range(6):
        a = TAU * i / 6 + 0.3
        r = 0.2 + 0.03 * rnd.random()
        balls.append(((0.235 * math.cos(a), 0.235 * math.sin(a), 0.72 + 0.1 * (i % 2)), r, (1, 1, 0.86)))
    for i in range(3):
        a = TAU * i / 3 + 1
        balls.append(((0.12 * math.cos(a), 0.12 * math.sin(a), 1.05), 0.17, (1, 1, 0.9)))
    k.blob(balls, code, 0.02, 640, 0.036, 8, seed)


def sakura(k, rnd):
    k.rod((0, 0, -0.02), (0.03, 0.01, 0.34), 0.055, 0x6E4436, 0.034, 7)
    tips = []
    for i in range(4):
        a = TAU * i / 4 + 0.5
        tip = (0.03 + 0.2 * math.cos(a), 0.2 * math.sin(a), 0.66)
        k.rod((0.03, 0.01, 0.32), tip, 0.026, 0x6E4436, 0.012, 5)
        tips.append(tip)
    balls = [((0.02, 0, 0.93), 0.22, (1.1, 1.1, 0.75))]
    for i, (x, y, z) in enumerate(tips):
        balls.append(((x * 1.35, y * 1.35, z + 0.06 * (i % 2)), 0.19 + 0.02 * rnd.random(), (1.15, 1.15, 0.72)))
    k.blob(balls, TINT_LEAF, 0.02, 600, 0.036, 9, 4)


def pine(k, rnd):
    k.rod((0, 0, -0.02), (0, 0, 0.36), 0.052, WOOD, 0.04, 7)
    n = 14
    for j in range(4):
        base, top = 0.2 + 0.27 * j, 0.68 + 0.3 * j
        R = 0.37 * (1 - 0.2 * j)
        low, mid = [], []
        for i in range(n):
            a = TAU * (i + 0.5 * (j % 2)) / n
            out = R * (1.0 if i % 2 else 0.8)
            low.append((out * math.cos(a), out * math.sin(a), base + (0.0 if i % 2 else 0.055)))
            mid.append((R * 0.52 * math.cos(a), R * 0.52 * math.sin(a), base + 0.2))
        tip, core = (0, 0, top), (0, 0, base + 0.1)
        faces = []
        for i in range(n):
            q = (i + 1) % n
            faces += [(low[i], low[q], mid[q], mid[i]), (mid[i], mid[q], tip), (low[q], low[i], core)]
        shade = [0xB9C7C0, 0xD2DDD6, 0xEAF1EC, 0xFFFFFF][j]
        k.poly(faces, LEAF + shade)


def poplar(k, rnd):
    k.rod((0, 0, -0.02), (0, 0, 0.3), 0.045, WOOD, 0.034, 7)
    balls = []
    for i in range(9):
        u = i / 8
        r = 0.05 + 0.17 * math.sin(math.pi * min(1, 0.16 + u * 0.8)) ** 0.8
        a = i * 2.4
        balls.append(((0.045 * math.cos(a), 0.045 * math.sin(a), 0.28 + 1.24 * u), r, (1, 1, 1.35)))
    k.blob(balls, TINT_LEAF, 0.022, 480, 0.03, 8, 7)


def palm(k, rnd):
    top = Vector((0.16, 0.05, 1.22))
    prev = Vector((0, 0, -0.04))
    for i in range(1, 9):
        u = i / 8
        p = Vector((top.x * u * u, top.y * u * u, top.z * u))
        k.rod(prev, p, 0.062 - 0.02 * u, 0xB98456 if i % 2 else 0xA5734A, 0.048 - 0.014 * u, 8)
        prev = p
    for a in (0.2, 2.2, 4.4):
        k.ball(top + Vector((0.05 * math.cos(a), 0.05 * math.sin(a), -0.05)), 0.038, 0x7A4E2E, 1)
    for i in range(10):
        a = TAU * i / 10 + 0.2 * rnd.random()
        lift = 0.2 + 0.16 * (i % 2)
        d, w = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        spine, edge = [], []
        for j in range(7):
            u = j / 6
            c = top + d * (0.74 * u) + Vector((0, 0, lift * math.sin(math.pi * u * 0.8) - 0.42 * u * u))
            half = 0.125 * math.sin(math.pi * min(1, 0.1 + u * 0.92)) ** 0.7
            spine.append(c)
            edge.append(half)
        faces = []
        for j in range(6):
            # Листья-пальцы: край между сегментами подрезан.
            for s in (-1, 1):
                drop = Vector((0, 0, -0.06))
                a0, a1 = spine[j], spine[j + 1]
                b0 = a0 + w * (s * edge[j]) + drop * (edge[j] / 0.12) + d * 0.05
                b1 = a1 + w * (s * edge[j + 1] * 0.62) + drop * (edge[j + 1] / 0.16) + d * 0.02
                faces.append((a0, a1, b1, b0) if s > 0 else (a0, b0, b1, a1))
        k.poly([[tuple(p) for p in f] for f in faces], LEAF + (0xE4F2D8 if i % 2 else 0xFFFFFF))


def rock(k, rnd):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    for v in bm.verts:
        v.co *= 0.86 + 0.42 * noise.noise(v.co * 1.7 + Vector((4, 1, 7)))
        v.co.z *= 0.72
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(17), verts=bm.verts[:], edges=bm.edges[:])
    k.add(bm, LEAF - 0x6000000 + 0xFFFFFF, 0.05)


def lamp(k, rnd):
    steel = 0x33424E
    k.lathe([(0, 0), (0.06, 0), (0.06, 0.03), (0.032, 0.055), (0.017, 0.12), (0.014, 0.8), (0.03, 0.83), (0.046, 0.855), (0, 0.855)], steel, 8)
    # Круглый плафон: виден одинаково с любой стороны и сверху.
    k.lathe([(0, 0.845), (0.044, 0.852), (0.074, 0.885), (0.086, 0.93), (0.074, 0.975), (0.044, 1.006), (0, 1.016)], LIT + 0xFFDC90, 12)
    k.lathe([(0, 1.01), (0.02, 1.012), (0.012, 1.03), (0, 1.045)], steel, 6)


def bench(k, rnd):
    # Спинка у дальнего края, как у старой скамейки: сиденье глубиной 0.23.
    for i in range(3):
        k.box((0, -0.012 - i * 0.07, 0.142), (0.6, 0.058, 0.024), 0xC98049, 0.007)
    for i in range(2):
        k.box((0, 0.045, 0.205 + i * 0.062), (0.6, 0.018, 0.046), 0xC98049, 0.006)
    for s in (-1, 1):
        x = 0.235 * s
        k.box((x, -0.08, 0.118), (0.026, 0.2, 0.024), DARK, 0.005)
        k.box((x, -0.165, 0.06), (0.026, 0.026, 0.13), DARK, 0.005)
        k.rod((x, 0.0, 0), (x, 0.058, 0.3), 0.014, DARK, n=6)


def wheels(k, x, ys, r, w=0.05):
    for s in (-1, 1):
        for y in ys:
            k.rod((s * (x - w), y, r), (s * x, y, r), r, 0x1E2730, n=16, bevel=0.012)
            k.rod((s * (x - 0.004), y, r), (s * (x + 0.006), y, r), r * 0.56, 0xDCE6EA, r * 0.46, 12)


def hull(sections, n):
    """Сечения кузова: (y, полуширина, низ, верх, скругление)."""
    out = []
    for y, w, lo, hi, c in sections:
        out.append([(-w, y, lo + c), (-w + c, y, lo), (w - c, y, lo), (w, y, lo + c), (w, y, hi - c), (w - c, y, hi), (-w + c, y, hi), (-w, y, hi - c)])
    return out


def car(k, rnd):
    # Носом к -y (scene.js: +z вперёд).
    k.loft(
        hull(
            [
                (-0.335, 0.125, 0.075, 0.15, 0.022),
                (-0.3, 0.15, 0.058, 0.178, 0.026),
                (-0.14, 0.157, 0.052, 0.2, 0.026),
                (0.16, 0.157, 0.052, 0.205, 0.026),
                (0.3, 0.15, 0.06, 0.195, 0.026),
                (0.335, 0.125, 0.085, 0.17, 0.022),
            ],
            8,
        ),
        TINT_PAINT,
    )
    glass = [(-0.165, 0.128, 0.19), (-0.075, 0.112, 0.292), (0.115, 0.112, 0.296), (0.225, 0.128, 0.198)]
    k.loft([[(-w, y, 0.185), (w, y, 0.185), (w * 0.985, y, h), (-w * 0.985, y, h)] for y, w, h in glass], GLASS, 0.012)
    k.box((0, 0.02, 0.303), (0.222, 0.2, 0.022), TINT_PAINT, 0.01)
    for s in (-1, 1):
        k.box((0.118 * s, 0.028, 0.245), (0.012, 0.018, 0.1), TINT_PAINT)
        k.box((0.15 * s, -0.112, 0.213), (0.04, 0.02, 0.024), TINT_PAINT, 0.006)
        k.ball((0.088 * s, -0.322, 0.135), 0.026, LIT + 0xFFF3C8, 1, (1.1, 0.7, 0.8))
        k.box((0.1 * s, 0.326, 0.152), (0.056, 0.022, 0.024), GLOW + 0xFF4C29, 0.006)
    k.box((0, -0.332, 0.088), (0.2, 0.018, 0.024), 0xDCE6EA, 0.006)
    k.box((0, 0.334, 0.092), (0.2, 0.018, 0.024), 0xDCE6EA, 0.006)
    wheels(k, 0.162, (-0.205, 0.205), 0.062)


def bus(k, rnd):
    k.loft(
        hull(
            [
                (-0.6, 0.15, 0.08, 0.41, 0.045),
                (-0.57, 0.168, 0.062, 0.435, 0.045),
                (0.57, 0.168, 0.062, 0.435, 0.045),
                (0.6, 0.15, 0.08, 0.41, 0.045),
            ],
            8,
        ),
        TINT_PAINT,
    )
    k.box((0, 0.02, 0.305), (0.348, 1.06, 0.13), GLASS, 0.02)
    k.box((0, -0.592, 0.29), (0.27, 0.03, 0.17), GLASS, 0.012)
    k.box((0, -0.598, 0.4), (0.2, 0.02, 0.034), LIT + 0xFFB84A, 0.006)
    for i in range(5):
        k.box((0, -0.36 + i * 0.2, 0.305), (0.352, 0.018, 0.13), TINT_PAINT)
    k.box((0, 0.05, 0.135), (0.346, 1.02, 0.03), WHITE)
    k.box((0, 0.1, 0.448), (0.2, 0.42, 0.035), WHITE, 0.012)
    for s in (-1, 1):
        k.ball((0.11 * s, -0.596, 0.135), 0.028, LIT + 0xFFF3C8, 1, (1.1, 0.6, 0.9))
        k.box((0.12 * s, 0.598, 0.16), (0.04, 0.02, 0.05), GLOW + 0xFF4C29, 0.006)
    wheels(k, 0.172, (-0.36, 0.36), 0.068)


def boat_hull(k, L, w, h, code, trim, deck):
    """Корпус яхты: острый нос к -y, транец сзади."""
    n = 9
    low, top = [], []
    for i in range(n):
        u = i / (n - 1)
        half = w * (1 - (max(0, 1 - u * 1.9)) ** 2.1) * (1 - 0.12 * max(0, u - 0.6) / 0.4)
        rise = 0.05 * (1 - u) ** 2
        y = -L / 2 + L * u
        top.append((max(half, 0.004), y, h + rise))
        low.append((max(half * 0.62, 0.003), y + (0.1 * L * (1 - u) ** 2), 0.0))

    def side(a, b, z=0.0):
        return [(a[i][0], a[i][1], a[i][2] + z) for i in range(n)], [(b[i][0], b[i][1], b[i][2] + z) for i in range(n)]

    rings = []
    for i in range(n):
        (x0, y0, z0), (x1, y1, z1) = low[i], top[i]
        xm, zm = x0 + (x1 - x0) * 0.72, z0 + (z1 - z0) * 0.6
        rings.append([(-x1, y1, z1), (-xm, (y0 + y1) / 2, zm), (-x0, y0, z0), (x0, y0, z0), (xm, (y0 + y1) / 2, zm), (x1, y1, z1)])
    k.loft(rings, code)
    k.loft([[(-x - 0.008, y, z - 0.012), (x + 0.008, y, z - 0.012), (x + 0.008, y, z + 0.012), (-x - 0.008, y, z + 0.012)] for x, y, z in top], trim)
    k.loft([[(-x * 0.86, y * 0.97, z), (x * 0.86, y * 0.97, z), (x * 0.86, y * 0.97, z + 0.018), (-x * 0.86, y * 0.97, z + 0.018)] for x, y, z in top], deck)


def sail(k, foot, tack, head, belly, code, n=8):
    """Парус, надутый ветром."""
    a, b, c = Vector(foot), Vector(tack), Vector(head)
    side = (b - a).cross(c - a).normalized()
    rows = []
    for j in range(n + 1):
        v = j / n
        l, r = a.lerp(c, v), b.lerp(c, v)
        # Задняя кромка чуть выгнута наружу.
        l = l + (a - b).normalized() * (0.05 * math.sin(math.pi * v))
        rows.append([l.lerp(r, i / 5) + side * (belly * math.sin(math.pi * i / 5) * math.sin(math.pi * min(1, 0.18 + v * 0.8))) for i in range(6)])
    faces = []
    for p, q in zip(rows, rows[1:]):
        for i in range(5):
            f = [p[i], p[i + 1], q[i + 1], q[i]]
            uniq = []
            for v in f:
                if all((v - w).length > 1e-4 for w in uniq):
                    uniq.append(v)
            if len(uniq) > 2:
                faces.append([tuple(v) for v in uniq])
    k.poly(faces, code)


def yacht(k, rnd):
    boat_hull(k, 1.42, 0.27, 0.17, WHITE, 0x1F6FA8, 0xC08552)
    k.loft([[(-w, y, 0.18), (w, y, 0.18), (w * 0.8, y, 0.18 + h), (-w * 0.8, y, 0.18 + h)] for y, w, h in [(-0.24, 0.1, 0.05), (-0.12, 0.135, 0.1), (0.16, 0.14, 0.105), (0.2, 0.13, 0.09)]], WHITE, 0.012)
    k.box((0, 0.0, 0.245), (0.262, 0.2, 0.034), GLASS)
    k.rod((0, -0.1, 0.17), (0, -0.1, 1.82), 0.015, 0xDCE6EA, 0.009, 8)
    k.rod((0, -0.1, 0.4), (0, 0.55, 0.38), 0.011, 0xDCE6EA, 0.009, 6)
    sail(k, (0, 0.55, 0.42), (0, -0.075, 0.42), (0, -0.09, 1.78), 0.11, TINT_PAINT)
    sail(k, (0, -0.13, 0.36), (0, -0.66, 0.28), (0, -0.12, 1.5), 0.09, 0xFFFFF4)


def barge(k, rnd):
    """Прогулочный катер с кильватерным следом (след рисует море)."""
    boat_hull(k, 1.7, 0.27, 0.2, WHITE, 0xE5543F, 0xC08552)
    k.box((0, 0.12, 0.3), (0.38, 0.86, 0.16), WHITE, 0.02)
    k.box((0, 0.12, 0.315), (0.392, 0.8, 0.09), GLASS, 0.008)
    for i in range(6):
        k.box((0, -0.2 + 0.128 * i, 0.315), (0.396, 0.018, 0.1), WHITE)
    k.box((0, 0.12, 0.396), (0.45, 0.98, 0.032), 0xE5543F, 0.014)
    k.box((0, -0.16, 0.455), (0.24, 0.24, 0.09), WHITE, 0.018)
    k.box((0, -0.2, 0.46), (0.246, 0.2, 0.05), GLASS, 0.008)
    k.rod((0, 0.25, 0.4), (0, 0.25, 0.62), 0.032, 0xE5543F, 0.028, 10)
    k.rod((0, 0.25, 0.56), (0, 0.25, 0.6), 0.034, WHITE, 0.034, 10)
    for s in (-1, 1):
        k.rod((0.2 * s, -0.36, 0.215), (0.2 * s, -0.36, 0.3), 0.007, RAIL, n=5)
        k.rod((0.2 * s, -0.36, 0.3), (0.02 * s, -0.74, 0.33), 0.007, RAIL, n=5)


def balloon(k, rnd):
    n = 20
    rows = []
    for j in range(17):
        u = j / 16
        a = math.pi * u
        r = 1.05 * math.sin(a) ** 0.92 if 0 < u < 1 else 0
        z = -1.12 * math.cos(a)
        if u < 0.42:
            q = (0.42 - u) / 0.42
            r = r * (1 - 0.3 * q) + 0.2 * q
        rows.append((r, z + 0.28))
    rows = rows[1:]
    bm = Kit()
    k.lathe(rows, 0, n * 2, gore=lambda i: 0xF2613A if (i // 5) % 2 else 0xFFE7B0)
    k.lathe([(0.205, -0.78), (0.23, -0.79), (0.235, -0.7), (0.21, -0.69)], 0xFFAB37, 24)
    for a in range(4):
        x, y = (0.17 if a & 1 else -0.17), (0.17 if a & 2 else -0.17)
        k.rod((x, y, -1.4), (x * 1.02, y * 1.02, -0.74), 0.012, WOOD, n=5)
    k.box((0, 0, -1.52), (0.42, 0.42, 0.32), 0xA5673A, 0.05, taper=1.12, segments=2)
    k.box((0, 0, -1.35), (0.5, 0.5, 0.05), GOLD + 0xFFBB38, 0.02)
    k.ball((0, 0, -0.98), 0.05, GLOW + 0xFFC24A, 1)
    bm.bm.free()


def cloud(k, rnd, kind):
    balls = []
    n = 6 + kind
    for i in range(n):
        a = (i / (n - 1)) * 2 - 1
        r = (1.0 - 0.5 * a * a) * (0.85 + rnd.random() * 0.3)
        balls.append(((a * (2.1 + 0.3 * kind), (rnd.random() - 0.5) * 0.9, r * 0.5), r, (1, 0.88, 0.8)))
    for i in range(4):
        a = rnd.random() * 1.6 - 0.8
        balls.append(((a * 1.5, (rnd.random() - 0.5) * 0.7, 0.75 + rnd.random() * 0.35), 0.62 + 0.2 * rnd.random(), (1, 0.95, 0.9)))
    k.blob(balls, CLOUD + 0xFFFFFF, 0.13, 900, 0.16, 1.6, kind, 0.0)


def person(k, rnd):
    k.rod((-0.02, 0, 0), (-0.018, 0, 0.12), 0.018, 0x33475C, 0.02, 6)
    k.rod((0.02, 0, 0), (0.018, 0, 0.12), 0.018, 0x33475C, 0.02, 6)
    k.lathe([(0, 0.1), (0.044, 0.105), (0.05, 0.17), (0.042, 0.215), (0, 0.228)], TINT_PAINT, 9)
    k.ball((0, 0, 0.262), 0.042, 0xE8A878, 1)
    k.ball((0, 0.006, 0.274), 0.043, 0x4A3024, 1, (1, 1, 0.8))


def cabin(k, rnd):
    k.lathe([(0, -0.26), (0.15, -0.255), (0.215, -0.2), (0.225, -0.05)], TINT_PAINT, 14)
    k.lathe([(0.2, -0.05), (0.205, 0.1)], GLASS, 14)
    k.lathe([(0.0, 0.215), (0.06, 0.2), (0.24, 0.115), (0.236, 0.092), (0, 0.09)], WHITE, 14)
    k.lathe([(0.225, -0.055), (0.236, -0.05), (0.236, -0.025), (0.2, -0.02)], WHITE, 14)
    k.rod((0, 0, 0.2), (0, 0, 0.3), 0.012, RAIL, n=6)


def dolphin(k, rnd):
    def body(rows, code, z=0.0, s=1.0):
        n = 12
        rings = [[(x, s * r * math.cos(TAU * i / n), z + zc + r * 1.05 * math.sin(TAU * i / n)) for i in range(n)] for x, r, zc in rows]
        k.loft(rings, code)

    body([(-0.62, 0.012, -0.03), (-0.5, 0.04, -0.02), (-0.3, 0.095, 0), (-0.05, 0.14, 0.015), (0.2, 0.135, 0.01), (0.38, 0.095, 0), (0.47, 0.055, -0.02), (0.52, 0.034, -0.03), (0.63, 0.026, -0.04), (0.66, 0.008, -0.04)], 0x4F86A3)
    body([(-0.35, 0.03, -0.05), (-0.05, 0.105, -0.035), (0.2, 0.108, -0.04), (0.4, 0.06, -0.045), (0.6, 0.022, -0.052)], 0xD7E8EE)
    k.poly([[(0.06, 0, 0.13), (-0.12, 0, 0.13), (-0.17, 0, 0.27)]], 0x3F7593)
    for s in (-1, 1):
        k.poly([[(-0.55, 0, -0.02), (-0.72, s * 0.2, -0.02), (-0.63, 0, -0.02)]], 0x3F7593)
        k.poly([[(0.2, s * 0.1, -0.05), (0.04, s * 0.115, -0.07), (-0.02, s * 0.27, -0.17)]], 0x3F7593)


def gull(k, rnd):
    for s in (-1, 1):
        k.poly([[(0, -0.1, 0), (s * 0.24, -0.03, 0.15), (0, 0.08, 0)]], CLOUD + 0xFFFFFF)
        k.poly([[(s * 0.24, -0.03, 0.15), (s * 0.52, 0.1, 0.05), (0, 0.08, 0)]], CLOUD + 0xE8F1F4)
    k.poly([[(0, -0.2, 0.02), (0.045, 0.18, 0), (-0.045, 0.18, 0)]], CLOUD + 0xFFFFFF)


# Предметы, стоящие на земле, и движущиеся тела. Порядок — порядок в props.bin.
PROPS = {
    'oak': oak,
    'pine': pine,
    'poplar': poplar,
    'sakura': sakura,
    'palm': palm,
    'rock': rock,
    'lamp': lamp,
    'bench': bench,
    'car': car,
    'bus': bus,
    'yacht': yacht,
    'barge': barge,
    'balloon': balloon,
    'cloud0': lambda k, r: cloud(k, r, 0),
    'cloud1': lambda k, r: cloud(k, r, 1),
    'cloud2': lambda k, r: cloud(k, r, 2),
    'person': person,
    'cabin': cabin,
    'dolphin': dolphin,
    'gull': gull,
}


def make(name):
    k = Kit()
    PROPS[name](k, random.Random(name))
    return k.done(f'prop-{name}', 62 if name in ('cloud0', 'cloud1', 'cloud2', 'oak', 'sakura', 'poplar') else 48)
