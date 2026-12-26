"""Полная сцена города в Blender: районы, предметы, море, свет, материалы.

Положение машин, лодок и облаков считается теми же формулами, что в scene.js,
поэтому обложка и живой город показывают один и тот же кадр.
"""

import json
import math
import random
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

import city
import props

PAINTS = [0x2376BE, 0xFF4434, 0xFEFEFE, 0xFFB716, 0x26C4BA, 0xF1F2F3]
SAILS = [0xFFFFF4, 0xFF6345, 0x258ADB, 0xFFBA38]
CABS = [0xE5543F, 0x176E92, 0xFFB62F, 0x11A869]
SHIRTS = [0x217FC4, 0xE5543F, 0xFFFFE2, 0xFFC320]
SUN = Vector((-0.64, -0.49, 1)).normalized()


def lin(code, a=1.0):
    return (*[city.srgb(v) for v in city.rgb(code)], a)


def shore(x, z):
    """Расстояние до берега — копия shore() из шейдера."""

    def slab(x, z, w, h, r):
        qx, qz = np.abs(x) - w + r, np.abs(z) - h + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r

    d = np.minimum(slab(x, z + 4.4, 16.63, 10.06, 2.92), slab(x, z - 10.88, 14.38, 3.76, 2.45))
    return np.minimum(d, np.minimum(np.hypot(x + 5, z + 21.5) - 2.9, np.hypot(x - 23.8, z - 11.2) - 2.7))


class Stage:
    def __init__(self, dumps, detail=1):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.dir = Path(dumps)
        self.sites = json.loads((self.dir / 'sites.json').read_text())
        self.scene = bpy.context.scene
        props.DETAIL = detail
        self.meshes, self.spots, self.live, self.fixed = {}, {}, [], []
        self.library = bpy.data.collections.new('library')

    # Формы
    def model(self, name):
        """Меш с готовыми нормалями; хранится один раз."""
        if name not in self.meshes:
            if name in props.PROPS:
                ob = props.make(name)
                self.spots[name] = []
            else:
                data = city.read(self.dir / f'{name}.dump')
                self.spots[name] = data['spots']
                ob = city.build(name, data)
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            me.name = name
            bpy.data.objects.remove(ob)
            self.meshes[name] = me
        return self.meshes[name]

    def put(self, name, x, y, z, yaw=0.0, s=(1, 1, 1), rz=0.0, tint=None, keep=None):
        """Копия в координатах сайта; поворот как в вершинном шейдере."""
        ob = bpy.data.objects.new(name, self.model(name))
        m = Matrix.Translation((x, -z, y)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(-rz, 4, 'Y')
        ob.matrix_world = m @ Matrix.Diagonal((*s, 1))
        if tint is not None:
            ob.color = lin(tint)
        self.scene.collection.objects.link(ob)
        (self.live if keep is None else keep).append(ob)
        return ob

    def static(self, name, x=0.0, y=0.0, z=0.0, keep=None):
        """Район или набережная вместе с деревьями, фонарями и скамейками."""
        self.put(name, x, y, z, keep=keep)
        for p in self.spots[name]:
            yaw = 0 if p['kind'] in ('lamp', 'bench') else p['yaw']
            self.put(p['kind'], x + p['x'], y + p['y'], z + p['z'], yaw, (p['s'],) * 3, tint=p['tint'], keep=keep)

    def clear(self):
        for ob in self.live:
            bpy.data.objects.remove(ob)
        self.live = []

    def frame(self, tiers, t, angle):
        """Город в момент t: всё, что рисует world() в scene.js."""
        self.clear()
        if not self.fixed:
            self.static('ground', keep=self.fixed)
        for i, s in enumerate(self.sites):
            self.static(f's{i}{tiers[i]}', s['x'], 0.175 if i == 7 else 0.11, s['z'])
            if i == 6 and tiers[i] > 0:
                r = t * 0.152
                self.put('wheel', s['x'], 2.92, s['z'], 0, rz=r)
                for j in range(12):
                    b = j * math.pi / 6 + r
                    self.put('cabin', s['x'] + math.cos(b) * 2.15, 2.92 + math.sin(b) * 2.15, s['z'], tint=CABS[j % 4])
        water = -1.06
        for j in range(6):
            k = j % 3
            self.put('yacht', (-1 if j < 3 else 1) * (6.88 + k * 2.06), water + 0.024 * math.sin(t * 2 + j), 15.96 + 0.12 * math.sin(j), (j % 2) * 0.21 - 0.11, rz=0.05 * math.sin(t + j), tint=SAILS[j % 4])
        for j in range(2):
            self.put('yacht', (-1 if j == 0 else 1) * (18.5 + math.sin(0.2 * t + j) * 1.4), water, ((t * 0.49 + 17 * j + 4) % 42) - 21, 0.06, rz=0.055 * math.sin(t + j), tint=SAILS[j + 1])
        self.put('barge', ((t * 1.62 + 21) % 68) - 34, water, 6.37, math.pi / 2)
        self.put('balloon', -16.95 + 1.09 * math.sin(t * 0.114), 6.2 + 0.47 * math.cos(t * 0.4), -3.2 + 1.7 * math.sin(t * 0.18), t * 0.08)
        for j in range(16):
            a = (t * (1.45 + 0.1 * (j % 3)) + j * 5.837) % 91.06
            if a < 29.3:
                x, z, yaw = a - 14.65, -11.775, math.pi / 2
            elif a < 45.53:
                x, z, yaw = 14.35, a - 41.37, 0
            elif a < 74.83:
                x, z, yaw = 14.65 - (a - 45.53), 3.865, -math.pi / 2
            else:
                x, z, yaw = -14.35, 4.16 - (a - 74.83), math.pi
            self.put('bus' if j % 8 == 5 else 'car', x, 0.046, z, yaw, tint=PAINTS[j % 6])
        for j in range(9):
            x = 31 - ((t * 2.3 + j * 7.38) % 62)
            if abs(x) < 14.44:
                self.put('car', x, 0.046, -4.56, -math.pi / 2, tint=PAINTS[j % 5])
        for j in range(8):
            a = j * 0.79 + t * 0.006 + (j % 2) * 0.2
            r = 31 + 3.5 * (j % 3)
            s = 0.85 + 0.2 * (j % 3)
            self.put(f'cloud{j % 3}', r * math.cos(a), 4.2 + 1.3 * (j % 3) + 0.2 * math.sin(t * 0.3 + j), r * 0.86 * math.sin(a), angle, (s,) * 3)
        for j in range(9):
            flock = 0 if j < 5 else 1
            a = t * (0.17 if flock else -0.13) + j * 0.16
            r = (13 if flock else 17.5) + (j % 3) * 0.7
            flap = 0.35 + 1.5 * abs(math.sin(t * (4.2 + (j % 3) * 0.5) + j)) * (0.4 + 0.6 * max(0, math.sin(t * 0.5 + j)))
            self.put('gull', r * math.cos(a) + (4 if flock else -2), 6.6 + flock * 1.6 + 0.35 * math.sin(t * 0.7 + j), r * 0.8 * math.sin(a), -a if flock else math.pi - a, (1, 1, flap))
        for j in range(34):
            a = j * 6.24 + t * 0.32
            self.put('person', 11.8 * math.sin(a * 0.13), 0.053, 4.904 if j % 2 else -5.08 - 0.065 * math.cos(a), (j * 2.1) % 6.28, tint=SHIRTS[j % 4])
        self.jets(t)

    def jets(self, t):
        for k in range(2):
            name = f'jets{k}'
            if name not in self.meshes:
                kit = props.Kit()
                for i in range(k, 16, 2):
                    a = i * math.pi / 8
                    prev = None
                    for j in range(13):
                        u = j / 12
                        d = 2.51 - 0.34 * u
                        p = (math.cos(a) * d, -math.sin(a) * d, 3.2 * u * (1 - u))
                        if prev:
                            kit.rod(prev, p, 0.02 + 0.014 * u, 0x5D8FBFF, 0.02 + 0.016 * u, 6)
                        prev = p
                self.meshes[name] = kit.done(name).data
                bpy.data.objects.remove(bpy.data.objects[name])
                self.spots[name] = []
            self.put(name, 0, 0.17, 0, s=(1, 1, 0.62 + 0.38 * math.sin(t * 1.3 + k * math.pi)))

    # Камера
    def camera(self, view, w, h):
        """Та же ортографическая камера, что в render() сцены."""
        a, i, zoom, aim = view['angle'], view['incline'], view['zoom'], view['aim']
        ratio = w / h
        half = max(20.85 if ratio < 0.76 else 22.2, ratio * (17.5 if h < 720 else 16.4)) / zoom
        eye = Vector((math.sin(a) * math.cos(i), -math.cos(a) * math.cos(i), math.sin(i)))
        cam = self.scene.camera
        if not cam:
            cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
            self.scene.collection.objects.link(cam)
            self.scene.camera = cam
        cam.data.type = 'ORTHO'
        cam.data.sensor_fit = 'HORIZONTAL'
        cam.data.ortho_scale = half * 2
        cam.data.clip_end = 300
        cam.location = Vector((aim[0], -aim[2], aim[1])) + eye * 90
        cam.rotation_euler = eye.to_track_quat('Z', 'Y').to_euler()
        return half
