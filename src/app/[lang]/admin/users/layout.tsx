import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('people');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
