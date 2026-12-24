/**
 * Иконка приложения: public/icon-192.png, icon-512.png, apple-icon.png и favicon.ico.
 *
 *   node scripts/icons.mjs
 *
 * Знак тот же, что в src/components/Logo.tsx, на цвете моря. Нужен Playwright.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(import.meta.dirname, '..');

const SEA = 'linear-gradient(160deg,#18b3c7 0%,#0a8a9b 45%,#046270 100%)';
// Поле вокруг знака обрезано, поэтому он стоит ровно по центру.
const MARK = `<svg viewBox="7.2 1.6 25.6 34.8" style="display:block;height:100%">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd45e"/><stop offset=".55" stop-color="#ffb21c"/><stop offset="1" stop-color="#f08a00"/></linearGradient></defs>
  <g transform="rotate(20 20 20)"><rect x="11" y="6" width="11" height="29" rx="5.5" fill="#fff"/><rect x="18.5" y="3" width="10" height="18" rx="5" fill="url(#g)"/></g>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();

/** round: доля скругления. Телефон скругляет иконку сам, вкладка браузера нет. */
async function draw(size, { round = 0, mark = 0.68 } = {}) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;display:grid;place-items:center;border-radius:${size * round}px;background:${SEA}"><div style="height:${size * mark}px">${MARK}</div></div></body>`,
  );
  return page.screenshot({ omitBackground: round > 0, clip: { x: 0, y: 0, width: size, height: size } });
}

writeFileSync(join(root, 'public/icon-192.png'), await draw(192));
writeFileSync(join(root, 'public/icon-512.png'), await draw(512));
writeFileSync(join(root, 'public/apple-icon.png'), await draw(180));

// ICO: заголовок, по 16 байт на размер, дальше сами PNG.
const sizes = [16, 32, 48];
const images = [];
for (const size of sizes) images.push(await draw(size, { round: 0.24, mark: 0.94 }));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, index) => {
  const at = 6 + 16 * index;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(images[index].length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += images[index].length;
});
writeFileSync(join(root, 'src/app/favicon.ico'), Buffer.concat([header, ...images]));

await browser.close();
