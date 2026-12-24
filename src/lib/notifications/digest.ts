/**
 * Еженедельный дайджест: «Открылось за неделю» и «Закрывается в ближайшие
 * 14 дней». Чистая логика без сети и базы — её проверяет scripts/test-pilot.mjs.
 *
 * Зачем. Дедлайны редкие: напоминание о сохранённом событии срабатывает
 * раз в несколько недель, и ученику не за чем возвращаться между ними.
 * Дайджест по понедельникам — регулярный повод открыть афишу (вердикт
 * совета 2026-10-06). Крон: src/app/api/cron/weekly-digest/route.ts.
 */

import { addDaysIso, daysBetween } from '../date';
import { pluralRu } from '../plural';
import { emailLayout, escapeHtml, eventRow, heading, note, paragraph } from './email';
import { SITE_NAME } from '@/lib/site';

/** Понедельник недели (по Астане), к которой относится дата, — ключ журнала дайджеста. */
export function weekStartIso(todayIso: string): string {
  const weekday = new Date(`${todayIso}T12:00:00+05:00`).getUTCDay(); // 0 — воскресенье
  return addDaysIso(todayIso, -((weekday + 6) % 7));
}

/** Дата публикации по Астане: событие, одобренное в 03:00 по Астане, — это уже «сегодня», а не вчера по UTC. */
function almatyDay(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
  return new Date(date.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export interface DigestEvent {
  id: string;
  title: string;
  organizer: string;
  registrationDeadline: string;
  /** Когда событие появилось в афише (одобрено или опубликовано админом). */
  publishedAt: string;
  grades: number[];
}

/** Сколько дней вперёд считается «скоро закрывается». */
export const CLOSING_WINDOW_DAYS = 14;

/**
 * Подборка на неделю. Событие попадает только в один список: свежее и уже
 * закрывающееся — в «Закрывается», это важнее. Только открытая регистрация.
 * С классом ученика — только подходящие ему (пустые grades = для всех).
 */
export function pickDigest(
  events: DigestEvent[],
  todayIso: string,
  grade: number | null = null,
): { opened: DigestEvent[]; closing: DigestEvent[] } {
  const weekAgo = addDaysIso(todayIso, -7);
  const fits = (event: DigestEvent) => !grade || event.grades.length === 0 || event.grades.includes(grade);
  const open = events.filter((event) => daysBetween(todayIso, event.registrationDeadline) >= 0 && fits(event));

  const closing = open
    .filter((event) => daysBetween(todayIso, event.registrationDeadline) <= CLOSING_WINDOW_DAYS)
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));
  const closingIds = new Set(closing.map((event) => event.id));

  const opened = open
    .filter((event) => !closingIds.has(event.id) && almatyDay(event.publishedAt) >= weekAgo)
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));

  return { opened, closing };
}

function formatDateRu(dateIso: string): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(
    new Date(`${dateIso}T12:00:00+05:00`),
  );
}

function whenText(deadlineIso: string, todayIso: string): string {
  const days = daysBetween(todayIso, deadlineIso);
  if (days === 0) return 'сегодня последний день';
  return `до ${formatDateRu(deadlineIso)}, ${pluralRu(days, 'остался', 'осталось', 'осталось')} ${days} ${pluralRu(days, 'день', 'дня', 'дней')}`;
}

/** Длиннее письмо не читают: остальное открывается в афише. */
const PER_SECTION = 6;

export function buildDigestEmail(
  name: string,
  digest: { opened: DigestEvent[]; closing: DigestEvent[] },
  todayIso: string,
  siteUrl: string,
): { subject: string; html: string; text: string } {
  const { opened, closing } = digest;
  const subject = closing.length
    ? `В ближайшие 2 недели закрывается регистрация: ${closing.length} ${pluralRu(closing.length, 'событие', 'события', 'событий')}`
    : `В афише ${opened.length} ${pluralRu(opened.length, 'новое событие', 'новых события', 'новых событий')}`;
  const lead = `${name ? `${name}, привет!` : 'Привет!'} Вот что важно на этой неделе.`;
  const settings = { href: `${siteUrl}/settings/notifications`, label: 'Отключить письма' };
  const link = (event: DigestEvent) => `${siteUrl}/events/${event.id}`;

  const section = (title: string, items: DigestEvent[]) => {
    if (items.length === 0) return { html: '', text: [] as string[] };
    const shown = items.slice(0, PER_SECTION);
    const more = items.length > shown.length ? `И ещё ${items.length - shown.length} в афише.` : '';
    return {
      html:
        heading(title) +
        shown
          .map((event) =>
            eventRow({
              href: link(event),
              title: event.title,
              detail: [event.organizer, `до ${formatDateRu(event.registrationDeadline)}`.replace(/ /g, '\u00a0')].filter(Boolean).join(' · '),
              daysLeft: daysBetween(todayIso, event.registrationDeadline),
            }),
          )
          .join('') +
        (more ? note(more) : ''),
      text: ['', `${title}:`, ...shown.map((event) => `• ${event.title}\n  ${whenText(event.registrationDeadline, todayIso)}\n  ${link(event)}`), ...(more ? [more] : [])],
    };
  };

  const closingPart = section('Скоро закрываются', closing);
  const openedPart = section('Новые в афише', opened);

  const text = [lead, ...closingPart.text, ...openedPart.text, '', `Вся афиша: ${siteUrl}/events`, `${settings.label}: ${settings.href}`].join('\n');

  const html = emailLayout({
    siteUrl,
    preview: [...closing, ...opened]
      .slice(0, 3)
      .map((event) => event.title)
      .join(', '),
    title: 'Неделя в афише',
    body: paragraph(lead) + closingPart.html + openedPart.html,
    button: { href: `${siteUrl}/events`, label: 'Открыть афишу' },
    footer: { text: 'Подборка приходит по понедельникам.', link: settings },
  });

  return { subject, html, text };
}

/** Пост для Telegram-канала: HTML-разметка Telegram (b, a), без класса. */
export function buildTelegramDigest(
  digest: { opened: DigestEvent[]; closing: DigestEvent[] },
  todayIso: string,
  siteUrl: string,
): string {
  const line = (event: DigestEvent) =>
    `• <a href="${escapeHtml(`${siteUrl}/events/${event.id}`)}">${escapeHtml(event.title)}</a>, ${escapeHtml(whenText(event.registrationDeadline, todayIso))}`;
  const parts = [`<b>Неделя в афише ${SITE_NAME}</b>`];
  if (digest.closing.length) parts.push('', '<b>Скоро закрываются</b>', ...digest.closing.map(line));
  if (digest.opened.length) parts.push('', '<b>Новые в афише</b>', ...digest.opened.map(line));
  parts.push('', `Вся афиша: ${escapeHtml(`${siteUrl}/events`)}`);
  return parts.join('\n');
}
