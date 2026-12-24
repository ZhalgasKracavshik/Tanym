import type { ReactNode } from 'react';
import { pageTitle, sectionMetadata } from '@/lib/pageTitles';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/uuid';

export async function generateMetadata({ params }: LayoutProps<'/[lang]/marketplace/[id]'>) {
  const metadata = await sectionMetadata('listing')({ params });
  const { id } = await params;
  if (!isUuid(id)) return metadata;
  const db = await createClient();
  const { data } = await db.from('published_listings').select('title').eq('id', id).maybeSingle();
  return data?.title ? { ...metadata, title: pageTitle(data.title) } : metadata;
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
