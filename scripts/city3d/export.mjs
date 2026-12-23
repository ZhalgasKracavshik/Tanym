/** Выгружает геометрию из models.mjs в файлы для Blender: node export.mjs <папка> */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAll, sites } from './models.mjs';

const dir = process.argv[2];
if (!dir) throw Error('Нужна папка: node export.mjs <папка>');
mkdirSync(dir, { recursive: true });
const kinds = ['loose', 'box', 'column', 'ball', 'ring', 'slab', 'facet'];
for (const [name, m] of Object.entries(buildAll())) {
  const head = Buffer.from(
    JSON.stringify({
      count: m.ids.length,
      kinds: m.parts.map((p) => kinds.indexOf(p.kind)),
      sizes: m.parts.map((p) => +p.size.toFixed(4)),
      spots: m.spots,
    }),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  writeFileSync(
    join(dir, `${name}.dump`),
    Buffer.concat([
      size,
      head,
      Buffer.from(new Float32Array(m.pos).buffer),
      Buffer.from(new Uint32Array(m.col).buffer),
      Buffer.from(new Uint32Array(m.ids).buffer),
    ]),
  );
}
writeFileSync(join(dir, 'sites.json'), JSON.stringify(sites.map(({ x, y, z }) => ({ x, y, z }))));
