/** Помощники школ: npm run test:schools. SQL-сценарий — db/tests/schools.scenario.sql. */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);

const { targetLabel, normalizeSchoolCode, isSchoolCode, formatSchoolCode, normalizeClassLetter, classLabel, schoolInviteUrl, describeSchoolError } =
  await load('src/lib/schools.ts');
const { isDisabledPath } = await load('src/lib/pilot.ts');

const problems = [];
const expect = (condition, message) => {
  if (!condition) problems.push(message);
};

expect(normalizeSchoolCode(' abcd-efgh ') === 'ABCDEFGH', 'код с дефисом и строчными');
expect(normalizeSchoolCode('https://tanym-alpha.vercel.app/s/ABCD2345?x=1') === 'ABCD2345', 'код из ссылки');
expect(isSchoolCode('ABCD2345'), 'корректный код');
expect(!isSchoolCode('ABCD0123'), '0 и 1 не входят в алфавит');
expect(!isSchoolCode('ABC'), 'короткий код');
expect(formatSchoolCode('ABCD2345') === 'ABCD 2345', 'формат кода');
expect(normalizeClassLetter(' ә ') === 'Ә', 'казахская литера');
expect(normalizeClassLetter('') === null, 'пустая литера');
expect(normalizeClassLetter('1') === undefined, 'цифра — не литера');
expect(normalizeClassLetter('абв') === undefined, 'три буквы — много');
expect(classLabel(9, 'Б') === '9 Б' && classLabel(10, null) === '10' && classLabel(null, 'А') === '', 'подпись класса');
expect(schoolInviteUrl('https://x.kz/', 'ABCD2345') === 'https://x.kz/s/ABCD2345', 'ссылка приглашения');
expect(describeSchoolError('ERROR: leave_first').includes('выйдите'), 'текст ошибки leave_first');
expect(!isDisabledPath('/s/ABCD2345'), 'ссылка школы не закрыта пилотом');
expect(!isDisabledPath('/school/poster'), 'плакат не закрыт пилотом');
expect(targetLabel(null, null) === 'всей школе', 'вся школа');
expect(targetLabel(9, null) === '9 параллели', 'параллель');
expect(targetLabel(9, 'Б') === '9 Б', 'класс');
expect(describeSchoolError('school_staff_only').includes('учителя'), 'ошибка рекомендации');

if (problems.length) {
  console.error(`test-schools: ${problems.length} ошибок\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('test-schools: ok');
