'use client';

/**
 * «Рекомендовать классу» — для учителей школы.
 *
 * Окно спрашивает, кому, и короткий комментарий. Классы берутся из самой
 * школы, с числом учеников и только те, которым событие подходит: учитель
 * нажимает на свой класс, а не вписывает его. Любой другой класс можно
 * указать вручную. Ученики увидят событие наверху «Моего пути» с именем
 * учителя.
 *
 * Окно открывают страница события и главная учителя. Никому, кроме активного
 * учителя или владельца школы, кнопка не показывается; проверяет всё равно база.
 */

import { useEffect, useState } from 'react';
import {
  fetchSchoolRecommendations,
  fetchSchoolSummary,
  recommendEvent,
  useMySchool,
  type ClassSummary,
} from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { audienceLabel, describeSchoolError, targetLabel } from '@/lib/schools';
import type { SchoolEvent } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import { fitsGrade } from '@/lib/matching';
import { pluralEn, pluralRu } from '@/lib/plural';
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
  /** База принимает не больше 50 рекомендаций в сутки от одного учителя. */
  tooMany: string;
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
    tooMany: 'За сутки можно отправить 50 рекомендаций. Продолжить получится завтра.',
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
    tooMany: 'Бір тәулікте 50 ұсыныс жіберуге болады. Ертең жалғастыра аласыз.',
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
    tooMany: 'You can send 50 recommendations a day. You can continue tomorrow.',
  },
};

/** Кому рекомендуют: вся школа, параллель или один класс. */
export interface Target {
  grade: number | null;
  letter: string | null;
}

type Subject = Pick<SchoolEvent, 'id' | 'title' | 'grades'>;

/** В большой школе классов десятки: столько кнопок в окне уже не прочесть, нужен список. */
const MAX_CHIPS = 16;
const OTHER = 'other';

const keyOf = ({ grade, letter }: Target) => (grade == null ? 'school' : `${grade}-${letter ?? ''}`);

/** Вся школа, параллели и классы, где уже есть ученики и куда событие подходит. */
function targetsOf(classes: ClassSummary[], event: Subject): (Target & { students: number })[] {
  const total = (rows: ClassSummary[]) => rows.reduce((sum, row) => sum + row.students, 0);
  const fits = classes.flatMap((row) => (row.grade != null && fitsGrade(event as SchoolEvent, row.grade) ? [row.grade] : []));
  return [
    { grade: null, letter: null, students: total(classes) },
    ...[...new Set(fits)]
      .sort((a, b) => a - b)
      .flatMap((grade) => {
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

/** Окно «Кому рекомендовать». Для нового события нужен новый key: выбор и комментарий свои. */
export function RecommendSheet({
  event,
  classes: known,
  open,
  onClose,
  onSent,
}: {
  event: Subject;
  /** Классы, если страница их уже загрузила. Иначе окно спросит само. */
  classes?: ClassSummary[];
  open: boolean;
  onClose: () => void;
  onSent: (target: Target) => void;
}) {
  const lang = useLang();
  const t = TEXT[lang];
  const [asked, setAsked] = useState<ClassSummary[] | undefined>(undefined);
  const [picked, setPicked] = useState('');
  const [other, setOther] = useState<ClassChoice>({ grade: null, letter: null });
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const classes = known ?? asked;

  useEffect(() => {
    if (!open || classes) return;
    let cancelled = false;
    // Не узнали классы: остаются «Вся школа» и «Другой класс», окно работает и так.
    void fetchSchoolSummary().then((list) => {
      if (!cancelled) setAsked(list ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [open, classes]);

  const targets = targetsOf(classes ?? [], event);
  // Подходит один класс: он уже выбран.
  const chosen = picked || (targets.length === 2 ? keyOf(targets[1]) : '');
  const options = [
    ...targets.map((target) => ({
      value: keyOf(target),
      label: audienceLabel(target.grade, target.letter, lang),
      ...(target.students ? { count: target.students, countLabel: t.students(target.students) } : {}),
    })),
    { value: OTHER, label: t.other },
  ];
  const target: Target | null =
    chosen === OTHER ? (classChosen(other) ? { grade: other.grade, letter: other.letter } : null) : (targets.find((item) => keyOf(item) === chosen) ?? null);
  const missing = checked && !chosen ? t.choose : null;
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
    const result = await recommendEvent(event.id, target.grade, target.letter, note.trim());
    setBusy(false);
    if (!result.ok) {
      setError(result.error.includes('rate_limited') ? t.tooMany : describeSchoolError(result.error, lang));
      return;
    }
    setNote('');
    setPicked('');
    setOther({ grade: null, letter: null });
    setChecked(false);
    toast(t.sent(targetLabel(target.grade, target.letter, lang)));
    onSent(target);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.title}
      description={event.title}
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
            value={chosen}
            onChange={pick}
            error={missing}
            placeholder={t.choose}
            options={options.map((option) => ({ value: option.value, label: 'countLabel' in option ? `${option.label}, ${option.countLabel}` : option.label }))}
          />
        ) : (
          <ChipChoices label={t.who} value={chosen} onChange={pick} options={options} error={missing} />
        )}
        {chosen === OTHER && (
          <div className="aj-rise">
            <ClassPicker value={other} onChange={setOther} checked={checked} />
            <p className="mt-2 text-sm leading-snug text-ink-3">{t.otherHint}</p>
          </div>
        )}
        <TextArea label={t.note} optional value={note} onChange={setNote} maxLength={200} rows={2} placeholder={t.noteHint} />
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Sheet>
  );
}

/** Рекомендации одного события: страница сама решает, где стоят кнопки. */
export function useRecommendToClass(event: Subject, running: boolean) {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const adult = Boolean(profile && profile.role !== 'student' && profile.role !== 'parent');
  const { school } = useMySchool(adult && running);
  const can = Boolean(school && school.role !== 'student' && school.status === 'active');
  const [open, setOpen] = useState(false);
  /** Кому школа это событие уже рекомендовала. */
  const [done, setDone] = useState<Target[]>([]);

  useEffect(() => {
    if (!can) return;
    let cancelled = false;
    void fetchSchoolRecommendations().then((list) => {
      if (!cancelled && list) setDone(list.filter((rec) => rec.eventId === event.id).map((rec) => ({ grade: rec.grade, letter: rec.classLetter })));
    });
    return () => {
      cancelled = true;
    };
  }, [can, event.id]);

  return {
    can,
    /** Учитель без школы: рекомендовать пока некому. */
    alone: running && profile?.role === 'teacher' && school === null,
    ask: () => setOpen(true),
    label: done.length ? t.again : t.open,
    short: t.send,
    hint: t.seen,
    /** «Рекомендовано 9 А, 10 Б». */
    sent: done.length ? t.sent(done.map((item) => targetLabel(item.grade, item.letter, lang)).join(', ')) : null,
    sheet: can && (
      <RecommendSheet
        event={event}
        open={open}
        onClose={() => setOpen(false)}
        onSent={(target) => setDone((list) => [...list.filter((item) => keyOf(item) !== keyOf(target)), target])}
      />
    ),
  };
}
