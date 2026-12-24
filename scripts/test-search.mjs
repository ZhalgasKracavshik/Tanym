import assert from 'node:assert/strict';
import { finder, eventScore } from '../src/lib/search.ts';

const event = (title, rest = {}) => ({
  id: title, type: 'contest', title, organizer: '', description: '', startsAt: '2027-03-01', registrationDeadline: '2027-01-31',
  location: 'Онлайн', online: true, grades: [8, 9, 10, 11], free: true, ...rest,
});
const EVENTS = [
  event('Stockholm Junior Water Prize Kazakhstan 2027', { organizer: 'International Miras School', subjectId: 'biology', description: 'Конкурс проектов о водных ресурсах.', location: 'Алматы, финал очно', online: false, registrationDeadline: '2026-12-31' }),
  event('Tech Youth 2027: программа в США', { type: 'course', subjectId: 'informatics', description: 'Летняя программа по технологиям и ИИ в Virginia Tech.', location: 'США, Virginia Tech', online: false }),
  event('Juldyzdary-2027: проект на английском', { organizer: 'EduStream', subjectId: 'english' }),
  event('Canadian Computing Competition 2027', { type: 'olympiad', organizer: 'CEMC, University of Waterloo', subjectId: 'informatics', description: 'Международная олимпиада по программированию.' }),
  event('World Wildlife Day 2027: конкурс рисунков', { organizer: 'IFAW и CITES', subjectId: 'art', grades: [] }),
  event('Swift Student Challenge 2027', { organizer: 'Apple', subjectId: 'informatics', registrationDeadline: '2027-02-28' }),
  event('International Young Eco-Hero Awards 2027', { organizer: 'Action For Nature', subjectId: 'biology', grades: [5, 6, 7, 8] }),
  event('Фестиваль роботов для специализированных школ', { subjectId: 'robotics', grades: [7, 8, 9], registrationDeadline: '2026-12-20' }),
  event('HARVARD CASE COMPETITION'),
];
const found = (query) => {
  const find = finder(query);
  return EVENTS.map((item) => [eventScore(item, find), item.title])
    .filter(([score]) => score > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([, title]) => title.split(/[ :-]/)[0]);
};
const first = (query, title) => assert.equal(found(query)[0], title, `«${query}» → ${found(query).join(', ') || 'ничего'}`);

// Другая раскладка и транслит
first('стокгольм', 'Stockholm');
first('свифт', 'Swift');
first('канада', 'Canadian');
first('kanada', 'Canadian');
first('гарвард', 'HARVARD');
// Опечатки и недопечатанное слово
first('олемпиада', 'Canadian');
first('stokholm', 'Stockholm');
first('swfit', 'Swift');
first('работотехника', 'Фестиваль');
first('стокг', 'Stockholm');
// Другая форма слова и слова из описания
first('вода', 'Stockholm');
first('роботы', 'Фестиваль');
first('рисунок', 'World');
first('английский язык', 'Juldyzdary');
first('ИИ', 'Tech');
// Предмет и вид на любом языке
assert.deepEqual(new Set(found('программирование')), new Set(['Canadian', 'Tech', 'Swift']));
assert.deepEqual(new Set(found('экология')), new Set(['Stockholm', 'International']));
assert.deepEqual(new Set(found('бағдарламалау')), new Set(['Canadian', 'Tech', 'Swift']));
first('ағылшын тілі', 'Juldyzdary');
assert.deepEqual(new Set(found('computer science')), new Set(['Canadian', 'Tech', 'Swift']));
// Класс, месяц, формат
assert.ok(found('5 класс').includes('International') && found('5 класс').includes('World'), 'класс и «для всех»');
assert.ok(!found('5 класс').includes('Stockholm'), 'чужой класс не подходит');
assert.deepEqual(found('февраль'), ['Swift']);
assert.ok(found('декабрь').includes('Stockholm') && !found('декабрь').includes('Swift'));
assert.ok(!found('27 класс').length, 'число внутри 2027 не считается');
// Название важнее описания, а все слова запроса обязательны
first('tech', 'Tech');
assert.deepEqual(found('swift рисунок'), []);
assert.deepEqual(found('конкурс по экологии'), found('экология'));
// Лишнего не находит
for (const query of ['балет', 'шахматы', 'xyz', 'қазақ әдебиеті']) assert.deepEqual(found(query), [], query);
// Пустое и странное
assert.equal(found('').length, EVENTS.length);
assert.equal(found('  ').length, EVENTS.length);
assert.equal(found('?!').length, EVENTS.length);
assert.equal(finder('и')(['Физика и химия']) > 0, true);
assert.equal(finder('Оспанов')(['Санжар Оспанов', 'sanzhar@t.local']) > finder('Оспанов')(['Дана', 'ospanova@t.local']), true);
console.log('search: ок');
