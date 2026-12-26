/** Помощники школ: npm run test:schools. SQL-сценарий — db/tests/schools.scenario.sql. */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);

const { targetLabel, audienceLabel, className, normalizeSchoolCode, isSchoolCode, formatSchoolCode, normalizeClassLetter, classLabel, schoolInviteUrl, consentUrl, describeSchoolError } =
  await load('src/lib/schools.ts');
const { isDisabledPath } = await load('src/lib/pilot.ts');
const { buildSchoolReportEmail, shouldSendSchoolReport } = await load('src/lib/notifications/schoolReport.ts');
const { normalizeParentCode, describeRoleError } = await load('src/lib/supabase/roleErrors.ts');

const problems = [];
const expect = (condition, message) => {
  if (!condition) problems.push(message);
};

expect(normalizeSchoolCode(' abcd-efgh ') === 'ABCDEFGH', 'код с дефисом и строчными');
expect(normalizeSchoolCode('https://tanym-alpha.vercel.app/s/ABCD2345?x=1') === 'ABCD2345', 'код из ссылки');
expect(normalizeSchoolCode('АВсD2345') === 'ABCD2345', 'русские буквы, похожие на латинские');
expect(className(9, 'Б', 'ru') === '9 Б класс' && className(9, null, 'kk') === '9-сынып' && className(null, null, 'en') === '', 'класс в строке');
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
expect(targetLabel(9, null) === 'всей 9-й параллели', 'параллель');
expect(audienceLabel(9, null) === 'Вся 9-я параллель' && audienceLabel(null, null, 'kk') === 'Бүкіл мектеп' && audienceLabel(9, 'Б') === '9 Б', 'для кого рекомендация');
expect(targetLabel(9, 'Б') === '9 Б', 'класс');
expect(describeSchoolError('school_staff_only').includes('учителя'), 'ошибка рекомендации');
expect(consentUrl('https://x.kz', 'ABCD2345') === 'https://x.kz/consent/ABCD2345', 'ссылка согласия');
expect(!isDisabledPath('/consent/ABCD2345'), 'согласие не закрыто пилотом');
expect(describeSchoolError('consent_link_invalid').includes('новую'), 'ошибка ссылки согласия');
expect(describeSchoolError('school_owner_only').includes('владелец'), 'ошибка отметки класса');

expect(normalizeParentCode('7faf fc61') === '7FAFFC61', 'код родителя с пробелом и строчными');
expect(normalizeParentCode('https://x.kz/ru/register?role=parent#code=7FAFFC61') === '7FAFFC61', 'код родителя из ссылки');
expect(normalizeParentCode('Мой код для AltynJol: 7FAF FC61, он на сутки') === '7FAFFC61', 'код родителя из сообщения');
expect(normalizeParentCode('7АFOIl61') === '7AF01161', 'русская А, буквы О и l вместо нуля и единицы');
expect(normalizeParentCode('7fa') === '7FA', 'недописанный код родителя');
expect(describeRoleError('link_failed', 'ru').includes('не связались') && describeRoleError('что-то новое', 'en').startsWith('Could not'), 'ошибки связи родителя');

const stats = { schoolName: 'Лицей <5>', students: 20, joinedWeek: 3, withSaves: 10, applied: 4, consented: 12, recommendationsWeek: 0 };
const report = buildSchoolReportEmail('Айгуль', stats, 'https://x.kz');
expect(report.subject.includes('+3'), 'тема с приростом');
expect(report.html.includes('Лицей &lt;5&gt;') && !report.html.includes('Лицей <5>'), 'название экранировано');
expect(report.text.includes('50%') && report.text.includes('12 из 20'), 'проценты и согласия');
expect(report.text.includes('Рекомендовать классу'), 'подсказка без рекомендаций');
expect(!shouldSendSchoolReport({ ...stats, students: 0 }), 'пустой школе не пишем');

if (problems.length) {
  console.error(`test-schools: ${problems.length} ошибок\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('test-schools: ok');
