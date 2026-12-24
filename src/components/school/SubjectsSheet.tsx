'use client';

/**
 * «Ваши предметы» учителя: по ним главная решает, о каком событии напомнить
 * первым. Хранятся там же, где интересы ученика, поэтому и правило подбора
 * одно (lib/matching).
 */

import { useState } from 'react';
import { InterestPicker } from '@/components/InterestPicker';
import { useProfileSave } from '@/components/profile/useProfileSave';
import { Button } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { useLang, type Dict } from '@/lib/i18n';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{ title: string; text: string; save: string; saved: string }> = {
  ru: {
    title: 'Какие предметы вы ведёте?',
    text: 'Олимпиады и конкурсы по ним встанут первыми. Остальные никуда не пропадут.',
    save: 'Сохранить',
    saved: 'Ваши предметы теперь первые',
  },
  kk: {
    title: 'Қай пәндерді жүргізесіз?',
    text: 'Солар бойынша олимпиадалар мен байқаулар бірінші тұрады. Қалғандары да орнында қалады.',
    save: 'Сақтау',
    saved: 'Енді пәндеріңіз бірінші тұрады',
  },
  en: {
    title: 'What do you teach?',
    text: 'Olympiads and contests in these subjects come first. The rest stay on the list.',
    save: 'Save',
    saved: 'Your subjects now come first',
  },
};

export function SubjectsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile, patchProfile } = useSchoolAuth();
  const { save, busy } = useProfileSave();
  const [value, setValue] = useState<string[]>(profile?.interests ?? []);

  async function submit() {
    const problem = await save({ interests: value }, { background: true });
    if (problem) {
      toast.error(problem);
      return;
    }
    patchProfile({ interests: value });
    if (value.length) toast(t.saved, { icon: 'check' });
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.title}
      description={t.text}
      footer={
        <Button size="lg" className="w-full" loading={busy} onClick={() => void submit()}>
          {t.save}
        </Button>
      }
    >
      <InterestPicker value={value} onChange={setValue} lang={lang} own={false} />
    </Sheet>
  );
}
