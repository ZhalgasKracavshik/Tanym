/** «План до старта» и выбор уведомления: npm run test:plan */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);
const { buildPlan, nextStep, pickNext, planActive, rowToPlan, weekdayOf, STEP_IDS } = await load('src/lib/eventPlan.ts');
const { isQuietHour, pickPush } = await load('src/lib/notifications/push.ts');
const { isPushEndpoint } = await load('src/lib/pushEndpoint.ts');
const { addDaysIso } = await load('src/lib/date.ts');

const problems = [];
const equal = (actual, expected, message) => {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) problems.push(`${message}: ${a} вместо ${b}`);
};

const plan = (days, startedOn, done = []) => ({ eventId: 'e', days, startedOn, done });
const event = (registrationDeadline, startsAt, type = 'olympiad') => ({ registrationDeadline, startsAt, type });
const dates = (steps) => steps.map((s) => `${s.id} ${s.date}`);

// 2027-01-04 — понедельник.
equal(weekdayOf('2027-01-04'), 1, 'понедельник');
equal(weekdayOf('2027-01-10'), 7, 'воскресенье');
equal(
  dates(buildPlan(plan([2, 4, 6], '2027-01-04'), event('2027-01-20', '2027-02-10'), false)),
  ['read 2027-01-05', 'collect 2027-01-09', 'apply 2027-01-16', 'practice1 2027-01-12', 'practice2 2027-01-21', 'practice3 2027-01-28', 'practice4 2027-02-04', 'ready 2027-02-09'].sort((a, b) => a.slice(-10).localeCompare(b.slice(-10))),
  'обычный план',
);
equal(dates(buildPlan(plan([1], '2027-01-05'), event('2027-01-05', '2027-01-20', 'course'), false)), ['read 2027-01-05', 'collect 2027-01-05', 'apply 2027-01-05', 'ready 2027-01-19'], 'последний день: всё сегодня');
equal(dates(buildPlan(plan([1], '2027-01-10'), event('2027-01-05', '2027-01-20', 'course'), true)), ['ready 2027-01-19'], 'план после срока без шагов заявки');

// Перебор: порядок и границы держатся при любых сроках и днях.
for (let toDeadline = 0; toDeadline <= 70; toDeadline++) {
  for (const toStart of [0, 1, 2, 5, 30]) {
    for (const days of [[1], [6, 7], [2, 4, 6], [1, 2, 3, 4, 5, 6, 7]]) {
      const start = '2027-01-04';
      const deadline = addDaysIso(start, toDeadline);
      const starts = addDaysIso(deadline, toStart);
      const steps = buildPlan(plan(days, start), event(deadline, starts), false);
      const at = Object.fromEntries(steps.map((s) => [s.id, s.date]));
      const label = `срок +${toDeadline}, старт +${toStart}, дни ${days}`;
      if (!(start <= at.read && at.read <= at.collect && at.collect <= at.apply && at.apply <= deadline)) problems.push(`${label}: порядок заявки ${JSON.stringify(at)}`);
      if (toDeadline >= 2 && at.apply > addDaysIso(deadline, -2)) problems.push(`${label}: заявка без запаса`);
      if (steps.some((s) => s.date < start || s.date > starts)) problems.push(`${label}: шаг вне срока`);
      if (new Set(steps.map((s) => s.id)).size !== steps.length || steps.some((s) => !STEP_IDS.includes(s.id))) problems.push(`${label}: повтор шага`);
    }
  }
}

const usual = event('2027-01-20', '2027-02-10');
const applied = buildPlan(plan([2, 4, 6], '2027-01-04'), usual, true);
equal(applied.filter((s) => s.done).map((s) => s.id), ['read', 'collect', 'apply'], 'заявка закрывает первые три шага');
equal(nextStep(applied, '2027-01-08')?.id, 'practice1', 'после заявки тренировка');
const missed = nextStep(buildPlan(plan([2, 4, 6], '2027-01-04'), usual, false), '2027-01-08');
equal([missed.id, missed.due], ['read', true], 'пропущенный шаг ждёт сегодня');
equal(planActive(usual, false, '2027-01-21'), false, 'срок прошёл без заявки');
equal(planActive(usual, true, '2027-01-21'), true, 'с заявкой план продолжается');
const at = (name, due, date, deadline, applied = false) => ({ name, applied, step: { due, date }, event: event(deadline, '2027-03-01') });
equal(pickNext([at('позже', false, '2027-01-06', '2027-01-07'), at('дальний', true, '2027-01-04', '2027-01-30'), at('ближний', true, '2027-01-04', '2027-01-10')])?.name, 'ближний', 'сначала сегодняшнее с ближним сроком');
equal(pickNext([at('подана', true, '2027-01-04', '2027-01-03', true), at('не подана', true, '2027-01-04', '2027-01-10')])?.name, 'не подана', 'у поданной заявки важен день события, а не прошедший срок');
equal(pickNext([]), null, 'планов нет');
equal(rowToPlan({ event_id: 'e', days: [1], done: ['read', 'hack'], started_on: '2027-01-04' }).done, ['read'], 'чужой код шага');

/* Уведомления */
const candidate = (extra) => ({ eventId: 'e', title: 'Олимпиада', applied: false, plan: null, ...usual, ...extra });
equal(pickPush([], '2027-01-05', 'ru'), null, 'нечего присылать');
equal(pickPush([candidate()], '2027-01-05', 'ru'), null, 'без плана и до срока далеко');
equal(pickPush([candidate({ plan: plan([2, 4, 6], '2027-01-04') })], '2027-01-05', 'kk')?.url, '/kz/events/e', 'шаг сегодня, язык в адресе');
equal(pickPush([candidate({ plan: plan([2, 4, 6], '2027-01-04') })], '2027-01-06', 'ru'), null, 'пропущенный шаг не повторяется');
equal(pickPush([candidate({ plan: plan([2, 4, 6], '2027-01-04') }), candidate({ eventId: 'z', registrationDeadline: '2027-01-06' })], '2027-01-05', 'ru')?.title, 'Завтра закроется регистрация', 'срок важнее шага');
equal(pickPush([candidate({ registrationDeadline: '2027-01-05', applied: true })], '2027-01-05', 'ru'), null, 'заявка подана, о сроке молчим');
equal([3, 4, 11, 15, 16, 22].map((h) => isQuietHour(new Date(Date.UTC(2027, 0, 5, h)))), [true, false, false, false, true, true], 'ночью тихо');

for (const [url, allowed] of [
  ['https://fcm.googleapis.com/fcm/send/abc', true],
  ['https://web.push.apple.com/abc', true],
  ['https://updates.push.services.mozilla.com/wpush/v2/abc', true],
  ['https://wns2-par02p.notify.windows.com/w/?token=abc', true],
  ['http://fcm.googleapis.com/fcm/send/abc', false],
  ['https://fcm.googleapis.com.evil.example/x', false],
  ['https://fcm.googleapis.com@evil.example/x', false],
  ['https://fcm.googleapis.com:8443/x', false],
  ['https://evilpush.apple.com/x', false],
  ['https://169.254.169.254/latest/meta-data', false],
  ['не адрес', false],
]) equal(isPushEndpoint(url), allowed, `адрес ${url}`);

if (problems.length) {
  console.error(problems.slice(0, 30).join('\n'));
  process.exit(1);
}
console.log('План до старта и уведомления: ок');
