/**
 * «План до старта»: шаги к событию, разложенные по удобным дням.
 *
 * В базе лежит только то, что решил ученик: дни недели, день составления и
 * отмеченные шаги (event_plans). Сами даты считаются здесь от сроков события.
 * Сдвинул организатор регистрацию — план передвинулся сам.
 *
 * Модуль без зависимостей от браузера: его читают и страницы, и крон
 * уведомлений (api/cron/push-reminders), и scripts/test-plan.mjs.
 */

import { addDaysIso, daysBetween } from './date';
import { keyDate } from './events';

export const PRACTICE_MAX = 4;
export type StepId = 'read' | 'collect' | 'apply' | 'practice1' | 'practice2' | 'practice3' | 'practice4' | 'ready';
export type StepKind = 'read' | 'collect' | 'apply' | 'practice' | 'ready';

export const STEP_IDS: StepId[] = ['read', 'collect', 'apply', 'practice1', 'practice2', 'practice3', 'practice4', 'ready'];
/** Шаги, которые закрывает поданная заявка. */
const BEFORE_APPLIED: StepId[] = ['read', 'collect', 'apply'];

export interface EventPlan {
  eventId: string;
  /** Дни недели: 1 — понедельник, 7 — воскресенье. */
  days: number[];
  done: StepId[];
  startedOn: string;
}

export interface PlanEvent {
  registrationDeadline: string;
  startsAt: string;
  type: string;
}

export interface PlanStep {
  id: StepId;
  kind: StepKind;
  date: string;
  done: boolean;
}

export const stepKind = (id: StepId): StepKind => (id.startsWith('practice') ? 'practice' : (id as StepKind));

export function weekdayOf(dateIso: string): number {
  return new Date(`${dateIso}T00:00:00Z`).getUTCDay() || 7;
}

const earlier = (a: string, b: string) => (a < b ? a : b);

/** Удобные дни на отрезке. Ни одного не попало — годится любой: срок важнее удобства. */
function freeDays(from: string, to: string, days: number[]): string[] {
  const all: string[] = [];
  for (let date = from; date <= to; date = addDaysIso(date, 1)) all.push(date);
  const chosen = all.filter((date) => days.includes(weekdayOf(date)));
  return chosen.length ? chosen : all;
}

/** Равномерно берёт из списка не больше count дат. */
function spread(dates: string[], count: number): string[] {
  if (dates.length <= count) return dates;
  return Array.from({ length: count }, (_, i) => dates[Math.floor(((i + 0.5) * dates.length) / count)]);
}

export function buildPlan(plan: EventPlan, event: PlanEvent, applied: boolean): PlanStep[] {
  const { startedOn: start, days } = plan;
  const { registrationDeadline: deadline, startsAt } = event;
  const steps: { id: StepId; date: string }[] = [];

  if (start <= deadline) {
    /*
      Заявка — с запасом в два дня до срока, но не позже чем через две
      недели: сайт организатора ломается именно в последний вечер, а далёкий
      срок иначе превращается в «потом».
    */
    const reserve = addDaysIso(deadline, -2);
    const limit = earlier(reserve >= start ? reserve : deadline, addDaysIso(start, 13));
    const free = freeDays(start, limit, days);
    const last = free.length - 1;
    steps.push({ id: 'read', date: free[0] }, { id: 'collect', date: free[Math.floor(last / 2)] }, { id: 'apply', date: free[last] });
  }

  const eve = addDaysIso(startsAt, -1);
  if (event.type === 'olympiad' || event.type === 'contest') {
    const busy = new Set(steps.map((step) => step.date));
    const until = addDaysIso(eve, -1);
    const free = start <= until ? freeDays(start, until, days).filter((date) => !busy.has(date)) : [];
    spread(free, PRACTICE_MAX).forEach((date, index) => steps.push({ id: `practice${index + 1}` as StepId, date }));
  }
  if (eve >= start && !steps.some((step) => step.date > eve)) steps.push({ id: 'ready', date: eve });

  return steps
    .map((step) => ({
      ...step,
      kind: stepKind(step.id),
      done: plan.done.includes(step.id) || (applied && BEFORE_APPLIED.includes(step.id)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || STEP_IDS.indexOf(a.id) - STEP_IDS.indexOf(b.id));
}

/** План ещё о чём-то говорит: событие впереди, а без заявки и срок не прошёл. */
export function planActive(event: PlanEvent, applied: boolean, today: string): boolean {
  return event.startsAt >= today && (applied || event.registrationDeadline >= today);
}

export interface NextStep extends PlanStep {
  /** Пора сегодня. Пропущенный шаг тоже ждёт сегодня: корить датой незачем. */
  due: boolean;
}

export function nextStep(steps: PlanStep[], today: string): NextStep | null {
  const step = steps.find((item) => !item.done);
  return step ? { ...step, due: daysBetween(today, step.date) <= 0 } : null;
}

/** Один шаг на все планы: сначала то, что пора сегодня, среди них — где ближе главная дата. */
export function pickNext<T extends { step: NextStep; event: PlanEvent; applied: boolean }>(list: T[]): T | null {
  return (
    [...list].sort(
      (a, b) =>
        Number(b.step.due) - Number(a.step.due) ||
        (a.step.due ? 0 : a.step.date.localeCompare(b.step.date)) ||
        keyDate(a.event, a.applied).date.localeCompare(keyDate(b.event, b.applied).date),
    )[0] ?? null
  );
}

/** Строка event_plans. Чужие и старые коды шагов отбрасываются. */
export function rowToPlan(row: { event_id: string; days: number[]; done: string[]; started_on: string }): EventPlan {
  return {
    eventId: row.event_id,
    days: row.days,
    done: row.done.filter((id): id is StepId => (STEP_IDS as string[]).includes(id)),
    startedOn: row.started_on.slice(0, 10),
  };
}
