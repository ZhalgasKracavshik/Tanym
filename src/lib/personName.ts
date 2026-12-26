/**
 * Проверка настоящего имени.
 *
 * Зачем. Имя видно одноклассникам в рейтинге и в ленте достижений, и
 * пока проверка сводилась к «строка не пустая», в неё проходило что
 * угодно: одна буква, «ааа», набор цифр. Рейтинг с такими подписями
 * перестаёт быть школьным.
 *
 * Что считается именем. Минимум две части, разделённые пробелом, то есть
 * имя и фамилия: так и написано на самой форме. В каждой части минимум
 * две буквы. Из знаков внутри части разрешены дефис и апостроф, потому
 * что они встречаются в настоящих фамилиях. Цифр в имени не бывает.
 *
 * Чего эта проверка НЕ делает и делать не может: она не отличает
 * настоящего человека от выдуманного. «Иван Иванов» пройдёт. Задача
 * скромнее — отсечь заведомый мусор, а не подтвердить личность. Для
 * подтверждения нужен документ или школьный список, и это другая работа.
 */

import type { Language } from './types';

/** Буква любого алфавита: имена в Казахстане пишут и кириллицей, и латиницей. */
const LETTER = /\p{L}/u;
const PART_ALLOWED = /^[\p{L}][\p{L}'’-]*$/u;

export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 120;

export type NameCheck = { ok: true; value: string } | { ok: false; reason: string };

type Problem = 'missing' | 'empty' | 'short' | 'long' | 'digits' | 'parts' | 'letters';

const REASONS: Record<Language, Record<Problem, string>> = {
  ru: {
    missing: 'Введите имя и фамилию.',
    empty: 'Как вас зовут?',
    short: 'Имя слишком короткое.',
    long: 'Имя слишком длинное.',
    digits: 'В имени не должно быть цифр.',
    parts: 'Укажите имя и фамилию полностью, через пробел.',
    letters: 'Имя и фамилия пишутся буквами, каждое не короче двух букв.',
  },
  kk: {
    missing: 'Аты-жөніңізді енгізіңіз.',
    empty: 'Атыңыз кім?',
    short: 'Есім тым қысқа.',
    long: 'Есім тым ұзын.',
    digits: 'Есімде сан болмауы керек.',
    parts: 'Аты мен тегін толық, бос орын арқылы жазыңыз.',
    letters: 'Аты мен тегі әріптермен жазылады, әрқайсысы кемінде екі әріп.',
  },
  en: {
    missing: 'Enter your first and last name.',
    empty: 'What is your name?',
    short: 'The name is too short.',
    long: 'The name is too long.',
    digits: 'A name cannot contain digits.',
    parts: 'Enter your first and last name in full, with a space.',
    letters: 'Use letters only, at least two in each part of the name.',
  },
};

/** Лишние пробелы схлопываются: «  Айсултан   Жакыпов » и «Айсултан Жакыпов» это одно имя. */
export function normalizePersonName(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

export function checkPersonName(input: unknown, language: Language = 'ru'): NameCheck {
  const fail = (problem: Problem): NameCheck => ({ ok: false, reason: REASONS[language][problem] });
  if (typeof input !== 'string') return fail('missing');

  const value = normalizePersonName(input);

  if (value === '') return fail('empty');
  if (value.length < NAME_MIN_LENGTH) return fail('short');
  if (value.length > NAME_MAX_LENGTH) return fail('long');
  if (/\d/.test(value)) return fail('digits');

  const parts = value.split(' ');
  if (parts.length < 2) return fail('parts');
  if (parts.some((part) => part.length < 2 || !PART_ALLOWED.test(part) || !LETTER.test(part))) return fail('letters');

  return { ok: true, value };
}
