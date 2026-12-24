'use client';

/**
 * «Рекомендовать классу» на странице события — для учителей школы.
 *
 * Кнопка открывает окно: кому и короткий комментарий. Классы берутся из
 * самой школы, с числом учеников, так что учитель нажимает на свой класс, а
 * не вписывает его. Класс, который ещё никто не выбрал, можно указать
 * вручную. Ученики увидят событие наверху «Моего пути» с именем учителя.
 * Никому, кроме активного учителя или владельца школы, блок не
 * показывается; проверяет всё равно база.
 */

import { useEffect, useState } from 'react';
import {
  fetchSchoolRecommendations,
  fetchSchoolSummary,
  recommendEvent,
  useMySchool,
  type ClassSummary,
} from '@/lib/supabase/schools';
import { audienceLabel, describeSchoolError, targetLabel } from '@/lib/schools';
import type { Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import { Alert, Button, Skeleton } from '@/components/ui';
import { SelectField, TextArea } from '@/components/ui/fields';
import { ChipChoices } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { ClassPicker, classChosen, type ClassChoice } from './ClassPicker';

const TEXT: Dict<{
  open: string;
  again: string;
  title: string;
  who: string;
  other: string;
  otherHint: string;
  choose: string;
  students: (n: number) => string;
  note: string;
  noteHint: string;
  send: string;
  sendTo: (who: string) => string;
  sent: (who: string) => string;
  seen: string;
}> = {
  ru: {
    open: 'Рекомендовать классу',
    again: 'Рекомендовать ещё',
    title: 'Кому рекомендовать',
    who: 'Кому',
    other: 'Другой класс',
    otherHint: 'Без литеры событие увидит вся параллель.',
    choose: 'Выберите, кому рекомендовать',
    students: (n) => `${n} ${pluralRu(n, 'ученик', 'ученика', 'учеников')}`,
    note: 'Комментарий для учеников',
    noteHint: 'Подойдёт тем, кто ходит на кружок по физике',
    send: 'Рекомендовать',
    sendTo: (who) => `Рекомендовать ${who}`,
    sent: (who) => `Рекомендовано ${who}`,
    seen: 'Ученики увидят событие наверху «Моего пути» с вашим именем.',
  },
  kk: {
    open: 'Сыныпқа ұсыну',
    again: 'Тағы ұсыну',
    title: 'Кімге ұсынасыз',
    who: 'Кімге',
    other: 'Басқа сынып',
    otherHint: 'Литерсіз таңдасаңыз, іс-шараны бүкіл параллель көреді.',
    choose: 'Кімге ұсынатыныңызды таңдаңыз',
    students: (n) => `${n} оқушы`,
    note: 'Оқушыларға пікір',
    noteHint: 'Физика үйірмесіне баратындарға сай келеді',
    send: 'Ұсыну',
    sendTo: (who) => `Ұсыну: ${who}`,
    sent: (who) => `Ұсынылды: ${who}`,
    seen: 'Оқушылар іс-шараны «Менің жолымның» басында сіздің атыңызбен көреді.',
  },
  en: {
    open: 'Recommend to a class',
    again: 'Recommend again',
    title: 'Who to recommend it to',
    who: 'To',
    other: 'Another class',
    otherHint: 'Without a letter, the whole grade will see it.',
    choose: 'Choose who to recommend it to',
    students: (n) => `${n} ${pluralEn(n, 'student', 'students')}`,
    note: 'Note for students',
    noteHint: 'Good for those in the physics club',
    send: 'Recommend',
    sendTo: (who) => `Recommend to ${who}`,
    sent: (who) => `Recommended to ${who}`,
    seen: 'Students will see the event at the top of “My path” with your name.',
  },
};

interface Target {
  grade: number | null;
  letter: string | null;
}

/** В большой школе классов десятки: столько кнопок в окне уже не прочесть, нужен список. */
const MAX_CHIPS = 16;
const OTHER = 'other';

const keyOf = ({ grade, letter }: Target) => (grade == null ? 'school' : `${grade}-${letter ?? ''}`);

/** Вся школа, параллели и классы, где уже есть ученики. */
function targetsOf(classes: ClassSummary[]): (Target & { students: number })[] {
  const total = (rows: ClassSummary[]) => rows.reduce((sum, row) => sum + row.students, 0);
  const grades = [...new Set(classes.flatMap((row) => (row.grade == null ? [] : [row.grade])))].sort((a, b) => a - b);
  return [
    { grade: null, letter: null, students: total(classes) },
    ...grades.flatMap((grade) => {
      const rows = classes.filter((row) => row.grade === grade);
      const lettered = rows.filter((row) => row.classLetter);
      return [
        // Один класс в параллели: отдельная кнопка для параллели значила бы то же самое.
        ...(rows.length > 1 || !lettered.length ? [{ grade, letter: null, students: total(rows) }] : []),
        ...lettered.map((row) => ({ grade, letter: row.classLetter, students: row.students })),
      ];
    }),
  ];
}

export function RecommendToClass({ eventId, title }: { eventId: string; title: string }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { school } = useMySchool();
  const staff = Boolean(school && school.role !== 'student' && school.status === 'active');
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState<ClassSummary[] | undefined>(undefined);
  const [picked, setPicked] = useState('');
  const [other, setOther] = useState<ClassChoice>({ grade: null, letter: null });
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Кому школа это событие уже рекомендовала. */
  const [done, setDone] = useState<Target[]>([]);

  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    void fetchSchoolRecommendations().then((list) => {
      if (!cancelled && list) setDone(list.filter((rec) => rec.eventId === eventId).map((rec) => ({ grade: rec.grade, letter: rec.classLetter })));
    });
    return () => {
      cancelled = true;
    };
  }, [staff, eventId]);

  if (!staff) return null;

  function show() {
    setOpen(true);
    if (classes) return;
    // Не узнали классы: остаются «Вся школа» и «Другой класс», окно работает и так.
    void fetchSchoolSummary().then((list) => setClasses(list ?? []));
  }

  const targets = targetsOf(classes ?? []);
  const options = [
    ...targets.map((target) => ({
      value: keyOf(target),
      label: audienceLabel(target.grade, target.letter, lang),
      ...(target.students ? { count: target.students, countLabel: t.students(target.students) } : {}),
    })),
    { value: OTHER, label: t.other },
  ];
  const target: Target | null =
    picked === OTHER ? (classChosen(other) ? { grade: other.grade, letter: other.letter } : null) : (targets.find((item) => keyOf(item) === picked) ?? null);
  const missing = checked && !picked ? t.choose : null;
  const pick = (value: string) => {
    setPicked(value);
    setChecked(false);
    setError(null);
  };

  async function send() {
    setChecked(true);
    setError(null);
    if (!target) return;
    setBusy(true);
    const result = await recommendEvent(eventId, target.grade, target.letter, note.trim());
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error, lang));
      return;
    }
    setDone((list) => [...list.filter((item) => keyOf(item) !== keyOf(target)), target]);
    setOpen(false);
    setNote('');
    setPicked('');
    setOther({ grade: null, letter: null });
    setChecked(false);
    toast(t.sent(targetLabel(target.grade, target.letter, lang)));
  }

  return (
    <div className="mt-5 border-t border-line pt-5">
      {done.length > 0 && (
        <p className="aj-rise mb-3 flex items-start gap-2 text-[15px] font-semibold leading-snug text-ink">
          <Icon name="check" size={18} strokeWidth={2.4} className="mt-px shrink-0 text-ok" />
          {t.sent(done.map((item) => targetLabel(item.grade, item.letter, lang)).join(', '))}
        </p>
      )}
      <Button variant="secondary" className="w-full" onClick={show}>
        <Icon name="megaphone" size={18} />
        {done.length ? t.again : t.open}
      </Button>
      <p className="mt-2.5 text-[14px] leading-snug text-ink-3">{t.seen}</p>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.title}
        description={title}
        footer={
          <Button size="lg" className="w-full" loading={busy} onClick={() => void send()}>
            {target ? t.sendTo(targetLabel(target.grade, target.letter, lang)) : t.send}
          </Button>
        }
      >
        <div className="space-y-5">
          {!classes ? (
            <Skeleton className="h-[74px] rounded-[18px]" />
          ) : options.length > MAX_CHIPS ? (
            <SelectField
              label={t.who}
              value={picked}
              onChange={pick}
              error={missing}
              placeholder={t.choose}
              options={options.map((option) => ({ value: option.value, label: 'countLabel' in option ? `${option.label}, ${option.countLabel}` : option.label }))}
            />
          ) : (
            <ChipChoices label={t.who} value={picked} onChange={pick} options={options} error={missing} />
          )}
          {picked === OTHER && (
            <div className="aj-rise">
              <ClassPicker value={other} onChange={setOther} checked={checked} />
              <p className="mt-2 text-sm leading-snug text-ink-3">{t.otherHint}</p>
            </div>
          )}
          <TextArea label={t.note} optional value={note} onChange={setNote} maxLength={200} rows={2} placeholder={t.noteHint} />
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Sheet>
    </div>
  );
}
