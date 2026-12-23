'use client';

/**
 * «Рекомендовать классу» на странице события — для учителей школы.
 *
 * Кнопка открывает окно: кому (вся школа, параллель или класс) и короткий
 * комментарий. Ученики увидят событие наверху «Моего пути» с именем
 * учителя. Никому, кроме активного учителя или владельца школы, блок не
 * показывается; проверяет всё равно база.
 */

import { useState } from 'react';
import { recommendEvent, useMySchool } from '@/lib/supabase/schools';
import { describeSchoolError, normalizeClassLetter, SCHOOL_GRADES, targetLabel } from '@/lib/schools';
import type { Dict } from '@/lib/i18n';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import { Alert, Button } from '@/components/ui';
import { FieldShell, SelectField, TextArea, TextField } from '@/components/ui/fields';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';

type Scope = 'school' | 'grade' | 'class';

const TEXT: Dict<{
  open: string;
  again: string;
  title: string;
  who: string;
  scopes: Record<Scope, string>;
  grade: string;
  gradeOption: (n: number) => string;
  letter: string;
  letterHint: string;
  note: string;
  noteHint: string;
  send: string;
  sent: (who: string) => string;
  seen: string;
}> = {
  ru: {
    open: 'Рекомендовать классу',
    again: 'Рекомендовать ещё',
    title: 'Кому рекомендовать',
    who: 'Кому',
    scopes: { school: 'Вся школа', grade: 'Параллель', class: 'Один класс' },
    grade: 'Класс',
    gradeOption: (n) => `${n} класс`,
    letter: 'Буква',
    letterHint: 'Б',
    note: 'Комментарий для учеников',
    noteHint: 'Подойдёт тем, кто ходит на кружок по физике',
    send: 'Рекомендовать',
    sent: (who) => `Рекомендовано ${who}`,
    seen: 'Ученики увидят событие наверху «Моего пути» с вашим именем.',
  },
  kk: {
    open: 'Сыныпқа ұсыну',
    again: 'Тағы ұсыну',
    title: 'Кімге ұсынасыз',
    who: 'Кімге',
    scopes: { school: 'Бүкіл мектеп', grade: 'Параллель', class: 'Бір сынып' },
    grade: 'Сынып',
    gradeOption: (n) => `${n}-сынып`,
    letter: 'Әріп',
    letterHint: 'Ә',
    note: 'Оқушыларға пікір',
    noteHint: 'Физика үйірмесіне баратындарға сай келеді',
    send: 'Ұсыну',
    sent: (who) => `Ұсынылды: ${who}`,
    seen: 'Оқушылар іс-шараны «Менің жолымның» басында сіздің атыңызбен көреді.',
  },
  en: {
    open: 'Recommend to a class',
    again: 'Recommend again',
    title: 'Who to recommend it to',
    who: 'To',
    scopes: { school: 'Whole school', grade: 'A grade', class: 'One class' },
    grade: 'Grade',
    gradeOption: (n) => `Grade ${n}`,
    letter: 'Letter',
    letterHint: 'B',
    note: 'Note for students',
    noteHint: 'Good for those in the physics club',
    send: 'Recommend',
    sent: (who) => `Recommended ${who}`,
    seen: 'Students will see the event at the top of “My path” with your name.',
  },
};

export function RecommendToClass({ eventId, title }: { eventId: string; title: string }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { school } = useMySchool();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<Scope>('grade');
  const [grade, setGrade] = useState<number>(9);
  const [letter, setLetter] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [letterError, setLetterError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!school || school.role === 'student' || school.status !== 'active') return null;

  async function send() {
    setError(null);
    const cleanLetter = scope === 'class' ? normalizeClassLetter(letter) : null;
    if (scope === 'class' && !cleanLetter) {
      setLetterError(describeSchoolError('bad_letter', lang));
      return;
    }
    const targetGrade = scope === 'school' ? null : grade;
    setBusy(true);
    const result = await recommendEvent(eventId, targetGrade, cleanLetter ?? null, note.trim());
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error, lang));
      return;
    }
    const label = t.sent(targetLabel(targetGrade, cleanLetter ?? null, lang));
    setDone(label);
    setOpen(false);
    setNote('');
    toast(label);
  }

  return (
    <div className="mt-5 border-t border-line pt-5">
      {done && (
        <p className="aj-rise mb-3 flex items-start gap-2 text-[15px] font-semibold leading-snug text-ink">
          <Icon name="check" size={18} strokeWidth={2.4} className="mt-px text-ok" />
          {done}
        </p>
      )}
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        <Icon name="megaphone" size={18} />
        {done ? t.again : t.open}
      </Button>
      <p className="mt-2.5 text-[14px] leading-snug text-ink-3">{t.seen}</p>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.title}
        description={title}
        footer={
          <Button size="lg" className="w-full" loading={busy} onClick={() => void send()}>
            {t.send}
          </Button>
        }
      >
        <div className="space-y-5">
          <FieldShell id="recommend-scope" label={t.who} group>
            <Segmented
              fill
              label={t.who}
              value={scope}
              onChange={setScope}
              options={(['school', 'grade', 'class'] as const).map((value) => ({ value, label: t.scopes[value] }))}
              className="[&_button]:px-1"
            />
          </FieldShell>
          {scope !== 'school' && (
            <div className={`aj-rise grid gap-3 ${scope === 'class' ? 'grid-cols-[1.4fr_1fr]' : ''}`}>
              <SelectField
                label={t.grade}
                value={String(grade)}
                onChange={(value) => setGrade(Number(value))}
                options={SCHOOL_GRADES.map((value) => ({ value: String(value), label: t.gradeOption(value) }))}
              />
              {scope === 'class' && (
                <TextField
                  label={t.letter}
                  value={letter}
                  onChange={(value) => {
                    setLetter(value.toLocaleUpperCase());
                    setLetterError(null);
                  }}
                  error={letterError}
                  maxLength={2}
                  placeholder={t.letterHint}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
              )}
            </div>
          )}
          <TextArea label={t.note} optional value={note} onChange={setNote} maxLength={200} rows={2} placeholder={t.noteHint} />
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Sheet>
    </div>
  );
}
