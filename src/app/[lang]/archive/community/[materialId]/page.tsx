import { pageTitle, sectionMetadata } from '@/lib/pageTitles';
import { createClient } from '@/lib/supabase/server';
import { CommunityMaterialClient } from './CommunityMaterialClient';

type Props = PageProps<'/[lang]/archive/community/[materialId]'>;

export async function generateMetadata({ params }: Props) {
  const metadata = await sectionMetadata('material')({ params });
  const db = await createClient();
  const { data } = await db.from('archive_materials').select('title').eq('id', (await params).materialId).maybeSingle();
  return data?.title ? { ...metadata, title: pageTitle(data.title) } : metadata;
}

export default async function CommunityMaterialPage({ params }: Props) {
  const { materialId } = await params;
  return <CommunityMaterialClient materialId={materialId} />;
}
