/* Модели города, собранные в Blender (scripts/city3d). Файлы /city/m/*.bin —
 * gzip с потоками байтов; здесь они распаковываются в вершины по 16 байт:
 *   0  int16 x3   позиция в долях половины модели
 *   6  uint8 x2   видимость неба, ночной свет окон и фонарей
 *   8  uint8 x4   цвет rgb и материал (список в scene.js)
 *  12  int8  x4   нормаль и свет, отражённый от освещённых солнцем соседей */

/** Порядок записей в props.bin, как PROPS в scripts/city3d/props.py. */
export const ORDER = [
  'oak',
  'pine',
  'poplar',
  'sakura',
  'palm',
  'rock',
  'lamp',
  'bench',
  'car',
  'bus',
  'yacht',
  'barge',
  'balloon',
  'cloud0',
  'cloud1',
  'cloud2',
  'person',
  'cabin',
  'dolphin',
  'gull',
  'wheel',
];

/** Меняется при каждой пересборке моделей, чтобы браузер не взял старые. */
const VERSION = 1;
const GRID = 8191;
export const VERTEX = 16;

/** Читает одну запись с позиции at и возвращает модель и конец записи. */
function decode(bytes, at) {
  const size = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(at + 4, at + 4 + size)));
  let ptr = at + 4 + size;
  const { n, tris, colors, levels, chart } = head;
  const byte = (count) => bytes.subarray(ptr, (ptr += count));
  const wide = (count) => {
    const lo = byte(count),
      hi = byte(count),
      out = new Uint16Array(count);
    for (let i = 0; i < count; i++) out[i] = lo[i] | (hi[i] << 8);
    return out;
  };
  const pos = new Int16Array(n * 3),
    nrm = new Int8Array(n * 3),
    col = new Uint32Array(n),
    light = new Uint8Array(n * 3);
  for (let k = 0; k < 3; k++) {
    const d = wide(n);
    for (let i = 0, v = 0; i < n; i++) pos[i * 3 + k] = v += (d[i] >> 1) ^ -(d[i] & 1);
  }
  for (let k = 0; k < 3; k++) {
    const d = byte(n);
    for (let i = 0; i < n; i++) nrm[i * 3 + k] = ((d[i] << 24) >> 24) * 2;
  }
  const slot = byte(n);
  for (let i = 0; i < n; i++) col[i] = colors[slot[i]];
  for (let k = 0; k < 3; k++) {
    const d = byte(n),
      scale = 255 / levels[k];
    for (let i = 0, v = 0; i < n; i++) {
      v = (v + d[i]) & 255;
      light[i * 3 + k] = v * scale;
    }
  }
  const index = new Uint32Array(tris * 3),
    a = wide(tris),
    b = wide(tris),
    c = wide(tris);
  for (let i = 0, v = 0; i < tris; i++) {
    v += a[i];
    index[i * 3] = v;
    index[i * 3 + 1] = v + b[i];
    index[i * 3 + 2] = v + c[i];
  }
  let map = null;
  if (chart) {
    const [w, h] = chart;
    map = { w, h, data: new Uint8Array(w * h * 4) };
    for (let k = 0; k < 3; k++) {
      const d = byte(w * h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const o = j * w + i,
            up = j ? map.data[(o - w) * 4 + k] : i ? map.data[(o - 1) * 4 + k] : 0;
          map.data[o * 4 + k] = (up + d[o]) & 255;
        }
    }
    for (let i = 0; i < map.data.length; i++) map.data[i] *= 255 / 63;
  }
  return { model: { n, mid: head.mid, span: head.span, spots: head.spots ?? [], pos, nrm, col, light, index, map }, end: ptr };
}

const cache = new Map();
/** Скачивает и распаковывает файл. Повторный вызов отдаёт уже готовое. */
function load(name) {
  if (!cache.has(name)) {
    const job = (async () => {
      const res = await fetch(`/city/m/${name}.bin?v=${VERSION}`);
      if (!res.ok || !res.body) throw Error('city model ' + name);
      const bytes = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const out = [];
      for (let at = 0; at < bytes.length; ) {
        const { model, end } = decode(bytes, at);
        out.push(model);
        at = end;
      }
      return out;
    })();
    // Обрыв сети не должен запомниться навсегда.
    job.catch(() => cache.delete(name));
    cache.set(name, job);
  }
  return cache.get(name);
}

export async function loadProps() {
  const list = await load('props');
  return Object.fromEntries(ORDER.map((name, i) => [name, list[i]]));
}
export const loadModel = async (name) => (await load(name))[0];

/**
 * Вершины модели вместе с деревьями, фонарями и скамейками, которые на ней
 * стоят. Один буфер — один вызов отрисовки на район. top — высота самого здания.
 */
export function assemble(main, props) {
  const items = main.spots.map(([kind, ...rest]) => [props[kind], ...rest]);
  const lamps = main.spots.filter(([kind]) => kind === 'lamp').map(([, x, y, z, s]) => [x, y + 0.93 * s, z]);
  let n = main.n,
    k = main.index.length,
    span = main.span;
  for (const [p, x, y, z, s] of items) {
    n += p.n;
    k += p.index.length;
    for (const [i, v] of [x, y, z].entries()) span = Math.max(span, Math.abs(v - main.mid[i]) + p.span * s * 1.5 + Math.hypot(...p.mid) * s);
  }
  const data = new ArrayBuffer(n * VERTEX),
    shorts = new Int16Array(data),
    small = new Int8Array(data),
    bytes = new Uint8Array(data),
    words = new Uint32Array(data),
    index = new Uint32Array(k);
  let v = 0,
    e = 0,
    top = 0;
  function put(m, x, y, z, s, yaw, tint) {
    const c = Math.cos(yaw),
      q = Math.sin(yaw),
      unit = (m.span / GRID) * s,
      out = 32767 / span,
      base = v;
    const tr = ((tint >> 16) & 255) / 255,
      tg = ((tint >> 8) & 255) / 255,
      tb = (tint & 255) / 255;
    for (let i = 0; i < m.n; i++, v++) {
      const o = i * 3,
        px = m.pos[o] * unit + m.mid[0] * s,
        py = m.pos[o + 1] * unit + m.mid[1] * s,
        pz = m.pos[o + 2] * unit + m.mid[2] * s;
      shorts[v * 8] = (px * c + pz * q + x - main.mid[0]) * out;
      shorts[v * 8 + 1] = (py + y - main.mid[1]) * out;
      if (m === main && py > top) top = py;
      shorts[v * 8 + 2] = (pz * c - px * q + z - main.mid[2]) * out;
      bytes[v * 16 + 6] = m.light[o];
      bytes[v * 16 + 7] = m.light[o + 2];
      let code = m.col[i];
      // Листва и камни берут оттенок своей копии.
      if (tint && (code >>> 24 === 6 || code === 0xffffff))
        code = ((code & 0xff000000) | ((((code >> 16) & 255) * tr) << 16) | ((((code >> 8) & 255) * tg) << 8) | ((code & 255) * tb)) >>> 0;
      words[v * 4 + 2] = code;
      small[v * 16 + 12] = m.nrm[o] * c + m.nrm[o + 2] * q;
      small[v * 16 + 13] = m.nrm[o + 1];
      small[v * 16 + 14] = m.nrm[o + 2] * c - m.nrm[o] * q;
      small[v * 16 + 15] = m.light[o + 1] >> 1;
    }
    for (let i = 0; i < m.index.length; i++) index[e++] = m.index[i] + base;
    if (m === props.lamp || base === 0) return;
    // Ночью ближние фонари подсвечивают листву. Шкала та же, что у glow в scene.js.
    for (const [lx, ly, lz] of lamps) {
      if (Math.hypot(lx - x, lz - z) > 1.9) continue;
      for (let i = 0, j = base; i < m.n; i++, j++) {
        const dx = lx - main.mid[0] - shorts[j * 8] / out,
          dy = ly - main.mid[1] - shorts[j * 8 + 1] / out,
          dz = lz - main.mid[2] - shorts[j * 8 + 2] / out,
          d2 = dx * dx + dy * dy + dz * dz + 0.02,
          face = (dx * small[j * 16 + 12] + dy * small[j * 16 + 13] + dz * small[j * 16 + 14]) / (127 * Math.sqrt(d2));
        const glow = Math.pow(bytes[j * 16 + 7] / 255, 2.5) * 3.1 + (0.3 * Math.max(0, 0.25 + 0.75 * face)) / d2;
        bytes[j * 16 + 7] = 255 * Math.pow(Math.min(1, glow / 3.1), 0.4);
      }
    }
  }
  put(main, 0, 0, 0, 1, 0, 0);
  for (const [p, x, y, z, s, yaw, tint] of items) put(p, x, y, z, s, yaw, tint);
  return { data, index, mid: main.mid, span, top, map: main.map };
}
