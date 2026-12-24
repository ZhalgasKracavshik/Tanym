import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('register', { path: '/register' });

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
