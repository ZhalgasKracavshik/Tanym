import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('schoolInvite');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
