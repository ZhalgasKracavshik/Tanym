/** Цена и контакт в «Возможностях»: npm run test:listings. */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);

const { priceText, isFree, isPriceOnRequest, authorRoleText } = await load('src/lib/listings.ts');
const { contactActions } = await load('src/lib/contact.ts');

const problems = [];
const equal = (actual, expected, message) => {
  const [a, b] = [actual, expected].map((value) => JSON.stringify(value).replace(/\u00a0|\u202f/g, ' '));
  if (a !== b) problems.push(`${message}: ${a} вместо ${b}`);
};

// Цена: пустая без подписи — бесплатно, с подписью — по запросу.
const price = (value, note, language = 'ru') => priceText({ price: value, priceNote: note }, language);
equal(price(null), 'Бесплатно', 'пустая цена');
equal(price(0), 'Бесплатно', 'нулевая цена');
equal(price(null, 'По запросу'), 'Цена по запросу', 'цена по запросу');
equal(price(null, 'per year'), 'Цена по запросу', 'подпись без цены не значит «бесплатно»');
equal(price(12000, 'в месяц'), '12 000 тг в месяц', 'цена за месяц');
equal(price(12000, 'в месяц', 'kk'), 'айына 12 000 тг', 'цена за месяц по-казахски');
equal(price(12000, 'в месяц', 'en'), '12,000 KZT per month', 'цена за месяц по-английски');
equal(price(1500, 'per lesson'), '1 500 тг за занятие', 'подпись на другом языке');
equal(price(1500, 'с учебником'), '1 500 тг, с учебником', 'своя подпись остаётся');
equal(price(1500), '1 500 тг', 'цена без подписи');
equal([isFree({ price: null }), isFree({ price: null, priceNote: 'По запросу' }), isFree({ price: 500 })], [true, false, false], 'фильтр «Бесплатно»');
equal([isPriceOnRequest({ price: null, priceNote: ' ' }), isPriceOnRequest({ price: 100, priceNote: 'за час' })], [false, false], 'по запросу');

equal(authorRoleText('ученик 9 класса', 'kk'), '9-сынып оқушысы', 'роль ученика');
equal(authorRoleText('ученик  класса', 'ru'), 'ученик', 'роль без класса');
equal(authorRoleText('Тренер', 'en'), 'Тренер', 'своя роль');

// Контакт: из текста достаются действия, лишнего не выдумываем.
const kinds = (text) => contactActions(text).map(({ kind }) => kind);
const href = (text, kind) => contactActions(text).find((action) => action.kind === kind)?.href;
equal(href('8 (701) 123-45-67', 'phone'), 'tel:+77011234567', 'номер с восьмёркой');
equal(href('7011234567', 'phone'), 'tel:+77011234567', 'номер без кода страны');
equal(kinds('+7 701 123 45 67'), ['phone', 'whatsapp'], 'мобильный: звонок и WhatsApp');
equal(kinds('87272123456'), ['phone'], 'городской: только звонок');
equal(kinds('WhatsApp +7 701 123 45 67'), ['whatsapp', 'phone'], 'просят писать в WhatsApp');
equal(kinds('ватсап 87011234567')[0], 'whatsapp', 'WhatsApp по-русски');
equal(href('@robot_club', 'telegram'), 'https://t.me/robot_club', 'ник без сервиса');
equal(kinds('Инстаграм @robot_club'), ['instagram'], 'ник в Instagram');
equal(href('t.me/robot_club', 'telegram'), 'https://t.me/robot_club', 'ссылка на Telegram');
equal(kinds('club@school.kz'), ['email'], 'почта не читается как ник и сайт');
equal(kinds('Абая 10, кабинет 204'), [], 'адрес — просто текст');
equal(kinds('javascript:alert(1)'), [], 'чужая схема не становится ссылкой');
equal(kinds('с 09:00 до 18:00, 2026-2027'), [], 'часы и годы не номер');

if (problems.length) {
  console.error(problems.map((item) => `✗ ${item}`).join('\n'));
  process.exit(1);
}
console.log('Цена и контакты: ок');
