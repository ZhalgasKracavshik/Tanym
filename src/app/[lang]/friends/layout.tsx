import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('friends');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
