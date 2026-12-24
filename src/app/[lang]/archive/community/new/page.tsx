import { isAiConfigured } from '@/lib/ai/gemini';
import { sectionMetadata } from '@/lib/pageTitles';
import { NewMaterial } from './NewMaterial';

export const generateMetadata = sectionMetadata('newMaterial');

/** Сервер знает, включена ли модель: от этого зависит, что форма обещает учителю. */
export default function NewArchiveMaterialPage() {
  return <NewMaterial canExtract={isAiConfigured()} />;
}
