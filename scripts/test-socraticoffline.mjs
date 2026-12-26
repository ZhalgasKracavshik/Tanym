/** Проверка наставника без модели: npm run test:mentor */

import { register } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

register('./ts-resolver.mjs', import.meta.url);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (path) => import(pathToFileURL(join(root, path)).href);

const { asksForHint, hintSteps, namesAnswer, offlineReply, refusalReply } = await load('src/lib/ai/socraticOffline.ts');
const { checkStep } = await load('src/lib/ai/steps.ts');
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
  const task = { prompt: 'Какова средняя скорость на всём пути?', answer: '48', unit: 'км/ч', explanation: 'Средняя скорость это путь на время. Время первого участка 2 ч. Итого 240 / 5 = 48 км/ч.' };
  const ask = (history) => offlineReply({ task, message: 'подсказка', history, solved: false, language: 'ru' });
  const user = { role: 'user', content: 'подсказка', at: '' };
  check(ask([]).includes('путь на время'), 'первый шаг');
  check(ask([user]).includes('первого участка'), 'второй шаг');
  check(ask([user, user]).includes('закончились'), 'шаги кончились');
  const reply = (message, solved = false) => offlineReply({ task, message, history: [], solved, language: 'ru' });
  check(reply('48', true) === 'Верно! Ответ: 48 км/ч.', 'верный ответ с единицей');
  check(reply('50').includes('не сходится'), 'неверный ответ');
  check(!reply('Сначала найду время каждого участка пути').includes('не сходится'), 'ход мысли не ошибка');
  check(reply('240 / 5 = 50').includes('ошибка'), 'ошибка в вычислении');
  check(reply('120 / 60 = 2').includes('верный'), 'верный шаг');
  const reading = { prompt: 'True, False or Not Given?', answer: 'Not Given', explanation: '' };
  const thought = offlineReply({ task: reading, message: 'В тексте об этом ничего не сказано', history: [], solved: false, language: 'ru' });
  check(!thought.includes('числами') && !thought.includes('не сходится'), 'в задании на чтение не просим чисел');
}

/* Мысль словами не принимается за ответ, а короткий ответ за мысль. */
for (const text of ['48', '-48', '48 км/ч', 'x = 48', 'v=48 км/ч', 'ответ 48', 'получилось 48 километров', 'жауабы 48', 'I get 48'])
  check(namesAnswer(text, '5'), `ответ не узнан: ${text}`);
for (const text of ['Вычту 7 из обеих частей', 'умножу на 1.2', '3x = 15', '12000 * 1.2 = 14400', 'не меняется', 'получаем 3x = 12', 'у меня 1 вопрос: что делать?'])
  check(!namesAnswer(text, '5'), `мысль принята за ответ: ${text}`);
check(namesAnswer('Меркурий', 'Венера') && namesAnswer('not given', 'true'), 'ответ словом');
check(!namesAnswer('Надо найти это место в тексте', 'true'), 'фраза не ответ словом');

/* Шаг проверяется вычислением: неизвестное из условия равно ответу, чужая буква и проценты не судятся. */
{
  const equation = { prompt: 'Реши уравнение 3x + 7 = 22. Чему равен x?', answer: '5' };
  const words = { prompt: 'Товар стоил 12000 тенге и подорожал на 20%. Сколько он стоит?', answer: '14400' };
  const cases = [
    [equation, '3x = 15', 'right'],
    [equation, '3х = 22 − 7', 'right'],
    [equation, '3x = 22 + 7', 'wrong'],
    [equation, 'x = (22 - 7) : 3', 'right'],
    [equation, 'сначала 22 - 7 = 15, потом разделю', 'right'],
    [equation, '22 - 7 = 16', 'wrong'],
    [equation, '3y = 12', null],
    [equation, '1) 3x = 15\n2) x = 15 / 3', 'right'],
    [equation, '2. 3x = 15', 'right'],
    [equation, 'Решение: 3x = 15', 'right'],
    [equation, 'шаг 1: 3x = 15', 'right'],
    [equation, 'шаг 2. 3x = 15', null],
    [equation, '3(x + 1) = 18', 'right'],
    [words, '12 000 · 1,2 = 14 400', 'right'],
    [words, '240 : 5 = 48', 'right'],
    [words, '240:5=49', 'wrong'],
    [words, 'sqrt(9) = 3', null],
    [words, '√(9) = 3', null],
    [words, '√9 = 9', null],
    [words, 'корень из 9 + 16 = 5', null],
    [words, 'sin 30 = 0,5', null],
    [words, '10 процентов от 200 = 20', null],
    [words, 'D = 5^2 - 4*2*2 = 9', 'right'],
    [words, '2 * 3 = 3√2', null],
    [words, '500 * 4 = 2 км', null],
    [words, '3600 / 60 = 1 час', null],
    [words, '500 * 4 = 3 км', 'wrong'],
    [words, 'Время: 120 / 60 = 2 ч', 'right'],
    [words, 'потом 120 / 60 = 3', 'wrong'],
    [words, '12000 * 1,2 = 14400 тенге', 'right'],
    [words, '12000·1.2=14000', 'wrong'],
    [words, '12000 + 20% = 14400', null],
    [words, 'A = 50 * 4 = 200 Дж', 'right'],
    [words, '100 / 3 = 33.3', 'right'],
    [words, '100 / 3 = 33', 'right'],
    [words, '7 / 2 = 3', 'wrong'],
    [words, '2^3 = 8', 'right'],
    [words, 'S = v * t', null],
    [words, 'x = 12000', null],
    [words, 'умножу на 1.2', null],
    [words, '5 = ', null],
    [words, '1 / 0 = 5', null],
  ];
  for (const [task, text, expected] of cases) check(checkStep(text, task) === expected, `шаг «${text}»: ожидалось ${expected}, получено ${checkStep(text, task)}`);
}
/* Длинная бессмыслица не подвешивает и не роняет сервер. */
{
  const task = { prompt: 'Чему равен x?', answer: '5' };
  const started = performance.now();
  for (const text of ['1'.repeat(4000), '('.repeat(4000) + '=1', `${'1+'.repeat(2000)}=2`, 'x '.repeat(2000), `${'получ '.repeat(600)}`, '^'.repeat(150) + '=1']) {
    checkStep(text, task);
    namesAnswer(text, '5');
  }
  check(performance.now() - started < 400, `разбор длинного сообщения занял ${Math.round(performance.now() - started)} мс`);
}
/* Ни одно готовое задание не считает собственное решение ошибочным. */
for (const task of ARCHIVE.flatMap((material) => material.tasks))
  for (const sentence of task.explanation.split(/(?<=[.!?:])\s+/))
    check(checkStep(sentence, task) !== 'wrong', `${task.id}: верный шаг назван ошибкой: ${sentence}`);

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
