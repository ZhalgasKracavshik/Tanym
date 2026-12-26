# 3D-город: как собрать заново

Модели и картинки города делаются в Blender 5 (`pip install bpy pillow`),
на сайт попадают готовые файлы. Сам сайт Blender не требует.

| Файл | Что делает |
|---|---|
| `models.mjs` | формы зданий, набережной и островов |
| `export.mjs` | выгружает их для Blender |
| `city.py` | скругляет рёбра, считает нормали |
| `props.py` | деревья, фонари, машины, лодки, облака |
| `stage.py` | расставляет всё по местам, как `world()` в `scene.js` |
| `bake.py` | считает мягкий свет в Cycles и пакует `public/city/m/*.bin` |
| `look.py`, `covers.py`, `covers.json` | картинки `public/city/*.webp` |
| `shrink.py` | лёгкие копии `*-s.webp` для плиток и телефона (`covers.py` зовёт его сам) |
| `blend.py` | сохраняет весь город одним файлом `.blend` |
| `share.mjs` | картинки для ссылок в чатах `public/og*.jpg` на трёх языках |

```bash
node scripts/city3d/export.mjs /tmp/city/dump
python scripts/city3d/bake.py /tmp/city/dump public/city/m            # около 10 минут
python scripts/city3d/covers.py /tmp/city/dump /tmp/city/drafts public/city   # около часа
python scripts/city3d/blend.py /tmp/city/dump city.blend
```

Одну модель или картинку можно пересобрать отдельно: допишите имя в конец
команды (`bake.py … s03 props`, `covers.py … hero`). Имя района — `s`, номер
участка и уровень: `s03` — академия, уровень 3.

После `bake.py` увеличьте `VERSION` в `src/app/[lang]/city/models.js`: файлы
кэшируются на год.

Порядок участков один и тот же в `src/lib/city.ts`, `scene.js` и `models.mjs`.
Порядок предметов — в `props.py` (`PROPS`) и `models.js` (`ORDER`).
`npm run test:city` проверяет и то и другое.
