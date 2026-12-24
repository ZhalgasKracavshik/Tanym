/**
 * Картинки для ссылок в чатах: public/og.jpg и её версии на казахском и английском.
 *
 *   node scripts/city3d/share.mjs http://localhost:3000
 *
 * Нужен Playwright и запущенный сайт: шрифт и логотип берутся с него же.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.argv[2] ?? 'http://localhost:3000';
const out = join(import.meta.dirname, '../../public');

const CARDS = {
  'og.jpg': { title: ['Не пропусти', 'ни одного', 'срока заявки'], text: ['Олимпиады и конкурсы', 'для школьников Казахстана'] },
  'og-kz.jpg': { title: ['Өтінім', 'мерзімін', 'өткізіп алма'], text: ['Қазақстан оқушыларына арналған', 'олимпиадалар мен байқаулар'] },
  'og-en.jpg': { title: ['Never miss', 'a single', 'deadline'], text: ['Olympiads and contests for school', 'students in Kazakhstan'] },
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, bypassCSP: true, colorScheme: 'light' });
await page.goto(`${site}/ru/login`, { waitUntil: 'networkidle' });
const logo = await page.evaluate(() => document.querySelector('header svg')?.outerHTML ?? document.querySelector('svg').outerHTML);
const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);

for (const [file, { title, text }] of Object.entries(CARDS)) {
  await page.evaluate(
    ({ logo, family, title, text }) => {
      Object.assign(document.documentElement.style, { overflow: 'hidden', scrollbarGutter: 'auto' });
      document.body.innerHTML = `
        <div style="position:fixed;inset:0;z-index:9999;overflow:hidden;font-family:${family};color:#07222d;letter-spacing:-.03em">
          <img src="/city/hero-day.webp" style="position:absolute;width:1370px;max-width:none;left:0;top:-66px">
          <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(176,221,238,.94) 0,rgba(176,221,238,.8) 27%,rgba(176,221,238,0) 46%)"></div>
          <div style="position:absolute;left:66px;top:52px;display:flex;align-items:center;gap:16px;font-weight:800;font-size:34px">
            <span class="mark">${logo}</span>AltynJol
          </div>
          <div style="position:absolute;left:64px;top:192px">
            <div style="font-weight:800;font-size:56px;line-height:62px">${title.join('<br>')}</div>
            <div style="margin-top:26px;font-weight:600;font-size:22px;line-height:1.38;letter-spacing:-.01em">${text.join('<br>')}</div>
          </div>
        </div>`;
      const mark = document.querySelector('.mark svg');
      mark.setAttribute('width', '46');
      mark.setAttribute('height', '46');
      mark.style.display = 'block';
    },
    { logo, family, title, text },
  );
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]));
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 84 });
}
await browser.close();
