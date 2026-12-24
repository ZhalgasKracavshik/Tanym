import { getMaterial } from '@/data/archive';
import { pageTitle, sectionMetadata } from '@/lib/pageTitles';
import { MaterialClient } from './MaterialClient';

type Props = PageProps<'/[lang]/archive/[materialId]'>;

export async function generateMetadata({ params }: Props) {
  const material = getMaterial((await params).materialId);
  const metadata = await sectionMetadata('material')({ params });
  return material ? { ...metadata, title: pageTitle(material.title) } : metadata;
}

export default async function MaterialPage({ params }: Props) {
  const { materialId } = await params;
  return <MaterialClient materialId={materialId} />;
}
