'use client';

/**
 * Коды ошибок создания профиля → текст для человека.
 *
 * Сервер отвечает устойчивыми кодами (см. POST /api/profile), а показывать
 * человеку сырой код или текст Postgres нельзя: это выглядит как поломка
 * сайта и ничего не объясняет.
 */

const MESSAGES: Record<string, string> = {
  invite_invalid: 'Код не подошёл: он неверный, уже использован или прошло больше суток. Попросите у ребёнка новый в его профиле.',
  invite_own: 'Это ваш собственный код — его нужно отдать родителю.',
  parents_only: 'Этот аккаунт уже ученический. Родителю нужен отдельный аккаунт со своей почтой.',
  invalid_role: 'Выберите, кто вы: ученик или родитель.',
  not_authenticated: 'Сессия истекла — войдите заново.',
  network_error: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
  profile_create_failed: 'Не удалось создать профиль. Попробуйте ещё раз через минуту.',
};

export function describeRoleError(error?: string): string {
  if (!error) return MESSAGES.profile_create_failed;
  if (MESSAGES[error]) return MESSAGES[error];
  if (/row-level security|violates|constraint|permission/i.test(error)) return MESSAGES.profile_create_failed;
  return error;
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
