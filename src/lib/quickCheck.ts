/**
 * «Проверь себя за 5 минут»: пять школьных заданий по предмету события.
 *
 * Чистая логика без сети: какие задания дать и как разобрать ответы. Банк
 * передаётся аргументом, поэтому браузер, которому нужен только список
 * предметов, не тянет за собой четыреста заданий.
 *
 * Правильный ответ наружу не уходит до проверки: toQuestion собирает новый
 * объект из безопасных полей. «Верно или нет» решает сервер
 * (api/events/[id]/check). Баллов здесь нет, результат никуда не пишется.
 */

import { checkAnswer, correctAnswerText } from './grading';
import type { Subject, Task, Topic } from './types';

/** Предметы, по которым есть банк заданий (src/data). Совпадение сверяет test-quickcheck. */
export const QUICK_CHECK_SUBJECTS = ['math', 'physics', 'chemistry', 'biology', 'english', 'kazakh-history'];

export const QUICK_CHECK_SIZE = 5;

/** От простого к сложному: первый вопрос не должен отбить желание продолжать. */
const RAMP = [1, 2, 2, 3, 4];

export interface QuickQuestion {
  id: string;
  prompt: string;
  /** Варианты в случайном порядке. Нет — ответ пишут руками. */
  options?: string[];
}

export interface QuickAnswer {
  taskId: string;
  /** Текст варианта или введённый ответ. Пусто — «не знаю». */
  answer: string;
}

export interface QuickResult {
  items: { id: string; prompt: string; correct: boolean; yours: string; right: string; explanation: string }[];
  correct: number;
  /** Темы, где всё решено верно. */
  strong: string[];
  /** С какой темы начать: самая простая из тех, где была ошибка. */
  start: string | null;
}

export function hasQuickCheck(subjectId: string | null | undefined): boolean {
  return Boolean(subjectId) && QUICK_CHECK_SUBJECTS.includes(subjectId!);
}

/** Класс, под который подбираются темы: свой, а у гостя младший из классов события. */
export function checkGrade(own: number | null | undefined, eventGrades: number[] | null | undefined): number {
  const grade = own ?? (eventGrades?.length ? Math.min(...eventGrades) : 9);
  return Math.min(11, Math.max(7, grade));
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/** Пять заданий по пройденным темам: сначала темы своего класса, без повторов. */
export function pickTasks(subject: Subject, grade: number, random: () => number = Math.random): Task[] {
  const studied = subject.topics.filter((topic) => Math.min(...topic.grades) <= grade);
  const pool = studied.length ? studied : subject.topics;
  const own = (topic: Topic) => (topic.grades as number[]).includes(grade);
  const topics = [...shuffle(pool.filter(own), random), ...shuffle(pool.filter((topic) => !own(topic)), random)].slice(0, QUICK_CHECK_SIZE);

  const used = new Set<string>();
  const picked: Task[] = [];
  RAMP.forEach((target, index) => {
    // Тем меньше пяти — идём по кругу и берём из темы другое задание.
    for (let shift = 0; shift < topics.length; shift++) {
      const free = shuffle(topics[(index + shift) % topics.length].tasks.filter((task) => !used.has(task.id)), random);
      if (!free.length) continue;
      const best = free.reduce((a, b) => (Math.abs(b.difficulty - target) < Math.abs(a.difficulty - target) ? b : a));
      used.add(best.id);
      picked.push(best);
      return;
    }
  });
  return picked.sort((a, b) => a.difficulty - b.difficulty);
}

export function toQuestion(task: Task, random: () => number = Math.random): QuickQuestion {
  const { id, prompt } = task;
  return task.kind === 'single' ? { id, prompt, options: shuffle(task.options ?? [], random) } : { id, prompt };
}

/** null — прислали не то, что могли получить: чужой предмет, повтор или не пять ответов. */
export function gradeAnswers(subject: Subject, answers: QuickAnswer[]): QuickResult | null {
  if (answers.length !== QUICK_CHECK_SIZE || new Set(answers.map((item) => item.taskId)).size !== answers.length) return null;

  const rows: { task: Task; topic: Topic; answer: string; correct: boolean }[] = [];
  for (const { taskId, answer } of answers) {
    const topic = subject.topics.find((item) => item.tasks.some((task) => task.id === taskId));
    const task = topic?.tasks.find((item) => item.id === taskId);
    if (!topic || !task) return null;
    const text = answer.trim();
    const value = task.kind === 'single' ? String(task.options?.indexOf(text) ?? -1) : text;
    rows.push({ task, topic, answer: text, correct: text !== '' && checkAnswer(task, value) });
  }

  const wrong = rows.filter((row) => !row.correct).sort((a, b) => a.task.difficulty - b.task.difficulty);
  const weak = new Set(wrong.map((row) => row.topic.id));
  return {
    items: rows.map(({ task, answer, correct }) => ({
      id: task.id,
      prompt: task.prompt,
      correct,
      yours: answer,
      right: correctAnswerText(task),
      explanation: task.explanation,
    })),
    correct: rows.length - wrong.length,
    strong: [...new Set(rows.filter((row) => !weak.has(row.topic.id)).map((row) => row.topic.title))],
    start: wrong[0]?.topic.title ?? null,
  };
}
