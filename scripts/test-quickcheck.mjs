/** «Проверь себя»: подбор заданий и проверка ответов. npm run test:quickcheck */

import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(new URL('./ts-resolver.mjs', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);
const { SUBJECTS } = await load('src/data/index.ts');
const { QUICK_CHECK_SIZE, QUICK_CHECK_SUBJECTS, checkGrade, gradeAnswers, hasQuickCheck, pickTasks, toQuestion } = await load('src/lib/quickCheck.ts');

const problems = [];
const ok = (value, message) => value || problems.push(message);

ok(JSON.stringify([...QUICK_CHECK_SUBJECTS].sort()) === JSON.stringify(SUBJECTS.map((s) => s.id).sort()), 'список предметов разошёлся с банком');
ok(!hasQuickCheck('informatics') && !hasQuickCheck(undefined), 'предмет без банка не предлагается');
ok(checkGrade(10, [7]) === 10 && checkGrade(null, [9, 8]) === 8 && checkGrade(null, []) === 9 && checkGrade(5, null) === 7, 'класс для подбора');

const right = (task) => (task.kind === 'single' ? task.options[task.correctIndex] : task.correctValue);
for (const subject of SUBJECTS) {
  for (const grade of [7, 8, 9, 10, 11]) {
    for (let run = 0; run < 40; run++) {
      const tasks = pickTasks(subject, grade);
      const where = `${subject.id}, ${grade} класс`;
      ok(tasks.length === QUICK_CHECK_SIZE && new Set(tasks.map((t) => t.id)).size === QUICK_CHECK_SIZE, `${where}: нужно пять разных заданий`);
      ok(tasks.every((t) => Math.min(...subject.topics.find((x) => x.id === t.topicId).grades) <= grade), `${where}: тема ещё не пройдена`);
      const all = gradeAnswers(subject, tasks.map((t) => ({ taskId: t.id, answer: right(t) })));
      ok(all?.correct === QUICK_CHECK_SIZE && all.start === null, `${where}: верные ответы не засчитаны`);
      const none = gradeAnswers(subject, tasks.map((t) => ({ taskId: t.id, answer: '' })));
      ok(none?.correct === 0 && none.start && none.strong.length === 0, `${where}: «не знаю» засчитано`);
    }
  }
  for (const task of subject.topics.flatMap((t) => t.tasks)) {
    const question = toQuestion(task);
    ok(Object.keys(question).every((key) => ['id', 'prompt', 'options'].includes(key)), `${task.id}: наружу ушло лишнее поле`);
    ok(!question.options || question.options.length === task.options.length, `${task.id}: потерялся вариант`);
    ok(!task.options || new Set(task.options).size === task.options.length, `${task.id}: одинаковые варианты`);
    ok(!task.options || task.options.every((o) => o === o.trim()), `${task.id}: пробел по краям варианта`);
  }
}

const [bio, math] = [SUBJECTS.find((s) => s.id === 'biology'), SUBJECTS.find((s) => s.id === 'math')];
const answers = pickTasks(bio, 9).map((t) => ({ taskId: t.id, answer: 'x' }));
ok(gradeAnswers(math, answers) === null, 'задания чужого предмета');
ok(gradeAnswers(bio, answers.slice(1)) === null, 'четыре ответа вместо пяти');
ok(gradeAnswers(bio, [...answers.slice(1), answers[1]]) === null, 'повтор одного задания');
ok(gradeAnswers(bio, answers)?.correct === 0, 'незнакомый вариант не верен');

if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
console.log('Проверь себя: ок');
