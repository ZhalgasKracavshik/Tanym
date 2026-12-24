"""Рендерит картинки public/city/*.webp в Cycles.

python covers.py <папка выгрузки> <папка черновиков> <public/city> [имя ...]
Готовые черновики не пересчитываются: удалите png, чтобы снять кадр заново.
"""

import json
import sys
import time
from pathlib import Path

import bpy
from PIL import Image, ImageChops, ImageFilter

sys.path.insert(0, str(Path(__file__).parent))
import look  # noqa: E402
import shrink  # noqa: E402
import stage  # noqa: E402


def bloom(im, night):
    """Мягкое сияние вокруг самых ярких мест: окна ночью, блики днём."""
    small = im.resize((im.width // 4, im.height // 4), Image.BOX)
    low = 150 if night else 235
    hot = small.point(lambda v: max(0, v - low) * 255 // (255 - low))
    near = hot.filter(ImageFilter.GaussianBlur(small.width / 160))
    far = hot.filter(ImageFilter.GaussianBlur(small.width / 50))
    glow = Image.blend(near, far, 0.5).resize(im.size, Image.BICUBIC)
    return ImageChops.screen(im, glow.point(lambda v: int(v * (0.4 if night else 0.1))))


def main():
    dumps, drafts, public, *only = sys.argv[1:]
    drafts = Path(drafts)
    drafts.mkdir(parents=True, exist_ok=True)
    jobs = json.loads((Path(__file__).parent / 'covers.json').read_text())
    st = None
    for job in jobs:
        if only and job['name'] not in only:
            continue
        for night in (0, 1):
            name = f"{job['name']}-{'night' if night else 'day'}"
            png = drafts / f'{name}.png'
            if not png.exists():
                start = time.time()
                st = st or stage.Stage(dumps, detail=4)
                st.frame(job.get('tiers', [3] * 8), job['t'], job['view']['angle'])
                look.fluff(st)
                look.dress(night)
                look.sea(st, night)
                look.light(st, night)
                look.engine(st, job['w'], job['h'], job['width'] / job['w'], 48 if job['width'] <= 800 else 28, night)
                st.camera(job['view'], job['w'], job['h'])
                st.scene.render.filepath = str(png.with_suffix('.part.png'))
                bpy.ops.render.render(write_still=True)
                png.with_suffix('.part.png').rename(png)
                print(name, round(time.time() - start), 's', flush=True)
            im = bloom(Image.open(png).convert('RGB'), night)
            path = Path(public) / f'{name}.webp'
            im.save(path, quality=72 if im.width <= 800 else 62, method=6)
            shrink.save(im, path)


main()
