import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';
import { SettingsShell } from './SettingsShell';

export const generateMetadata = sectionMetadata('settings');

/** Меню разделов общее: при переходе между ними меняется только содержимое. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsShell>{children}</SettingsShell>;
}
