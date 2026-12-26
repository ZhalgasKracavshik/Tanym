/**
 * Подбор событий под ученика: класс и интересы. У учителя вместо интересов
 * предметы, правило то же.
 *
 * Одно правило на всё приложение. Первый вход обещает «по ним подберём
 * события», и главная обязана показывать то же самое, а не просто
 * ближайшие сроки.
 */

import { isRunning, type SchoolEvent } from './events';
import type { InterestId } from './profileFields';

/*
  Интересы профиля шире предметов афиши. Связываем только те, у которых
  есть очевидная пара: «Программирование» — это олимпиады по информатике,
  «Языки» — и языковые, и по английскому. Интерес без пары (медиа,
  предпринимательство) и свой интерес просто не сужают подборку.
*/
const SUBJECTS: Partial<Record<InterestId, string[]>> = {
  programming: ['informatics'],
  math: ['math'],
  physics: ['physics'],
  chemistry: ['chemistry'],
  biology: ['biology'],
  robotics: ['robotics', 'informatics'],
  design: ['art'],
  languages: ['languages', 'english', 'literature'],
  history: ['kazakh-history'],
  economics: ['economics'],
  ecology: ['biology', 'geography'],
  music: ['art'],
  sport: ['sport'],
};

const subjectsOf = (interests: readonly string[]) => new Set(interests.flatMap((id) => SUBJECTS[id as InterestId] ?? []));

const byDeadline = (a: SchoolEvent, b: SchoolEvent) => a.registrationDeadline.localeCompare(b.registrationDeadline);

/** Событие ровно по выбранным темам: не общее и не по чужому предмету. */
export function onTopic(event: SchoolEvent, interests: readonly string[]): boolean {
  return Boolean(event.subjectId && subjectsOf(interests).has(event.subjectId));
}

/** Пустой список классов у события значит «для всех». */
export function fitsGrade(event: SchoolEvent, grade: number | null | undefined): boolean {
  return !grade || event.grades.length === 0 || (event.grades as number[]).includes(grade);
}

/**
 * Открытые события под класс и интересы, ближайшие сроки первыми.
 * Событие без предмета общее и подходит любому набору интересов.
 */
export function matchEvents(events: readonly SchoolEvent[], grade: number | null | undefined, interests: readonly string[]): SchoolEvent[] {
  const subjects = subjectsOf(interests);
  return events
    .filter((event) => isRunning(event) && fitsGrade(event, grade) && (!subjects.size || !event.subjectId || subjects.has(event.subjectId)))
    .sort(byDeadline);
}

/** Все открытые события для класса: сначала по интересам, потом общие, потом остальные. */
export function rankEvents(events: readonly SchoolEvent[], grade: number | null | undefined, interests: readonly string[]): SchoolEvent[] {
  const subjects = subjectsOf(interests);
  const place = (event: SchoolEvent) => (!subjects.size || (event.subjectId && subjects.has(event.subjectId)) ? 0 : event.subjectId ? 2 : 1);
  return events.filter((event) => isRunning(event) && fitsGrade(event, grade)).sort((a, b) => place(a) - place(b) || byDeadline(a, b));
}
