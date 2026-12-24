'use client';

/**
 * Что внутри у учителя и родителя: экраны, которые можно понажимать без входа.
 *
 * Событие настоящее, ближайшее из афиши. Учитель выбирает класс и видит, что
 * придёт ученику; родитель напоминает и видит, что заявка подана. Больше
 * ничего пример не обещает: чисел и имён в нём нет.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { FAMILY_TEXT } from '@/components/family/text';
import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/motion';
import { Button, ButtonLink } from '@/components/ui';
import { ChipChoices, Segmented } from '@/components/ui/Segmented';
import { haptic } from '@/lib/haptics';
import type { Language } from '@/lib/i18n';
import { ENTER, SPRING } from '@/lib/motion-config';
import { audienceLabel, targetLabel } from '@/lib/schools';
import { glue } from '@/lib/typo';
import { useSample, type Sample } from './sample';
import type { Copy } from './text';

type Who = 'teacher' | 'parent';

export function Adults({ t, lang, family }: { t: Copy; lang: Language; /** Родитель уже вошёл. */ family: boolean }) {
  const [who, setWho] = useState<Who>('teacher');
  const sample = useSample(lang, t.sampleTitle);
  const side = t.adults[who];

  return (
    <section id="schools" className="scroll-mt-20 px-4 sm:px-6">
      <div className="mx-auto max-w-[1312px] rounded-[36px] bg-sage px-4 pb-4 pt-12 sm:px-12 sm:pb-12 lg:py-16">
        <Reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6 max-sm:px-1">
          <h2 className="max-w-[17ch] font-display text-[clamp(32px,4.2vw,54px)] font-extrabold leading-[1.04] tracking-[-0.035em] text-ink">{t.adults.title}</h2>
          <Segmented
            tabs
            size="lg"
            label={t.adults.who}
            value={who}
            onChange={setWho}
            options={[
              { value: 'teacher', label: t.adults.teacher.tab, icon: 'school' },
              { value: 'parent', label: t.adults.parent.tab, icon: 'heart' },
            ]}
            className="!bg-surface"
          />
        </Reveal>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={who}
            role="tabpanel"
            aria-label={side.tab}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.15 } }}
            transition={ENTER}
            className="mt-7 grid grid-cols-1 items-center gap-8 lg:mt-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16"
          >
            <div className="max-sm:px-1">
              <h3 className="max-w-[20ch] font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[34px]">{side.title}</h3>
              <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-ink-2">{side.text}</p>
              <div className="mt-7 flex flex-wrap gap-2.5 max-sm:*:grow">
                <ButtonLink href={who === 'teacher' ? '/school' : family ? '/family' : '/register?role=parent'} size="lg" className="px-6">
                  {side.cta}
                  <Icon name="arrow-right" size={18} />
                </ButtonLink>
                {who === 'teacher' && (
                  <ButtonLink href="/school" variant="secondary" size="lg" className="!bg-surface px-6">
                    {t.adults.teacher.code}
                  </ButtonLink>
                )}
              </div>
            </div>
            <div>
              {who === 'teacher' ? <TeacherDemo t={t.adults.teacher} again={t.adults.again} until={t.until(sample.date)} sample={sample} lang={lang} /> : <ParentDemo t={t.adults.parent} again={t.adults.again} sample={sample} lang={lang} />}
              <p className="mt-3 px-2 text-sm text-ink-2 max-sm:pb-2">{t.adults.note}</p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

const Panel = ({ children }: { children: ReactNode }) => <div className="overflow-hidden rounded-[28px] bg-surface p-5 sm:p-7">{children}</div>;

function EventRow({ sample, until, note }: { sample: Sample; until: string; note?: string }) {
  return (
    <>
      <span className="flex items-center gap-3">
        <CityArt shot={sample.shot} sizes="96px" className="h-14 w-[68px] shrink-0 rounded-[14px]" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{glue(sample.title)}</span>
          <span className="mt-1 block text-[13.5px] text-ink-3">{until}</span>
        </span>
      </span>
      {note && (
        <span className="mt-3 flex gap-2 px-1 pb-1 text-[14.5px] leading-snug text-ink-2">
          <Icon name="megaphone" size={17} className="mt-px shrink-0 text-brand-ink" />
          {note}
        </span>
      )}
    </>
  );
}

const CLASSES = [
  { grade: 8, letter: 'А' },
  { grade: 9, letter: 'А' },
  { grade: 9, letter: 'Б' },
  { grade: null, letter: null },
] as const;

/** Учитель рекомендует событие классу и сразу видит, что откроет ученик. */
function TeacherDemo({ t, again, until, sample, lang }: { t: Copy['adults']['teacher']; again: string; until: string; sample: Sample; lang: Language }) {
  const [picked, setPicked] = useState('1');
  const [sent, setSent] = useState(false);
  const { grade, letter } = CLASSES[Number(picked)];
  const target = targetLabel(grade, letter, lang);
  return (
    <Panel>
      <AnimatePresence mode="wait" initial={false}>
        {sent ? (
          <motion.div key="sent" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <p className="flex items-center gap-2 text-[17px] font-bold text-ink">
              <Icon name="check" size={20} strokeWidth={2.6} className="aj-draw shrink-0 text-ok" />
              {t.sent(target)}
            </p>
            <div className="mt-5 rounded-[22px] bg-bg p-4">
              <p className="text-[19px] font-extrabold tracking-[-0.02em] text-ink">{t.from}</p>
              <p className="mb-3 mt-0.5 text-[14px] text-ink-3">{t.fromText}</p>
              <span className="block rounded-[18px] bg-surface p-2.5 pr-3">
                <EventRow sample={sample} until={until} note={t.words} />
              </span>
            </div>
            <p className="mt-3 text-[14.5px] leading-snug text-ink-2">{t.seen}</p>
            <Button variant="secondary" size="lg" className="mt-5 w-full" onClick={() => setSent(false)}>
              {again}
            </Button>
          </motion.div>
        ) : (
          <motion.div key="choose" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
            <EventRow sample={sample} until={until} />
            <div className="mt-6">
              <ChipChoices
                label={t.whom}
                value={picked}
                onChange={setPicked}
                options={CLASSES.map((item, index) => ({ value: String(index), label: audienceLabel(item.grade, item.letter, lang) }))}
              />
            </div>
            <Button
              size="lg"
              variant="soft"
              className="mt-6 w-full"
              onClick={() => {
                haptic();
                setSent(true);
              }}
            >
              {t.send(target)}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

/** Родитель напоминает в WhatsApp, и статус заявки меняется на глазах. */
function ParentDemo({ t, again, sample, lang }: { t: Copy['adults']['parent']; again: string; sample: Sample; lang: Language }) {
  const f = FAMILY_TEXT[lang];
  const [stage, setStage] = useState<'idle' | 'sent' | 'applied'>('idle');
  useEffect(() => {
    if (stage !== 'sent') return;
    const timer = window.setTimeout(() => {
      haptic();
      setStage('applied');
    }, 1900);
    return () => window.clearTimeout(timer);
  }, [stage]);
  const applied = stage === 'applied';
  const [icon, tone]: [IconName, string] = applied ? ['check', 'text-ok'] : ['clock', sample.days <= 7 ? 'text-gold-ink' : 'text-ink-2'];

  return (
    <Panel>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
          <Icon name="user" size={22} />
        </span>
        <span>
          <b className="block text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{t.child}</b>
          <span className="block text-sm text-ink-3">{f.grade(9)}</span>
        </span>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_112px] items-end gap-x-4 sm:grid-cols-[minmax(0,1fr)_42%]">
        <p>
          <span className="flex items-baseline gap-2">
            <span className="font-display text-[64px] font-extrabold leading-[0.8] tracking-[-0.05em] text-ink sm:text-[84px]">{sample.days}</span>
            <span className="text-lg font-extrabold leading-none text-ink">{f.days(sample.days)}</span>
          </span>
          <span className="mt-2.5 block text-[15px] leading-tight text-ink-2">{f.until(sample.date)}</span>
        </p>
        <CityArt shot={sample.shot} sizes="300px" className="h-[92px] rounded-[18px] sm:h-[132px] sm:rounded-[22px]" />
      </div>
      <p className="mt-4 line-clamp-2 text-[17px] font-bold leading-[1.28] tracking-[-0.01em] text-ink">{glue(sample.title)}</p>
      <p key={icon} role="status" className={`aj-rise mt-1.5 flex items-center gap-1.5 text-[15px] font-semibold ${tone}`}>
        <Icon name={icon} size={17} strokeWidth={2.4} className={`shrink-0 ${applied ? 'aj-draw' : ''}`} />
        {applied ? f.steps.applied : f.steps.saved}
      </p>
      <AnimatePresence initial={false}>
        {stage !== 'idle' && (
          <motion.div
            key="message"
            initial={{ height: 0, opacity: 0, scale: 0.9 }}
            animate={{ height: 'auto', opacity: 1, scale: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING}
            className="origin-bottom-right"
          >
            <p className="ml-auto mt-5 w-fit max-w-[88%] rounded-[20px] rounded-br-[6px] bg-ok-soft px-4 py-3 text-[15px] leading-snug text-ink">{t.message(sample.title, sample.date)}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {applied ? (
        <Button variant="secondary" size="lg" className="mt-5 w-full" onClick={() => setStage('idle')}>
          {again}
        </Button>
      ) : (
        <Button size="lg" variant="soft" className="mt-5 w-full" aria-disabled={stage === 'sent'} onClick={() => setStage('sent')}>
          <Icon key={stage} name={stage === 'sent' ? 'check' : 'whatsapp'} size={20} className={stage === 'sent' ? 'aj-draw' : ''} />
          {stage === 'sent' ? t.sent : f.remind}
        </Button>
      )}
    </Panel>
  );
}
