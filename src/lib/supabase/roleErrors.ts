'use client';

/**
 * Коды ошибок создания профиля → текст для человека.
 *
 * Сервер отвечает устойчивыми кодами (см. POST /api/profile). Незнакомый
 * код или текст базы человеку не показываем: он ничего не объясняет.
 */

import type { Dict, Language } from '@/lib/i18n';

const MESSAGES: Dict<Record<string, string>> = {
  ru: {
    invite_invalid: 'Код не подошёл: он неверный, уже использован или прошло больше суток. Попросите у ребёнка новый в его профиле.',
    invite_own: 'Это ваш собственный код, его нужно отдать родителю.',
    parents_only: 'Этот аккаунт уже ученический. Родителю нужен отдельный аккаунт со своей почтой.',
    invalid_role: 'Выберите, кто вы: ученик или родитель.',
    not_authenticated: 'Время входа истекло. Войдите заново.',
    network_error: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
    profile_create_failed: 'Не удалось создать профиль. Попробуйте ещё раз через минуту.',
  },
  kk: {
    invite_invalid: 'Код жарамады: ол қате, қолданылған немесе бір тәуліктен асып кеткен. Балаңыздан профиліндегі жаңа кодты сұраңыз.',
    invite_own: 'Бұл сіздің өз кодыңыз, оны ата-анаңызға беру керек.',
    parents_only: 'Бұл аккаунт оқушынікі. Ата-анаға өз поштасымен бөлек аккаунт керек.',
    invalid_role: 'Кім екеніңізді таңдаңыз: оқушы немесе ата-ана.',
    not_authenticated: 'Кіру уақыты аяқталды. Қайта кіріңіз.',
    network_error: 'Сервермен байланыс жоқ. Интернетті тексеріп, қайталап көріңіз.',
    profile_create_failed: 'Профиль құрылмады. Бір минуттан кейін қайталап көріңіз.',
  },
  en: {
    invite_invalid: 'This code does not work: it is wrong, already used or older than a day. Ask your child for a new one from their profile.',
    invite_own: 'This is your own code. Give it to your parent.',
    parents_only: 'This is already a student account. A parent needs a separate account with their own email.',
    invalid_role: 'Choose who you are: a student or a parent.',
    not_authenticated: 'Your session has expired. Log in again.',
    network_error: 'No connection to the server. Check your internet and try again.',
    profile_create_failed: 'Could not create the profile. Try again in a minute.',
  },
};

export function describeRoleError(error: string | undefined, language: Language): string {
  return (error && MESSAGES[language][error]) || MESSAGES[language].profile_create_failed;
}

/** Код родителя, отложенный перед входом через Google: метаданные туда не передать. */
export const PENDING_PARENT_CODE_KEY = 'pending-parent-code';

export function readPendingParentCode(): string {
  try {
    return window.localStorage.getItem(PENDING_PARENT_CODE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writePendingParentCode(code: string | null) {
  try {
    if (code) window.localStorage.setItem(PENDING_PARENT_CODE_KEY, code);
    else window.localStorage.removeItem(PENDING_PARENT_CODE_KEY);
  } catch {
    // Приватный режим: код спросим ещё раз на экране создания профиля.
  }
}

/** Код родителя: 8 символов, буквы и цифры. Пробелы и дефисы при вводе прощаем. */
export function normalizeParentCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}
