/**
 * Общий вид писем: логотип, картинка города, одна мысль, одна кнопка и подпись,
 * почему письмо пришло.
 *
 * Почтовые программы не понимают современный CSS, поэтому раскладка на таблицах,
 * а стили в атрибутах. Тёмная тема живёт в <style>: Apple Mail и Gmail её читают,
 * остальные оставят светлую. Картинка в JPEG, webp открывают не все.
 */

import { SITE_NAME } from '@/lib/site';
import { pluralRu } from '../plural';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
// Те же значения, что в globals.css: письма не видят переменных сайта.
const INK = '#0b2733';
const INK_2 = '#3a5662';
const INK_3 = '#56707b';
const HOT = '#bf2d1d';
const BRAND = '#04707f';

const STYLE = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:480px){.pad{padding:24px 20px 26px!important}}
@media (prefers-color-scheme:dark){
.bg{background:#06122a!important}
.card{background:#0d1e3b!important}
.tile{background:#16294b!important}
.ink{color:#eef4ff!important}
.ink2{color:#b4c4de!important}
.ink3{color:#8a9dbd!important}
.hot{color:#ff8066!important}
.rule{border-color:#22375e!important}
.btn{background:#4cc9dc!important}
.btn a{color:#04202f!important}
}`;

export const paragraph = (text: string) =>
  `<p class="ink2" style="margin:0 0 18px;font-size:16px;line-height:1.5;color:${INK_2}">${escapeHtml(text)}</p>`;

export const heading = (text: string) =>
  `<h2 class="ink" style="margin:26px 0 12px;font-size:19px;line-height:1.25;font-weight:800;color:${INK}">${escapeHtml(text)}</h2>`;

export const note = (text: string) =>
  `<p class="ink3" style="margin:18px 0 0;font-size:14px;line-height:1.5;color:${INK_3}">${escapeHtml(text)}</p>`;

/** Событие строкой: слева сколько дней осталось, справа название ссылкой и подпись. */
export function eventRow({ href, title, detail, daysLeft }: { href: string; title: string; detail: string; daysLeft: number }): string {
  const hot = daysLeft <= 3;
  const tone = `class="${hot ? 'hot' : 'ink'}" style="color:${hot ? HOT : INK};`;
  const days =
    daysLeft <= 0
      ? `<div ${tone}font-size:14px;line-height:1.3;font-weight:800">сегодня</div>`
      : `<div ${tone}font-size:28px;line-height:1;font-weight:800">${daysLeft}</div><div class="ink3" style="margin-top:3px;font-size:13px;line-height:1.2;color:${INK_3}">${pluralRu(daysLeft, 'день', 'дня', 'дней')}</div>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px"><tr><td class="tile" style="background:#e6f0f2;border-radius:18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="84" align="center" valign="middle" style="width:84px;padding:14px 0">${days}</td><td valign="middle" style="padding:14px 18px 14px 0"><a class="ink" href="${escapeHtml(href)}" style="font-size:16px;line-height:1.3;font-weight:700;color:${INK};text-decoration:none">${escapeHtml(title)}</a><div class="ink2" style="margin-top:3px;font-size:14px;line-height:1.4;color:${INK_2}">${escapeHtml(detail)}</div></td></tr></table></td></tr></table>`;
}

/** Числа списком: подпись слева, значение справа. */
export function numbersTable(rows: [label: string, value: string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows
    .map(([label, value], index) => {
      const cell = `padding:12px 0;font-size:16px;line-height:1.35;${index ? 'border-top:1px solid #dbe7ea;' : ''}`;
      return `<tr><td class="ink2 rule" style="${cell}color:${INK_2}">${escapeHtml(label)}</td><td class="ink rule" align="right" style="${cell}padding-left:16px;font-weight:700;color:${INK};white-space:nowrap">${escapeHtml(value)}</td></tr>`;
    })
    .join('')}</table>`;
}

export interface EmailParts {
  siteUrl: string;
  /** Строка, которую почта показывает рядом с темой. */
  preview: string;
  title: string;
  /** Готовая разметка из функций выше: сырой текст сюда не передавать. */
  body: string;
  button: { href: string; label: string };
  /** Мелкий текст под карточкой: почему пришло письмо и как отключить. */
  footer: { text: string; link?: { href: string; label: string } };
  /** Фраза под кнопкой. */
  after?: string;
}

export function emailLayout({ siteUrl, preview, title, body, button, after, footer }: EmailParts): string {
  const site = escapeHtml(siteUrl);
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#f1f7f8;font-family:${FONT};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preview)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f7f8"><tr><td align="center" style="padding:22px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;text-align:left">
<tr><td style="padding:0 8px 14px"><a class="ink" href="${site}" style="font-size:19px;line-height:32px;font-weight:800;color:${INK};text-decoration:none"><img src="${site}/icon-192.png" width="32" height="32" alt="" style="display:inline-block;margin-right:9px;border:0;border-radius:9px;vertical-align:middle">${SITE_NAME}</a></td></tr>
<tr><td class="card" style="background:#ffffff;border-radius:26px;overflow:hidden">
<img src="${site}/mail.jpg" width="560" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:26px 26px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="pad" style="padding:28px 32px 32px">
<h1 class="ink" style="margin:0 0 10px;font-size:26px;line-height:1.18;font-weight:800;letter-spacing:-.02em;color:${INK}">${escapeHtml(title)}</h1>
${body}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0"><tr><td class="btn" bgcolor="${BRAND}" style="border-radius:14px;background:${BRAND}"><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:16px 26px;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${escapeHtml(button.label)}</a></td></tr></table>
${after ? note(after) : ''}
</td></tr></table>
</td></tr>
<tr><td class="ink3" style="padding:18px 20px 0;font-size:13px;line-height:1.5;color:${INK_3}">${escapeHtml(footer.text)}${
    footer.link ? ` <a class="ink3" href="${escapeHtml(footer.link.href)}" style="color:${INK_3};text-decoration:underline">${escapeHtml(footer.link.label)}</a>` : ''
  }</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
