import { isAiConfigured } from '@/lib/ai/gemini';
import { NewMaterial } from './NewMaterial';

/** Сервер знает, включена ли модель: от этого зависит, что форма обещает учителю. */
export default function NewArchiveMaterialPage() {
  return <NewMaterial canExtract={isAiConfigured()} />;
}
