'use client';

/**
 * Учителя школы, видит только владелец: заявки, список, автоподтверждение.
 *
 * Заявка ждёт человека, поэтому она отдельным блоком под визиткой, а не
 * первой строкой длинного списка. Отказ и удаление спрашивают ещё раз:
 * после них учителю снова нужна ссылка.
 */

import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useState, type Ref } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { motion } from '@/components/motion';
import { Button, IconButton, Skeleton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { SwitchRow } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { dateFormat } from '@/lib/dateFormat';
import { useLang, type Dict } from '@/lib/i18n';
import { describeSchoolError } from '@/lib/schools';
import { fetchSchoolTeachers, reviewSchoolTeacher, setSchoolTrust, type MySchool, type SchoolTeacher } from '@/lib/supabase/schools';

const TEXT: Dict<{
  requests: string;
  requested: (date: string) => string;
  approve: string;
  decline: string;
  approved: (name: string) => string;
  declined: string;
  declineTitle: string;
  declineText: (name: string) => string;
  title: string;
  owner: string;
  since: (date: string) => string;
  alone: string;
  remove: string;
  removed: string;
  removeTitle: string;
  removeText: (name: string) => string;
  trust: string;
  trustHint: string;
}> = {
  ru: {
    requests: 'Хотят присоединиться',
    requested: (date) => `Заявка учителя, ${date}`,
    approve: 'Подтвердить',
    decline: 'Отклонить',
    approved: (name) => `${name} теперь в школе`,
    declined: 'Заявка отклонена',
    declineTitle: 'Отклонить заявку?',
    declineText: (name) => `${name}: чтобы попросить снова, понадобится ещё раз открыть учительскую ссылку.`,
    title: 'Учителя',
    owner: 'Владелец школы',
    since: (date) => `в школе с ${date}`,
    alone: 'Пока здесь только вы. Отправьте коллегам учительскую ссылку.',
    remove: 'Убрать из школы',
    removed: 'Учитель больше не в школе',
    removeTitle: 'Убрать учителя из школы?',
    removeText: (name) => `${name}: сводка и рекомендации станут недоступны. Вернуться можно по учительской ссылке.`,
    trust: 'Подтверждать автоматически',
    trustHint: 'Если ссылка есть только у учителей вашей школы.',
  },
  kk: {
    requests: 'Қосылғысы келеді',
    requested: (date) => `Мұғалім өтінімі, ${date}`,
    approve: 'Растау',
    decline: 'Қабылдамау',
    approved: (name) => `${name} енді мектепте`,
    declined: 'Өтінім қабылданбады',
    declineTitle: 'Өтінімді қабылдамау керек пе?',
    declineText: (name) => `${name}: қайта сұрау үшін мұғалімдерге арналған сілтемені тағы ашу керек болады.`,
    title: 'Мұғалімдер',
    owner: 'Мектеп иесі',
    since: (date) => `мектепке қосылған күні: ${date}`,
    alone: 'Әзірге мұнда тек сіз. Әріптестеріңізге мұғалімдерге арналған сілтемені жіберіңіз.',
    remove: 'Мектептен шығару',
    removed: 'Мұғалім енді мектепте емес',
    removeTitle: 'Мұғалімді мектептен шығару керек пе?',
    removeText: (name) => `${name}: жиынтық пен ұсыныстар қолжетімсіз болады. Мұғалімдерге арналған сілтемемен қайта кіруге болады.`,
    trust: 'Автоматты түрде растау',
    trustHint: 'Сілтеме тек мектебіңіздің мұғалімдерінде болса.',
  },
  en: {
    requests: 'Want to join',
    requested: (date) => `Teacher request, ${date}`,
    approve: 'Confirm',
    decline: 'Decline',
    approved: (name) => `${name} is now in the school`,
    declined: 'Request declined',
    declineTitle: 'Decline this request?',
    declineText: (name) => `${name}: to ask again they will need to open the teacher link once more.`,
    title: 'Teachers',
    owner: 'School owner',
    since: (date) => `in the school since ${date}`,
    alone: 'Only you are here so far. Send the teacher link to your colleagues.',
    remove: 'Remove from the school',
    removed: 'The teacher is no longer in the school',
    removeTitle: 'Remove this teacher from the school?',
    removeText: (name) => `${name}: the summary and recommendations will no longer be available to them. They can come back with the teacher link.`,
    trust: 'Confirm automatically',
    trustHint: 'If only teachers of your school have the link.',
  },
};

export interface TeachersState {
  /** undefined — грузим, null — не получилось. */
  list: SchoolTeacher[] | null | undefined;
  busy: { id: string; approve: boolean } | null;
  review: (teacher: SchoolTeacher, approve: boolean) => Promise<boolean>;
  retry: () => void;
}

/** Список учителей для владельца. Меняется сразу, школа перечитывается следом. */
export function useSchoolTeachers(enabled: boolean, onChange: () => void): TeachersState {
  const lang = useLang();
  const [list, setList] = useState<SchoolTeacher[] | null | undefined>(undefined);
  const [busy, setBusy] = useState<TeachersState['busy']>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchSchoolTeachers().then((rows) => {
      if (!cancelled) setList(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, tick]);

  async function review(teacher: SchoolTeacher, approve: boolean) {
    setBusy({ id: teacher.userId, approve });
    const result = await reviewSchoolTeacher(teacher.userId, approve);
    setBusy(null);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return false;
    }
    setList((rows) =>
      rows?.flatMap((row): SchoolTeacher[] => (row.userId !== teacher.userId ? [row] : approve ? [{ ...row, status: 'active' }] : [])),
    );
    onChange();
    return true;
  }

  const retry = useCallback(() => {
    setList(undefined);
    setTick((value) => value + 1);
  }, []);
  return { list, busy, review, retry };
}

const useDay = () => {
  const lang = useLang();
  const format = dateFormat(lang, { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' });
  return (iso: string) => format.format(new Date(iso));
};

/** Строка уезжает на месте, соседние подтягиваются. */
function Leaving({ ref, className = '', children }: { ref?: Ref<HTMLLIElement>; className?: string; children: React.ReactNode }) {
  return (
    <motion.li ref={ref} layout exit={{ opacity: 0, scale: 0.94 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }} className={`min-w-0 ${className}`}>
      {children}
    </motion.li>
  );
}

/** Заявки учителей. Нет заявок, нет и блока. */
export function SchoolRequests({ teachers }: { teachers: TeachersState }) {
  const t = TEXT[useLang()];
  const day = useDay();
  const pending = teachers.list?.filter((teacher) => teacher.status === 'pending') ?? [];
  if (pending.length === 0) return null;

  async function decline(teacher: SchoolTeacher) {
    if (!(await confirmAction({ title: t.declineTitle, text: t.declineText(teacher.name), confirm: t.decline, tone: 'danger', icon: 'userX' }))) return;
    if (await teachers.review(teacher, false)) toast(t.declined);
  }

  return (
    <section className="aj-rise rounded-[28px] bg-gold-soft p-3 pt-4 sm:p-4 sm:pt-5">
      <h2 className="flex items-center gap-2 px-2 text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
        {t.requests}
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-[13px] font-extrabold tabular-nums tracking-normal text-[#3a2500]">{pending.length}</span>
      </h2>
      <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
        <AnimatePresence initial={false} mode="popLayout">
          {pending.map((teacher) => {
            const busy = teachers.busy?.id === teacher.userId;
            return (
              <Leaving key={teacher.userId} className="flex flex-col gap-3 rounded-[20px] bg-surface p-3 xl:flex-row xl:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={teacher.name} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{teacher.name}</span>
                    <span className="block truncate text-[13.5px] text-ink-3">{t.requested(day(teacher.joinedAt))}</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 xl:flex">
                  <Button
                    variant="soft"
                    loading={busy && teachers.busy?.approve}
                    disabled={busy}
                    onClick={() =>
                      void teachers.review(teacher, true).then((ok) => {
                        if (ok) toast(t.approved(teacher.name), { icon: 'userCheck' });
                      })
                    }
                  >
                    {t.approve}
                  </Button>
                  <Button variant="secondary" loading={busy && !teachers.busy?.approve} disabled={busy} onClick={() => void decline(teacher)}>
                    {t.decline}
                  </Button>
                </div>
              </Leaving>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}

export function SchoolTeachers({ school, teachers, className = '' }: { school: MySchool; teachers: TeachersState; className?: string }) {
  const lang = useLang();
  const t = TEXT[lang];
  const day = useDay();
  const [trust, setTrust] = useState(school.trustTeacherLink);
  const active = teachers.list?.filter((teacher) => teacher.status === 'active');

  async function changeTrust(next: boolean) {
    setTrust(next);
    const result = await setSchoolTrust(next);
    if (result.ok) return;
    setTrust(!next);
    toast.error(describeSchoolError(result.error, lang));
  }

  async function remove(teacher: SchoolTeacher) {
    if (!(await confirmAction({ title: t.removeTitle, text: t.removeText(teacher.name), confirm: t.remove, tone: 'danger', icon: 'userX' }))) return;
    if (await teachers.review(teacher, false)) toast(t.removed);
  }

  if (teachers.list === null) return <LoadFailed onRetry={teachers.retry} />;

  return (
    <section className={`rounded-[28px] bg-surface p-5 sm:p-6 ${className}`}>
      <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
        {t.title}
        {active && active.length > 0 && <span className="ml-2 font-bold text-ink-3">{active.length}</span>}
      </h2>
      {!active ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : (
        <ul className="-mx-2 mt-2">
          <AnimatePresence initial={false} mode="popLayout">
            {active.map((teacher) => (
              <Leaving key={teacher.userId} className="flex items-center gap-3 rounded-[18px] p-2">
                <Avatar name={teacher.name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold leading-snug text-ink">{teacher.name}</span>
                  <span className="block truncate text-[13.5px] text-ink-3">{teacher.role === 'owner' ? t.owner : t.since(day(teacher.joinedAt))}</span>
                </span>
                {teacher.role === 'owner' ? (
                  <Icon name="crown" size={19} className="mr-3 shrink-0 text-gold-ink" />
                ) : (
                  <IconButton
                    icon="userX"
                    label={`${t.remove}: ${teacher.name}`}
                    data-tip={t.remove}
                    data-tip-align="end"
                    tone="danger"
                    disabled={teachers.busy?.id === teacher.userId}
                    onClick={() => void remove(teacher)}
                  />
                )}
              </Leaving>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {active?.length === 1 && <p className="mt-1 text-pretty text-sm leading-snug text-ink-3">{t.alone}</p>}
      <SwitchRow icon="shieldCheck" checked={trust} onChange={(next) => void changeTrust(next)} label={t.trust} hint={t.trustHint} className="mt-3" />
    </section>
  );
}
