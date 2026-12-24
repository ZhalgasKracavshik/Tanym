/**
 * Уведомление на телефон: что прислать сегодня. Чистая логика без сети.
 *
 * Правило одно: не больше одного уведомления в день и только о том, что
 * пора сделать сегодня. Пропущенный шаг назавтра не повторяется, он ждёт на
 * «Моём пути»: ежедневные упрёки учат выключать уведомления.
 */

import { daysBetween } from '../date';
import { buildPlan, planActive, type EventPlan, type PlanEvent, type StepKind } from '../eventPlan';
import { keyDate } from '../events';
import type { Dict } from '../i18n';

export interface PushCandidate extends PlanEvent {
  eventId: string;
  title: string;
  applied: boolean;
  plan: EventPlan | null;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Путь на сайте, не полный адрес: service worker откроет только свой сайт. */
  url: string;
  tag: string;
}

const TEXT: Dict<{ today: string; tomorrow: string; steps: Record<StepKind, string> }> = {
  ru: {
    today: 'Сегодня последний день регистрации',
    tomorrow: 'Завтра закроется регистрация',
    steps: {
      read: 'Сегодня: прочитай условия',
      collect: 'Сегодня: собери данные для заявки',
      apply: 'Сегодня: отправь заявку',
      practice: 'Сегодня: потренируйся',
      ready: 'Завтра старт: проверь время и место',
    },
  },
  kk: {
    today: 'Бүгін тіркелудің соңғы күні',
    tomorrow: 'Тіркелу ертең жабылады',
    steps: {
      read: 'Бүгін: шарттарын оқы',
      collect: 'Бүгін: өтінімге керек деректерді жина',
      apply: 'Бүгін: өтінім жібер',
      practice: 'Бүгін: жаттығып ал',
      ready: 'Ертең басталады: уақыты мен орнын тексер',
    },
  },
  en: {
    today: 'Today is the last day to register',
    tomorrow: 'Registration closes tomorrow',
    steps: {
      read: 'Today: read the rules',
      collect: 'Today: gather what the application needs',
      apply: 'Today: send your application',
      practice: 'Today: practise',
      ready: 'It starts tomorrow: check the time and place',
    },
  },
};

const LOCALE = { ru: 'ru', kk: 'kz', en: 'en' } as const;

/** Днём по Астане: крон может опоздать, а ночью телефон молчит. */
export function isQuietHour(date: Date = new Date()): boolean {
  const hour = (date.getUTCHours() + 5) % 24;
  return hour < 9 || hour >= 21;
}

export function pickPush(list: PushCandidate[], today: string, lang: 'ru' | 'kk' | 'en'): PushMessage | null {
  const t = TEXT[lang];
  const message = (item: PushCandidate, title: string): PushMessage => ({
    title,
    body: item.title,
    url: `/${LOCALE[lang]}/events/${item.eventId}`,
    tag: 'altynjol-today',
  });
  const active = list
    .filter((item) => planActive(item, item.applied, today))
    .sort((a, b) => keyDate(a, a.applied, today).date.localeCompare(keyDate(b, b.applied, today).date));

  const closing = active.find((item) => !item.applied && daysBetween(today, item.registrationDeadline) <= 1);
  if (closing) return message(closing, closing.registrationDeadline === today ? t.today : t.tomorrow);

  for (const item of active) {
    const step = item.plan && buildPlan(item.plan, item, item.applied).find((entry) => !entry.done && entry.date === today);
    if (step) return message(item, t.steps[step.kind]);
  }
  return null;
}
