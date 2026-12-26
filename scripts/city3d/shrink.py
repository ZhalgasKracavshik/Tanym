"""Уменьшенные копии картинок города: рядом с <имя>.webp лежит <имя>-s.webp.

python shrink.py <public/city>

В лентах и списках картинка размером с ладонь, и телефону хватает копии.
Ширины должны совпадать с SMALL в src/components/city/CityArt.tsx.
"""

import sys
from pathlib import Path

from PIL import Image

WIDTH = {'d': 480, 'grow': 1100, 'wide': 1400}


def save(im, path):
    """Кладёт рядом с картинкой её копию, если такому кадру она положена."""
    path = Path(path)
    width = next((w for kind, w in WIDTH.items() if path.stem.startswith(kind)), None)
    if width:
        height = round(im.height * width / im.width)
        im.resize((width, height), Image.LANCZOS).save(path.with_name(f'{path.stem}-s.webp'), quality=68 if width == 480 else 60, method=6)


if __name__ == '__main__':
    for full in sorted(Path(sys.argv[1]).glob('*.webp')):
        if not full.stem.endswith('-s'):
            save(Image.open(full).convert('RGB'), full)
