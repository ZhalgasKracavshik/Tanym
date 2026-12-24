/** Разделы настроек: /settings/<id>. Отдельно от клиентских файлов: список читает и сервер. */

import type { Dict } from '@/lib/i18n';
import type { IconName } from '@/components/Icon';
import type { SchoolRole } from '@/lib/roles';

export type SettingsSection = 'notifications' | 'look' | 'family' | 'school' | 'account' | 'security' | 'privacy';

export const SECTION_IDS: SettingsSection[] = ['notifications', 'look', 'family', 'school', 'account', 'security', 'privacy'];

export const SECTION_ICONS: Record<SettingsSection, IconName> = {
  notifications: 'bell',
  look: 'palette',
  family: 'users',
  school: 'school',
  account: 'user',
  security: 'lock',
  privacy: 'shield',
};

/** Сверху то, что меняют часто, ниже то, что настраивают один раз. */
export const SECTION_GROUPS: SettingsSection[][] = [
  ['notifications', 'look', 'family', 'school'],
  ['account', 'security', 'privacy'],
];

/** Семья есть у ученика и родителя, школа у ученика и учителя. */
export function sectionAllowed(id: SettingsSection, role: SchoolRole): boolean {
  if (id === 'family') return role === 'student' || role === 'parent';
  if (id === 'school') return role !== 'parent' && role !== 'center';
  return true;
}

export const SECTION_TEXT: Dict<Record<SettingsSection, { title: string; lead: string }>> = {
  ru: {
    notifications: { title: 'Уведомления', lead: 'Письма только по делу: сроки и новые события.' },
    look: { title: 'Язык и вид', lead: 'Тема оформления и язык интерфейса.' },
    family: { title: 'Семья', lead: 'Связь аккаунтов родителя и ребёнка.' },
    school: { title: 'Школа', lead: '' },
    account: { title: 'Аккаунт', lead: 'Почта, роль и данные профиля.' },
    security: { title: 'Безопасность', lead: 'Пароль и вход на других устройствах.' },
    privacy: { title: 'Приватность', lead: 'Кто и что видит.' },
  },
  kk: {
    notifications: { title: 'Хабарландырулар', lead: 'Тек қажетті хаттар: мерзімдер мен жаңа іс-шаралар.' },
    look: { title: 'Тіл және көрініс', lead: 'Безендіру тақырыбы және интерфейс тілі.' },
    family: { title: 'Отбасы', lead: 'Ата-ана мен баланың аккаунттарын байланыстыру.' },
    school: { title: 'Мектеп', lead: '' },
    account: { title: 'Аккаунт', lead: 'Пошта, рөл және профиль деректері.' },
    security: { title: 'Қауіпсіздік', lead: 'Құпия сөз және басқа құрылғылардан шығу.' },
    privacy: { title: 'Құпиялылық', lead: 'Кім нені көреді.' },
  },
  en: {
    notifications: { title: 'Notifications', lead: 'Only useful emails: deadlines and new events.' },
    look: { title: 'Language and look', lead: 'Theme and interface language.' },
    family: { title: 'Family', lead: 'Link a parent account with a student account.' },
    school: { title: 'School', lead: '' },
    account: { title: 'Account', lead: 'Email, role and profile details.' },
    security: { title: 'Security', lead: 'Your password and other devices.' },
    privacy: { title: 'Privacy', lead: 'Who can see what.' },
  },
};
