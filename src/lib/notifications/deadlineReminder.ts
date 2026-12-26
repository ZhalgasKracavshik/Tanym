/**
 * Напоминания о дедлайне регистрации — чистая логика без сети и базы.
 *
 * Афиша решает проблему «узнал слишком поздно», только если ученик снова
 * про неё вспомнит. Поэтому тем, кто сохранил событие, но ещё не отметил
 * «Заявка подана», уходит письмо за 7 дней и за 1 день до конца
 * регистрации. Сам крон — src/app/api/cron/deadline-reminders/route.ts.
 *
 * Модуль без зависимостей: его проверяет scripts/test-pilot.mjs.
 */

import { addDaysIso, daysBetween } from '../date';
import { pluralRu } from '../plural';
import { emailLayout, eventRow, paragraph } from './email';

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('ru-RU') + text.slice(1);
}

export type ReminderKind = 'd7' | 'd1';

/** Окно каждого напоминания: d7 — за 7…2 дня, d1 — за 1 день и в последний день. */
export const REMINDER_WINDOWS: Record<ReminderKind, [number, number]> = { d7: [2, 7], d1: [0, 1] };

/**
 * Какое напоминание положено по этому дедлайну сегодня, или null.
 *
 * Окно, а не точный день: Vercel не догоняет пропущенный запуск крона, и с
 * проверкой «ровно 7 дней» один сбой терял напоминание навсегда. Журнал
 * deadline_reminders не даёт отправить одно и то же окно дважды.
 */
export function reminderKindFor(deadlineIso: string, todayIso: string): ReminderKind | null {
  const days = daysBetween(todayIso, deadlineIso);
  for (const kind of ['d1', 'd7'] as const) {
    const [from, to] = REMINDER_WINDOWS[kind];
    if (days >= from && days <= to) return kind;
  }
  return null;
}

export { addDaysIso };

export interface ReminderItem {
  eventId: string;
  title: string;
  deadlineIso: string;
  kind: ReminderKind;
  /** Сколько дней осталось на момент письма — из него текст «завтра / через 5 дней». */
  daysLeft: number;
}

function whenText(daysLeft: number): string {
  if (daysLeft <= 0) return 'сегодня последний день';
  if (daysLeft === 1) return 'завтра';
  return `через ${daysLeft} ${pluralRu(daysLeft, 'день', 'дня', 'дней')}`;
}

function formatDateRu(dateIso: string): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(
    new Date(`${dateIso}T12:00:00+05:00`),
  );
}

/**
 * Одно письмо на человека, даже если дедлайнов несколько: пять писем в день
 * от одной афиши — верный путь в спам и к отписке.
 */
export function buildReminderEmail(
  name: string,
  reminders: ReminderItem[],
  siteUrl: string,
  /** С учеником говорим на «ты», как на самом сайте. */
  student = false,
): { subject: string; html: string; text: string } {
  const items = [...reminders].sort((a, b) => a.daysLeft - b.daysLeft);
  const first = items[0];
  const single = items.length === 1;
  const lastDay = first.daysLeft <= 0;
  const subject = single
    ? lastDay
      ? `Сегодня последний день регистрации: ${first.title}`
      : `${capitalize(whenText(first.daysLeft))} закрывается регистрация: ${first.title}`
    : `Скоро закрывается регистрация: ${items.length} ${
        student ? pluralRu(items.length, 'твоё событие', 'твоих события', 'твоих событий') : pluralRu(items.length, 'ваше событие', 'ваших события', 'ваших событий')
      }`;

  const title = !single
    ? 'Скоро закрывается регистрация'
    : lastDay
      ? 'Сегодня последний день регистрации'
      : first.daysLeft === 1
        ? 'Регистрация закрывается завтра'
        : `До конца регистрации ${first.daysLeft}\u00a0${pluralRu(first.daysLeft, 'день', 'дня', 'дней')}`;

  const hello = student ? (name ? `${name}, привет!` : 'Привет!') : name ? `${name}, здравствуйте!` : 'Здравствуйте!';
  const which = single ? 'Это событие' : 'Эти события';
  const lead = `${hello} ${which} в ${student ? 'твоём' : 'вашем'} плане, а отметки о заявке пока нет.`;
  const after = `Заявка уже подана? ${student ? 'Отметь' : 'Отметьте'} это на странице события, и напоминаний по нему больше не будет.`;
  const settings = { href: `${siteUrl}/settings/notifications`, label: 'Отключить напоминания' };
  const link = (item: ReminderItem) => `${siteUrl}/events/${item.eventId}`;
  const until = (item: ReminderItem) => `регистрация до ${formatDateRu(item.deadlineIso)}`;

  const text = [
    lead,
    '',
    ...items.map((item) => `• ${item.title}\n  ${until(item)} (${whenText(item.daysLeft)})\n  ${link(item)}`),
    '',
    after,
    `${settings.label}: ${settings.href}`,
  ].join('\n');

  const html = emailLayout({
    siteUrl,
    preview: single ? `${capitalize(until(first))}, ${whenText(first.daysLeft)}` : items.map((item) => item.title).join(', '),
    title,
    body:
      paragraph(lead) +
      items.map((item) => eventRow({ href: link(item), title: item.title, detail: capitalize(until(item)), daysLeft: item.daysLeft })).join(''),
    button: single ? { href: link(first), label: 'Открыть событие' } : { href: `${siteUrl}/events?mine=1&grade=all`, label: 'Открыть все сохранённые' },
    after,
    footer: { text: 'Письмо приходит, когда у сохранённого события подходит срок.', link: settings },
  });

  return { subject, html, text };
}
