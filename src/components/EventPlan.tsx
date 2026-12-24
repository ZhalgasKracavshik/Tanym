'use client';

/**
 * «План до старта» на экране: раздел страницы события, шторка с выбором дней
 * и карточка «Шаг на сегодня» для «Моего пути».
 *
 * Даты считает lib/eventPlan.ts, хранит lib/supabase/plans.ts. Шаг «Отправь
 * заявку» — это и есть статус события «Заявка»: отметил в одном месте,
 * изменилось в обоих.
 */

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { celebrate } from '@/lib/celebrate';
import { almatyDateIso } from '@/lib/date';
import { dateFormat } from '@/lib/dateFormat';
import { buildPlan, nextStep, pickNext, planActive, type PlanStep, type StepId, type StepKind } from '@/lib/eventPlan';
import type { SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import type { Dict, Language } from '@/lib/i18n';
import { ENTER } from '@/lib/motion-config';
import Link from '@/lib/navigation';
import { PUSH_CONFIGURED } from '@/lib/push';
import { hasQuickCheck } from '@/lib/quickCheck';
import { normalizeSocialUrl } from '@/lib/social';
import type { SaveStatus } from '@/lib/supabase/events';
import type { Plans } from '@/lib/supabase/plans';
import { glue } from '@/lib/typo';
import { DETAIL_H2 } from './DetailParts';
import { Icon, type IconName } from './Icon';
import { SuccessCheck } from './motion';
import { Button, ButtonLink } from './ui';
import { FieldShell } from './ui/fields';
import { Sheet } from './ui/Sheet';

const STEP_ICON: Record<StepKind, IconName> = { read: 'file', collect: 'clipboard', apply: 'send', practice: 'target', ready: 'clock' };

const TEXT: Dict<{
  title: string;
  lead: string;
  make: string;
  edit: string;
  days: string;
  daysHint: string;
  save: string;
  remove: string;
  today: string;
  steps: Record<StepKind, { title: string; hint: string }>;
  practiceCheck: string;
  practiceArchive: string;
  site: string;
  apply: string;
  mark: (step: string) => string;
  local: string;
  push: string;
  todayTitle: string;
  nextTitle: string;
  done: string;
  progress: (done: number, total: number) => string;
  offerTitle: string;
  offer: (event: string) => string;
  allDone: string;
}> = {
  ru: {
    title: 'План до старта',
    lead: 'Шаги от условий до дня старта по дням, которые удобны тебе. На «Моём пути» каждый раз виден только один ближайший.',
    make: 'Составить план',
    edit: 'Поменять дни',
    days: 'По каким дням удобно?',
    daysHint: 'Заявка встанет с запасом до конца регистрации. Если срок совсем близко, шаги займут и другие дни.',
    save: 'Готово',
    remove: 'Убрать план',
    today: 'сегодня',
    steps: {
      read: { title: 'Прочитай условия', hint: 'Подходит ли класс, что нужно приложить, есть ли взнос.' },
      collect: { title: 'Собери данные для заявки', hint: 'Обычно просят имя, школу, класс и контакт родителя или учителя.' },
      apply: { title: 'Отправь заявку', hint: 'Лучше не в последний вечер: сайт организатора может подвести.' },
      practice: { title: 'Потренируйся', hint: 'Двадцати минут за раз достаточно.' },
      ready: { title: 'Проверь время и место', hint: 'Завтра старт: ссылка или адрес, документы, зарядка.' },
    },
    practiceCheck: 'Пять заданий',
    practiceArchive: 'Архив заданий',
    site: 'Открыть условия',
    apply: 'Подать на сайте',
    mark: (step) => `Сделано: ${step}`,
    local: 'План хранится на этом устройстве.',
    push: 'Напоминать о шагах на телефон',
    todayTitle: 'Шаг на сегодня',
    nextTitle: 'Следующий шаг',
    done: 'Сделано',
    progress: (done, total) => `${done} из ${total}`,
    offerTitle: 'Разложи подготовку по дням',
    offer: (event) => `${event}: пара минут, и вместо одного большого дела будут маленькие шаги.`,
    allDone: 'Все шаги сделаны. Удачи!',
  },
  kk: {
    title: 'Басталғанға дейінгі жоспар',
    lead: 'Шарттарды оқудан басталатын күнге дейінгі қадамдар, өзіңе ыңғайлы күндер бойынша. «Менің жолымда» әр кезде ең жақын бір қадам ғана көрінеді.',
    make: 'Жоспар құру',
    edit: 'Күндерді өзгерту',
    days: 'Қай күндер ыңғайлы?',
    daysHint: 'Өтінім тіркелу біткенше қормен тұрады. Мерзім тым жақын болса, қадамдар басқа күндерге де түседі.',
    save: 'Дайын',
    remove: 'Жоспарды алып тастау',
    today: 'бүгін',
    steps: {
      read: { title: 'Шарттарын оқы', hint: 'Сыныбың сәйкес пе, не тіркеу керек, жарна бар ма.' },
      collect: { title: 'Өтінімге деректер жина', hint: 'Әдетте аты-жөнің, мектебің, сыныбың және ата-анаңның не мұғалімнің байланысы сұралады.' },
      apply: { title: 'Өтінім жібер', hint: 'Соңғы кешке қалдырма: ұйымдастырушының сайты істемей қалуы мүмкін.' },
      practice: { title: 'Жаттығып ал', hint: 'Бір отырғанда жиырма минут жеткілікті.' },
      ready: { title: 'Уақыты мен орнын тексер', hint: 'Ертең басталады: сілтеме не мекенжай, құжаттар, қуат.' },
    },
    practiceCheck: 'Бес тапсырма',
    practiceArchive: 'Тапсырмалар мұрағаты',
    site: 'Шарттарын ашу',
    apply: 'Сайтта өтінім беру',
    mark: (step) => `Орындалды: ${step}`,
    local: 'Жоспар осы құрылғыда сақталады.',
    push: 'Қадамдарды телефонға еске салу',
    todayTitle: 'Бүгінгі қадам',
    nextTitle: 'Келесі қадам',
    done: 'Орындалды',
    progress: (done, total) => `${done} / ${total}`,
    offerTitle: 'Дайындықты күндерге бөл',
    offer: (event) => `${event}: екі-үш минут, сонда бір үлкен істің орнына шағын қадамдар болады.`,
    allDone: 'Барлық қадам орындалды. Сәттілік!',
  },
  en: {
    title: 'Plan until the start',
    lead: 'Steps from reading the rules to the day itself, on the days that suit you. My path shows only the nearest one.',
    make: 'Make a plan',
    edit: 'Change days',
    days: 'Which days suit you?',
    daysHint: 'The application goes in with time to spare. If the deadline is very close, steps will use other days too.',
    save: 'Done',
    remove: 'Remove the plan',
    today: 'today',
    steps: {
      read: { title: 'Read the rules', hint: 'Does your grade fit, what to attach, is there a fee.' },
      collect: { title: 'Gather what the form needs', hint: 'Usually your name, school, grade and a parent’s or teacher’s contact.' },
      apply: { title: 'Send your application', hint: 'Not on the last evening: the organiser’s site may let you down.' },
      practice: { title: 'Practise', hint: 'Twenty minutes at a time is enough.' },
      ready: { title: 'Check the time and place', hint: 'It starts tomorrow: link or address, documents, a charged phone.' },
    },
    practiceCheck: 'Five tasks',
    practiceArchive: 'Task archive',
    site: 'Open the rules',
    apply: 'Apply on the site',
    mark: (step) => `Done: ${step}`,
    local: 'The plan is stored on this device.',
    push: 'Remind me about steps on my phone',
    todayTitle: 'Your step for today',
    nextTitle: 'Next step',
    done: 'Done',
    progress: (done, total) => `${done} of ${total}`,
    offerTitle: 'Spread the work over days',
    offer: (event) => `${event}: a couple of minutes turns one big job into small steps.`,
    allDone: 'All steps are done. Good luck!',
  },
};

const shortDate = (iso: string, lang: Language) =>
  dateFormat(lang, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** Кнопка, которая помогает сделать сам шаг. */
function StepAction({ step, event, lang, onCheck, main = false }: { step: PlanStep; event: SchoolEvent; lang: Language; onCheck?: () => void; main?: boolean }) {
  const t = TEXT[lang];
  const look = { size: main ? ('lg' as const) : ('sm' as const), variant: main ? ('primary' as const) : ('soft' as const) };
  const register = event.registrationUrl ? normalizeSocialUrl(event.registrationUrl) : null;
  const outside = (href: string, label: string) => (
    <ButtonLink {...look} href={href} external>
      {label}
      <Icon name="external" size={main ? 18 : 15} />
    </ButtonLink>
  );
  if (step.kind === 'read' || step.kind === 'ready') {
    const rules = (event.sourceUrl ? normalizeSocialUrl(event.sourceUrl) : null) ?? register;
    if (rules) return outside(rules, t.site);
    return main ? (
      <ButtonLink {...look} href={`/events/${event.id}`}>
        {t.site}
      </ButtonLink>
    ) : null;
  }
  if (step.kind === 'apply' && register) return outside(register, t.apply);
  if (step.kind === 'practice') {
    if (!hasQuickCheck(event.subjectId)) {
      return (
        <ButtonLink {...look} href="/archive">
          {t.practiceArchive}
        </ButtonLink>
      );
    }
    return onCheck ? (
      <Button {...look} onClick={onCheck}>
        {t.practiceCheck}
      </Button>
    ) : (
      <ButtonLink {...look} href={`/events/${event.id}?check=1`}>
        {t.practiceCheck}
      </ButtonLink>
    );
  }
  return null;
}

/** Отметить шаг. «Заявка» меняет статус события, а не только план. */
function useMark(plans: Plans, setStatus: (eventId: string, status: SaveStatus) => Promise<void>) {
  return (eventId: string, id: StepId, done: boolean, from?: Element | null) => {
    haptic();
    if (id === 'apply') {
      if (done) void celebrate(from);
      void setStatus(eventId, done ? 'applied' : 'saved');
      // Снять отметку можно, только если шаг не записан и в самом плане.
      if (!done && plans.plans?.get(eventId)?.done.includes(id)) void plans.setDone(eventId, id, false);
      return;
    }
    void plans.setDone(eventId, id, done);
  };
}

/** Раздел «План до старта» на странице события. */
export function EventPlanSection({
  event,
  plans,
  status,
  setStatus,
  lang,
  onCheck,
  onEdit,
}: {
  event: SchoolEvent;
  plans: Plans;
  status: SaveStatus;
  setStatus: (eventId: string, status: SaveStatus) => Promise<void>;
  lang: Language;
  onCheck: () => void;
  onEdit: () => void;
}) {
  const t = TEXT[lang];
  const mark = useMark(plans, setStatus);
  const plan = plans.plans?.get(event.id);
  const today = almatyDateIso();
  const applied = status !== 'saved';
  if (!plan) return null;

  const steps = buildPlan(plan, event, applied);
  const next = nextStep(steps, today);
  return (
    <section id="plan" className="mt-10 scroll-mt-28 rounded-[28px] bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className={`flex flex-wrap items-baseline gap-x-2.5 ${DETAIL_H2}`}>
          {t.title}
          <span className="text-[15px] font-medium tracking-normal text-ink-3">{t.progress(steps.filter((step) => step.done).length, steps.length)}</span>
        </h2>
        <Button variant="ghost" size="sm" onClick={onEdit} className="-mr-2 shrink-0">
          {t.edit}
        </Button>
      </div>

      {!next && <p className="mt-2 text-[15px] font-semibold text-ok">{t.allDone}</p>}
      <ol className="mt-4 space-y-1">
        {steps.map((step) => {
          const current = step.id === next?.id;
          const { title, hint } = t.steps[step.kind];
          return (
            <li key={step.id} className={`flex items-start gap-3 rounded-[18px] p-2.5 pr-3 ${current ? 'bg-brand-soft' : ''}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={step.done}
                aria-label={t.mark(title)}
                // Заявка подана — условия и данные позади, отмечать их отдельно незачем.
                disabled={applied && (step.id === 'read' || step.id === 'collect')}
                onClick={(click) => mark(event.id, step.id, !step.done, click.currentTarget)}
                className="group grid h-11 w-11 shrink-0 place-items-center rounded-full outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full transition-colors duration-200 ${
                    step.done ? 'bg-brand text-on-brand' : current ? 'bg-surface text-brand-ink' : 'bg-surface-2 text-ink-3 group-hover:text-brand-ink'
                  }`}
                >
                  {step.done ? <SuccessCheck size={18} /> : <Icon name={STEP_ICON[step.kind]} size={18} />}
                </span>
              </button>
              <div className="min-w-0 flex-1 py-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={`text-[16px] font-bold leading-snug ${step.done ? 'text-ink-3' : 'text-ink'}`}>{title}</span>
                  <span className={`text-[14px] ${current && next?.due ? 'font-bold text-brand-ink' : 'text-ink-3'}`}>{current && next?.due ? t.today : !step.done || step.date >= today ? shortDate(step.date, lang) : ''}</span>
                </p>
                {current && (
                  <>
                    <p className="mt-1 text-pretty text-[14px] leading-snug text-ink-2">{hint}</p>
                    <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                      <StepAction step={step} event={event} lang={lang} onCheck={onCheck} main={false} />
                    </div>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-2.5 text-[14px] text-ink-3 empty:hidden">
        {plans.local && t.local}
        {PUSH_CONFIGURED && !plans.local && (
          <Link href="/settings/notifications" className="tap relative inline-flex items-center gap-1.5 font-semibold text-brand-ink hover:underline">
            <Icon name="bell" size={16} />
            {t.push}
          </Link>
        )}
      </p>
    </section>
  );
}

/** Выбор удобных дней: одна настройка на весь план. */
export function PlanSheet({ open, onClose, event, plans, lang }: { open: boolean; onClose: () => void; event: SchoolEvent; plans: Plans; lang: Language }) {
  return (
    <Sheet open={open} onClose={onClose} title={TEXT[lang].title} description={TEXT[lang].lead}>
      <DaysForm event={event} plans={plans} lang={lang} onClose={onClose} />
    </Sheet>
  );
}

function DaysForm({ event, plans, lang, onClose }: { event: SchoolEvent; plans: Plans; lang: Language; onClose: () => void }) {
  const t = TEXT[lang];
  const plan = plans.plans?.get(event.id);
  const [days, setDays] = useState<number[]>(plan?.days ?? [2, 4, 6]);
  const [busy, setBusy] = useState(false);
  // 1 января 2024 — понедельник.
  const label = (day: number, weekday: 'short' | 'long') => dateFormat(lang, { weekday, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, day)));

  return (
    <>
      <FieldShell id="plan-days" group label={t.days} hint={t.daysHint}>
        <div className="grid grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => {
            const active = days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                aria-label={label(day, 'long')}
                onClick={() => {
                  haptic();
                  setDays(active ? days.filter((item) => item !== day) : [...days, day]);
                }}
                className={`grid min-h-12 place-items-center rounded-[14px] text-[15px] font-bold capitalize outline-none transition-colors duration-150 [--press:.93] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                  active ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line'
                }`}
              >
                {label(day, 'short').replace('.', '')}
              </button>
            );
          })}
        </div>
      </FieldShell>
      <div className="mt-6 flex flex-wrap gap-2.5 max-sm:*:grow">
        <Button
          size="lg"
          loading={busy}
          disabled={!days.length}
          onClick={async () => {
            setBusy(true);
            const ok = await plans.setDays(event.id, days);
            setBusy(false);
            if (ok) onClose();
          }}
        >
          {plan ? t.save : t.make}
        </Button>
        {plan && (
          <Button
            size="lg"
            variant="ghost"
            onClick={() => {
              void plans.remove(event.id);
              onClose();
            }}
          >
            {t.remove}
          </Button>
        )}
      </div>
    </>
  );
}

/**
 * «Шаг на сегодня» на «Моём пути»: один на все планы. Планов нет, но событие
 * сохранено — предлагаем составить.
 */
export function TodayStep({
  saved,
  statusOf,
  setStatus,
  plans,
  lang,
}: {
  saved: SchoolEvent[];
  statusOf: (event: SchoolEvent) => SaveStatus;
  setStatus: (eventId: string, status: SaveStatus) => Promise<void>;
  plans: Plans;
  lang: Language;
}) {
  const t = TEXT[lang];
  const mark = useMark(plans, setStatus);
  const today = almatyDateIso();
  if (!plans.plans) return null;

  const active = saved.filter((event) => statusOf(event) !== 'participated' && planActive(event, statusOf(event) === 'applied', today));
  const planned = active.flatMap((event) => {
    const plan = plans.plans?.get(event.id);
    const applied = statusOf(event) === 'applied';
    const step = plan && nextStep(buildPlan(plan, event, applied), today);
    return step ? [{ event, step, applied }] : [];
  });
  const now = pickNext(planned);

  if (!now) {
    const offer = active
      .filter((event) => !plans.plans?.has(event.id))
      .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline))[0];
    if (!offer) return null;
    return (
      <Shell icon="calendarPlus" title={t.offerTitle} actions={<ButtonLink size="lg" variant="soft" href={`/events/${offer.id}?plan=1`} className="!bg-surface">{t.make}</ButtonLink>}>
        <p className="mt-1.5 text-pretty text-[15px] leading-relaxed text-ink-2">{t.offer(glue(offer.title))}</p>
      </Shell>
    );
  }

  const { event, step } = now;
  const text = t.steps[step.kind];
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={`${event.id}:${step.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }} transition={ENTER}>
        <Shell
          icon={STEP_ICON[step.kind]}
          kicker={step.due ? t.todayTitle : `${t.nextTitle}: ${shortDate(step.date, lang)}`}
          title={text.title}
          actions={
            <>
              <StepAction step={step} event={event} lang={lang} main={false} />
              <Button size="sm" variant="secondary" onClick={(click) => mark(event.id, step.id, true, click.currentTarget)} className="!bg-surface">
                <Icon name="check" size={16} />
                {t.done}
              </Button>
            </>
          }
        >
          <Link href={`/events/${event.id}#plan`} className="mt-1 block rounded-[8px] text-pretty text-[15px] font-semibold leading-snug text-ink-2 outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand">
            {glue(event.title)}
          </Link>
          <p className="mt-1 text-pretty text-[14px] leading-snug text-ink-3">{text.hint}</p>
        </Shell>
      </motion.div>
    </AnimatePresence>
  );
}

function Shell({ icon, kicker, title, children, actions }: { icon: IconName; kicker?: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[28px] bg-brand-soft p-5 sm:flex-row sm:items-center sm:gap-5 sm:p-6">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-surface text-brand-ink max-sm:hidden">
        <Icon name={icon} size={26} />
      </span>
      <div className="min-w-0 flex-1">
        {kicker && <p className="mb-1 text-[14px] font-bold text-brand-ink">{kicker}</p>}
        <h2 className="text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{title}</h2>
        {children}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 max-sm:*:grow">{actions}</div>
    </section>
  );
}
