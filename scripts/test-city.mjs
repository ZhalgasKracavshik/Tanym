// Личный город строится только из записей ученика, актуальных на выбранный день.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assemble, loadModel, loadProps, ORDER } from '../src/app/[lang]/city/models.js';
import { sites } from './city3d/models.mjs';
import { CITY_CATEGORIES, awardFor, cityHistory, cityNews, cityProgress, districtFor } from '../src/lib/city.ts';

const today = '2026-12-20';
const subjects = ['Математика', 'Ғылым', 'Robotics', 'Музыка', 'Шахматы', 'Экология', 'Еріктілер'];
subjects.forEach((subject, district) => {
  assert.equal(districtFor(subject, 'Volunteer challenge'), district, subject);
  assert.equal(districtFor(null, subject), district, subject);
});
assert.equal(districtFor(null, 'Клуб чтения'), 0);
assert.equal(districtFor('informatics', 'Олимпиада'), 2);

assert.deepEqual(cityProgress(cityHistory([], [], today)), {
  counts: [0, 0, 0, 0, 0, 0, 0],
  points: 0,
  awards: 0,
  districts: 0,
  tiers: [0, 0, 0, 0, 0, 0, 0, 1],
});

// В день награды отметка ученика не даёт вторую постройку. Участие в другой день остаётся.
const award = { title: 'Astana Open', category: 'Шахматы', happened_on: today, points: 10 };
const event = { title: '  ASTANA   open ', subject_id: 'math', starts_at: today };
const history = cityHistory(
  [award, { ...award, happened_on: '2026-12-21' }],
  [event, { ...event, starts_at: '2026-12-19' }, { ...event, starts_at: '2026-12-22' }],
  today,
);
assert.deepEqual(
  history.map(({ date, source, points, district }) => [date, source, points, district]),
  [
    ['2026-12-19', 'participation', 0, 0],
    [today, 'portfolio', 10, 4],
  ],
);
assert.equal(cityProgress(history).awards, 1);

// Результат уже отправлен: узнаём по названию или по дню и направлению.
const judo = { title: 'JUDO COMPETITION', startsAt: '2026-12-19' };
const sent = { title: ' judo  competition ', category: 'sport', happened_on: '2026-12-18' };
assert.equal(awardFor(judo, [sent]), sent);
assert.ok(awardFor({ title: 'Турнир по дзюдо', startsAt: '2026-12-19' }, [{ ...sent, title: 'Первенство города', happened_on: '2026-12-19' }]));
assert.equal(awardFor({ title: 'Олимпиада по химии', startsAt: '2026-12-19' }, [{ ...sent, happened_on: '2026-12-19' }]), undefined);
assert.equal(awardFor(judo, []), undefined);

// Ответ администратора — новость ровно один раз, а исправленная заявка о себе больше не напоминает.
const now = Date.parse('2026-12-20T12:00:00Z');
const row = (id, status, day, more = {}) => ({
  id,
  status,
  title: `Конкурс ${id}`,
  category: 'tech',
  happened_on: '2026-12-01',
  points: 10,
  review_note: null,
  created_at: `${day}T08:00:00+00:00`,
  reviewed_at: status === 'pending' ? null : `${day}T09:00:00+00:00`,
  ...more,
});
const news = (rows, seen) => {
  const { grown, returned } = cityNews(rows, seen && new Set(seen), today, now);
  return [grown.map(({ id }) => id), returned?.id ?? null];
};
const answers = [row('old', 'approved', '2026-11-20'), row('a', 'approved', '2026-12-18'), row('b', 'approved', '2026-12-19'), row('wait', 'pending', '2026-12-19')];
assert.deepEqual(news(answers, null), [['b', 'a'], null], 'на новом устройстве только ответы за две недели');
assert.deepEqual(news(answers, []), [['b', 'a', 'old'], null], 'на знакомом устройстве всё, чего ещё не видели');
assert.deepEqual(news(answers, ['old', 'a', 'b']), [[], null]);
assert.deepEqual(news([row('future', 'approved', '2026-12-19', { happened_on: '2026-12-25' })], []), [[], null], 'здание вырастет в свой день');
const no = row('no', 'rejected', '2026-12-18', { category: 'sport', happened_on: '2026-12-10' });
assert.deepEqual(news([no], []), [[], 'no']);
assert.deepEqual(news([no], ['no']), [[], null]);
assert.deepEqual(news([no, row('again', 'pending', '2026-12-19', { title: 'Конкурс  NO' })], []), [[], null], 'отправили снова с тем же названием');
assert.deepEqual(news([no, row('again', 'pending', '2026-12-19', { category: 'sport', happened_on: '2026-12-10' })], []), [[], null], 'название поправили, день и направление те же');
assert.deepEqual(news([no, row('before', 'approved', '2026-12-17', { title: 'Конкурс no' })], ['before']), [[], 'no'], 'более раннее подтверждение не ответ на возврат');
assert.equal(cityProgress(history).points, 10);

const visits = subjects.map((subject_id) => ({ ...event, title: subject_id, subject_id }));
const selfReported = cityProgress(cityHistory([], visits, today));
assert.equal(selfReported.districts, 0);
assert.deepEqual(selfReported.tiers, [0, 0, 0, 0, 0, 0, 0, 1]);
const verified = CITY_CATEGORIES.map((category) => ({ ...award, title: 'Турнир по футболу', category, points: 1 }));
verified.forEach(({ category, title }, i) => assert.equal(districtFor(category, title), i));
for (const [count, tower] of [
  [1, 1],
  [2, 1],
  [3, 2],
  [5, 2],
  [6, 3],
  [7, 3],
]) {
  const progress = cityProgress(cityHistory(verified.slice(0, count), [], today));
  assert.equal(progress.districts, count);
  assert.equal(progress.awards, count);
  assert.equal(progress.points, count);
  assert.equal(progress.tiers[7], tower, `Башня при ${count} районах`);
}

for (const [points, tower] of [
  [29, 1],
  [30, 2],
  [99, 2],
  [100, 3],
]) {
  const progress = cityProgress(cityHistory([{ ...award, points }], [], today));
  assert.equal(progress.tiers[7], tower, `Башня при ${points} баллах`);
}

const games = [1, 2, 3, 4].map((n) => ({ ...award, title: `Кубок №${n}` }));
for (const [count, tier] of [
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 3],
]) {
  const progress = cityProgress(cityHistory(games.slice(0, count), [], today));
  assert.equal(progress.counts[4], count);
  assert.equal(progress.tiers[4], tier);
  assert.equal(progress.points, count * 10);
}

// 3D-модели: все файлы на месте, распаковываются, порядок участков и предметов совпадает.
globalThis.fetch = async (url) => new Response(await readFile(new URL('../public' + url.split('?')[0], import.meta.url)));
const source = await readFile(new URL('./city3d/props.py', import.meta.url), 'utf8');
const names = [...source.slice(source.indexOf('PROPS = {')).matchAll(/^    '(\w+)':/gm)].map((m) => m[1]);
assert.deepEqual([...names, 'wheel'], ORDER);
const scene = await readFile(new URL('../src/app/[lang]/city/scene.js', import.meta.url), 'utf8');
assert.deepEqual(
  [...scene.matchAll(/\{ x: (\S+), z: (\S+), y: (\S+) \},/g)].map((m) => m.slice(1).map(Number)),
  sites.map(({ x, z, y }) => [x, z, y]),
);
const props = await loadProps();
for (const name of ['ground', ...sites.flatMap((_, i) => [0, 1, 2, 3].map((level) => `s${i}${level}`))]) {
  const model = await loadModel(name);
  const { index, data, map } = assemble(model, props);
  assert.ok(index.length > 500 && index.every((v) => v < data.byteLength / 16), name);
  assert.ok(map.data.length === map.w * map.h * 4, name);
}

console.log('✓ Районы, история, баллы, уровни и 3D-модели города проверены.');
