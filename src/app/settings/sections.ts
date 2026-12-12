/** Адреса разделов настроек: /settings/<id>. Отдельно от клиентского SettingsView — их читает и сервер. */
export type SettingsSection = 'account' | 'security' | 'notifications' | 'look' | 'family' | 'school' | 'privacy';

export const SECTION_IDS: SettingsSection[] = ['account', 'security', 'notifications', 'look', 'family', 'school', 'privacy'];
