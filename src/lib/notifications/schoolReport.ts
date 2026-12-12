/**
 * Недельное письмо владельцу школы: итоги пилота одним взглядом.
 *
 * Только числа, без имён учеников. Пустую школу (ни одного ученика) не
 * пишем: письмо «у вас 0» ничего не даёт, ссылку для учеников владелец и
 * так видит в настройках. Крон: src/app/api/cron/weekly-digest/route.ts.
 * Чистая логика без сети — её проверяет scripts/test-schools.mjs.
 */

import { escapeHtml } from './deadlineReminder';
import { pluralRu } from '../plural';
import { SITE_NAME } from '@/lib/site';

export interface SchoolWeekStats {
  schoolName: string;
  students: number;
  joinedWeek: number;
  withSaves: number;
  applied: number;
  consented: number;
  recommendationsWeek: number;
}

export function shouldSendSchoolReport(stats: SchoolWeekStats): boolean {
  return stats.students > 0;
}

export function buildSchoolReportEmail(
  ownerName: string,
  stats: SchoolWeekStats,
  siteUrl: string,
): { subject: string; html: string; text: string } {
  const students = `${stats.students} ${pluralRu(stats.students, 'ученик', 'ученика', 'учеников')}`;
  const subject = stats.joinedWeek
    ? `${stats.schoolName}: +${stats.joinedWeek} за неделю, всего ${students}`
    : `${stats.schoolName}: неделя в ${SITE_NAME}, ${students}`;
  const greeting = ownerName ? `${ownerName}, здравствуйте!` : 'Здравствуйте!';
  const pct = (value: number) => (stats.students ? Math.round((value / stats.students) * 100) : 0);

  const rows: [string, string][] = [
    ['Учеников в школе', `${stats.students}${stats.joinedWeek ? ` (+${stats.joinedWeek} за неделю)` : ''}`],
    ['Сохранили хотя бы одно событие', `${stats.withSaves} (${pct(stats.withSaves)}%)`],
    ['Подали заявку', `${stats.applied} (${pct(stats.applied)}%)`],
    ['Согласия родителей', `${stats.consented} из ${stats.students}`],
    ['Рекомендаций учителей за неделю', String(stats.recommendationsWeek)],
  ];

  const tips: string[] = [];
  if (stats.consented < stats.students) {
    tips.push('Не у всех есть согласие родителей. Если школа собрала бумажные согласия, отметьте класс в разделе «Школа».');
  }
  if (stats.recommendationsWeek === 0) {
    tips.push('На этой неделе учителя ничего не рекомендовали. Одно нажатие «Рекомендовать классу» на странице события заметно поднимает заявки.');
  }

  const schoolUrl = `${siteUrl}/settings/school`;
  const text = [
    greeting,
    `Итоги недели: ${stats.schoolName}.`,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(tips.length ? ['', ...tips] : []),
    '',
    `Подробно по классам: ${schoolUrl}`,
  ].join('\n');

  const html = `<!doctype html><html lang="ru"><body style="margin:0;background:#f8fafc;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="font-size:13px;color:#4f46e5;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin:0 0 12px">${SITE_NAME} · неделя школы</p>
<p style="font-size:16px;margin:0 0 4px">${escapeHtml(greeting)}</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 16px">Итоги недели: ${escapeHtml(stats.schoolName)}.</p>
<table style="width:100%;border-collapse:collapse;font-size:15px">${rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#475569">${escapeHtml(label)}</td><td style="padding:8px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">${escapeHtml(value)}</td></tr>`,
    )
    .join('')}</table>
${tips.map((tip) => `<p style="font-size:14px;line-height:1.5;color:#475569;margin:16px 0 0">${escapeHtml(tip)}</p>`).join('')}
<p style="margin:28px 0 24px"><a href="${escapeHtml(schoolUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px">Открыть сводку по классам</a></p>
<p style="font-size:12px;color:#94a3b8;margin:0">Письмо приходит владельцу школы по понедельникам. В нём только числа, без имён учеников.</p>
</div></body></html>`;

  return { subject, html, text };
}
