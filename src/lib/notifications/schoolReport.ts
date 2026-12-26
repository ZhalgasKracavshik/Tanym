/**
 * Недельное письмо владельцу школы: итоги пилота одним взглядом.
 *
 * Только числа, без имён учеников. Пустую школу (ни одного ученика) не
 * пишем: письмо «у вас 0» ничего не даёт, ссылку для учеников владелец и
 * так видит в настройках. Крон: src/app/api/cron/weekly-digest/route.ts.
 * Чистая логика без сети — её проверяет scripts/test-schools.mjs.
 */

import { pluralRu } from '../plural';
import { emailLayout, note, numbersTable, paragraph } from './email';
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
  const lead = `${ownerName ? `${ownerName}, здравствуйте!` : 'Здравствуйте!'} Вот как прошла неделя в школе «${stats.schoolName}».`;
  const pct = (value: number) => (stats.students ? Math.round((value / stats.students) * 100) : 0);

  const rows: [string, string][] = [
    ['Учеников в школе', String(stats.students)],
    ...(stats.joinedWeek ? ([['Пришли за неделю', String(stats.joinedWeek)]] as [string, string][]) : []),
    ['Сохранили хотя бы одно событие', `${stats.withSaves} (${pct(stats.withSaves)}%)`],
    ['Подали заявку', `${stats.applied} (${pct(stats.applied)}%)`],
    ['Согласия родителей', `${stats.consented} из ${stats.students}`],
    ['Рекомендации учителей за неделю', String(stats.recommendationsWeek)],
  ];

  const tips: string[] = [];
  if (stats.consented < stats.students) {
    tips.push('Не у всех есть согласие родителей. Если школа собрала бумажные согласия, отметьте класс в разделе «Школа».');
  }
  if (stats.recommendationsWeek === 0) {
    tips.push('На этой неделе учителя ничего не рекомендовали. Кнопка «Рекомендовать классу» есть на странице каждого события, ученики увидят его на своей главной.');
  }

  const schoolUrl = `${siteUrl}/school`;
  const settings = { href: `${siteUrl}/settings/notifications`, label: 'Отключить письма' };

  const text = [
    lead,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(tips.length ? ['', ...tips] : []),
    '',
    `Подробно по классам: ${schoolUrl}`,
    `${settings.label}: ${settings.href}`,
  ].join('\n');

  const html = emailLayout({
    siteUrl,
    preview: `Подали заявку: ${stats.applied}, сохранили события: ${stats.withSaves}`,
    title: 'Итоги недели',
    body: paragraph(lead) + numbersTable(rows) + tips.map(note).join(''),
    button: { href: schoolUrl, label: 'Открыть сводку по классам' },
    footer: { text: 'Письмо приходит владельцу школы по понедельникам. В нём только числа, без имён учеников.', link: settings },
  });

  return { subject, html, text };
}
