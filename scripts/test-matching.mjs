/** Подбор событий под класс и интересы: npm run test:matching. */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const { matchEvents, rankEvents, fitsGrade } = await import(pathToFileURL(join(root, 'src/lib/matching.ts')).href);

const problems = [];
const equal = (actual, expected, message) => {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) problems.push(`${message}: ${a} вместо ${b}`);
};

const day = (shift) => new Date(Date.now() + shift * 86_400_000).toISOString().slice(0, 10);
const event = (id, shift, subjectId, grades = []) => ({ id, subjectId, grades, registrationDeadline: day(shift), startsAt: day(shift + 30) });
const events = [
  event('общее', 20, undefined),
  event('информатика', 40, 'informatics', [9, 10]),
  event('химия', 5, 'chemistry'),
  event('информатика для младших', 10, 'informatics', [7]),
  event('закрыто', -2, 'informatics'),
];
const ids = (list) => list.map((item) => item.id);

equal(fitsGrade(events[0], 7), true, 'пустой список классов подходит всем');
equal(fitsGrade(events[1], 7), false, 'чужой класс не подходит');
equal(fitsGrade(events[1], null), true, 'класс не указан, показываем всё');

equal(ids(matchEvents(events, 10, [])), ['химия', 'общее', 'информатика'], 'без интересов решает срок');
equal(ids(matchEvents(events, 10, ['programming'])), ['общее', 'информатика'], 'по интересу и общие');
equal(ids(matchEvents(events, 7, ['programming'])), ['информатика для младших', 'общее'], 'класс и интерес вместе');
equal(ids(matchEvents(events, 10, ['media'])), ['химия', 'общее', 'информатика'], 'интерес без пары не сужает');
equal(ids(matchEvents(events, 10, ['шахматы'])), ['химия', 'общее', 'информатика'], 'свой интерес не сужает');

equal(ids(rankEvents(events, 10, ['programming'])), ['информатика', 'общее', 'химия'], 'на главной сначала по интересам, ничего не теряется');
equal(ids(rankEvents(events, 10, [])), ['химия', 'общее', 'информатика'], 'без интересов на главной решает срок');

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Подбор событий: ок');
