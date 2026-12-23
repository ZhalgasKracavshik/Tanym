"""Вид города в Cycles: настоящие стекло, вода, трава и свет, день и ночь."""

import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import city
import props
from stage import SUN, lin, shore

SEA = 0x3FFFFFF


class Nodes:
    """Короткая запись графов материала."""

    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def __call__(self, kind, _label=None, **kw):
        n = self.t.nodes.new('ShaderNode' + kind)
        ins = {}
        for k, v in kw.items():
            if k[0].isupper() or k.startswith('i_'):
                ins[k] = v
            else:
                setattr(n, k, v)
        for k, v in ins.items():
            sock = n.inputs[int(k[2:])] if k.startswith('i_') else n.inputs[k.replace('_', ' ')]
            self.feed(sock, v)
        return n

    def feed(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        return self('Math', operation=op, use_clamp=clamp, i_0=a, i_1=b).outputs[0]

    def mix(self, k, a, b, blend='MIX'):
        n = self('Mix', data_type='RGBA', blend_type=blend)
        for name, v in (('Factor_Float', k), ('A_Color', a), ('B_Color', b)):
            self.feed(next(s for s in n.inputs if s.identifier == name), v)
        return next(s for s in n.outputs if s.identifier == 'Result_Color')

    def ramp(self, v, *stops):
        n = self('ValToRGB', Fac=v)
        r = n.color_ramp
        while len(r.elements) < len(stops):
            r.elements.new(0.5)
        for e, (p, c) in zip(r.elements, stops):
            e.position = p
            e.color = c if isinstance(c, tuple) else (c, c, c, 1)
        return n.outputs[0]

    def noise(self, vec, scale, detail=2.0, rough=0.5):
        return self('TexNoise', Vector=vec, Scale=scale, Detail=detail, Roughness=rough).outputs[0]

    def out(self, shader):
        self('OutputMaterial', Surface=shader)


def dress(night, leaves=True):
    """Назначает настоящий вид всем материалам сцены."""
    for m in bpy.data.materials:
        if 'code' not in m:
            continue
        code = city.code_of(m)
        kind = code >> 24
        n = Nodes(m.node_tree)
        base = lin(code)
        pos = n('NewGeometry').outputs['Position']
        if kind == 1:
            # Днём окно — тёплое стекло, ночью за ним горит свет.
            rnd = n('NewGeometry').outputs['Random Per Island']
            power = n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', rnd, 0.7), 0.65), 0.95 * night)
            n.out(n('BsdfPrincipled', Base_Color=base if not night else (base[0] * 0.3, base[1] * 0.3, base[2] * 0.3, 1), Roughness=0.12, Coat_Weight=0.6, Emission_Color=(1, 0.58, 0.085, 1) if night else base, Emission_Strength=power if night else 0.12))
        elif kind == 2:
            n.out(n('BsdfPrincipled', Base_Color=(1.0, 0.47, 0.045, 1), Metallic=0.7, Roughness=0.24, Emission_Color=(1, 0.43, 0.02, 1), Emission_Strength=0.16 + 0.55 * night))
        elif kind == 4:
            n.out(n('BsdfPrincipled', Base_Color=base, Roughness=0.3, Emission_Color=base, Emission_Strength=0.5 + 3.5 * night))
        elif kind == 5:
            n.out(n('BsdfPrincipled', Base_Color=base, Roughness=0.05, Transmission_Weight=0.5, Emission_Color=(0.5, 0.85, 1, 1), Emission_Strength=0.35 + 0.6 * night))
        elif kind == 6:
            tint = n('ObjectInfo').outputs['Color']
            spotty = n.noise(pos, 9.0)
            col = n.mix(1.0, tint, base, 'MULTIPLY')
            col = n.mix(1.0, col, n.ramp(spotty, (0.3, 1.0), (0.7, 1.5)), 'MULTIPLY')
            soft = n('BsdfPrincipled', Base_Color=col, Roughness=0.62, Specular_IOR_Level=0.25)
            thin = n('BsdfTranslucent', Color=n.mix(1.0, col, (1.25, 1.2, 0.5, 1), 'MULTIPLY'))
            n.out(n('MixShader', i_0=0.22, i_1=soft, i_2=thin))
        elif kind == 7:
            big, fine = n.noise(pos, 1.3, 3), n.noise(pos, 28.0, 3)
            col = n.mix(n.ramp(big, (0.35, 0.0), (0.68, 1.0)), n.mix(1.0, base, (0.72, 0.82, 0.62, 1), 'MULTIPLY'), n.mix(1.0, base, (1.16, 1.1, 0.86, 1), 'MULTIPLY'))
            col = n.mix(1.0, col, n.ramp(fine, (0.3, 0.7), (0.7, 1.18)), 'MULTIPLY')
            n.out(n('BsdfPrincipled', Base_Color=col, Roughness=0.9, Specular_IOR_Level=0.1, Normal=n('Bump', Height=fine, Strength=0.5, Distance=0.03)))
        elif kind == 8:
            glow = (0.86, 0.93, 1, 1) if not night else (0.16, 0.24, 0.42, 1)
            n.out(n('BsdfPrincipled', Base_Color=(0.93, 0.95, 0.98, 1) if not night else (0.24, 0.29, 0.4, 1), Roughness=1.0, Specular_IOR_Level=0.0, Emission_Color=glow, Emission_Strength=0.24 if not night else 0.1))
        elif kind == 9:
            n.out(n('BsdfPrincipled', Base_Color=n('ObjectInfo').outputs['Color'], Roughness=0.32, Coat_Weight=1.0, Coat_Roughness=0.04))
        elif city.is_glass(code):
            # Панели фасада чуть отличаются тоном и наклоном, как настоящие.
            rnd = n.noise(pos, 1.7, 1)
            col = n.mix(1.0, (base[0] * 0.8, base[1] * 0.95, base[2] * 1.0, 1), n.ramp(rnd, (0.3, 0.62), (0.7, 1.25)), 'MULTIPLY')
            n.out(n('BsdfPrincipled', Base_Color=col, Metallic=0.2, Roughness=0.09, IOR=1.9, Coat_Weight=1.0, Coat_Roughness=0.02, Normal=n('Bump', Height=n.noise(pos, 2.6, 0), Strength=0.05, Distance=0.2), Emission_Color=(0.12, 0.42, 0.62, 1), Emission_Strength=0.05 * night))
        else:
            if code == 0xFFFFFF:
                base = n('ObjectInfo').outputs['Color']
            r, g, b = city.rgb(code)
            grain = n.noise(pos, 34.0, 2)
            col = n.mix(1.0, base, n.ramp(grain, (0.25, 0.93), (0.75, 1.03)), 'MULTIPLY')
            shiny = max(r, g, b) - min(r, g, b) > 0.35
            n.out(n('BsdfPrincipled', Base_Color=col, Roughness=0.42 if shiny else 0.6, Specular_IOR_Level=0.4))


def sea(stage, night):
    """Море: глубина и пена считаются от настоящей линии берега."""
    old = bpy.data.objects.get('sea')
    if old:
        bpy.data.objects.remove(old)
    n = 420
    ax = np.concatenate([np.linspace(-150, -40, 30, endpoint=False), np.linspace(-40, 40, n), np.linspace(40, 150, 31)[1:]])
    X, Y = np.meshgrid(ax, ax)
    k = len(ax)
    co = np.stack([X, Y, np.full_like(X, -1.06)], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(k * k).reshape(k, k)
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('sea')
    me.from_pydata(co.tolist(), [], quads.tolist())
    a = me.attributes.new('edge', 'FLOAT', 'POINT')
    a.data.foreach_set('value', shore(X, -Y).reshape(-1).astype(np.float32))
    me.polygons.foreach_set('use_smooth', np.ones(len(quads), bool))
    ob = bpy.data.objects.new('sea', me)
    stage.scene.collection.objects.link(ob)
    m = bpy.data.materials.get('sea') or bpy.data.materials.new('sea')
    m.use_nodes = True
    me.materials.append(m)
    q = Nodes(m.node_tree)
    pos = q('NewGeometry').outputs['Position']
    edge = q('Attribute', attribute_name='edge').outputs['Fac']
    wob = q.noise(pos, 0.32, 3)
    d = q.math('ADD', edge, q.math('MULTIPLY', q.math('SUBTRACT', wob, 0.5), 3.4))
    mid = q.math('EXPONENT', q.math('MULTIPLY', q.math('MAXIMUM', d, 0), -0.12))
    near = q.math('EXPONENT', q.math('MULTIPLY', q.math('MAXIMUM', edge, 0), -0.75))
    deep, shoal, sand = ((0.002, 0.072, 0.25, 1), (0.006, 0.36, 0.47, 1), (0.2, 0.74, 0.62, 1)) if not night else ((0.003, 0.02, 0.07, 1), (0.008, 0.11, 0.2, 1), (0.05, 0.24, 0.3, 1))
    col = q.mix(q.ramp(mid, (0.0, 0.0), (0.85, 1.0)), deep, shoal)
    col = q.mix(q.math('MULTIPLY', near, 0.8), col, sand)
    # Солнечная сетка на мелководье.
    warp = q('VectorMath', operation='ADD', i_0=pos, i_1=q('TexNoise', Vector=pos, Scale=0.9, Detail=1.0).outputs['Color']).outputs[0]
    cells = q('TexVoronoi', feature='DISTANCE_TO_EDGE', Vector=warp, Scale=0.85).outputs[0]
    net = q.ramp(cells, (0.0, 1.0), (0.09, 0.0))
    col = q.mix(q.math('MULTIPLY', net, q.math('MULTIPLY', q.math('MULTIPLY', mid, mid), 0.34 if not night else 0.05)), col, (0.62, 0.98, 0.9, 1))
    # Пена у кромки и редкие гребни.
    lace = q.noise(pos, 3.4, 4, 0.65)
    foam = q.ramp(q.math('ADD', edge, q.math('MULTIPLY', q.math('SUBTRACT', lace, 0.5), 1.5)), (0.12, 1.0), (0.4, 0.0))
    ring = q.math('ABSOLUTE', q.math('SUBTRACT', q.math('ADD', edge, q.math('MULTIPLY', q.math('SUBTRACT', wob, 0.5), 1.6)), 1.35))
    ring = q.math('MULTIPLY', q.ramp(q.math('ADD', ring, q.math('MULTIPLY', q.math('SUBTRACT', lace, 0.42), 0.55)), (0.0, 1.0), (0.13, 0.0)), 0.55)
    foam = q.math('MAXIMUM', foam, ring)
    col = q.mix(q.math('MULTIPLY', foam, 0.88), col, (0.92, 0.98, 1, 1) if not night else (0.2, 0.3, 0.42, 1))
    stretch = q('Mapping', Vector=pos, Scale=(0.75, 1.25, 1), Rotation=(0, 0, 0.5))
    waves = q.math('ADD', q.noise(stretch, 1.15, 3, 0.55), q.math('MULTIPLY', q.noise(stretch, 4.6, 2), 0.24))
    q.out(q('BsdfPrincipled', Base_Color=col, Roughness=q.math('ADD', q.math('MULTIPLY', foam, 0.6), 0.1), IOR=1.33, Specular_IOR_Level=0.36, Normal=q('Bump', Height=waves, Strength=0.42, Distance=0.32)))


def light(stage, night):
    for ob in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.9 if not night else 0.62
    sun.color = (1, 0.94, 0.84) if not night else (0.42, 0.6, 1)
    sun.angle = 0.035 if not night else 0.09
    ob = bpy.data.objects.new('sun', sun)
    ob.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler()
    stage.scene.collection.objects.link(ob)
    w = bpy.data.worlds.get('sky') or bpy.data.worlds.new('sky')
    stage.scene.world = w
    if not w.node_tree:
        w.use_nodes = True
    q = Nodes(w.node_tree)
    up = q('SeparateXYZ', Vector=q('TexCoord').outputs['Generated']).outputs['Z']
    if night:
        col = q.ramp(up, (0.0, (0.07, 0.13, 0.36, 1)), (0.6, (0.03, 0.07, 0.24, 1)))
        power = 1.7
    else:
        # Небо с облаками: их видно в стекле и воде.
        col = q.ramp(up, (0.0, (0.72, 0.87, 0.97, 1)), (0.55, (0.2, 0.47, 0.88, 1)))
        puff = q.noise(q('Mapping', Vector=q('TexCoord').outputs['Generated'], Scale=(1.6, 1.6, 3.6)), 1.9, 4, 0.55)
        col = q.mix(q.math('MULTIPLY', q.ramp(puff, (0.5, 0.0), (0.66, 1.0)), 0.85), col, (1, 0.99, 0.97, 1))
        power = 1.3
    q('OutputWorld', Surface=q('Background', Color=col, Strength=power))
    if not night:
        return
    lamp = bpy.data.lights.new('lamp', 'POINT')
    lamp.energy = 12
    lamp.color = (1, 0.6, 0.24)
    lamp.shadow_soft_size = 0.07
    for o in list(stage.scene.collection.objects):
        if o.name.split('.')[0] == 'lamp' and o.type == 'MESH':
            p = o.matrix_world.translation
            one = bpy.data.objects.new('glow', lamp)
            one.location = (p.x, p.y, p.z + 0.78)
            stage.scene.collection.objects.link(one)


def fluff(stage):
    """Листья на кронах и трава на газонах: только для картинок."""
    rnd = random.Random(5)
    for name, count, size in (('oak', 2600, 0.05), ('sakura', 2600, 0.046), ('poplar', 2200, 0.042)):
        me = stage.model(name)
        if me.get('leafy'):
            continue
        me['leafy'] = True
        bm = bmesh.new()
        bm.from_mesh(me)
        slots = [i for i, m in enumerate(me.materials) if city.code_of(m) >> 24 == 6]
        crown = [f for f in bm.faces if f.material_index in slots]
        areas = [f.calc_area() for f in crown]
        for f in rnd.choices(crown, areas, k=count):
            a, b, c = (v.co for v in f.verts[:3])
            u, v = sorted((rnd.random(), rnd.random()))
            p = a * u + b * (v - u) + c * (1 - v)
            nr = (f.normal + Vector([rnd.uniform(-0.55, 0.55) for _ in range(3)])).normalized()
            q = nr.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(rnd.random() * 6.28, 4, 'Z')
            m = Matrix.Translation(p + f.normal * rnd.uniform(0, size * 0.55)) @ q
            s = size * rnd.uniform(0.7, 1.25)
            leaf = bm.faces.new([bm.verts.new(m @ Vector(k)) for k in ((-s * 0.75, 0, 0), (0, -s * 0.4, s * 0.12), (s * 0.75, 0, 0), (0, s * 0.4, s * 0.12))])
            leaf.material_index = f.material_index
        bm.to_mesh(me)
        bm.free()


def engine(stage, w, h, scale, samples, night):
    s = stage.scene
    s.render.engine = 'CYCLES'
    c = s.cycles
    c.device = 'CPU'
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 6
    c.diffuse_bounces = 3
    c.glossy_bounces = 3
    c.transmission_bounces = 3
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    c.blur_glossy = 0.6
    s.render.use_persistent_data = True
    s.render.resolution_x = round(w * scale)
    s.render.resolution_y = round(h * scale)
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.compression = 15
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.view_settings.exposure = 0.12 if not night else 0.4
