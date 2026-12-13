import { CommunityMaterialClient } from './CommunityMaterialClient';

export default async function CommunityMaterialPage({ params }: PageProps<'/[lang]/archive/community/[materialId]'>) {
  const { materialId } = await params;
  return <CommunityMaterialClient materialId={materialId} />;
}
