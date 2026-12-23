import type { ReactNode } from 'react';
import { SettingsShell } from './SettingsShell';

/** Меню разделов общее: при переходе между ними меняется только содержимое. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsShell>{children}</SettingsShell>;
}
