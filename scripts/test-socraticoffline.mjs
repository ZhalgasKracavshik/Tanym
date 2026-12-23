/** Проверка наставника без модели: npm run test:mentor */

import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (path) => import(pathToFileURL(join(root, path)).href);

const { asksForHint, hintSteps, offlineReply, refusalReply } = await load('src/lib/ai/socraticOffline.ts');
const { ARCHIVE } = await load('src/data/archive.ts');

const problems = [];
const check = (condition, message) => {
  if (!condition) problems.push(message);
};

/* Ни одна подсказка ни к одному готовому заданию не называет ответ, и подсказка есть у каждого. */
for (const task of ARCHIVE.flatMap((material) => material.tasks)) {
  const steps = hintSteps(task.explanation, task.answer);
  check(steps.length > 0, `${task.id}: не нашлось ни одного шага`);
  const answer = new RegExp(`(?<![\\p{L}\\d.])${task.answer}(?!\\.?\\d|\\p{L})`, 'iu');
  for (const step of steps) check(!answer.test(step), `${task.id}: подсказка называет ответ: ${step}`);
}

/* Выкладка с ответом отрезается, правило остаётся; похожие числа ответом не считаются. */
{
  const steps = hintSteps('Работа равна произведению силы на путь: A = 50 * 4 = 200 Дж. Получаем 5y = 10. Ответ: 200 Дж.', '200');
  check(steps[0] === 'Работа равна произведению силы на путь.', `правило без выкладки, получено: ${steps[0]}`);
  check(hintSteps('Приводим подобные: 5y = 10, значит y = 2.', '5').length === 1, '«5y» не ответ «5»');
  check(hintSteps('Дробь равна 0,5 после сокращения.', '0.5').length === 0, 'запятая и точка в дроби равны');
}

/* Просьба о помощи узнаётся на трёх языках, а ответ за неё не принимается. */
for (const text of ['Дай подсказку', 'я не знаю', 'Кеңес берші', 'Give me a hint']) check(asksForHint(text), `просьба не узнана: ${text}`);
for (const text of ['14400', 'умножу на 1.2', 'жауабы 48', 'I get 48']) check(!asksForHint(text), `ответ принят за просьбу: ${text}`);

/* Вторая просьба открывает второй шаг, последняя говорит, что шаги кончились. */
{
  const task = { answer: '48', unit: 'км/ч', explanation: 'Средняя скорость это путь на время. Время первого участка 2 ч. Итого 240 / 5 = 48 км/ч.' };
  const ask = (history) => offlineReply({ task, message: 'подсказка', history, solved: false, language: 'ru' });
  const user = { role: 'user', content: 'подсказка', at: '' };
  check(ask([]).includes('путь на время'), 'первый шаг');
  check(ask([user]).includes('первого участка'), 'второй шаг');
  check(ask([user, user]).includes('закончились'), 'шаги кончились');
  const reply = (message, solved = false) => offlineReply({ task, message, history: [], solved, language: 'ru' });
  check(reply('48', true) === 'Верно! Ответ: 48 км/ч.', 'верный ответ с единицей');
  check(reply('50').includes('не сходится'), 'неверный ответ');
  check(reply('Сначала найду время каждого участка пути').includes('считай дальше'), 'ход мысли');
}

/* На каждом языке свой текст. */
{
  const texts = ['ru', 'kk', 'en'].map((language) => refusalReply(language));
  check(new Set(texts).size === 3, 'отказ должен быть на трёх языках');
}

if (problems.length > 0) {
  console.error('Проблемы:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('Наставник без модели: проверки пройдены');
