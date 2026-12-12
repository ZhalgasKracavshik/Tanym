/** Разбор заданий, которые модель выписала из файла: npm run test:extract */

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (p) => import(pathToFileURL(join(root, p)).href);
const { parseExtractedTasks, EXTRACT_LIMITS } = await load('src/lib/ai/extractTasks.ts');

const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };

// Обычный ответ
const good = parseExtractedTasks(JSON.stringify({ tasks: [
  { prompt: 'Товар стоил 12000 тенге. Цену подняли на 20%, затем снизили на 20%. Сколько стоит товар?', answer: '11520', unit: 'тенге', opening: 'Во сколько раз меняется цена?', explanation: '12000·1,2·0,8 = 11520' },
] }));
check(good.length === 1 && good[0].answer === '11520' && good[0].unit === 'тенге' && good[0].id === 'f1', 'обычное задание разобрано');
check(good[0].kind === 'open', 'вид задания — открытый ответ');

// Обёртка ```json и голый массив
check(parseExtractedTasks('```json\n[{"prompt":"Сколько будет 2+2?","answer":"4"}]\n```').length === 1, 'обёртка ```json снимается');

// Без ответа и пустое условие — отбрасываются
check(parseExtractedTasks(JSON.stringify({ tasks: [{ prompt: 'Докажите теорему Пифагора', answer: '' }, { prompt: '', answer: '5' }] })).length === 0,
  'задания без ответа или без условия отбрасываются');

// Битый JSON — пустой список, а не исключение
check(parseExtractedTasks('не json').length === 0, 'битый JSON не роняет разбор');
check(parseExtractedTasks('null').length === 0, 'null не роняет разбор');

// Лимиты
const many = parseExtractedTasks(JSON.stringify({ tasks: Array.from({ length: 50 }, (_, i) => ({ prompt: `Задание номер ${i}`, answer: String(i) })) }));
check(many.length === EXTRACT_LIMITS.tasks, 'не больше 30 заданий');
const long = parseExtractedTasks(JSON.stringify({ tasks: [{ prompt: 'x'.repeat(5000), answer: 'y'.repeat(500) }] }));
check(long[0].prompt.length === EXTRACT_LIMITS.prompt && long[0].answer.length === EXTRACT_LIMITS.answer, 'длина полей обрезается');
check(long[0].opening.length > 0, 'без наводящего вопроса подставляется общий');

// Не строки — не попадают внутрь как есть
check(parseExtractedTasks(JSON.stringify({ tasks: [{ prompt: { x: 1 }, answer: 4 }] })).length === 0, 'нестроковые поля отбрасываются');

if (problems.length) {
  console.error('✗ Разбор заданий из файла:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
console.log('✓ Задания из файла: разбор, обрезка и отбраковка работают');
