"""Сохраняет весь город одной сценой .blend, чтобы открыть его в Blender.

python blend.py <папка выгрузки> <файл.blend>
"""

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import look  # noqa: E402
import stage  # noqa: E402

GROUPS = {
    'Районы': lambda n: n[0] == 's' and n[1:3].isdigit(),
    'Деревья': lambda n: n.split('.')[0] in ('oak', 'pine', 'poplar', 'sakura', 'palm'),
    'Улица': lambda n: n.split('.')[0] in ('lamp', 'bench', 'person', 'rock'),
    'Транспорт': lambda n: n.split('.')[0] in ('car', 'bus', 'yacht', 'barge', 'balloon', 'wheel', 'cabin'),
    'Небо': lambda n: n.startswith(('cloud', 'gull')),
}


def main():
    dumps, out = sys.argv[1:]
    st = stage.Stage(dumps, detail=2)
    view = {'angle': 0.39, 'incline': 0.6, 'zoom': 1.12, 'aim': [0, 1.6, 0]}
    st.frame([3] * 8, 30, view['angle'])
    look.dress(0)
    look.sea(st, 0)
    look.light(st, 0)
    look.engine(st, 1600, 900, 1, 64, 0)
    st.camera(view, 1600, 900)
    root = st.scene.collection
    for title, match in GROUPS.items():
        group = bpy.data.collections.new(title)
        root.children.link(group)
        for ob in [o for o in root.objects if match(o.name)]:
            root.objects.unlink(ob)
            group.objects.link(ob)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(out).resolve()), compress=True)


main()
