/**
 * Школы — чистые помощники без зависимостей (их проверяет scripts/test-schools.mjs).
 *
 * Код ссылки — 8 знаков из алфавита без похожих символов (0/O, 1/I/L),
 * как его выдаёт new_school_code() в миграции schools. Ученик может
 * вписать его руками с пробелами, дефисом или строчными — нормализуем.
 */

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Вытащить код из того, что вставили: сам код, «ABCD-EFGH» или целая ссылка /s/<код>. */
export function normalizeSchoolCode(input: string): string {
  const raw = input.trim();
  const fromLink = raw.match(/\/s\/([A-Za-z0-9-]+)/);
  const source = fromLink ? fromLink[1] : raw;
  return source.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isSchoolCode(code: string): boolean {
  if (code.length !== 8) return false;
  for (const char of code) if (!CODE_ALPHABET.includes(char)) return false;
  return true;
}

/** «ABCD EFGH» — так код легче продиктовать. */
export function formatSchoolCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

export function schoolInviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, '')}/s/${code}`;
}

/** Ссылка для родителя: /consent/<код>. */
export function consentUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, '')}/consent/${code}`;
}

/** Параллели: с 1 по 12 — платформа не только для старших. */
export const SCHOOL_GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Литеры, которые чаще всего встречаются; остальное можно вписать. */
export const COMMON_LETTERS = ['А', 'Ә', 'Б', 'В', 'Г', 'Д', 'Е'] as const;

const LETTER_RE = /^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$/;

/** Литера класса: верхний регистр, без пробелов. Пустая — null, неверная — undefined. */
export function normalizeClassLetter(input: string): string | null | undefined {
  const value = input.trim().toUpperCase();
  if (!value) return null;
  return LETTER_RE.test(value) ? value : undefined;
}

/** «9 Б», «10» (без литеры). */
export function classLabel(grade: number | null, letter: string | null): string {
  if (grade == null) return '';
  return letter ? `${grade} ${letter}` : String(grade);
}

/** Сообщение для человека по коду ошибки из функций базы. */
export function describeSchoolError(message: string | undefined): string {
  const text = message ?? '';
  if (text.includes('invite_invalid')) return 'Ссылка не работает: её перевыпустили или скопировали не полностью. Попросите новую у учителя.';
  if (text.includes('students_only')) return 'Это ссылка для учеников. Учителю нужна учительская ссылка школы.';
  if (text.includes('teachers_only')) return 'Это действие доступно учителям.';
  if (text.includes('leave_first')) return 'Вы сейчас в школе как ученик. Сначала выйдите из неё в настройках, раздел «Школа».';
  if (text.includes('owner_cannot_switch')) return 'Вы владелец другой школы. Перейти можно, когда в ней никого не останется.';
  if (text.includes('owner_has_members')) return 'Владелец не может выйти, пока в школе есть ученики или учителя.';
  if (text.includes('already_in_school')) return 'Вы уже состоите в школе. Чтобы создать новую, сначала выйдите из текущей.';
  if (text.includes('bad_name')) return 'Название школы: от 3 до 160 символов.';
  if (text.includes('bad_grade')) return 'Выберите класс от 1 до 12.';
  if (text.includes('bad_letter')) return 'Литера — одна или две буквы, например «Б» или «Ә».';
  if (text.includes('rate_limited')) return 'Слишком много школ за сутки. Попробуйте завтра.';
  if (text.includes('school_staff_only')) return 'Рекомендовать могут учителя школы.';
  if (text.includes('event_not_found')) return 'Событие не найдено или ещё на проверке.';
  if (text.includes('note_too_long')) return 'Комментарий — до 200 символов.';
  if (text.includes('consent_link_invalid')) return 'Ссылка устарела или уже использована. Попросите ребёнка прислать новую.';
  if (text.includes('bad_parent_name')) return 'Напишите своё имя, от 2 до 80 символов.';
  if (text.includes('parent_only')) return 'Это ссылка для родителя. Перешлите её маме или папе.';
  if (text.includes('already_confirmed')) return 'Родитель уже подтвердил согласие.';
  if (text.includes('owner_only')) return 'Это может только владелец школы.';
  return 'Не получилось. Проверьте связь и попробуйте ещё раз.';
}

/**
 * Код, с которым человек пришёл по ссылке до входа.
 *
 * После регистрации AppShell отправляет в онбординг и адрес /s/<код>
 * теряется; код ждёт в браузере, и «Мой путь» предлагает закончить
 * присоединение.
 */
export const PENDING_SCHOOL_CODE_KEY = 'altynjol.pendingSchoolCode';

export function readPendingSchoolCode(): string {
  try {
    const value = window.localStorage.getItem(PENDING_SCHOOL_CODE_KEY) ?? '';
    return isSchoolCode(value) ? value : '';
  } catch {
    return '';
  }
}

export function writePendingSchoolCode(code: string | null) {
  try {
    if (code) window.localStorage.setItem(PENDING_SCHOOL_CODE_KEY, code);
    else window.localStorage.removeItem(PENDING_SCHOOL_CODE_KEY);
  } catch {
    // Приватный режим без хранилища: обойдёмся ссылкой.
  }
}

/** Кому адресована рекомендация: «всей школе», «9 параллели», «9 Б». */
export function targetLabel(grade: number | null, letter: string | null): string {
  if (grade == null) return 'всей школе';
  return letter ? `${grade} ${letter}` : `${grade} параллели`;
}
