/**
 * Школы — чистые помощники без зависимостей (их проверяет scripts/test-schools.mjs).
 *
 * Код ссылки — 8 знаков из алфавита без похожих символов (0/O, 1/I/L),
 * как его выдаёт new_school_code() в миграции schools. Ученик может
 * вписать его руками с пробелами, дефисом или строчными — нормализуем.
 */

import type { Language } from './types';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Русские буквы, неотличимые от латинских: на русской раскладке код набирают ими. */
const LOOKALIKE: Record<string, string> = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' };

/** Вытащить код из того, что вставили: сам код, «ABCD-EFGH» или целая ссылка /s/<код>. */
export function normalizeSchoolCode(input: string): string {
  const raw = input.trim();
  const fromLink = raw.match(/\/s\/([A-Za-z0-9-]+)/);
  const source = fromLink ? fromLink[1] : raw;
  return source
    .toUpperCase()
    .replace(/[АВЕКМНРСТУХ]/g, (letter) => LOOKALIKE[letter])
    .replace(/[^A-Z0-9]/g, '');
}

/** То же для поля ввода: лишнее отрезано, посередине пробел. */
export function typedSchoolCode(input: string): string {
  const code = normalizeSchoolCode(input).slice(0, 8);
  return code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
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

/** «9 Б класс», «9 «Б» сыныбы», «Grade 9 Б»: класс в строке о человеке. */
export function className(grade: number | null, letter: string | null, language: Language): string {
  if (grade == null) return '';
  if (language === 'kk') return letter ? `${grade} «${letter}» сыныбы` : `${grade}-сынып`;
  return language === 'en' ? `Grade ${classLabel(grade, letter)}` : `${classLabel(grade, letter)} класс`;
}

type Texts = Record<Language, string>;

/** Код ошибки из функций базы и что он значит для человека. */
const SCHOOL_ERRORS: readonly (readonly [string, Texts])[] = [
  ['invite_invalid', {
    ru: 'Ссылка не работает: её перевыпустили или скопировали не полностью. Попросите новую у учителя.',
    kk: 'Сілтеме жұмыс істемейді: ол жаңартылған немесе толық көшірілмеген. Мұғалімнен жаңасын сұраңыз.',
    en: 'This link does not work: it was reissued or copied incompletely. Ask the teacher for a new one.',
  }],
  ['students_only', {
    ru: 'Это ссылка для учеников. Учителю нужна учительская ссылка школы.',
    kk: 'Бұл сілтеме оқушыларға арналған. Мұғалімге мектептің мұғалімдерге арналған сілтемесі керек.',
    en: 'This link is for students. Teachers need the school’s teacher link.',
  }],
  ['teachers_only', { ru: 'Это действие доступно учителям.', kk: 'Бұл әрекет мұғалімдерге ғана қолжетімді.', en: 'Only teachers can do this.' }],
  ['leave_first', {
    ru: 'Сейчас вы в школе как ученик. Чтобы присоединиться как учитель, сначала выйдите из неё в разделе «Школа».',
    kk: 'Қазір сіз мектепте оқушы ретіндесіз. Мұғалім болып қосылу үшін алдымен «Мектеп» бөлімінде одан шығыңыз.',
    en: 'You are in a school as a student. To join as a teacher, leave it first in the School section.',
  }],
  ['owner_cannot_switch', {
    ru: 'Вы владелец другой школы. Перейти можно, когда в ней никого не останется.',
    kk: 'Сіз басқа мектептің иесісіз. Онда ешкім қалмағанда ғана ауыса аласыз.',
    en: 'You own another school. You can switch once nobody is left in it.',
  }],
  ['owner_has_members', {
    ru: 'Владелец не может выйти, пока в школе есть ученики или учителя.',
    kk: 'Мектепте оқушылар не мұғалімдер болса, иесі шыға алмайды.',
    en: 'The owner cannot leave while the school still has students or teachers.',
  }],
  ['already_in_school', {
    ru: 'Вы уже состоите в школе. Чтобы создать новую, сначала выйдите из текущей.',
    kk: 'Сіз мектепке қосылып қойғансыз. Жаңасын ашу үшін алдымен қазіргісінен шығыңыз.',
    en: 'You are already in a school. Leave it first to create a new one.',
  }],
  ['bad_name', { ru: 'Название школы: от 3 до 160 символов.', kk: 'Мектеп атауы: 3-тен 160 таңбаға дейін.', en: 'School name: 3 to 160 characters.' }],
  ['bad_grade', { ru: 'Выберите класс от 1 до 12.', kk: '1-ден 12-ге дейінгі сыныпты таңдаңыз.', en: 'Pick a grade from 1 to 12.' }],
  ['bad_letter', {
    ru: 'Литера — одна или две буквы, например «Б» или «Ә».',
    kk: 'Литер бір не екі әріптен тұрады, мысалы «Б» немесе «Ә».',
    en: 'The class letter is one or two letters, for example “A” or “B”.',
  }],
  ['rate_limited', { ru: 'Слишком много школ за сутки. Попробуйте завтра.', kk: 'Бір тәулікте тым көп мектеп ашылды. Ертең қайталап көріңіз.', en: 'Too many schools in one day. Try again tomorrow.' }],
  ['school_staff_only', { ru: 'Рекомендовать могут учителя школы.', kk: 'Тек мектеп мұғалімдері ұсына алады.', en: 'Only the school’s teachers can recommend.' }],
  ['event_not_found', { ru: 'Событие не найдено или ещё на проверке.', kk: 'Іс-шара табылмады немесе әлі тексерілуде.', en: 'The event was not found or is still under review.' }],
  ['note_too_long', { ru: 'Комментарий — до 200 символов.', kk: 'Пікір 200 таңбадан аспауы керек.', en: 'The comment can be up to 200 characters.' }],
  ['consent_link_invalid', {
    ru: 'Ссылка устарела или уже использована. Попросите ребёнка прислать новую.',
    kk: 'Сілтеме ескірген немесе қолданылған. Балаңыздан жаңасын жіберуін сұраңыз.',
    en: 'The link has expired or was already used. Ask your child to send a new one.',
  }],
  ['bad_parent_name', { ru: 'Напишите своё имя, от 2 до 80 символов.', kk: 'Атыңызды жазыңыз, 2-ден 80 таңбаға дейін.', en: 'Enter your name, 2 to 80 characters.' }],
  ['parent_only', {
    ru: 'Это ссылка для родителя. Перешлите её маме или папе.',
    kk: 'Бұл сілтеме ата-анаға арналған. Оны анаңызға не әкеңізге жіберіңіз.',
    en: 'This link is for a parent. Forward it to your mum or dad.',
  }],
  ['already_confirmed', { ru: 'Родитель уже подтвердил согласие.', kk: 'Ата-ана келісімін беріп қойған.', en: 'A parent has already given consent.' }],
  ['owner_only', { ru: 'Это может только владелец школы.', kk: 'Мұны тек мектеп иесі жасай алады.', en: 'Only the school owner can do this.' }],
];

const SCHOOL_ERROR_OTHER: Texts = {
  ru: 'Не получилось. Проверьте связь и попробуйте ещё раз.',
  kk: 'Болмады. Байланысты тексеріп, қайталап көріңіз.',
  en: 'That did not work. Check your connection and try again.',
};

/** Сообщение для человека по коду ошибки из функций базы. */
export function describeSchoolError(message: string | undefined, language: Language = 'ru'): string {
  const text = message ?? '';
  return (SCHOOL_ERRORS.find(([code]) => text.includes(code))?.[1] ?? SCHOOL_ERROR_OTHER)[language];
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

/** Кому адресована рекомендация: «всей школе», «всем 9 классам», «9 Б». */
export function targetLabel(grade: number | null, letter: string | null, language: Language = 'ru'): string {
  if (grade == null) return { ru: 'всей школе', kk: 'бүкіл мектепке', en: 'the whole school' }[language];
  if (letter) return `${grade} ${letter}`;
  return { ru: `всем ${grade} классам`, kk: `барлық ${grade}-сыныпқа`, en: `all of grade ${grade}` }[language];
}

/** Для кого рекомендация, именем в списке: «вся школа», «все 9 классы», «9 А». */
export function audienceLabel(grade: number | null, letter: string | null, language: Language = 'ru'): string {
  if (grade == null) return { ru: 'Вся школа', kk: 'Бүкіл мектеп', en: 'Whole school' }[language];
  if (letter) return `${grade} ${letter}`;
  return { ru: `Все ${grade} классы`, kk: `Барлық ${grade}-сынып`, en: `All of grade ${grade}` }[language];
}
