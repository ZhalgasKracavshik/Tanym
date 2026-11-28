/**
 * Роли — как в Ulagat, без школьных (миграция roles_like_ulagat):
 *
 * - student   — при регистрации;
 * - parent    — по одноразовому коду от ребёнка, видит его сохранённые события;
 * - teacher   — назначает админ;
 * - moderator — модерирует события, объявления и материалы, работает с 2FA;
 * - admin     — всё, включая роли;
 * - center    — осталась только ради старых строк, назначить нельзя.
 */

export type SchoolRole = 'student' | 'parent' | 'teacher' | 'moderator' | 'admin' | 'center';

/** Роли, которые админ раздаёт на странице пользователей. */
export const ASSIGNABLE_ROLES = ['student', 'teacher', 'moderator', 'admin'] as const;

/** Модерация: админ и модератор. В базе это public.is_staff(). */
export function isStaff(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'moderator';
}

/** Публиковать события и объявления (свои — на модерацию) могут участники, а не родители. */
export function canPropose(role: string | null | undefined): boolean {
  return role === 'student' || role === 'teacher' || isStaff(role);
}

export const ROLE_LABELS: Record<SchoolRole, { ru: string; kk: string; en: string }> = {
  student: { ru: 'Ученик', kk: 'Оқушы', en: 'Student' },
  parent: { ru: 'Родитель', kk: 'Ата-ана', en: 'Parent' },
  teacher: { ru: 'Учитель', kk: 'Мұғалім', en: 'Teacher' },
  moderator: { ru: 'Модератор', kk: 'Модератор', en: 'Moderator' },
  admin: { ru: 'Админ', kk: 'Әкімші', en: 'Admin' },
  center: { ru: 'Центр', kk: 'Орталық', en: 'Center' },
};
