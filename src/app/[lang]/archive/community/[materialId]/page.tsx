import { pageTitle, sectionMetadata } from '@/lib/pageTitles';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/uuid';
import { CommunityMaterialClient } from './CommunityMaterialClient';

type Props = PageProps<'/[lang]/archive/community/[materialId]'>;

export async function generateMetadata({ params }: Props) {
  const metadata = await sectionMetadata('material')({ params });
  const { materialId } = await params;
  if (!isUuid(materialId)) return metadata;
  const db = await createClient();
  const { data } = await db.from('archive_materials').select('title').eq('id', materialId).maybeSingle();
  return data?.title ? { ...metadata, title: pageTitle(data.title) } : metadata;
}

export default async function CommunityMaterialPage({ params }: Props) {
  const { materialId } = await params;
  return <CommunityMaterialClient materialId={materialId} />;
}
