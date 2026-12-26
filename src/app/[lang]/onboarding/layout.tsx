import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('onboarding');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
